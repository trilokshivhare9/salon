import {
  Injectable,
  NotFoundException,
  Inject,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { WhatsAppService } from '../../channels/whatsapp/whatsapp.service';
import { AppointmentEventsService } from '../appointments/events/appointment-events.service';
import {
  aggregateAppointmentsForCustomer,
  buildStatsMapBySalonUser,
  computeDirectorySummary,
  emptyClientSalonStats,
  matchesCustomerSegment,
  sortSalonCustomers,
} from './customer-stats.helper';
import type {
  CustomerSegmentFilter,
  CustomerSortOption,
  GetCustomerDetailQueryDto,
  GetCustomersQueryDto,
} from './dto/customers.dto';

@Injectable()
export class CustomersService {
  constructor(
    private prisma: PrismaService,
    @Inject(forwardRef(() => WhatsAppService))
    private whatsAppService: WhatsAppService,
    @Optional()
    @Inject(forwardRef(() => AppointmentEventsService))
    private eventsService?: AppointmentEventsService,
  ) {}

  private normalizeListOptions(
    queryOrSearch?: GetCustomersQueryDto | string,
    pageArg?: number,
    limitArg?: number,
  ): {
    search: string;
    segment: CustomerSegmentFilter;
    sort: CustomerSortOption;
    page: number;
    limit: number;
  } {
    if (typeof queryOrSearch === 'string' || queryOrSearch === undefined) {
      return {
        search: typeof queryOrSearch === 'string' ? queryOrSearch.trim() : '',
        segment: 'ALL',
        sort: 'HIGHLIGHTED',
        page: Math.max(1, Number(pageArg) || 1),
        limit: Math.min(100, Math.max(1, Number(limitArg) || 20)),
      };
    }

    return {
      search: (queryOrSearch.search ?? '').trim(),
      segment: queryOrSearch.segment ?? 'ALL',
      sort: queryOrSearch.sort ?? 'HIGHLIGHTED',
      page: Math.max(1, Number(queryOrSearch.page) || 1),
      limit: Math.min(100, Math.max(1, Number(queryOrSearch.limit) || 20)),
    };
  }

  private emitCustomerUpdated(salonId: string, customerId: string, action: string) {
    this.eventsService?.emitSalonEvent(salonId, 'CUSTOMER_UPDATED', {
      customerId,
      action,
    });
  }

  private canSendWhatsAppForSalon(salon: any): boolean {
    if (typeof (this.whatsAppService as any)?.canSendForSalon === 'function') {
      return (this.whatsAppService as any).canSendForSalon(salon);
    }
    return Boolean(
      salon?.whatsappAccount?.phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID,
    );
  }

  async getCustomers(
    salonId: string,
    queryOrSearch?: GetCustomersQueryDto | string,
    pageArg?: number,
    limitArg?: number,
  ) {
    const opts = this.normalizeListOptions(queryOrSearch, pageArg, limitArg);
    const nowMs = Date.now();

    const [salonUsers, salonAppointments] = await Promise.all([
      this.prisma.salonUser.findMany({
        where: { salonId },
        include: { user: true },
        orderBy: { createdAt: 'desc' },
      }),
      typeof (this.prisma as any).appointment?.findMany === 'function'
        ? this.prisma.appointment.findMany({
            where: { salonId },
            select: {
              salonUserId: true,
              status: true,
              startAt: true,
              price: true,
              serviceNameSnapshot: true,
              service: { select: { name: true } },
              stylist: { select: { name: true } },
              services: {
                orderBy: { orderIndex: 'asc' },
                select: {
                  serviceNameSnapshot: true,
                  price: true,
                  service: { select: { name: true } },
                },
              },
            },
          })
        : Promise.resolve([]),
    ]);

    const statsMap = buildStatsMapBySalonUser(salonAppointments, nowMs);

    const enrichedCustomers = salonUsers.map((su) => ({
      id: su.id,
      userId: su.userId,
      salonId: su.salonId,
      name: su.user?.name || 'Unnamed Client',
      phone: su.user?.phone || '',
      email: su.user?.email ?? null,
      status: su.status,
      notes: su.notes,
      yearlyNoShowCount: su.yearlyNoShowCount,
      lastNoShowDate: su.lastNoShowDate,
      isBookingBlocked: su.isBookingBlocked,
      createdAt: su.createdAt,
      stats: statsMap.get(su.id) ?? emptyClientSalonStats(),
    }));

    const summary = computeDirectorySummary(enrichedCustomers, nowMs);

    const q = opts.search.toLowerCase();
    const searched = q
      ? enrichedCustomers.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.phone.toLowerCase().includes(q) ||
            (c.notes || '').toLowerCase().includes(q) ||
            (c.stats.topService || '').toLowerCase().includes(q) ||
            (c.stats.topStylist || '').toLowerCase().includes(q),
        )
      : enrichedCustomers;

    const segmented = searched.filter((c) =>
      matchesCustomerSegment(c, opts.segment, nowMs),
    );
    const sorted = sortSalonCustomers(segmented, opts.sort, nowMs);

    const total = sorted.length;
    const totalPages = Math.max(1, Math.ceil(total / opts.limit));
    const safePage = Math.min(opts.page, totalPages);
    const startIdx = (safePage - 1) * opts.limit;
    const pagedData = sorted.slice(startIdx, startIdx + opts.limit);

    return {
      data: pagedData,
      meta: {
        total,
        page: safePage,
        limit: opts.limit,
        totalPages,
        summary,
      },
    };
  }

  async getCustomerById(
    salonId: string,
    customerId: string,
    query?: GetCustomerDetailQueryDto,
  ) {
    const salonUser = await this.prisma.salonUser.findFirst({
      where: {
        salonId,
        OR: [{ id: customerId }, { userId: customerId }],
      },
      include: {
        user: true,
      },
    });

    if (!salonUser) {
      throw new NotFoundException('Customer not found.');
    }

    const appointmentsPage = Math.max(1, Number(query?.appointmentsPage) || 1);
    const appointmentsLimit = Math.min(
      50,
      Math.max(1, Number(query?.appointmentsLimit) || 25),
    );

    const hasAppointmentModel =
      typeof (this.prisma as any).appointment?.findMany === 'function';

    const allLifetimeRows = hasAppointmentModel
      ? await this.prisma.appointment.findMany({
          where: { salonId, salonUserId: salonUser.id },
          include: {
            service: {
              select: { id: true, name: true, durationMinutes: true, price: true },
            },
            stylist: { select: { id: true, name: true } },
            feedback: true,
            services: {
              orderBy: { orderIndex: 'asc' },
              include: {
                service: {
                  select: {
                    id: true,
                    name: true,
                    durationMinutes: true,
                    price: true,
                  },
                },
              },
            },
          },
          orderBy: { startAt: 'desc' },
        })
      : [];

    const { stats, topServices } = aggregateAppointmentsForCustomer(
      allLifetimeRows,
    );

    const appointmentsTotal = allLifetimeRows.length;
    const totalPages = Math.max(
      1,
      Math.ceil(appointmentsTotal / appointmentsLimit),
    );
    const safePage = Math.min(appointmentsPage, totalPages);
    const startIdx = (safePage - 1) * appointmentsLimit;
    const appointments = allLifetimeRows.slice(
      startIdx,
      startIdx + appointmentsLimit,
    );

    return {
      id: salonUser.id,
      userId: salonUser.userId,
      salonId: salonUser.salonId,
      name: salonUser.user?.name || 'Unnamed Client',
      phone: salonUser.user?.phone || '',
      email: salonUser.user?.email ?? null,
      status: salonUser.status,
      notes: salonUser.notes,
      yearlyNoShowCount: salonUser.yearlyNoShowCount,
      lastNoShowDate: salonUser.lastNoShowDate,
      isBookingBlocked: salonUser.isBookingBlocked,
      createdAt: salonUser.createdAt,
      stats,
      topServices,
      appointments,
      appointmentsMeta: {
        total: appointmentsTotal,
        page: safePage,
        limit: appointmentsLimit,
        totalPages,
      },
    };
  }

  async updateCustomerNotes(
    salonId: string,
    customerId: string,
    rawNotes: string,
  ) {
    const salonUser = await this.prisma.salonUser.findFirst({
      where: {
        salonId,
        OR: [{ id: customerId }, { userId: customerId }],
      },
    });

    if (!salonUser) {
      throw new NotFoundException('Customer not found.');
    }

    const cleanNotes = (rawNotes ?? '').trim();
    const persistedNotes = cleanNotes.length > 0 ? cleanNotes : null;

    const updated = await this.prisma.salonUser.update({
      where: { id: salonUser.id },
      data: { notes: persistedNotes },
    });

    this.emitCustomerUpdated(salonId, updated.id, 'NOTES_UPDATED');

    return {
      message: 'Salon reception note saved.',
      customer: {
        id: updated.id,
        userId: updated.userId,
        salonId: updated.salonId,
        notes: updated.notes,
      },
    };
  }

  async unblockCustomer(salonId: string, customerId: string) {
    const salonUser = await this.prisma.salonUser.findFirst({
      where: {
        salonId,
        OR: [{ id: customerId }, { userId: customerId }],
      },
      include: {
        user: true,
        salon: {
          include: {
            whatsappAccount: true,
          },
        },
      },
    });

    if (!salonUser) {
      throw new NotFoundException('Customer not found.');
    }

    const updated = await this.prisma.salonUser.update({
      where: { id: salonUser.id },
      data: {
        yearlyNoShowCount: 0,
        isBookingBlocked: false,
        lastNoShowDate: null,
      },
    });

    // Invalidate WhatsApp user cache so gateway allows booking immediately
    if (salonUser.user?.phone) {
      await this.whatsAppService.invalidateUserCache(
        salonId,
        salonUser.user.phone,
      );
    }

    const wasRestricted =
      Boolean(salonUser.isBookingBlocked) ||
      Number(salonUser.yearlyNoShowCount || 0) > 0;

    if (
      wasRestricted &&
      salonUser.user?.phone &&
      this.canSendWhatsAppForSalon(salonUser.salon)
    ) {
      const message = `🎉 *ACCOUNT UNBLOCKED!*

Hi *${salonUser.user.name || 'Customer'}*, your appointment booking access has been restored by *${salonUser.salon.name}*!

You can now book appointment slots again anytime via WhatsApp.`;

      await this.whatsAppService
        .sendMetaMessage(
          salonUser.user.phone,
          {
            bodyText: message,
            interactiveType: 'button',
            buttons: [{ id: 'btn_start', title: '📅 Book Appointment' }],
          },
          salonUser.salon?.whatsappAccount?.phoneNumberId || undefined,
          salonId,
        )
        .catch(() => {});
    }

    this.emitCustomerUpdated(salonId, updated.id, 'UNBLOCKED');

    return {
      message: 'Customer booking access unblocked successfully.',
      customer: {
        id: updated.id,
        userId: updated.userId,
        salonId: updated.salonId,
        yearlyNoShowCount: updated.yearlyNoShowCount,
        isBookingBlocked: updated.isBookingBlocked,
        lastNoShowDate: updated.lastNoShowDate,
      },
    };
  }

  async updateCustomerStrikes(
    salonId: string,
    customerId: string,
    yearlyNoShowCount: number,
    isBookingBlocked?: boolean,
  ) {
    const salonUser = await this.prisma.salonUser.findFirst({
      where: {
        salonId,
        OR: [{ id: customerId }, { userId: customerId }],
      },
      include: {
        user: true,
        salon: {
          include: {
            whatsappAccount: true,
          },
        },
      },
    });

    if (!salonUser) {
      throw new NotFoundException('Customer not found.');
    }

    const cleanCount = Math.max(
      0,
      Math.min(3, Math.trunc(Number(yearlyNoShowCount) || 0)),
    );
    const autoBlocked =
      cleanCount >= 3
        ? true
        : isBookingBlocked !== undefined
          ? Boolean(isBookingBlocked)
          : false;

    const nextLastNoShowDate =
      cleanCount === 0 && !autoBlocked
        ? null
        : cleanCount > Number(salonUser.yearlyNoShowCount || 0)
          ? new Date()
          : salonUser.lastNoShowDate;

    const updated = await this.prisma.salonUser.update({
      where: { id: salonUser.id },
      data: {
        yearlyNoShowCount: cleanCount,
        isBookingBlocked: autoBlocked,
        lastNoShowDate: nextLastNoShowDate,
      },
    });

    // Invalidate WhatsApp session cache so gateway reflects blocked/unblocked status immediately
    if (salonUser.user?.phone) {
      await this.whatsAppService.invalidateUserCache(
        salonId,
        salonUser.user.phone,
      );
    }

    // Notify customer via WhatsApp if they were previously blocked and are now unblocked
    const canNotifyStrikesUnblock =
      salonUser.isBookingBlocked &&
      !updated.isBookingBlocked &&
      salonUser.user?.phone &&
      this.canSendWhatsAppForSalon(salonUser.salon);

    if (canNotifyStrikesUnblock) {
      const message = `🎉 *ACCOUNT UNBLOCKED!*\n\nHi *${salonUser.user.name || 'Customer'}*, your appointment booking access has been restored by *${salonUser.salon.name}*!\n\nYou can now book appointment slots again anytime via WhatsApp.`;
      await this.whatsAppService
        .sendMetaMessage(
          salonUser.user.phone,
          {
            bodyText: message,
            interactiveType: 'button',
            buttons: [{ id: 'btn_start', title: '📅 Book Appointment' }],
          },
          salonUser.salon?.whatsappAccount?.phoneNumberId || undefined,
          salonId,
        )
        .catch(() => {});
    }

    this.emitCustomerUpdated(salonId, updated.id, 'STRIKES_UPDATED');

    return {
      message: `Customer strikes updated to ${cleanCount}/3 (${updated.isBookingBlocked ? 'BLOCKED' : 'ACTIVE'}).`,
      customer: {
        id: updated.id,
        userId: updated.userId,
        salonId: updated.salonId,
        yearlyNoShowCount: updated.yearlyNoShowCount,
        isBookingBlocked: updated.isBookingBlocked,
        lastNoShowDate: updated.lastNoShowDate,
      },
    };
  }
}
