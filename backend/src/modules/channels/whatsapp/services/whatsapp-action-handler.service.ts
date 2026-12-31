import { Injectable, Logger, Inject, forwardRef, Optional } from '@nestjs/common';
import { PrismaService } from '../../../../database/prisma.service';
import { WhatsAppSenderService, WhatsAppButtonId } from './whatsapp-sender.service';
import { WhatsAppTemplateService } from './whatsapp-template.service';
import { WhatsAppSessionService, BookingLifecycleStage } from './whatsapp-session.service';
import { WhatsAppService } from '../whatsapp.service';
import { ConversationState, AppointmentStatus } from '@prisma/client';
import { TimeUtility } from '../../../../common/utils/time.utility';
import { PhoneUtility } from '../../../../common/utils/phone.utility';
import { SalonCodeUtility } from '../../../../common/utils/salon-code.utility';
import { ActionContext, ActionResult } from '../actions/shared/action-context';
import { ActionUtils } from '../actions/shared/action-utils';
import { CatalogCacheService } from '../actions/shared/catalog-cache.service';
import { CheckinAction } from '../actions/checkin.action';
import { AppointmentAction } from '../actions/appointment.action';
import { DraftRecoveryAction } from '../actions/draft-recovery.action';
import { QuickBookingAction } from '../actions/quick-booking.action';
import { BookingAction } from '../actions/booking.action';
import { FeedbackAction } from '../actions/feedback.action';
import { AvailabilityService } from '../../../salon-admin/availability/availability.service';

@Injectable()
export class WhatsAppActionHandlerService {
  private readonly logger = new Logger(WhatsAppActionHandlerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sender: WhatsAppSenderService,
    private readonly templates: WhatsAppTemplateService,
    private readonly session: WhatsAppSessionService,
    private readonly catalogCache: CatalogCacheService,
    private readonly checkinAction: CheckinAction,
    private readonly appointmentAction: AppointmentAction,
    private readonly draftRecoveryAction: DraftRecoveryAction,
    private readonly quickBookingAction: QuickBookingAction,
    private readonly bookingAction: BookingAction,
    @Inject(forwardRef(() => WhatsAppService))
    @Optional() public whatsAppService?: WhatsAppService,
    @Optional() private readonly availabilityService?: AvailabilityService,
    @Optional() private readonly feedbackAction?: FeedbackAction,
  ) {}

  public setWhatsAppService(service: any): void {
    this.whatsAppService = service;
  }

  public invalidateSalonCatalog(salonId: string): void {
    this.catalogCache.invalidateSalonCatalog(salonId);
  }

  public async getCachedSalon(salonId: string): Promise<any> {
    return this.catalogCache.getCachedSalon(salonId);
  }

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
   * Main Smart Action Gateway & Guard Interceptor
   * Executes top-level validations and dispatches to dedicated domain action handlers.
   *
   * Single-writer guarantee (root cause R1): every handler returns the step the customer
   * is now on. If the handler sent its reply but did not save, the gateway saves that
   * returned step, so the saved step always matches the menu on the customer's screen.
   */
  async handleIncomingAction(
    salonId: string,
    customerPhone: string,
    messageText: string,
    interactiveId?: string,
    phoneNumberId?: string,
    senderName?: string,
  ): Promise<{ replyMessage: string; state: ConversationState; metadata?: any }> {
    const trace: { conversationId?: string; loadedState?: ConversationState } = {};
    const scope = { writtenConversationIds: new Set<string>() };

    const result = typeof this.session?.runWithWriteTracking === 'function'
      ? await this.session.runWithWriteTracking(scope, () =>
          this.routeIncomingAction(salonId, customerPhone, messageText, interactiveId, phoneNumberId, senderName, trace),
        )
      : await this.routeIncomingAction(salonId, customerPhone, messageText, interactiveId, phoneNumberId, senderName, trace);

    await this.persistReturnedState(trace, scope.writtenConversationIds, result?.state);
    return result;
  }

  /**
   * Saves the handler's returned step only when the handler did not save anything itself
   * and the step actually changed. Handlers that saved keep full ownership of their write.
   */
  private async persistReturnedState(
    trace: { conversationId?: string; loadedState?: ConversationState },
    writtenConversationIds: Set<string>,
    returnedState?: ConversationState,
  ): Promise<void> {
    if (!trace.conversationId || !returnedState) return;
    if (writtenConversationIds.has(trace.conversationId)) return;
    if (returnedState === trace.loadedState) return;

    await this.session.updateConversationState(trace.conversationId, returnedState);
  }

  private async routeIncomingAction(
    salonId: string,
    customerPhone: string,
    messageText: string,
    interactiveId: string | undefined,
    phoneNumberId: string | undefined,
    senderName: string | undefined,
    trace: { conversationId?: string; loadedState?: ConversationState },
  ): Promise<{ replyMessage: string; state: ConversationState; metadata?: any }> {
    const cleanNumber = this.sender.cleanPhone(customerPhone);
    const unwrapped = ActionUtils.unwrapScopedButtonId(interactiveId);
    const input = (unwrapped.rawInput || messageText || '').trim();
    const normalizedInput = input.toLowerCase();
    const explicitAppointmentId = unwrapped.appointmentId;

    const centralConfig = this.whatsAppService?.getCentralWhatsAppConfig
      ? this.whatsAppService.getCentralWhatsAppConfig()
      : this.sender.getCentralConfig();
    const centralPhoneId = (centralConfig?.phoneNumberId || '').trim();
    const isDedicatedChannel = Boolean(
      phoneNumberId &&
        phoneNumberId !== 'simulator' &&
        centralPhoneId &&
        phoneNumberId.trim() !== centralPhoneId,
    );

    const hasInteractiveId = Boolean(interactiveId);
    const earlyExplicitCmd = !hasInteractiveId
      ? SalonCodeUtility.parseExplicitCommand(input)
      : { matched: false, code: '' };

    // 1. Fetch Salon Details & Active Services/Staff from Catalog Cache
    const salon: any = await this.catalogCache.getCachedSalon(salonId);

    if (!salon) {
      this.catalogCache.invalidateSalonCatalog(salonId);
      const variants = PhoneUtility.queryVariants(cleanNumber);
      if (variants.length > 0 && this.prisma?.user?.updateMany) {
        await this.prisma.user
          .updateMany({
            where: { phone: { in: variants }, lastActiveSalonId: salonId },
            data: { lastActiveSalonId: null },
          })
          .catch(() => {});
      }

      if (!isDedicatedChannel && earlyExplicitCmd.matched && earlyExplicitCmd.code) {
        const switchResult = await this.tryExplicitSalonSwitch({
          requestedCode: earlyExplicitCmd.code,
          rawInput: input,
          currentSalonId: salonId,
          currentSalonName: 'StyleSlot',
          cleanNumber,
          customerPhone,
          phoneNumberId,
          senderName,
          isDedicatedChannel,
        });
        if (switchResult) return switchResult;
      }

      const fallbackReply = !isDedicatedChannel
        ? `👋 *Welcome to StyleSlot!*\n\nYour previous salon session is no longer active. Please reply with your *Salon Code* (e.g. *GLAMO01*) to start booking.`
        : `⚠️ *Service Temporarily Unavailable*\n\nThis WhatsApp number is currently unlinked or unavailable. Please contact the salon front desk directly for assistance.`;
      await this.sendMessage(cleanNumber, { textBody: fallbackReply }, phoneNumberId, salonId);
      return { replyMessage: fallbackReply, state: ConversationState.START };
    }

    if (salon && !salon.staff) salon.staff = salon.stylists;
    const activeServicesCount = Array.isArray(salon?.services) ? salon.services.length : 0;
    const activeStaffCount = Array.isArray(salon?.staff) ? salon.staff.length : 0;
    const isOperationallyReady = salon?.status === 'ACTIVE' && activeServicesCount >= 1 && activeStaffCount >= 1;

    // Allow explicit "Hi_<CODE>" / "book_<CODE>" switching out of an unready/paused salon on Central/Simulator
    if (
      !isOperationallyReady &&
      !isDedicatedChannel &&
      earlyExplicitCmd.matched &&
      earlyExplicitCmd.code &&
      earlyExplicitCmd.code !== (salon?.salonCode || '').toUpperCase()
    ) {
      const switchResult = await this.tryExplicitSalonSwitch({
        requestedCode: earlyExplicitCmd.code,
        rawInput: input,
        currentSalonId: salonId,
        currentSalonName: salon.name,
        cleanNumber,
        customerPhone,
        phoneNumberId,
        senderName,
        isDedicatedChannel,
      });
      if (switchResult) return switchResult;
    }

    if (!isOperationallyReady) {
      if (!isDedicatedChannel) {
        const variants = PhoneUtility.queryVariants(cleanNumber);
        if (variants.length > 0 && this.prisma?.user?.updateMany) {
          await this.prisma.user
            .updateMany({
              where: { phone: { in: variants }, lastActiveSalonId: salonId },
              data: { lastActiveSalonId: null },
            })
            .catch(() => {});
        }
      }
      const salonName = salon?.name || 'Our salon';
      const switchHint = !isDedicatedChannel
        ? `\n\n_Or reply with another active *Salon Code* (e.g. *GLAMO01*) to book elsewhere._`
        : '';
      const reply = `⚠️ *${salonName} Notice*\n\nThank you for reaching out! Our salon is currently completing initial setup and is temporarily unavailable for automated WhatsApp bookings.\n\nPlease contact us directly at ${salon?.phone || 'our front desk'} for assistance.${switchHint}`;
      await this.sendMessage(cleanNumber, { textBody: reply }, phoneNumberId, salonId);
      return { replyMessage: reply, state: ConversationState.START };
    }

    const tz = salon.timezone || 'Asia/Kolkata';

    // 2. Resolve Customer User & Session State
    const { user, salonUser, conversation } = await this.session.getOrCreateSession(salonId, cleanNumber, senderName);
    trace.conversationId = conversation.id;
    trace.loadedState = conversation.state as ConversationState;

    // 3. Blocked User Gatekeeper (3 Penalty Strikes) - Front-Door Invariant
    const isCustomerBlocked = salonUser?.isBookingBlocked || (salonUser?.yearlyNoShowCount ?? 0) >= 3;
    if (isCustomerBlocked) {
      // Allow only non-booking actions: Salon info inquiry or existing appointment ETA updates / cancellations
      const isAllowedNonBookingAction =
        input === WhatsAppButtonId.INFO ||
        input === 'btn_info' ||
        normalizedInput === 'info' ||
        input.startsWith('eta_') ||
        input.startsWith('btn_eta_') ||
        input.startsWith('late_') ||
        input === 'btn_running_late' ||
        input === WhatsAppButtonId.ETA_ARRIVED ||
        input === WhatsAppButtonId.ETA_ON_THE_WAY ||
        input === WhatsAppButtonId.ETA_LATE_15 ||
        input === WhatsAppButtonId.CANCEL_APPT ||
        input === WhatsAppButtonId.REMIND_CANCEL ||
        normalizedInput === 'cancel' ||
        normalizedInput === 'cancel appointment';

      if (!isAllowedNonBookingAction) {
        // Reset any existing draft data cleanly so state stays in START
        await this.session.updateConversationState(
          conversation.id,
          ConversationState.START,
          null,
          ActionUtils.getClearDraftData(),
        );

        const blockMessage =
          `⚠️ *ACCOUNT BLOCKED*\n\n` +
          `Your account is currently blocked from booking appointments due to *3 penalty strikes* for missed appointments.\n\n` +
          `📞 *Please contact the salon directly to unblock:*\n` +
          `Salon: *${salon.name}*\n` +
          `Desk: *${salon.phone || 'Front Desk'}*\n\n` +
          `_The salon manager can review and restore your booking access from their salon dashboard._`;

        await this.sendMessage(
          cleanNumber,
          {
            bodyText: blockMessage,
            interactiveType: 'button',
            buttons: [{ id: WhatsAppButtonId.INFO, title: '📍 Salon Info' }],
          },
          phoneNumberId,
          salonId,
        );
        return { replyMessage: blockMessage, state: ConversationState.START };
      }
    }

    // 4. Pre-Flight Action Classification & Target Appointment Resolution
    const isAppointmentAction =
      input.startsWith('remind_') ||
      input.startsWith('eta_') ||
      input.startsWith('btn_eta_') ||
      input.startsWith('appt_') ||
      input.startsWith('late_') ||
      input.startsWith('propose_') ||
      input === 'btn_running_late' ||
      input === WhatsAppButtonId.CANCEL_APPT ||
      input === WhatsAppButtonId.RESCHEDULE ||
      input === WhatsAppButtonId.REMIND_CONFIRM ||
      input === WhatsAppButtonId.REMIND_RESCHEDULE ||
      input === WhatsAppButtonId.REMIND_CANCEL;

    let activeAppointment: any = null;
    let targetAppointment: any = null;
    let pendingAppointment: any = null;

    if (explicitAppointmentId) {
      const explicitAppt = await this.prisma.appointment.findUnique({
        where: { id: explicitAppointmentId },
        include: { service: true, stylist: true, salonUser: true },
      });
      if (
        explicitAppt &&
        explicitAppt.salonId === salonId &&
        explicitAppt.salonUser?.userId === user.id
      ) {
        if (explicitAppt.status === AppointmentStatus.PENDING_ACCEPTANCE) {
          pendingAppointment = explicitAppt;
        } else {
          targetAppointment = explicitAppt;
        }
      }
    }

    if (!targetAppointment && !pendingAppointment && conversation.activeAppointmentId) {
      targetAppointment = await this.prisma.appointment.findUnique({
        where: { id: conversation.activeAppointmentId },
        include: { service: true, stylist: true },
      });
      if (targetAppointment?.status === AppointmentStatus.PENDING_ACCEPTANCE) {
        pendingAppointment = targetAppointment;
        targetAppointment = null;
      }
    }

    if (
      !targetAppointment &&
      (isAppointmentAction ||
        !conversation.state ||
        conversation.state === ConversationState.START ||
        conversation.state === ConversationState.ACTIVE_HUB)
    ) {
      // Single fast indexed query: loads up to 3 most recent appointments directly by userId
      const recentAppts = await this.prisma.appointment.findMany({
        where: {
          salonId,
          salonUser: { userId: user.id },
        },
        include: { service: true, stylist: true },
        orderBy: { createdAt: 'desc' },
        take: 3,
      });

      for (const a of recentAppts) {
        if (!pendingAppointment && a.status === AppointmentStatus.PENDING_ACCEPTANCE) {
          pendingAppointment = a;
        } else if (!targetAppointment) {
          targetAppointment = a;
        }
      }
    }

    if (targetAppointment) {
      if (targetAppointment.status === AppointmentStatus.PENDING_ACCEPTANCE) {
        pendingAppointment = targetAppointment;
      } else {
        const activeStatuses = [
          AppointmentStatus.BOOKED,
          AppointmentStatus.CONFIRMED,
          AppointmentStatus.ON_THE_WAY,
          AppointmentStatus.CHECKED_IN,
          AppointmentStatus.SEATED_IN_CHAIR,
          AppointmentStatus.PENDING_RESCHEDULE,
        ];
        if (activeStatuses.includes(targetAppointment.status)) {
          activeAppointment = targetAppointment;
          if (conversation.activeAppointmentId !== targetAppointment.id) {
            // Link only the appointment pointer; never re-save the step from this stale snapshot.
            await this.session.linkActiveAppointment(conversation.id, targetAppointment.id).catch(() => {});
          }
        }
      }
    }

    // 5. Pre-Flight Appointment Action Guard (Cancelled, Completed, Idempotent)
    if (isAppointmentAction) {
      if (!targetAppointment) {
        const expireReply = this.templates.buildExpiredActionReply(true);
        await this.sendMessage(cleanNumber, expireReply, phoneNumberId, salonId);
        // Informational reply only: the customer's current step is unchanged.
        return { replyMessage: expireReply.bodyText, state: conversation.state };
      }

      if (targetAppointment.status === AppointmentStatus.CANCELLED) {
        const timeStr = targetAppointment.startAt ? TimeUtility.formatTime12h(targetAppointment.startAt, tz) : undefined;
        const dateStr = targetAppointment.startAt ? TimeUtility.formatDateFriendly(targetAppointment.startAt, tz, 'dd LLL, EEEE') : undefined;
        const isAutoCanceled =
          targetAppointment.cancellationReason?.includes('GHOST') ||
          targetAppointment.cancellationReason?.includes('auto') ||
          targetAppointment.cancelReason?.includes('GHOST') ||
          targetAppointment.cancelReason?.includes('auto') ||
          targetAppointment.cancelledBy === 'SYSTEM' ||
          targetAppointment.cancelReasonCategory === 'CLIENT_UNRESPONSIVE';

        await this.session.updateConversationState(conversation.id, ConversationState.START, null, ActionUtils.getClearDraftData());
        const cancelNotice = this.templates.buildAppointmentAlreadyCanceledReply({
          timeStr,
          dateStr,
          isAutoCanceled,
        });
        await this.sendMessage(cleanNumber, cancelNotice, phoneNumberId, salonId);
        return { replyMessage: cancelNotice.bodyText, state: ConversationState.START };
      }

      if (targetAppointment.status === AppointmentStatus.COMPLETED) {
        const dateStr = targetAppointment.startAt ? TimeUtility.formatDateFriendly(targetAppointment.startAt, tz, 'dd LLL, EEEE') : undefined;
        await this.session.updateConversationState(conversation.id, ConversationState.START, null, ActionUtils.getClearDraftData());
        const completedNotice = this.templates.buildAppointmentAlreadyCompletedReply({
          serviceName: targetAppointment.service?.name,
          dateStr,
        });
        await this.sendMessage(cleanNumber, completedNotice, phoneNumberId, salonId);
        return { replyMessage: completedNotice.bodyText, state: ConversationState.START };
      }

      if (targetAppointment.status === AppointmentStatus.CONFIRMED && input === WhatsAppButtonId.REMIND_CONFIRM) {
        const timeStr = targetAppointment.startAt ? TimeUtility.formatTime12h(targetAppointment.startAt, tz) : undefined;
        const alreadyConfirmed = this.templates.buildAppointmentAlreadyConfirmedReply({
          timeStr,
          stylistName: targetAppointment.stylist?.name,
        });
        await this.sendMessage(cleanNumber, alreadyConfirmed, phoneNumberId, salonId);
        return { replyMessage: alreadyConfirmed.bodyText, state: conversation.state };
      }

      activeAppointment = targetAppointment;
    }

    // 6. Global Priority 1: Main Menu, Greetings, Strict Salon Code Switch Validation & Salon Info
    const explicitCmd = earlyExplicitCmd;
    const currentSalonCode = (salon?.salonCode || '').toUpperCase();

    if (explicitCmd.matched) {
      const requestedCode = explicitCmd.code;
      if (!currentSalonCode || requestedCode !== currentSalonCode) {
        const switchResult = await this.tryExplicitSalonSwitch({
          requestedCode,
          rawInput: input,
          currentSalonId: salonId,
          currentSalonName: salon.name,
          userId: user.id,
          currentConversationState: conversation.state as ConversationState,
          cleanNumber,
          customerPhone,
          phoneNumberId,
          senderName,
          isDedicatedChannel,
        });
        if (switchResult) return switchResult;
      }
    }

    const isFreeTextInputState =
      conversation.state === ConversationState.COLLECT_NAME ||
      conversation.state === ConversationState.QUICK_BOOK_CODE ||
      conversation.state === ConversationState.COLLECT_FEEDBACK_NOTE;

    const matchesCurrentSalonCode =
      Boolean(currentSalonCode) &&
      ((explicitCmd.matched && explicitCmd.code === currentSalonCode) ||
        (!hasInteractiveId &&
          !isFreeTextInputState &&
          SalonCodeUtility.parseStandaloneCode(input) === currentSalonCode));

    const isGreetingOrReset =
      [WhatsAppButtonId.MENU, WhatsAppButtonId.START, 'hi', 'hello', 'hey', 'start', 'menu', 'restart', 'reset'].includes(normalizedInput) ||
      ['hi', 'hello', 'hey', 'start', 'menu'].some((kw) => normalizedInput === kw || normalizedInput.startsWith('hi ') || normalizedInput.startsWith('hello ')) ||
      matchesCurrentSalonCode;

    if (isGreetingOrReset) {
      await this.session.updateConversationState(
        conversation.id,
        ConversationState.START,
        activeAppointment ? activeAppointment.id : null,
        ActionUtils.getClearDraftData(),
      );
      let isQuickBookOpen = true;
      if (this.availabilityService) {
        try {
          isQuickBookOpen = await this.availabilityService.isQuickBookingOperationalToday(salonId, tz);
        } catch (err) {
          isQuickBookOpen = true;
        }
      }
      const welcome = this.templates.buildWelcomeMessage(salon, activeAppointment, { isQuickBookOpen });
      await this.sendMessage(cleanNumber, welcome, phoneNumberId, salonId);
      return { replyMessage: welcome.bodyText, state: ConversationState.START };
    }

    if (input === WhatsAppButtonId.INFO || input === 'btn_info' || normalizedInput === 'info') {
      const hasActive = Boolean(activeAppointment);
      const isBlocked = salonUser?.isBookingBlocked || (salonUser?.yearlyNoShowCount ?? 0) >= 3;
      const infoMsg = this.templates.buildSalonInfoMessage(salon, hasActive, isBlocked);
      await this.sendMessage(cleanNumber, infoMsg, phoneNumberId, salonId);
      return { replyMessage: infoMsg.bodyText, state: conversation.state };
    }

    // Assemble Strongly Typed Context
    const ctx: ActionContext = {
      salonId,
      customerPhone,
      cleanNumber,
      input,
      normalizedInput,
      salon,
      user,
      salonUser,
      conversation,
      activeAppointment,
      targetAppointment,
      pendingAppointment,
      explicitAppointmentId,
      phoneNumberId,
      senderName,
      tz,
    };

    if (this.feedbackAction?.isFeedbackButton(input)) {
      return this.feedbackAction.handleButton(ctx);
    }

    if (conversation.state === ConversationState.COLLECT_FEEDBACK_NOTE) {
      const FEEDBACK_NOTE_TTL_MS = 30 * 60 * 1000;
      const updatedAtMs = conversation.updatedAt
        ? new Date(conversation.updatedAt).getTime()
        : 0;
      const isStaleNotePrompt =
        updatedAtMs > 0 && Date.now() - updatedAtMs > FEEDBACK_NOTE_TTL_MS;

      const isBookingRedirect =
        hasInteractiveId ||
        input.startsWith('btn_') ||
        ['quick', 'quick book', 'book', 'services'].includes(normalizedInput);

      if (
        !isStaleNotePrompt &&
        !isBookingRedirect &&
        input.trim().length > 0 &&
        this.feedbackAction
      ) {
        return this.feedbackAction.handleTypedNote(ctx);
      }

      // Customer clicked a booking button/command OR note prompt expired (>30m): exit cleanly
      await this.session.updateConversationState(
        conversation.id,
        ConversationState.START,
        activeAppointment ? activeAppointment.id : null,
      );
      conversation.state = ConversationState.START;
      ctx.conversation = conversation;
    }

    const isQuickKeyword =
      !isFreeTextInputState &&
      (normalizedInput === 'quick' || normalizedInput === 'quick book');

    // 7. Cross-Salon Active-Booking Front-Door Guard (protects DEDICATED numbers & stale funnel buttons)
    const isNewBookingAttempt =
      [
        WhatsAppButtonId.BOOK,
        WhatsAppButtonId.BOOK_NOW,
        WhatsAppButtonId.NEW_BOOKING,
        WhatsAppButtonId.QUICK_BOOK,
        WhatsAppButtonId.SERVICES,
        WhatsAppButtonId.RESUME_BOOKING,
        WhatsAppButtonId.CONFIRM_QUICK,
        WhatsAppButtonId.CONFIRM_YES,
        WhatsAppButtonId.CONFIRM,
        'quick_book_confirm',
        'btn_confirm_quick',
        'btn_resume_booking',
      ].includes(input) ||
      isQuickKeyword ||
      input.startsWith('cat_') ||
      input.startsWith('svc_') ||
      input.startsWith('staff_') ||
      input.startsWith('date_') ||
      input.startsWith('slot_') ||
      input.startsWith('window_') ||
      input.startsWith('gender_select_');

    if (!activeAppointment && !pendingAppointment && isNewBookingAttempt) {
      const crossSalonLock = await ActionUtils.findActiveBookingLock(this.prisma, user.id, salonId);
      if (crossSalonLock) {
        await this.session.updateConversationState(
          conversation.id,
          ConversationState.START,
          null,
          ActionUtils.getClearDraftData(),
        );
        const lockReply = this.templates.buildSalonSwitchLockedReply(crossSalonLock, salon.name);
        await this.sendMessage(cleanNumber, lockReply, phoneNumberId, salonId);
        return { replyMessage: lockReply.bodyText, state: ConversationState.START };
      }
    }

    // 7B. Global Priority 2: Stale Recovery Actions (Check Last Booking & Resume Draft)
    if (
      input === WhatsAppButtonId.CHECK_LAST_BOOKING ||
      input === 'btn_last_booking' ||
      input === WhatsAppButtonId.RESUME_BOOKING ||
      input === 'btn_resume_booking'
    ) {
      const updatedAt = conversation.updatedAt ? new Date(conversation.updatedAt).getTime() : 0;
      const isDraftFresh = updatedAt > 0 && Date.now() - updatedAt <= 30 * 60 * 1000;
      const hasActiveDraft = isDraftFresh && (!!conversation.selectedServiceId || !!conversation.selectedCategoryId);

      if (input === WhatsAppButtonId.RESUME_BOOKING && hasActiveDraft) {
        return this.draftRecoveryAction.resumeIncompleteBooking(ctx);
      }
      return this.draftRecoveryAction.handleCheckLastBooking(ctx);
    }

    // 8. Global Priority 2.5: In-Flight Booking Collision Guard
    const isEntryAction = ['btn_book', 'btn_quick_book', 'btn_services', 'btn_book_now'].includes(input);
    const preBookingStates: ConversationState[] = [
      ConversationState.SELECT_CATEGORY,
      ConversationState.SELECT_SERVICE,
      ConversationState.SELECT_STAFF,
      ConversationState.SELECT_DATE,
      ConversationState.SELECT_TIME,
      ConversationState.SELECT_ADDON,
      ConversationState.CONFIRMATION,
      ConversationState.COLLECT_NAME,
      ConversationState.QUICK_BOOK_CONFIRM,
    ];
    const draftUpdatedAt = conversation.updatedAt ? new Date(conversation.updatedAt).getTime() : 0;
    const isDraftWindowActive = draftUpdatedAt > 0 && Date.now() - draftUpdatedAt <= 30 * 60 * 1000;
    const hasInProgressDraft =
      isDraftWindowActive &&
      preBookingStates.includes(conversation.state as ConversationState) &&
      (!!conversation.selectedCategoryId || !!conversation.selectedServiceId || !!conversation.selectedStartTime);

    if (isEntryAction && hasInProgressDraft) {
      return this.draftRecoveryAction.promptDraftConflict(ctx);
    }

    // 9. Funnel Action Stale Check (>30m)
    const isFunnelAction =
      input.startsWith('cat_') ||
      input.startsWith('gender_select_') ||
      input === 'btn_switch_gender' ||
      input.startsWith('svc_') ||
      input.startsWith('staff_') ||
      input.startsWith('date_') ||
      input.startsWith('slot_') ||
      input.startsWith('addon_') ||
      input === WhatsAppButtonId.CHANGE_TIME ||
      input === 'btn_change_time' ||
      input === WhatsAppButtonId.CHANGE_DATE ||
      input === 'btn_change_date' ||
      input.startsWith('btn_confirm');

    if (isFunnelAction) {
      const updatedAt = conversation.updatedAt ? new Date(conversation.updatedAt).getTime() : 0;
      const isDraftStale = updatedAt > 0 && Date.now() - updatedAt > 30 * 60 * 1000;
      if (isDraftStale) {
        await this.session.updateConversationState(
          conversation.id,
          ConversationState.START,
          null,
          ActionUtils.getClearDraftData(),
        );
        const staleNotice = {
          bodyText: "⚠️ *SESSION EXPIRED*\n\nYour previous booking session was inactive for more than 30 minutes. Let's start fresh!",
          interactiveType: 'button' as const,
          buttons: [
            { id: WhatsAppButtonId.BOOK_NOW, title: '📅 Book Appointment' },
            { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
          ],
        };
        await this.sendMessage(cleanNumber, staleNotice, phoneNumberId, salonId);
        return { replyMessage: staleNotice.bodyText, state: ConversationState.START };
      }
    }

    // 10. Lifecycle Stage Validation
    const lifecycleStage = this.session.determineLifecycleStage(conversation, activeAppointment, pendingAppointment);
    const isValidAction = this.session.isActionValidForLifecycle(
      lifecycleStage,
      conversation.state as ConversationState,
      input,
    );

    if (!isValidAction) {
      const isInteractiveButton =
        input.startsWith('btn_') ||
        input.startsWith('cat_') ||
        input.startsWith('gender_select_') ||
        input.startsWith('svc_') ||
        input.startsWith('staff_') ||
        input.startsWith('date_') ||
        input.startsWith('slot_') ||
        input.startsWith('window_') ||
        input.startsWith('rdate_') ||
        input.startsWith('rslot_') ||
        input.startsWith('rwindow_') ||
        input.startsWith('addon_') ||
        input.startsWith('remind_') ||
        input.startsWith('eta_') ||
        input.startsWith('appt_') ||
        input.startsWith('propose_') ||
        input.startsWith('late_') ||
        input.startsWith('move_up_') ||
        ['quick_book_confirm', 'confirm', 'cat_back'].includes(input);

      if (!isInteractiveButton && lifecycleStage === BookingLifecycleStage.PRE_BOOKING) {
        this.logger.log(`[WhatsAppGateway] Free text "${input}" received during PRE_BOOKING for state ${conversation.state}. Prompting continue/new booking.`);
        const resumePrompt = {
          bodyText: `👋 You have a booking in progress.\n\nWould you like to continue where you left off or start a new booking?`,
          interactiveType: 'button' as const,
          buttons: [
            { id: WhatsAppButtonId.RESUME_BOOKING, title: '▶️ Continue Booking' },
            { id: WhatsAppButtonId.NEW_BOOKING, title: '📅 New Booking' },
          ],
        };
        await this.sendMessage(cleanNumber, resumePrompt, phoneNumberId, salonId);
        return { replyMessage: resumePrompt.bodyText, state: conversation.state };
      }

      this.logger.warn(`[WhatsAppGateway] Stale button input "${input}" ignored for state ${conversation.state}`);
      const expireReply = await this.session.sendLifecycleExpirationResponse(
        cleanNumber,
        lifecycleStage,
        phoneNumberId,
        salonId,
      );
      const replyText = typeof expireReply === 'string' ? expireReply : (expireReply as any)?.bodyText || '';
      return { replyMessage: replyText, state: conversation.state };
    }

    // ====================================================
    // 11. ACTION DECIDER & DOMAIN DISPATCHER
    // ====================================================

    // A. Check-in & Client ETA Actions
    if (
      input === WhatsAppButtonId.REMIND_CONFIRM ||
      input === WhatsAppButtonId.ETA_ON_THE_WAY ||
      input === 'btn_eta_on_the_way' ||
      input === WhatsAppButtonId.ETA_ARRIVED ||
      input === WhatsAppButtonId.ETA_LATE_15 ||
      input.startsWith('late_')
    ) {
      return this.checkinAction.handle(ctx);
    }

    // B. Cancellation Actions (Unified Domain Routing)
    if (
      input === WhatsAppButtonId.CANCEL_PENDING_QUICK ||
      [WhatsAppButtonId.CANCEL_APPT, WhatsAppButtonId.REMIND_CANCEL, WhatsAppButtonId.ETA_CANCEL].includes(input as any) ||
      normalizedInput === 'cancel' ||
      normalizedInput === 'cancel appointment' ||
      normalizedInput === 'cancel request' ||
      (conversation.state === ConversationState.CONFIRM_CANCEL &&
        [WhatsAppButtonId.CANCEL_YES, WhatsAppButtonId.CANCEL_NO, 'yes', 'no', 'keep', '1', '2'].some((kw) =>
          normalizedInput.includes(kw),
        ))
    ) {
      return this.appointmentAction.handleCancellation(ctx);
    }

    // C. Reschedule Actions
    if (
      input === WhatsAppButtonId.RESCHEDULE ||
      input === WhatsAppButtonId.REMIND_RESCHEDULE ||
      input.startsWith('rdate_') ||
      input.startsWith('rslot_') ||
      input.startsWith('rwindow_')
    ) {
      if (!activeAppointment && pendingAppointment) {
        const blockedReply = this.templates.buildPendingModificationBlockedReply();
        await this.sendMessage(cleanNumber, blockedReply, phoneNumberId, salonId);
        return { replyMessage: blockedReply.bodyText, state: conversation.state };
      }
      return this.appointmentAction.handleReschedule(ctx);
    }

    // D. Add Service Guard for Pending Requests
    if (input === WhatsAppButtonId.ADD_SERVICE || input === 'btn_add_service') {
      if (!activeAppointment && pendingAppointment) {
        const blockedReply = this.templates.buildPendingModificationBlockedReply();
        await this.sendMessage(cleanNumber, blockedReply, phoneNumberId, salonId);
        return { replyMessage: blockedReply.bodyText, state: conversation.state };
      }
    }

    // D. Salon Owner Proposed Reschedule Actions
    if (
      input.startsWith(WhatsAppButtonId.PROPOSE_ACCEPT_PREFIX) ||
      input.startsWith(WhatsAppButtonId.PROPOSE_DECLINE_PREFIX)
    ) {
      return this.appointmentAction.handleOwnerProposal(ctx);
    }

    // E. Quick Booking Entry & Confirmation
    if (input === WhatsAppButtonId.QUICK_BOOK || isQuickKeyword) {
      return this.quickBookingAction.startQuickBook(ctx);
    }

    if (
      input === WhatsAppButtonId.CONFIRM_QUICK ||
      input === 'btn_confirm_quick' ||
      input === 'quick_book_confirm' ||
      (conversation.state === ConversationState.QUICK_BOOK_CONFIRM &&
        ['confirm', 'btn_confirm_quick', 'quick_book_confirm', 'yes'].includes(normalizedInput))
    ) {
      return this.quickBookingAction.confirmQuickBook(ctx);
    }

    // F. Standard Booking Funnel Actions (Default Domain)
    return this.bookingAction.handle(ctx);
  }

  private async tryExplicitSalonSwitch(params: {
    requestedCode: string;
    rawInput: string;
    currentSalonId: string;
    currentSalonName: string;
    userId?: string;
    currentConversationState?: ConversationState;
    cleanNumber: string;
    customerPhone: string;
    phoneNumberId?: string;
    senderName?: string;
    isDedicatedChannel: boolean;
  }): Promise<{ replyMessage: string; state: ConversationState; metadata?: any } | null> {
    const {
      requestedCode,
      rawInput,
      currentSalonId,
      currentSalonName,
      userId,
      currentConversationState = ConversationState.START,
      cleanNumber,
      customerPhone,
      phoneNumberId,
      senderName,
      isDedicatedChannel,
    } = params;

    if (isDedicatedChannel) {
      const centralDigits = await this.sender.resolveCentralDisplayPhone().catch(() => '');
      const centralHint = centralDigits
        ? `\n\n👉 To book another salon (*${requestedCode}*), use our central booking assistant:\nhttps://wa.me/${centralDigits}?text=Hi_${requestedCode}`
        : '';
      const isolatedReply =
        `ℹ️ This dedicated WhatsApp number is exclusively for *${currentSalonName}*.\n\n` +
        `Reply *Hi* or tap *Book Slot* to continue here.${centralHint}`;
      await this.sendMessage(cleanNumber, { textBody: isolatedReply }, phoneNumberId, currentSalonId);
      return { replyMessage: isolatedReply, state: currentConversationState };
    }

    const targetSalon = requestedCode
      ? await this.prisma.salon.findFirst({
          where: { salonCode: { equals: requestedCode, mode: 'insensitive' } },
        })
      : null;

    if (!targetSalon) {
      const notFoundReply =
        `❌ *Salon Code Not Found*\n\nWe could not find any salon with code *${requestedCode || rawInput}*.\n\n` +
        `Please check your *Salon Code* (e.g. *GLAMO01*) and reply again.`;
      await this.sendMessage(cleanNumber, { textBody: notFoundReply }, phoneNumberId, currentSalonId);
      return { replyMessage: notFoundReply, state: currentConversationState };
    }

    if (targetSalon.status !== 'ACTIVE') {
      const inactiveReply =
        `⚠️ *${targetSalon.name}* (#${targetSalon.salonCode}) is currently inactive/under setup.\n\n` +
        `Please reply with another active *Salon Code* to book.`;
      await this.sendMessage(cleanNumber, { textBody: inactiveReply }, phoneNumberId, currentSalonId);
      return { replyMessage: inactiveReply, state: currentConversationState };
    }

    const targetCatalog: any = await this.catalogCache.getCachedSalon(targetSalon.id);
    const targetServices = Array.isArray(targetCatalog?.services) ? targetCatalog.services.length : 0;
    const targetStaff = Array.isArray(targetCatalog?.staff || targetCatalog?.stylists)
      ? (targetCatalog.staff || targetCatalog.stylists).length
      : 0;
    if (!targetCatalog || targetServices < 1 || targetStaff < 1) {
      const unreadyReply =
        `⚠️ *${targetSalon.name}* (#${targetSalon.salonCode}) is currently completing initial setup and cannot accept WhatsApp bookings yet.\n\n` +
        `Please reply with another active *Salon Code* to book elsewhere.`;
      await this.sendMessage(cleanNumber, { textBody: unreadyReply }, phoneNumberId, currentSalonId);
      return { replyMessage: unreadyReply, state: currentConversationState };
    }

    if (targetSalon.id !== currentSalonId) {
      let resolvedUserId = userId;
      if (!resolvedUserId) {
        const variants = PhoneUtility.queryVariants(cleanNumber);
        const userRow =
          variants.length > 0
            ? await this.prisma.user.findFirst({
                where: { phone: { in: variants } },
                orderBy: { createdAt: 'asc' },
                select: { id: true },
              })
            : null;
        resolvedUserId = userRow?.id;
      }

      const lockingAppt = resolvedUserId
        ? await ActionUtils.findActiveBookingLock(this.prisma, resolvedUserId, targetSalon.id)
        : null;
      if (lockingAppt) {
        const lockReply = this.templates.buildSalonSwitchLockedReply(lockingAppt, targetSalon.name);
        await this.sendMessage(cleanNumber, lockReply, phoneNumberId, lockingAppt.salonId || currentSalonId);
        return { replyMessage: lockReply.bodyText, state: currentConversationState };
      }

      if (resolvedUserId) {
        await this.prisma.user
          .updateMany({
            where: { id: resolvedUserId },
            data: { lastActiveSalonId: targetSalon.id },
          })
          .catch(() => {});
      }
      return this.handleIncomingAction(targetSalon.id, customerPhone, 'Hi', undefined, phoneNumberId, senderName);
    }

    return null;
  }

  /**
   * Delegates external direct service chosen events (e.g., from catalog list picks)
   */
  async handleServiceChosen(
    conversationId: string,
    customerPhone: string,
    salon: any,
    service: any,
    phoneNumberId?: string,
  ): Promise<ActionResult> {
    return this.bookingAction.handleServiceChosen(conversationId, customerPhone, salon, service, phoneNumberId);
  }
}
