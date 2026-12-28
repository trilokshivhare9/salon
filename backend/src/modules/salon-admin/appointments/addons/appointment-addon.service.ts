import {
  Injectable,
  Logger,
  BadRequestException,
  ConflictException,
  NotFoundException,
  Inject,
  forwardRef,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../../../database/prisma.service';
import { AbsenceStatus, AppointmentStatus, DayOfWeek } from '@prisma/client';
import { DateTime } from 'luxon';
import {
  appointmentInclude,
  formatAppointment,
  hashToSignedInt32,
} from '../utils/appointment-helpers';
import { AppointmentModifierService } from '../modifier/appointment-modifier.service';
import { AppointmentEventsService } from '../events/appointment-events.service';

export interface AddonWindowBlocker {
  type: 'APPOINTMENT' | 'BREAK' | 'CLOSING' | 'ABSENCE' | 'CLOSURE' | 'NONE';
  title: string;
  timeStr: string | null;
}

export interface AddonWindowSummary {
  tz: string;
  apptEndDt: DateTime;
  maxContinuousMinutes: number;
  blocker: AddonWindowBlocker;
  conflictBooking: any | null;
  stylistSkillIds: Set<string> | null;
}

const BLOCKING_APPOINTMENT_STATUSES: AppointmentStatus[] = [
  AppointmentStatus.BOOKED,
  AppointmentStatus.CONFIRMED,
  AppointmentStatus.ON_THE_WAY,
  AppointmentStatus.CHECKED_IN,
  AppointmentStatus.SEATED_IN_CHAIR,
  AppointmentStatus.PENDING_ACCEPTANCE,
  AppointmentStatus.PENDING_RESCHEDULE,
];

@Injectable()
export class AppointmentAddonService {
  private readonly logger = new Logger(AppointmentAddonService.name);

  constructor(
    private prisma: PrismaService,
    @Optional()
    @Inject(forwardRef(() => AppointmentModifierService))
    private modifierService?: AppointmentModifierService,
    @Optional()
    private eventsService?: AppointmentEventsService,
  ) {}

  private extractExistingServiceIds(appointment: any): Set<string> {
    const ids = new Set<string>();
    if (appointment?.serviceId) {
      ids.add(String(appointment.serviceId));
    }
    if (Array.isArray(appointment?.services)) {
      for (const item of appointment.services) {
        if (item?.serviceId) {
          ids.add(String(item.serviceId));
        }
      }
    }
    return ids;
  }

  private parseHHmmOnDate(baseDt: DateTime, hhmm: string): Date {
    const [h, m] = String(hhmm || '00:00').split(':').map(Number);
    return baseDt
      .set({
        hour: Number.isFinite(h) ? h : 0,
        minute: Number.isFinite(m) ? m : 0,
        second: 0,
        millisecond: 0,
      })
      .toJSDate();
  }

  /**
   * Shared schedule-boundary resolver used identically by eligibility previews and
   * transactional add-on mutations (next client, breaks, stylist shift/closing, closures/leaves).
   */
  private async resolveRemainingFreeWindow(
    salonId: string,
    appointment: any,
    db: any = this.prisma,
  ): Promise<AddonWindowSummary> {
    const salon = appointment.salon
      ? appointment.salon
      : await db.salon.findUnique({
          where: { id: salonId },
          include: { workingHours: true, salonBreaks: true },
        });

    const tz = salon?.timezone || 'Asia/Kolkata';
    const apptEndDate = new Date(appointment.endAt);
    const apptEndMs = apptEndDate.getTime();
    const apptEndDt = DateTime.fromJSDate(apptEndDate).setZone(tz);
    const dayOfWeek = apptEndDt.weekdayLong?.toUpperCase() as DayOfWeek;
    const dayStart = apptEndDt.startOf('day').toJSDate();
    const dayEnd = apptEndDt.endOf('day').toJSDate();

    const stylist = appointment.stylistId
      ? await db.stylist?.findUnique?.({
          where: { id: appointment.stylistId },
          include: {
            workingHours: true,
            breaks: true,
            absences: {
              where: {
                status: AbsenceStatus.ACTIVE,
                startDate: { lte: dayEnd },
              },
            },
            services: { select: { serviceId: true } },
          },
        })
      : null;

    const stylistSkillIds =
      stylist && Array.isArray(stylist.services) && stylist.services.length > 0
        ? new Set<string>(stylist.services.map((s: any) => String(s.serviceId)))
        : null;

    let earliestBoundary: Date | null = null;
    let blocker: AddonWindowBlocker = {
      type: 'NONE',
      title: 'No upcoming blockers today',
      timeStr: null,
    };
    let conflictBooking: any | null = null;

    const considerBoundary = (
      candidateAt: Date | null,
      type: AddonWindowBlocker['type'],
      title: string,
      bookingRef?: any,
    ) => {
      if (!candidateAt) return;
      const clampedAt =
        candidateAt.getTime() < apptEndMs
          ? apptEndDate
          : candidateAt;
      if (!earliestBoundary || clampedAt < earliestBoundary) {
        earliestBoundary = clampedAt;
        blocker = {
          type,
          title,
          timeStr: DateTime.fromJSDate(clampedAt).setZone(tz).toFormat('hh:mm a'),
        };
        conflictBooking = bookingRef || null;
      }
    };

    // 1. Shift / Salon Closing Time (respect stylist custom hours if configured)
    const useStylistHours = Boolean(
      stylist &&
        stylist.followsSalonSchedule === false &&
        Array.isArray(stylist.workingHours) &&
        stylist.workingHours.length > 0,
    );
    const activeHours = useStylistHours
      ? stylist.workingHours.find((wh: any) => wh.dayOfWeek === dayOfWeek)
      : salon?.workingHours?.find((wh: any) => wh.dayOfWeek === dayOfWeek);

    if (activeHours) {
      if (activeHours.isClosed || activeHours.isOff) {
        considerBoundary(
          new Date(appointment.endAt),
          'CLOSING',
          useStylistHours
            ? `${stylist?.name || 'Stylist'} is off today`
            : 'Salon Closed Today',
          { name: 'Closing / Off Shift', stylist: appointment.stylist },
        );
      } else if (activeHours.endTime) {
        const closeAt = this.parseHHmmOnDate(apptEndDt, activeHours.endTime);
        considerBoundary(
          closeAt,
          'CLOSING',
          useStylistHours
            ? `${stylist?.name || 'Stylist'} shift ends`
            : 'Salon Closing',
          { name: useStylistHours ? 'Stylist Shift End' : 'Salon Closing Time', stylist: appointment.stylist },
        );
      }
    }

    // 2. Scheduled Salon & Stylist Breaks
    const stylistDayBreaks = Array.isArray(stylist?.breaks)
      ? stylist.breaks.filter(
          (b: any) => !b.dayOfWeek || b.dayOfWeek === dayOfWeek || (Array.isArray(b.days) && b.days.includes(dayOfWeek)),
        )
      : [];
    const salonDayBreaks = Array.isArray(salon?.salonBreaks)
      ? salon.salonBreaks.filter((b: any) => Array.isArray(b.days) && b.days.includes(dayOfWeek))
      : [];
    const combinedBreaks =
      stylistDayBreaks.length > 0 ? stylistDayBreaks : salonDayBreaks;

    for (const brk of combinedBreaks) {
      if (!brk?.startTime || !brk?.endTime) continue;
      const bStart = this.parseHHmmOnDate(apptEndDt, brk.startTime);
      const bEnd = this.parseHHmmOnDate(apptEndDt, brk.endTime);
      if (apptEndDate < bEnd) {
        considerBoundary(
          bStart,
          'BREAK',
          `Scheduled ${brk.title || 'Break'}`,
          { name: brk.title || 'Salon Break Time', stylist: appointment.stylist },
        );
      }
    }

    // 3. Salon Closures overlapping remainder of day
    const closures = await db.salonClosure?.findMany?.({
      where: {
        salonId,
        startDate: { lte: dayEnd },
        endDate: { gte: dayStart },
      },
    });
    for (const closure of closures || []) {
      const cStart = new Date(closure.startDate);
      const cEnd = new Date(closure.endDate);
      if (apptEndDate < cEnd) {
        considerBoundary(
          cStart,
          'CLOSURE',
          closure.reason || 'Salon Closure',
          { name: closure.reason || 'Salon Closure', stylist: appointment.stylist },
        );
      }
    }

    // 4. Stylist Absences / Partial Leave
    for (const abs of stylist?.absences || []) {
      const absStart = new Date(abs.startDate);
      const absEnd = abs.endDate ? new Date(abs.endDate) : dayEnd;
      if (apptEndDate <= absEnd) {
        considerBoundary(
          absStart,
          'ABSENCE',
          `${stylist?.name || 'Stylist'} on leave`,
          { name: 'Stylist Leave', stylist: appointment.stylist },
        );
      }
    }

    // 5. Next or Already Overlapping Appointment for Same Stylist
    if (appointment.stylistId) {
      const nextBooking = await db.appointment.findFirst({
        where: {
          salonId,
          stylistId: appointment.stylistId,
          id: { not: appointment.id },
          status: { in: BLOCKING_APPOINTMENT_STATUSES },
          endAt: { gt: apptEndDate },
          startAt: { lt: dayEnd },
        },
        orderBy: { startAt: 'asc' },
        include: {
          salonUser: { include: { user: true } },
          stylist: true,
          service: true,
        },
      });

      if (nextBooking) {
        const clientName =
          nextBooking.salonUser?.user?.name ||
          nextBooking.appointmentNumber ||
          'Next Client';
        considerBoundary(
          new Date(nextBooking.startAt),
          'APPOINTMENT',
          `Next client: ${clientName}`,
          { ...nextBooking, staff: nextBooking.stylist },
        );
      }
    }

    let maxContinuousMinutes = 180;
    if (earliestBoundary) {
      const diffMs = (earliestBoundary as Date).getTime() - new Date(appointment.endAt).getTime();
      maxContinuousMinutes = Math.max(0, Math.floor(diffMs / (60 * 1000)));
    }

    return {
      tz,
      apptEndDt,
      maxContinuousMinutes,
      blocker,
      conflictBooking,
      stylistSkillIds,
    };
  }

  /**
   * Adds an add-on service to an active/in-service appointment under advisory lock.
   * Rejects duplicate services, checks skill match, and prevents time-slot collisions.
   */
  async addServiceToAppointment(
    salonId: string,
    appointmentId: string,
    serviceId: string,
    options?: { throwOnConflict?: boolean },
  ) {
    const extraService = await this.prisma.service.findFirst({
      where: { id: serviceId, salonId, status: 'ACTIVE' },
    });
    if (!extraService) {
      throw new NotFoundException('Service not found or inactive.');
    }

    const txOutcome = await this.prisma.$transaction(async (tx) => {
      const appointment = await tx.appointment.findFirst({
        where: { id: appointmentId, salonId },
        include: {
          ...appointmentInclude,
          salon: { include: { workingHours: true, salonBreaks: true } },
        },
      });

      if (!appointment) {
        throw new NotFoundException('Appointment not found.');
      }

      const allowedStatuses: AppointmentStatus[] = [
        AppointmentStatus.BOOKED,
        AppointmentStatus.CONFIRMED,
        AppointmentStatus.ON_THE_WAY,
        AppointmentStatus.CHECKED_IN,
        AppointmentStatus.SEATED_IN_CHAIR,
      ];
      if (!allowedStatuses.includes(appointment.status)) {
        throw new BadRequestException(
          'Add-on services can only be added to confirmed or active visits.',
        );
      }

      // Duplicate validation: prevent adding a service already part of this visit
      const existingIds = this.extractExistingServiceIds(appointment);
      if (existingIds.has(serviceId)) {
        throw new BadRequestException(
          `${extraService.name} is already included in this booking.`,
        );
      }

      const dateIso = new Date(appointment.appointmentDate).toISOString().slice(0, 10);
      const lockScope = `${salonId}:${appointment.stylistId || appointmentId}:${dateIso}`;
      if (typeof (tx as any).$executeRaw === 'function') {
        await (tx as any).$executeRaw`SELECT pg_advisory_xact_lock(${hashToSignedInt32(lockScope)})`;
      }

      const window = await this.resolveRemainingFreeWindow(salonId, appointment, tx);

      if (window.stylistSkillIds && !window.stylistSkillIds.has(extraService.id)) {
        throw new BadRequestException(
          `${appointment.stylist?.name || 'Assigned stylist'} is not configured for ${extraService.name}.`,
        );
      }

      if (extraService.durationMinutes > window.maxContinuousMinutes) {
        const conflictReason =
          window.maxContinuousMinutes === 0
            ? `No open gap after ${window.apptEndDt.toFormat('hh:mm a')} (${window.blocker.title} at ${window.blocker.timeStr}).`
            : `Needs ${extraService.durationMinutes}m, but only ${window.maxContinuousMinutes}m free before ${window.blocker.title} at ${window.blocker.timeStr}.`;

        if (options?.throwOnConflict) {
          throw new ConflictException(conflictReason);
        }
        return {
          conflict: true as const,
          conflictReason,
          conflictBooking: window.conflictBooking,
        };
      }

      const newEndAt = DateTime.fromJSDate(new Date(appointment.endAt))
        .plus({ minutes: extraService.durationMinutes })
        .toJSDate();

      const existingServicesCount = await tx.appointmentService.count({
        where: { salonId, appointmentId },
      });

      await tx.appointmentService.create({
        data: {
          salonId,
          appointmentId,
          serviceId: extraService.id,
          serviceNameSnapshot: extraService.name,
          durationMinutes: extraService.durationMinutes,
          price: extraService.price,
          orderIndex: existingServicesCount,
        },
      });

      const updated = await tx.appointment.update({
        where: { id: appointmentId },
        data: {
          endAt: newEndAt,
          durationMinutes: appointment.durationMinutes + extraService.durationMinutes,
          price: Number(appointment.price) + Number(extraService.price),
          serviceNameSnapshot: `${appointment.serviceNameSnapshot}, ${extraService.name}`,
        },
        include: appointmentInclude,
      });

      return { conflict: false as const, updated };
    });

    if (txOutcome.conflict) {
      return {
        success: false,
        conflict: true,
        conflictReason: txOutcome.conflictReason,
        conflictBooking: txOutcome.conflictBooking,
        extraService,
      };
    }

    if (this.modifierService) {
      await this.modifierService.syncAlarm(appointmentId);
    }

    const formatted = formatAppointment(txOutcome.updated);
    this.eventsService?.emitSalonEvent(salonId, 'APPOINTMENT_UPDATED', formatted);

    return {
      success: true,
      updatedAppointment: {
        ...formatted,
        startTime: formatted.startAt,
        endTime: formatted.endAt,
        staff: formatted.stylist,
      },
      extraService,
    };
  }

  /**
   * Returns all active salon services annotated with exact slot fit, duplicate guard,
   * stylist skill match, and next blocker details so UI can render valid vs blocked add-ons clearly.
   */
  async getEligibleAddonServices(salonId: string, appointmentId: string) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, salonId },
      include: {
        ...appointmentInclude,
        salon: {
          include: { workingHours: true, salonBreaks: true },
        },
      },
    });

    if (!appointment) {
      throw new NotFoundException('Appointment not found.');
    }

    const existingServiceIds = this.extractExistingServiceIds(appointment);
    const window = await this.resolveRemainingFreeWindow(salonId, appointment, this.prisma);

    const services = await this.prisma.service.findMany({
      where: { salonId, status: 'ACTIVE' },
      include: { serviceCategory: true },
      orderBy: [{ durationMinutes: 'asc' }, { price: 'asc' }],
    });

    const mappedServices = services.map((s) => {
      const alreadyAdded = existingServiceIds.has(s.id);
      const skillMismatch = Boolean(
        window.stylistSkillIds && !window.stylistSkillIds.has(s.id),
      );
      const fitsWindow = s.durationMinutes <= window.maxContinuousMinutes;
      const isEligible = !alreadyAdded && !skillMismatch && fitsWindow;
      const remainingAfter = window.maxContinuousMinutes - s.durationMinutes;
      const projectedEndTimeStr = window.apptEndDt
        .plus({ minutes: s.durationMinutes })
        .toFormat('hh:mm a');

      let reason = '';
      if (alreadyAdded) {
        reason = 'Already included in this visit';
      } else if (skillMismatch) {
        reason = `${appointment.stylist?.name || 'Stylist'} does not offer this service`;
      } else if (fitsWindow) {
        reason = `Fits cleanly • Ends ${projectedEndTimeStr}`;
      } else if (window.maxContinuousMinutes === 0) {
        reason = `No gap: ${window.blocker.title} at ${window.blocker.timeStr}`;
      } else {
        reason = `Needs ${s.durationMinutes}m (only ${window.maxContinuousMinutes}m free before ${window.blocker.timeStr})`;
      }

      return {
        id: s.id,
        name: s.name,
        durationMinutes: s.durationMinutes,
        price: Number(s.price),
        categoryId: s.categoryId,
        categoryName: s.serviceCategory?.name || s.category || 'General',
        categoryIcon: s.serviceCategory?.icon || '✂️',
        isEligible,
        alreadyAdded,
        skillMismatch,
        projectedEndTimeStr,
        remainingAfter,
        reason,
      };
    });

    return {
      appointmentId,
      currentEndAt: appointment.endAt,
      currentEndTimeStr: window.apptEndDt.toFormat('hh:mm a'),
      stylist: appointment.stylist
        ? {
            id: appointment.stylist.id,
            name: appointment.stylist.name,
            profileImageUrl: appointment.stylist.profileImageUrl,
          }
        : null,
      maxContinuousMinutes: window.maxContinuousMinutes,
      blocker: window.blocker,
      eligibleCount: mappedServices.filter((s) => s.isEligible).length,
      totalCount: mappedServices.length,
      services: mappedServices,
    };
  }
}
