import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AppointmentStatus,
  BookingSource,
  ConversationState,
  SalonStatus,
  ServiceGender,
} from '@prisma/client';
import { DateTime } from 'luxon';
import { PrismaService } from '../../../../database/prisma.service';
import { BOOKING_POLICY, QUICK_BOOKING_POLICY } from '../../../../common/constants/booking-policy.constants';
import { resolveSalonDirectionsUrl } from '../../../../common/utils/location.utility';
import { TimeUtility } from '../../../../common/utils/time.utility';
import { AvailabilityService } from '../../../salon-admin/availability/availability.service';
import { AppointmentsService } from '../../../salon-admin/appointments/appointments.service';
import { ActionContext, ActionResult } from '../actions/shared/action-context';
import { ActionUtils } from '../actions/shared/action-utils';
import { WhatsAppSenderService } from '../services/whatsapp-sender.service';
import { WhatsAppSessionService } from '../services/whatsapp-session.service';
import { WhatsAppTemplateService } from '../services/whatsapp-template.service';
import { WhatsAppService } from '../whatsapp.service';
import { ConfirmWebFlowBookingDto } from './dto/confirm-web-flow-booking.dto';
import { WhatsAppWebFlowSessionService } from './session/whatsapp-web-flow-session.service';
import { WebFlowSessionRecord } from './session/whatsapp-web-flow-session.types';
import { maskTokenForLogs } from './session/whatsapp-web-flow-token.util';
import {
  WhatsAppWebFlowReceipt,
  WhatsAppWebFlowSessionResponse,
} from './whatsapp-web-flow.types';

@Injectable()
export class WhatsAppWebFlowService {
  private readonly logger = new Logger(WhatsAppWebFlowService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly sessionEngine: WhatsAppWebFlowSessionService,
    private readonly availabilityService: AvailabilityService,
    @Inject(forwardRef(() => AppointmentsService))
    private readonly appointmentsService: AppointmentsService,
    private readonly sender: WhatsAppSenderService,
    private readonly templates: WhatsAppTemplateService,
    private readonly waSession: WhatsAppSessionService,
    @Inject(forwardRef(() => WhatsAppService))
    @Optional() private readonly whatsAppService?: WhatsAppService,
  ) {}

  /**
   * Opt-in feature flag controlling whether `Book Slot` sends a Web-Flow link.
   * Defaults to false unless WHATSAPP_WEB_FLOW_ENABLED=true is set in environment.
   */
  isEnabled(): boolean {
    const raw =
      this.configService.get<string | boolean>('whatsapp.webFlowEnabled') ??
      process.env.WHATSAPP_WEB_FLOW_ENABLED ??
      'false';
    return String(raw).trim().toLowerCase() === 'true';
  }

  private resolvePublicBaseUrl(): string {
    const raw =
      this.configService.get<string>('whatsapp.webFlowBaseUrl') ||
      process.env.WHATSAPP_WEB_FLOW_BASE_URL ||
      this.configService.get<string>('frontendUrl') ||
      process.env.FRONTEND_URL ||
      'http://localhost:8080';
    return String(raw).trim().replace(/\/+$/, '');
  }

  private maskPhone(phone: string): string {
    const clean = (phone || '').trim();
    if (clean.length <= 5) return clean;
    const prefix = clean.startsWith('+') ? clean.slice(0, 3) : clean.slice(0, 2);
    const suffix = clean.slice(-4);
    return `${prefix} ••••• ${suffix}`;
  }

  private async dispatchWhatsAppMessage(
    toPhone: string,
    payload: any,
    phoneNumberId?: string,
    salonId?: string,
  ): Promise<boolean> {
    if (this.whatsAppService) {
      return this.whatsAppService.sendMetaMessage(toPhone, payload, phoneNumberId, salonId);
    }
    return this.sender.sendMetaMessage(toPhone, payload, phoneNumberId, salonId);
  }

  /**
   * Called from BookingAction.handleStartBooking() when WHATSAPP_WEB_FLOW_ENABLED=true.
   * Sends a single `cta_url` button with a 24h encrypted session token.
   */
  async sendWebFlowBookingPrompt(ctx: ActionContext): Promise<ActionResult> {
    const { cleanNumber, phoneNumberId, salonId, salon, conversation } = ctx;

    const activeServices = salon?.services || [];
    const activeStaff = salon?.staff || salon?.stylists || [];
    if (activeServices.length === 0 || activeStaff.length === 0) {
      const reply = `⚠️ *${salon?.name || 'Salon'} Notice*\n\nOur service catalog and specialist team are currently being updated. Automated WhatsApp booking will open shortly.\n\nPlease contact us directly at *${salon?.phone || 'our front desk'}* for assistance.`;
      await this.dispatchWhatsAppMessage(
        cleanNumber,
        {
          bodyText: reply,
          interactiveType: 'button',
          buttons: [{ id: 'btn_start', title: '🏠 Main Menu' }],
        },
        phoneNumberId,
        salonId,
      );
      return { replyMessage: reply, state: ConversationState.START };
    }

    const salonSlug = salon.slug || salonId;
    const { token } = await this.sessionEngine.issueSession({
      salonId,
      salonSlug,
      customerPhone: cleanNumber,
      phoneNumberId: phoneNumberId || salon?.whatsappAccount?.phoneNumberId || '',
      conversationId: conversation.id,
      intent: 'BOOK',
    });

    const bookingUrl = `${this.resolvePublicBaseUrl()}/book/${encodeURIComponent(salonSlug)}/${token}`;
    const isLocalDev = process.env.NODE_ENV === 'development';
    const localTag = isLocalDev ? '💻 [LOCAL DEV SERVER]\n\n' : '';

    await this.waSession.updateConversationState(
      conversation.id,
      ConversationState.START,
      undefined,
      ActionUtils.getClearDraftData(),
    );

    const payload = {
      interactiveType: 'cta_url' as const,
      headerText: `📅 Book at ${salon.name}`.slice(0, 60),
      bodyText:
        `${localTag}Tap below to pick one or multiple services, choose your stylist, and lock your time slot in seconds.\n\n` +
        `Once confirmed, your booking confirmation & reminders will arrive right here in WhatsApp.`,
      footerText: 'Link valid for 24 hours • Pay at salon',
      ctaUrl: {
        displayText: 'Book Appointment',
        url: bookingUrl,
      },
    };

    await this.dispatchWhatsAppMessage(cleanNumber, payload, phoneNumberId, salonId);
    this.logger.log(
      `[WhatsAppWebFlow] Dispatched web-flow link for salon=${salonSlug} token=${maskTokenForLogs(token)}`,
    );

    return {
      replyMessage: `${payload.bodyText}\n\n🔗 ${bookingUrl}`,
      state: ConversationState.START,
    };
  }

  /**
   * Loads session context, catalog, customer standing, or existing receipt if already booked.
   */
  async getSessionState(
    token: string,
    expectedSlug?: string,
  ): Promise<WhatsAppWebFlowSessionResponse> {
    const tokenPayload = await this.sessionEngine.resolveSession(token, expectedSlug);
    const expiresAt = new Date(tokenPayload.exp).toISOString();

    const existingReceipt =
      tokenPayload.receipt || (await this.sessionEngine.getReceipt(tokenPayload.nonce));
    if (tokenPayload.status === 'CONSUMED' || existingReceipt) {
      return {
        status: 'CONSUMED',
        expiresAt,
        receipt: existingReceipt || undefined,
      };
    }

    const { salon, user, salonUser, activeAppointment } = await this.loadCustomerAndSalonContext(tokenPayload);
    const tz = salon.timezone || TimeUtility.DEFAULT_TIMEZONE;
    const customerName = ActionUtils.hasRealName(user) ? user.name : null;
    const savedGender =
      salonUser?.gender && salonUser.gender !== ServiceGender.UNISEX ? salonUser.gender : null;

    if (salonUser?.isBookingBlocked || (salonUser?.yearlyNoShowCount ?? 0) >= 3) {
      return {
        status: 'BLOCKED',
        expiresAt,
        maskedPhone: this.maskPhone(tokenPayload.customerPhone),
        customerName,
        blockReason: `Your account is restricted from online booking after 3 missed appointments. Please contact ${salon.name} (${salon.phone || 'desk'}) directly.`,
      };
    }

    if (activeAppointment) {
      const startTimeVal = activeAppointment.startTime || activeAppointment.startAt;
      return {
        status: 'ACTIVE_BOOKING_EXISTS',
        expiresAt,
        maskedPhone: this.maskPhone(tokenPayload.customerPhone),
        customerName,
        activeAppointment: {
          id: activeAppointment.id,
          appointmentNumber: activeAppointment.appointmentNumber,
          salonName: activeAppointment.salon?.name || salon.name,
          serviceName: activeAppointment.service?.name || activeAppointment.serviceNameSnapshot || 'Service',
          displayDate: startTimeVal ? TimeUtility.formatDateFriendly(startTimeVal, tz, 'dd LLL, EEE') : '',
          displayTime: startTimeVal ? TimeUtility.formatTime12h(startTimeVal, tz) : '',
          status: activeAppointment.status,
        },
      };
    }

    const categoriesMap = new Map<string, { id: string; name: string; icon?: string | null }>();
    for (const cat of salon.serviceCategories || []) {
      categoriesMap.set(cat.id, { id: cat.id, name: cat.name, icon: cat.icon || null });
    }

    const formattedServices = (salon.services || []).map((svc: any) => {
      const catId = svc.categoryId || null;
      const catEntry = catId ? categoriesMap.get(catId) : null;
      const catName =
        catEntry?.name ||
        svc.serviceCategory?.name ||
        svc.category ||
        'General';
      const catIcon = catEntry?.icon || svc.serviceCategory?.icon || null;
      if (catId && !categoriesMap.has(catId)) {
        categoriesMap.set(catId, { id: catId, name: catName, icon: catIcon });
      }
      return {
        id: svc.id,
        name: svc.name,
        description: svc.description || null,
        price: Number(svc.price) || 0,
        durationMinutes: Number(svc.durationMinutes) || 30,
        category: catName,
        categoryId: catId,
        categoryIcon: catIcon,
        targetGender: (svc.targetGender || ServiceGender.UNISEX) as ServiceGender,
      };
    });

    const formattedStylists = (salon.stylists || []).map((st: any) => ({
      id: st.id,
      name: st.name,
      profileImageUrl: st.profileImageUrl || null,
      serviceIds: (st.services || []).map((ss: any) => ss.serviceId),
    }));

    const availableGenders = this.computeAvailableGenders(formattedServices);
    const validSavedGender =
      savedGender && availableGenders.includes(savedGender) ? savedGender : null;

    return {
      status: 'ACTIVE',
      expiresAt,
      maskedPhone: this.maskPhone(tokenPayload.customerPhone),
      customerName,
      savedGender: validSavedGender,
      salon: {
        id: salon.id,
        name: salon.name,
        slug: salon.slug,
        city: salon.city,
        address: salon.address,
        phone: salon.phone,
        logoUrl: salon.logoUrl,
        timezone: tz,
        maxAdvanceDays: salon.maxAdvanceDays || BOOKING_POLICY.MAX_ADVANCE_BOOKING_DAYS,
        allowSpecificStylist: salon.allowSpecificStylist !== false,
        todayHoursText: this.resolveTodayHoursText(salon, tz),
        directionsUrl: resolveSalonDirectionsUrl(salon),
        whatsappDisplayPhoneNumber:
          salon.whatsappAccount?.displayPhoneNumber || process.env.WHATSAPP_DISPLAY_PHONE || null,
        availableGenders,
        requireGenderSelection: availableGenders.length > 1,
        categories: Array.from(categoriesMap.values()),
        services: formattedServices,
        stylists: formattedStylists,
      },
    };
  }

  /**
   * Returns qualified stylists and real-time continuous availability for 1..5 selected services.
   */
  async getAvailabilityForSession(
    token: string,
    serviceIdsRaw: string,
    date: string,
    stylistId?: string,
    expectedSlug?: string,
  ) {
    const tokenPayload = await this.sessionEngine.resolveSession(token, expectedSlug);
    const existingReceipt =
      tokenPayload.receipt || (await this.sessionEngine.getReceipt(tokenPayload.nonce));
    if (tokenPayload.status === 'CONSUMED' || existingReceipt) {
      throw new ConflictException('This booking link has already been used for a confirmed appointment.');
    }

    const serviceIds = Array.from(
      new Set(
        (serviceIdsRaw || '')
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean),
      ),
    );
    if (serviceIds.length === 0 || serviceIds.length > 5) {
      throw new BadRequestException('Please select between 1 and 5 services.');
    }

    const salon = await this.prisma.salon.findUnique({
      where: { id: tokenPayload.salonId },
      select: { id: true, status: true, timezone: true },
    });
    if (!salon || salon.status !== SalonStatus.ACTIVE) {
      throw new NotFoundException('Salon is inactive or no longer available.');
    }

    const [qualifiedStylists, availability] = await Promise.all([
      this.availabilityService.getQualifiedStylists(tokenPayload.salonId, serviceIds, {
        targetDate: date,
      }),
      this.availabilityService.getAvailableSlots(
        tokenPayload.salonId,
        serviceIds,
        date,
        stylistId || undefined,
        undefined,
        30,
      ),
    ]);

    return {
      ...availability,
      qualifiedStylists: qualifiedStylists.map((st: any) => ({
        id: st.id,
        name: st.name,
        profileImageUrl: st.profileImageUrl || null,
        customerStatusText: st.customerStatusText || 'Qualified Specialist',
      })),
    };
  }

  /**
   * Confirms the appointment using server-resolved WhatsApp identity, updates preferences,
   * dispatches confirmation right back into WhatsApp chat, and stores a 24h receipt.
   */
  async confirmBooking(dto: ConfirmWebFlowBookingDto): Promise<WhatsAppWebFlowReceipt> {
    const tokenPayload = await this.sessionEngine.resolveSession(dto.token, dto.salonSlug);

    const existingReceipt =
      tokenPayload.receipt || (await this.sessionEngine.getReceipt(tokenPayload.nonce));
    if (tokenPayload.status === 'CONSUMED' && existingReceipt) {
      return existingReceipt;
    }

    await this.sessionEngine.assertLockOrThrow(tokenPayload.nonce);

    try {
      const latestSession = await this.sessionEngine.resolveSession(dto.token, dto.salonSlug);
      const doubleCheckReceipt =
        latestSession.receipt || (await this.sessionEngine.getReceipt(latestSession.nonce));
      if (latestSession.status === 'CONSUMED' && doubleCheckReceipt) {
        return doubleCheckReceipt;
      }

      const serviceIds = Array.from(new Set((dto.serviceIds || []).map((id) => id.trim()).filter(Boolean)));
      if (serviceIds.length === 0 || serviceIds.length > 5) {
        throw new BadRequestException('Please select between 1 and 5 services.');
      }

      const { salon, user, salonUser, activeAppointment } = await this.loadCustomerAndSalonContext(tokenPayload);

      if (salonUser?.isBookingBlocked || (salonUser?.yearlyNoShowCount ?? 0) >= 3) {
        throw new ForbiddenException(
          `Your booking access is restricted at ${salon.name}. Please contact the salon desk directly.`,
        );
      }

      if (activeAppointment) {
        throw new ConflictException(
          `You already have an active reservation at ${activeAppointment.salon?.name || salon.name}. Please manage it in WhatsApp first.`,
        );
      }

      const tz = salon.timezone || TimeUtility.DEFAULT_TIMEZONE;
      const availableGenders = this.computeAvailableGenders(salon.services || []);

      // Validate booking audience (Men / Women / Kids). UNISEX is a catalog attribute, never a section.
      if (dto.gender === ServiceGender.UNISEX) {
        throw new BadRequestException('Please select who the booking is for: Men, Women, or Kids.');
      }

      let effectiveGender: ServiceGender | null = dto.gender || null;
      if (availableGenders.length === 1) {
        if (effectiveGender && effectiveGender !== availableGenders[0]) {
          throw new BadRequestException(`This salon currently accepts ${availableGenders[0].toLowerCase()} bookings only.`);
        }
        effectiveGender = availableGenders[0];
      } else if (availableGenders.length > 1) {
        if (!effectiveGender || !availableGenders.includes(effectiveGender)) {
          throw new BadRequestException('Please choose who this booking is for (Men, Women, or Kids).');
        }
      }

      // Validate every selected service belongs to salon, is active, and matches audience rules
      const activeServicesById = new Map<string, any>(
        (salon.services || []).map((svc: any) => [svc.id, svc]),
      );
      const selectedServices: any[] = [];
      for (const sid of serviceIds) {
        const svc = activeServicesById.get(sid);
        if (!svc) {
          throw new BadRequestException('One or more selected services are no longer available.');
        }
        if (
          effectiveGender &&
          !this.isServiceAllowedForAudience(
            (svc.targetGender || ServiceGender.UNISEX) as ServiceGender,
            effectiveGender,
          )
        ) {
          throw new BadRequestException(
            `Service "${svc.name}" is not eligible for the selected section.`,
          );
        }
        selectedServices.push(svc);
      }

      // Validate joint specialist qualification across all selected services
      const activeStylists = salon.stylists || [];
      const qualifiedForAll = activeStylists.filter((st: any) => {
        const owned = new Set((st.services || []).map((ss: any) => ss.serviceId));
        return serviceIds.every((id) => owned.has(id));
      });
      if (qualifiedForAll.length === 0) {
        throw new BadRequestException(
          'No single specialist can perform all selected services in one visit. Please adjust your selection.',
        );
      }
      if (dto.stylistId) {
        const chosenStylistOk = qualifiedForAll.some((st: any) => st.id === dto.stylistId);
        if (!chosenStylistOk) {
          throw new BadRequestException(
            'The chosen specialist is unavailable or not qualified for all selected services.',
          );
        }
      }

      // Validate date lies within [today, today + maxAdvanceDays] in salon timezone
      const maxAdvanceDays = salon.maxAdvanceDays || BOOKING_POLICY.MAX_ADVANCE_BOOKING_DAYS;
      const todayStart = TimeUtility.now(tz).startOf('day');
      const reqDay = DateTime.fromISO(dto.date, { zone: tz }).startOf('day');
      if (!reqDay.isValid) {
        throw new BadRequestException('Invalid appointment date.');
      }
      const diffDays = Math.round(reqDay.diff(todayStart, 'days').days);
      if (diffDays < 0 || diffDays >= maxAdvanceDays) {
        throw new BadRequestException(
          `Appointments can only be booked up to ${maxAdvanceDays} days in advance.`,
        );
      }

      const enteredName = (dto.customerName || '').trim();
      if (dto.customerName !== undefined && enteredName.length > 0 && enteredName.length < 2) {
        throw new BadRequestException('Name must be at least 2 characters.');
      }
      const effectiveName =
        enteredName.length >= 2
          ? enteredName
          : ActionUtils.hasRealName(user)
            ? user.name
            : 'Valued Client';

      const slotDateTime = TimeUtility.toJSDate(dto.date, dto.startTime, tz);
      const minutesUntilSlot = (slotDateTime.getTime() - Date.now()) / (1000 * 60);
      if (minutesUntilSlot <= 0) {
        throw new ConflictException('That time slot has already passed. Please select an upcoming slot.');
      }

      const isUrgentWithin15Min = minutesUntilSlot <= QUICK_BOOKING_POLICY.IMMEDIATE_WINDOW_MINUTES;
      let createdAppt: any;

      if (isUrgentWithin15Min) {
        const existingPending = await this.prisma.appointment.findFirst({
          where: {
            salonId: salon.id,
            salonUser: {
              user: {
                phone: {
                  in: [
                    tokenPayload.customerPhone,
                    `+${tokenPayload.customerPhone.replace(/^\+/, '')}`,
                    tokenPayload.customerPhone.replace(/^\+/, ''),
                  ],
                },
              },
            },
            status: AppointmentStatus.PENDING_ACCEPTANCE,
          },
        });
        if (existingPending) {
          throw new ConflictException('You already have a pending express request awaiting salon confirmation.');
        }

        createdAppt = await this.appointmentsService.createAppointment(
          salon.id,
          {
            customerPhone: tokenPayload.customerPhone,
            customerName: effectiveName,
            serviceIds,
            stylistId: dto.stylistId || undefined,
            date: dto.date,
            startTime: dto.startTime,
            source: BookingSource.QUICK_BOOK,
          },
          undefined,
          {
            initialStatus: AppointmentStatus.PENDING_ACCEPTANCE,
            candidateStepMinutes: 30,
          },
        );
      } else {
        createdAppt = await this.appointmentsService.createAppointment(
          salon.id,
          {
            customerPhone: tokenPayload.customerPhone,
            customerName: effectiveName,
            serviceIds,
            stylistId: dto.stylistId || undefined,
            date: dto.date,
            startTime: dto.startTime,
            source: BookingSource.WHATSAPP,
          },
          undefined,
          { candidateStepMinutes: 30 },
        );
      }

      // Persist gender preference for future convenience if explicit customer section selected
      if (salonUser && effectiveGender && effectiveGender !== ServiceGender.UNISEX) {
        await this.prisma.salonUser
          .update({
            where: { id: salonUser.id },
            data: { gender: effectiveGender },
          })
          .catch(() => {});
      }

      // Update user display name if user entered a real name and record had a placeholder
      if (user && enteredName.length >= 2 && !ActionUtils.hasRealName(user)) {
        await this.prisma.user
          .update({
            where: { id: user.id },
            data: { name: enteredName },
          })
          .catch(() => {});
      }

      // Reset any in-flight conversation draft state cleanly
      if (tokenPayload.conversationId) {
        await this.waSession
          .updateConversationState(
            tokenPayload.conversationId,
            isUrgentWithin15Min ? ConversationState.COMPLETED : ConversationState.START,
            createdAppt.id,
            ActionUtils.getClearDraftData(),
          )
          .catch(() => {});
      }

      // Dispatch the exact WhatsApp Confirmation (or Urgent Pending) message back into customer chat
      const waPayload = isUrgentWithin15Min
        ? this.templates.buildQuickBookPendingReply(createdAppt, true)
        : this.templates.buildBookingSuccessReply(createdAppt, tz, salon);

      await this.dispatchWhatsAppMessage(
        tokenPayload.customerPhone,
        waPayload,
        tokenPayload.phoneNumberId || salon?.whatsappAccount?.phoneNumberId,
        salon.id,
      ).catch((err) => {
        this.logger.warn(
          `[WhatsAppWebFlow] Failed sending post-booking WhatsApp confirmation to ${tokenPayload.customerPhone}: ${err?.message}`,
        );
      });

      const waDisplayPhone =
        salon.whatsappAccount?.displayPhoneNumber || process.env.WHATSAPP_DISPLAY_PHONE || null;
      const waDigits = waDisplayPhone ? waDisplayPhone.replace(/[^\d]/g, '') : '';
      const whatsappBookingUrl = waDigits ? `https://wa.me/${waDigits}` : null;

      const selectedServiceRows = (createdAppt.services && createdAppt.services.length > 0)
        ? createdAppt.services.map((s: any) => s.serviceNameSnapshot || s.service?.name).filter(Boolean)
        : [createdAppt.serviceNameSnapshot || createdAppt.service?.name].filter(Boolean);

      const receiptItems = (createdAppt.services && createdAppt.services.length > 0)
        ? createdAppt.services.map((s: any, idx: number) => ({
            name: s.serviceNameSnapshot || s.service?.name || selectedServices[idx]?.name || 'Service',
            price: Number(s.priceSnapshot ?? selectedServices[idx]?.price ?? 0),
            durationMinutes: Number(s.durationSnapshot ?? selectedServices[idx]?.durationMinutes ?? 30),
          }))
        : selectedServices.map((s: any) => ({
            name: s.name,
            price: Number(s.price) || 0,
            durationMinutes: Number(s.durationMinutes) || 30,
          }));

      const startVal = createdAppt.startTime || createdAppt.startAt;
      const receipt: WhatsAppWebFlowReceipt = {
        appointmentId: createdAppt.id,
        appointmentNumber: createdAppt.appointmentNumber,
        status: createdAppt.status,
        isPendingAcceptance: isUrgentWithin15Min,
        salonName: salon.name,
        salonPhone: salon.phone || null,
        salonAddress: salon.address || salon.city || null,
        directionsUrl: resolveSalonDirectionsUrl(salon),
        whatsappBookingUrl,
        serviceNames: selectedServiceRows,
        items: receiptItems,
        totalDurationMinutes: Number(createdAppt.durationMinutes) || 30,
        totalPrice: Number(createdAppt.price) || 0,
        stylistName: createdAppt.stylist?.name || 'Any Available Specialist',
        date: dto.date,
        startTime: dto.startTime,
        displayDate: startVal ? TimeUtility.formatDateFriendly(startVal, tz, 'dd LLL, EEE') : dto.date,
        displayTime: startVal ? TimeUtility.formatTime12h(startVal, tz) : ActionUtils.formatTime12h(dto.startTime),
        customerName: effectiveName,
        confirmedAt: new Date().toISOString(),
      };

      await this.sessionEngine.consumeSession(latestSession, createdAppt.id, receipt);
      return receipt;
    } finally {
      await this.sessionEngine.releaseSubmitLock(tokenPayload.nonce);
    }
  }

  /**
   * Computes which customer audiences (Men / Women / Kids) have eligible services in the salon.
   * UNISEX services satisfy Men and Women automatically; Kids appears when KIDS services exist.
   */
  private computeAvailableGenders(services: Array<{ targetGender?: ServiceGender }>): ServiceGender[] {
    const genders = new Set((services || []).map((s) => s.targetGender || ServiceGender.UNISEX));
    const available: ServiceGender[] = [];
    if (genders.has(ServiceGender.MALE) || genders.has(ServiceGender.UNISEX)) {
      available.push(ServiceGender.MALE);
    }
    if (genders.has(ServiceGender.FEMALE) || genders.has(ServiceGender.UNISEX)) {
      available.push(ServiceGender.FEMALE);
    }
    if (genders.has(ServiceGender.KIDS)) {
      available.push(ServiceGender.KIDS);
    }
    return available;
  }

  private isServiceAllowedForAudience(serviceGender: ServiceGender, audience: ServiceGender): boolean {
    if (audience === ServiceGender.MALE) {
      return serviceGender === ServiceGender.MALE || serviceGender === ServiceGender.UNISEX;
    }
    if (audience === ServiceGender.FEMALE) {
      return serviceGender === ServiceGender.FEMALE || serviceGender === ServiceGender.UNISEX;
    }
    if (audience === ServiceGender.KIDS) {
      return serviceGender === ServiceGender.KIDS;
    }
    return false;
  }

  private resolveTodayHoursText(salon: any, tz: string): string | null {
    try {
      const todayKey = DateTime.now().setZone(tz).weekdayLong?.toUpperCase();
      const hoursList = Array.isArray(salon?.workingHours) ? salon.workingHours : [];
      const todayRow = todayKey
        ? hoursList.find((w: any) => String(w.dayOfWeek || '').toUpperCase() === todayKey)
        : null;

      if (todayRow?.isClosed) {
        return 'Closed today';
      }

      const endStr = todayRow?.endTime || salon?.defaultEndTime;
      if (endStr && /^\d{2}:\d{2}$/.test(endStr)) {
        return `Open until ${ActionUtils.formatTime12h(endStr)}`;
      }
      return null;
    } catch {
      return null;
    }
  }

  private async loadCustomerAndSalonContext(
    tokenPayload: Pick<WebFlowSessionRecord, 'salonId' | 'customerPhone'>,
  ) {
    const salon = await this.prisma.salon.findUnique({
      where: { id: tokenPayload.salonId },
      include: {
        whatsappAccount: true,
        workingHours: true,
        serviceCategories: {
          orderBy: { name: 'asc' },
        },
        services: {
          where: {
            status: 'ACTIVE',
            stylists: { some: { stylist: { status: 'ACTIVE' } } },
          },
          include: { serviceCategory: true },
          orderBy: [{ category: 'asc' }, { name: 'asc' }],
        },
        stylists: {
          where: { status: 'ACTIVE' },
          include: { services: { select: { serviceId: true } } },
          orderBy: { name: 'asc' },
        },
      },
    });

    if (!salon || salon.status !== SalonStatus.ACTIVE) {
      throw new NotFoundException('This salon is currently inactive or unavailable.');
    }

    const cleanPhone = tokenPayload.customerPhone.replace(/^\+/, '');
    const phoneVariants = Array.from(new Set([tokenPayload.customerPhone, cleanPhone, `+${cleanPhone}`]));

    const user = await this.prisma.user.findFirst({
      where: { phone: { in: phoneVariants } },
    });

    const salonUser = user
      ? await this.prisma.salonUser.findUnique({
          where: { salonId_userId: { salonId: salon.id, userId: user.id } },
        })
      : null;

    const activeAppointment = user
      ? await ActionUtils.findActiveBookingLock(this.prisma, user.id)
      : null;

    return { salon, user, salonUser, activeAppointment };
  }
}
