import { Injectable, Logger, Inject, forwardRef, Optional } from '@nestjs/common';
import { PrismaService } from '../../../../database/prisma.service';
import { AppointmentsService } from '../../../salon-admin/appointments/appointments.service';
import { CancellationService } from '../../../salon-admin/appointments/cancellation/cancellation.service';
import { RescheduleService } from '../../../salon-admin/appointments/reschedule/reschedule.service';
import { AvailabilityService } from '../../../salon-admin/availability/availability.service';
import { WhatsAppSenderService, WhatsAppButtonId } from '../services/whatsapp-sender.service';
import { WhatsAppTemplateService } from '../services/whatsapp-template.service';
import { WhatsAppSessionService } from '../services/whatsapp-session.service';
import { WhatsAppService } from '../whatsapp.service';
import { ConversationState, AppointmentStatus, CancelledBy } from '@prisma/client';
import { DateTime } from 'luxon';
import { TimeUtility } from '../../../../common/utils/time.utility';
import { BOOKING_POLICY } from '../../../../common/constants/booking-policy.constants';
import { ActionContext, ActionResult } from './shared/action-context';
import { ActionUtils } from './shared/action-utils';
import { SlotWindowType } from '../services/time-slot-window.engine';

@Injectable()
export class AppointmentAction {
  private readonly logger = new Logger(AppointmentAction.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sender: WhatsAppSenderService,
    private readonly templates: WhatsAppTemplateService,
    private readonly session: WhatsAppSessionService,
    private readonly availabilityService: AvailabilityService,
    @Inject(forwardRef(() => AppointmentsService))
    private readonly appointmentsService: AppointmentsService,
    @Inject(forwardRef(() => CancellationService))
    private readonly cancellationService: CancellationService,
    @Inject(forwardRef(() => RescheduleService))
    private readonly rescheduleService: RescheduleService,
    @Inject(forwardRef(() => WhatsAppService))
    @Optional() private readonly whatsAppService?: WhatsAppService,
  ) { }

  private async sendMessage(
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
   * Handles Cancellation Flow (Cancel prompt, confirm yes, keep no)
   */
  async handleCancellation(ctx: ActionContext): Promise<ActionResult> {
    const { input, normalizedInput, cleanNumber, phoneNumberId, salonId, conversation, activeAppointment, pendingAppointment, explicitAppointmentId } = ctx;
    this.logger.log(`[AppointmentAction] handleCancellation input="${input}" user=${cleanNumber}`);

    // If customer has a pending quick booking request or clicked CANCEL_PENDING_QUICK, cancel directly with ZERO penalty
    const isPendingCancel =
      input === WhatsAppButtonId.CANCEL_PENDING_QUICK ||
      (!activeAppointment && pendingAppointment);

    if (isPendingCancel) {
      let apptToCancel = pendingAppointment;
      if (!apptToCancel) {
        apptToCancel = await this.prisma.appointment.findFirst({
          where: {
            salonId,
            salonUser: {
              user: {
                phone: { in: [cleanNumber, `+${cleanNumber}`, cleanNumber.replace(/^\+/, '')] },
              },
            },
            status: AppointmentStatus.PENDING_ACCEPTANCE,
          },
          orderBy: { createdAt: 'desc' },
        });
      }

      if (apptToCancel) {
        await this.cancellationService.cancelBooking(salonId, apptToCancel.id, {
          source: 'CUSTOMER_WHATSAPP',
          fault: 'CLIENT',
          noPenalty: true,
          reason: 'CANCELLED_BY_CLIENT_BEFORE_ACCEPTANCE',
          cancelledBy: CancelledBy.USER,
          skipWhatsAppNotify: true,
          skipMoveUp: true,
        });
      }

      await this.session.updateConversationState(
        conversation.id,
        ConversationState.START,
        null,
        ActionUtils.getClearDraftData(),
      );
      const reply = this.templates.buildPendingRequestCancelledReply();
      await this.sendMessage(cleanNumber, reply, phoneNumberId, salonId);
      return { replyMessage: reply.bodyText, state: ConversationState.START };
    }

    if (
      input === WhatsAppButtonId.CANCEL_APPT ||
      input === WhatsAppButtonId.REMIND_CANCEL ||
      input === WhatsAppButtonId.ETA_CANCEL
    ) {
      let strikeWarning = false;
      if (activeAppointment) {
        const penaltyCheck = await this.cancellationService.checkCancellationPenalty(
          salonId,
          activeAppointment.id,
        );
        strikeWarning = penaltyCheck.willIncurPenalty;
      }

      await this.session.updateConversationState(conversation.id, ConversationState.CONFIRM_CANCEL);
      const prompt = this.templates.buildCancelConfirmationPrompt(strikeWarning);
      await this.sendMessage(cleanNumber, prompt, phoneNumberId, salonId);
      return { replyMessage: prompt.bodyText, state: ConversationState.CONFIRM_CANCEL };
    }

    if (input === WhatsAppButtonId.CANCEL_YES || normalizedInput.includes('yes') || normalizedInput === '1') {
      const apptId = explicitAppointmentId || conversation.activeAppointmentId || activeAppointment?.id;
      if (apptId) {
        await this.cancellationService.cancelBooking(salonId, apptId, {
          source: 'CUSTOMER_WHATSAPP',
          fault: 'CLIENT',
          reason: 'Cancelled by customer via WhatsApp Active Hub',
          skipWhatsAppNotify: true,
        });
      }
      await this.session.updateConversationState(
        conversation.id,
        ConversationState.START,
        null,
        ActionUtils.getClearDraftData(),
      );
      const reply = this.templates.buildCancelSuccessReply();
      await this.sendMessage(cleanNumber, reply, phoneNumberId, salonId);
      return { replyMessage: reply.bodyText, state: ConversationState.START };
    }

    if (
      input === WhatsAppButtonId.CANCEL_NO ||
      normalizedInput.includes('no') ||
      normalizedInput.includes('keep') ||
      normalizedInput === '2'
    ) {
      await this.session.updateConversationState(conversation.id, ConversationState.START);
      const reply = this.templates.buildCancelKeepReply();
      await this.sendMessage(cleanNumber, reply, phoneNumberId, salonId);
      return { replyMessage: reply.bodyText, state: ConversationState.START };
    }

    return { replyMessage: '', state: conversation.state };
  }

  /**
   * Handles Reschedule Flow (Reschedule button, date select, slot select)
   */
  async handleReschedule(ctx: ActionContext): Promise<ActionResult> {
    const { input, cleanNumber, phoneNumberId, salonId, salon, conversation, activeAppointment, pendingAppointment, tz } = ctx;
    this.logger.log(`[AppointmentAction] handleReschedule input="${input}" user=${cleanNumber}`);

    // If customer has a pending request awaiting salon approval, block reschedule
    if (!activeAppointment && pendingAppointment) {
      const blockedReply = this.templates.buildPendingModificationBlockedReply();
      await this.sendMessage(cleanNumber, blockedReply, phoneNumberId, salonId);
      return { replyMessage: blockedReply.bodyText, state: conversation.state };
    }

    // Step 1: Reschedule Button Click
    if (input === WhatsAppButtonId.RESCHEDULE || input === WhatsAppButtonId.REMIND_RESCHEDULE) {
      const apptToReschedule = activeAppointment;

      if (!apptToReschedule) {
        const reply = `You don't have an active appointment to reschedule.`;
        await this.sendMessage(
          cleanNumber,
          {
            bodyText: reply,
            interactiveType: 'button',
            buttons: [
              { id: WhatsAppButtonId.BOOK, title: '📅 Book Slot' },
              { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
            ],
          },
          phoneNumberId,
          salonId,
        );
        return { replyMessage: reply, state: ConversationState.START };
      }

      // Check eligibility & cutoff via RescheduleService
      const eligibility = await this.rescheduleService.validateRescheduleEligibility(
        salonId,
        apptToReschedule.id,
      );

      if (!eligibility.allowed) {
        const payload = this.templates.buildRescheduleCutoffPassedPrompt(salon.phone || undefined);
        await this.sendMessage(cleanNumber, payload, phoneNumberId, salonId);
        return { replyMessage: payload.bodyText, state: conversation.state };
      }

      const horizon = salon.maxAdvanceDays || BOOKING_POLICY.MAX_ADVANCE_BOOKING_DAYS;
      const openDates = await this.availabilityService.findAvailableDates(
        salonId,
        apptToReschedule.serviceId,
        apptToReschedule.stylistId,
        horizon,
        apptToReschedule.id,
        BOOKING_POLICY.MIN_RESCHEDULE_LEAD_MINUTES,
      );

      if (openDates.length === 0) {
        const reply = `⚠️ No available slots found in the next ${horizon} days to reschedule. Please contact the salon directly at *${salon.phone || 'our desk'}*.`;
        await this.sendMessage(
          cleanNumber,
          {
            bodyText: reply,
            interactiveType: 'button',
            buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
          },
          phoneNumberId,
          salonId,
        );
        return { replyMessage: reply, state: conversation.state };
      }

      await this.session.updateConversationState(
        conversation.id,
        ConversationState.SELECT_RESCHEDULE_DATE,
        apptToReschedule.id,
      );
      const prompt = this.templates.buildDateSelectionMenu(openDates, true);
      await this.sendMessage(cleanNumber, prompt, phoneNumberId, salonId);
      return { replyMessage: prompt.bodyText, state: ConversationState.SELECT_RESCHEDULE_DATE };
    }

    // Step 2: Reschedule Date Selected
    if (input.startsWith('rdate_')) {
      let dateStr = input.replace('rdate_', '');
      if (dateStr === 'today' || dateStr === '1') {
        dateStr = TimeUtility.getTodayDate(tz);
      } else if (dateStr === 'tmrw' || dateStr === 'tomorrow' || dateStr === '2') {
        dateStr = DateTime.now().setZone(tz).plus({ days: 1 }).toISODate()!;
      }

      const appt = activeAppointment;
      if (!appt) {
        const reply = `⚠️ No active appointment found to reschedule.`;
        await this.sendMessage(
          cleanNumber,
          {
            bodyText: reply,
            interactiveType: 'button',
            buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
          },
          phoneNumberId,
          salonId,
        );
        return { replyMessage: reply, state: ConversationState.START };
      }

      const availability = await this.availabilityService.getAvailableSlots(
        salonId,
        appt.serviceId,
        dateStr,
        appt.stylistId || undefined,
        appt.id,
        undefined,
        BOOKING_POLICY.MIN_RESCHEDULE_LEAD_MINUTES,
      );

      const availableSlots = availability.availableSlots || [];

      if (availableSlots.length === 0) {
        const nowDt = TimeUtility.now(tz);
        const isToday = dateStr === nowDt.toISODate();
        const reply = isToday
          ? `⚠️ No slots available today with at least ${BOOKING_POLICY.MIN_RESCHEDULE_LEAD_HOURS} hours advance notice. Please select another date:`
          : `⚠️ No slots available on *${dateStr}*. Please select another date:`;
        const altDates = await this.availabilityService.findAvailableDates(
          salonId,
          appt.serviceId,
          appt.stylistId,
          2,
          appt.id,
          BOOKING_POLICY.MIN_RESCHEDULE_LEAD_MINUTES,
        );
        const dateMenu = this.templates.buildDateSelectionMenu(altDates, true);
        dateMenu.bodyText = reply;
        await this.sendMessage(cleanNumber, dateMenu, phoneNumberId, salonId);
        return { replyMessage: dateMenu.bodyText, state: ConversationState.SELECT_RESCHEDULE_DATE };
      }

      await this.session.updateConversationState(
        conversation.id,
        ConversationState.SELECT_RESCHEDULE_TIME,
        appt.id,
        { selectedDate: TimeUtility.toDbDate(dateStr) },
      );

      const slotRows = availableSlots.map((s) => ({
        timeStr: s.startTime,
        displayTime: ActionUtils.formatTime12h(s.startTime),
      }));

      const nowDt = TimeUtility.now(tz);
      const isToday = dateStr === nowDt.toISODate();
      const nowMinutes = nowDt.hour * 60 + nowDt.minute;

      const slotMenu = this.templates.buildTimeSlotMenu(slotRows, true, SlotWindowType.EARLIEST, {
        isToday,
        nowMinutes,
      });
      await this.sendMessage(cleanNumber, slotMenu, phoneNumberId, salonId);
      return { replyMessage: slotMenu.bodyText, state: ConversationState.SELECT_RESCHEDULE_TIME };
    }

    // Step 2.5: Reschedule Slot Window Navigation (Afternoon / Evening / Earliest)
    if (input.startsWith('rwindow_')) {
      const targetWindow = input.replace('rwindow_', '') as SlotWindowType;
      const appt = activeAppointment;

      if (!appt || !conversation.selectedDate) {
        const reply = `⚠️ Reschedule session expired or invalid. Please start again.`;
        await this.sendMessage(
          cleanNumber,
          {
            bodyText: reply,
            interactiveType: 'button',
            buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
          },
          phoneNumberId,
          salonId,
        );
        return { replyMessage: reply, state: ConversationState.START };
      }

      const dateStr = TimeUtility.toDateString(conversation.selectedDate);
      const serviceId = appt.serviceId || appt.service?.id;
      const staffId = appt.stylistId || undefined;

      const availability = await this.availabilityService.getAvailableSlots(
        salonId,
        serviceId,
        dateStr,
        staffId,
        appt.id,
        undefined,
        BOOKING_POLICY.MIN_RESCHEDULE_LEAD_MINUTES,
      );

      const slotRows = (availability.availableSlots || []).map((s) => ({
        timeStr: s.startTime,
        displayTime: ActionUtils.formatTime12h(s.startTime),
      }));

      const nowDt = TimeUtility.now(tz);
      const isToday = dateStr === nowDt.toISODate();
      const nowMinutes = nowDt.hour * 60 + nowDt.minute;

      const slotMenu = this.templates.buildTimeSlotMenu(slotRows, true, targetWindow, {
        isToday,
        nowMinutes,
      });
      await this.sendMessage(cleanNumber, slotMenu, phoneNumberId, salonId);
      return { replyMessage: slotMenu.bodyText, state: ConversationState.SELECT_RESCHEDULE_TIME };
    }

    // Step 3: Reschedule Time Slot Selected
    if (input.startsWith('rslot_')) {
      const newStartTime = input.replace('rslot_', '');
      const appt = activeAppointment;

      if (!appt || !conversation.selectedDate) {
        const reply = `⚠️ Reschedule session expired or invalid. Please start again.`;
        await this.sendMessage(
          cleanNumber,
          {
            bodyText: reply,
            interactiveType: 'button',
            buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
          },
          phoneNumberId,
          salonId,
        );
        return { replyMessage: reply, state: ConversationState.START };
      }

      const dateStr = TimeUtility.toDateString(conversation.selectedDate);

      try {
        await this.rescheduleService.rescheduleAppointment(
          salonId,
          appt.id,
          {
            newDate: dateStr,
            newStartTime,
            stylistId: appt.stylistId || undefined,
          },
          undefined,
          this.appointmentsService,
        );

        await this.session.updateConversationState(conversation.id, ConversationState.START, appt.id);
        const successReply = this.templates.buildRescheduleSuccessReply(
          dateStr,
          ActionUtils.formatTime12h(newStartTime),
        );
        await this.sendMessage(cleanNumber, successReply, phoneNumberId, salonId);
        return { replyMessage: successReply.bodyText, state: ConversationState.START };
      } catch (err: any) {
        this.logger.warn(`[AppointmentAction] Reschedule failed for appt=${appt.id}: ${err?.message}`);

        // Pillar 5: Reschedule Slot Conflict Resiliency
        // Fetch remaining slots for the chosen reschedule date
        const availability = await this.availabilityService.getAvailableSlots(
          salonId,
          appt.serviceId,
          dateStr,
          appt.stylistId || undefined,
          appt.id,
          undefined,
          BOOKING_POLICY.MIN_RESCHEDULE_LEAD_MINUTES,
        );

        if (availability.availableSlots && availability.availableSlots.length > 0) {
          const slotRows = availability.availableSlots.map((s) => ({
            timeStr: s.startTime,
            displayTime: ActionUtils.formatTime12h(s.startTime),
          }));
          const nowDt = TimeUtility.now(tz);
          const isToday = dateStr === nowDt.toISODate();
          const nowMinutes = nowDt.hour * 60 + nowDt.minute;

          const slotMenu = this.templates.buildTimeSlotMenu(slotRows, true, SlotWindowType.EARLIEST, {
            isToday,
            nowMinutes,
          });
          slotMenu.bodyText = `⚠️ *Slot Unavailable*\n\nThe slot at *${ActionUtils.formatTime12h(newStartTime)}* was just booked or is no longer available. Please select another time for your reschedule on *${dateStr}*:`;
          await this.sendMessage(cleanNumber, slotMenu, phoneNumberId, salonId);
          return { replyMessage: slotMenu.bodyText, state: ConversationState.SELECT_RESCHEDULE_TIME };
        } else {
          const altDates = await this.availabilityService.findAvailableDates(
            salonId,
            appt.serviceId,
            appt.stylistId,
            2,
            appt.id,
            BOOKING_POLICY.MIN_RESCHEDULE_LEAD_MINUTES,
          );
          const dateMenu = this.templates.buildDateSelectionMenu(altDates, true);
          dateMenu.bodyText = `⚠️ No more slots available on *${dateStr}* (at least ${BOOKING_POLICY.MIN_RESCHEDULE_LEAD_HOURS} hours ahead). Please select another date for your reschedule:`;
          await this.sendMessage(cleanNumber, dateMenu, phoneNumberId, salonId);
          return { replyMessage: dateMenu.bodyText, state: ConversationState.SELECT_RESCHEDULE_DATE };
        }
      }
    }

    return { replyMessage: '', state: conversation.state };
  }

  /**
   * Handles Salon Owner Proposed Reschedule (Accept / Decline)
   */
  async handleOwnerProposal(ctx: ActionContext): Promise<ActionResult> {
    const { input, cleanNumber, phoneNumberId, salonId, salon, tz } = ctx;
    this.logger.log(`[AppointmentAction] handleOwnerProposal input="${input}" user=${cleanNumber}`);

    if (input.startsWith(WhatsAppButtonId.PROPOSE_ACCEPT_PREFIX)) {
      const apptId = input.replace(WhatsAppButtonId.PROPOSE_ACCEPT_PREFIX, '');
      const appt = await this.prisma.appointment.findUnique({
        where: { id: apptId },
        include: { service: true, stylist: true },
      });

      if (
        !appt ||
        appt.salonId !== salonId ||
        appt.status !== AppointmentStatus.PENDING_RESCHEDULE ||
        !appt.proposedStartAt ||
        !appt.proposedEndAt ||
        (appt.expiresAt && new Date() > appt.expiresAt)
      ) {
        const staleReply = this.templates.buildRescheduleStaleExpiredReply();
        await this.sendMessage(cleanNumber, staleReply, phoneNumberId, salonId);
        return { replyMessage: staleReply.bodyText, state: ConversationState.START };
      }

      const newStart = appt.proposedStartAt;
      const newEnd = appt.proposedEndAt;
      const newStylistId = (appt as any).proposedStylistId || appt.stylistId;

      await this.appointmentsService.getModifierService().modifyStatus(salonId, apptId, {
        startAt: newStart,
        endAt: newEnd,
        appointmentDate: TimeUtility.toDbDate(newStart),
        stylistId: newStylistId,
        status: AppointmentStatus.CONFIRMED,
        proposedStartAt: null,
        proposedEndAt: null,
        proposedStylistId: null,
        proposedByAdminId: null,
        expiresAt: null,
        notes: `${appt.notes || ''} [Rescheduled by salon admin and accepted by customer.]`.trim(),
        skipTransitionValidation: true,
      });

      let finalStylistName = appt.stylist?.name || 'Stylist';
      if ((appt as any).proposedStylistId && (appt as any).proposedStylistId !== appt.stylistId) {
        const peer = await this.prisma.stylist.findUnique({
          where: { id: (appt as any).proposedStylistId },
          select: { name: true },
        });
        if (peer?.name) finalStylistName = peer.name;
      }

      const newTimeStr = TimeUtility.formatTime12h(newStart, tz);
      const replyPayload = this.templates.buildRescheduleAcceptedReply({
        salonName: salon.name,
        stylistName: finalStylistName,
        newTimeStr,
      });

      await this.sendMessage(cleanNumber, replyPayload, phoneNumberId, salonId);
      this.appointmentsService?.emitSalonEvent(salonId, 'STATUS_UPDATED', appt);
      this.appointmentsService?.emitSalonEvent(salonId, 'APPOINTMENT_UPDATED', appt);
      return { replyMessage: replyPayload.bodyText, state: ConversationState.START };
    }

    if (input.startsWith(WhatsAppButtonId.PROPOSE_DECLINE_PREFIX)) {
      const apptId = input.replace(WhatsAppButtonId.PROPOSE_DECLINE_PREFIX, '');
      const appt = await this.prisma.appointment.findUnique({
        where: { id: apptId },
        include: { service: true, stylist: true, salonUser: { include: { user: true } } },
      });

      if (!appt || appt.salonId !== salonId || appt.status !== AppointmentStatus.PENDING_RESCHEDULE) {
        const staleReply = this.templates.buildRescheduleStaleExpiredReply();
        await this.sendMessage(cleanNumber, staleReply, phoneNumberId, salonId);
        return { replyMessage: staleReply.bodyText, state: ConversationState.START };
      }

      const res = await this.cancellationService.cancelBooking(salonId, apptId, {
        source: 'CUSTOMER_WHATSAPP',
        fault: 'CLIENT',
        noPenalty: true,
        reason: 'DECLINED_SALON_RESCHEDULE',
        cancelledBy: CancelledBy.USER,
        skipWhatsAppNotify: true,
      });

      const replyPayload = this.templates.buildRescheduleDeclinedReply();
      await this.sendMessage(cleanNumber, replyPayload, phoneNumberId, salonId);

      return { replyMessage: replyPayload.bodyText, state: ConversationState.START };
    }

    return { replyMessage: '', state: ConversationState.START };
  }
}
