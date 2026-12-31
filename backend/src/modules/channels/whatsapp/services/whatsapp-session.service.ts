import { Injectable, Logger } from '@nestjs/common';
import { AsyncLocalStorage } from 'async_hooks';
import { PrismaService } from '../../../../database/prisma.service';
import { ConversationState } from '@prisma/client';
import { PhoneUtility } from '../../../../common/utils/phone.utility';
import { WhatsAppSenderService, WhatsAppButtonId } from './whatsapp-sender.service';
import { WhatsAppTemplateService } from './whatsapp-template.service';

/**
 * Per-inbound-message scope. Records which conversations a handler saved during
 * this message, so the gateway can persist the returned state for handlers that
 * sent a reply but never saved (root cause R1). Isolated per async call chain, so
 * concurrent customers never see each other's scope.
 */
export interface ConversationWriteScope {
  writtenConversationIds: Set<string>;
}

export enum BookingLifecycleStage {
  PRE_BOOKING = 'PRE_BOOKING',
  PENDING_REQUEST = 'PENDING_REQUEST',
  POST_BOOKING = 'POST_BOOKING',
  IDLE = 'IDLE',
}

@Injectable()
export class WhatsAppSessionService {
  private readonly logger = new Logger(WhatsAppSessionService.name);
  private readonly writeScope = new AsyncLocalStorage<ConversationWriteScope>();

  /** Runs one inbound message inside a fresh write-tracking scope. */
  runWithWriteTracking<T>(scope: ConversationWriteScope, fn: () => Promise<T>): Promise<T> {
    return this.writeScope.run(scope, fn);
  }

  constructor(
    private prisma: PrismaService,
    private sender: WhatsAppSenderService,
    private templates: WhatsAppTemplateService,
  ) { }

  getBookingType(conversation: { quickCodeVerifiedAt?: Date | null }): 'NORMAL' | 'QUICK' {
    if (!conversation?.quickCodeVerifiedAt) {
      return 'NORMAL';
    }
    const minsDiff = (Date.now() - new Date(conversation.quickCodeVerifiedAt).getTime()) / (1000 * 60);
    return minsDiff <= 30 ? 'QUICK' : 'NORMAL';
  }

  determineLifecycleStage(
    conversation: any,
    activeAppointment: any,
    pendingAppointment?: any,
  ): BookingLifecycleStage {
    const preBookingStates: ConversationState[] = [
      ConversationState.SELECT_CATEGORY,
      ConversationState.SELECT_SERVICE,
      ConversationState.SELECT_STAFF,
      ConversationState.SELECT_DATE,
      ConversationState.SELECT_TIME,
      ConversationState.SELECT_ADDON,
      ConversationState.CONFIRMATION,
      ConversationState.COLLECT_NAME,
      ConversationState.QUICK_BOOK_CODE,
      ConversationState.QUICK_BOOK_CONFIRM,
    ];
    if (preBookingStates.includes(conversation?.state as ConversationState)) {
      return BookingLifecycleStage.PRE_BOOKING;
    }
    if (pendingAppointment) {
      return BookingLifecycleStage.PENDING_REQUEST;
    }
    if (activeAppointment) {
      return BookingLifecycleStage.POST_BOOKING;
    }
    return BookingLifecycleStage.IDLE;
  }

  isActionValidForLifecycle(
    stage: BookingLifecycleStage,
    conversationState: ConversationState,
    input: string,
  ): boolean {
    // Navigation buttons & greetings are always valid globally
    const normalizedInput = (input || '').trim().toLowerCase();
    if (
      ['btn_menu', 'btn_start', 'btn_services', 'btn_quick_book', 'btn_book', 'btn_info', 'btn_resume_booking', 'btn_last_booking', 'btn_new_booking', 'btn_feedback_great', 'btn_feedback_better', 'btn_feedback_unhappy', 'btn_feedback_tag_wait', 'btn_feedback_tag_quality', 'btn_feedback_tag_note'].includes(input) ||
      ['hi', 'hello', 'start', 'menu', 'restart', 'reset', 'quick', 'quick book'].includes(normalizedInput)
    ) {
      return true;
    }

    if (conversationState === ConversationState.COLLECT_FEEDBACK_NOTE) return true;

    if (['btn_cancel_yes', 'btn_cancel_no'].includes(input) && conversationState === ConversationState.CONFIRM_CANCEL) return true;
    if (['btn_confirm_yes', 'btn_confirm_no', 'btn_confirm'].includes(input) && conversationState === ConversationState.CONFIRMATION) return true;
    if (['btn_confirm_quick', 'quick_book_confirm', 'confirm'].includes(input) && conversationState === ConversationState.QUICK_BOOK_CONFIRM) return true;
    if (['btn_reschedule', 'btn_change_stylist', 'btn_keep_appt'].includes(input) && conversationState === ConversationState.ADDON_CONFLICT) return true;

    if (stage === BookingLifecycleStage.PENDING_REQUEST) {
      // Pending quick booking queue: user can only cancel request or view info
      if (['btn_cancel_pending_quick', 'btn_cancel_appt', 'btn_info'].includes(input)) {
        return true;
      }
      // Explicitly disallow modifying an unconfirmed request
      if (['btn_add_service', 'btn_add_addon', 'btn_reschedule', 'btn_running_late', 'btn_eta_late_15', 'btn_eta_arrived'].includes(input)) {
        return false;
      }
      return true;
    }

    if (stage === BookingLifecycleStage.PRE_BOOKING) {
      switch (conversationState) {
        case ConversationState.QUICK_BOOK_CODE:
        case ConversationState.COLLECT_NAME:
          return true;
        case ConversationState.SELECT_CATEGORY:
          return input.startsWith('cat_') || input.startsWith('gender_select_') || input === 'btn_switch_gender';
        case ConversationState.SELECT_SERVICE:
          return (
            input.startsWith('svc_') ||
            input.startsWith('cat_') ||
            input.startsWith('gender_select_') ||
            input === 'btn_switch_gender' ||
            input === 'cat_back'
          );
        case ConversationState.SELECT_STAFF:
          return (
            input.startsWith('staff_') ||
            input.startsWith('svc_') ||
            input.startsWith('cat_') ||
            input.startsWith('gender_select_') ||
            input === 'btn_switch_gender' ||
            input === 'cat_back'
          );
        case ConversationState.SELECT_DATE:
          return (
            input.startsWith('date_') ||
            input === 'btn_change_date' ||
            input.startsWith('staff_') ||
            input.startsWith('svc_') ||
            input.startsWith('cat_') ||
            input.startsWith('gender_select_') ||
            input === 'btn_switch_gender' ||
            input === 'cat_back'
          );
        case ConversationState.SELECT_TIME:
          return (
            input.startsWith('slot_') ||
            input.startsWith('window_') ||
            input === 'btn_change_time' ||
            input === 'btn_change_date' ||
            input.startsWith('date_') ||
            input.startsWith('staff_') ||
            input.startsWith('svc_') ||
            input.startsWith('cat_') ||
            input.startsWith('gender_select_') ||
            input === 'btn_switch_gender' ||
            input === 'cat_back'
          );
        case ConversationState.SELECT_ADDON:
          return input.startsWith('addon_') || input.startsWith('svc_') || input.startsWith('cat_');
        case ConversationState.CONFIRMATION:
          return (
            ['btn_confirm_yes', 'btn_confirm_no', 'btn_confirm', 'btn_confirm_quick', 'quick_book_confirm', 'btn_change_time', 'btn_change_date'].includes(input) ||
            input.startsWith('slot_') ||
            input.startsWith('window_') ||
            input.startsWith('date_') ||
            input.startsWith('staff_') ||
            input.startsWith('svc_') ||
            input.startsWith('cat_')
          );
        case ConversationState.QUICK_BOOK_CONFIRM:
          return ['btn_confirm_quick', 'quick_book_confirm', 'confirm'].includes(input) || input === 'btn_services' || input === 'btn_start';
        default:
          return false;
      }
    } else if (stage === BookingLifecycleStage.POST_BOOKING) {
      if (['btn_add_service', 'btn_add_addon', 'btn_reschedule', 'btn_cancel_appt', 'btn_running_late', 'btn_eta_late_15', 'btn_eta_arrived', 'btn_eta_on_the_way', 'btn_eta_cancel', 'remind_confirm', 'remind_reschedule', 'remind_cancel', 'btn_book', 'btn_cancel_no', 'btn_cancel_yes', 'btn_last_booking', 'btn_resume_booking', 'btn_new_booking'].includes(input)) {
        return true;
      }
      if (
        input.startsWith('svc_') ||
        input.startsWith('cat_') ||
        input.startsWith('staff_') ||
        input.startsWith('date_') ||
        input.startsWith('slot_') ||
        input.startsWith('window_') ||
        input.startsWith('gender_select_') ||
        input.startsWith('remind_') ||
        input.startsWith('appt_') ||
        input.startsWith('propose_') ||
        input.startsWith('late_') ||
        input.startsWith('move_up_')
      ) {
        return true;
      }

      switch (conversationState) {
        case ConversationState.SELECT_RESCHEDULE_DATE:
          return input.startsWith('rdate_');
        case ConversationState.SELECT_RESCHEDULE_TIME:
          return input.startsWith('rslot_') || input.startsWith('rwindow_');
        default:
          if (conversationState === ConversationState.ACTIVE_HUB) return true;
          return false;
      }
    }

    if (stage === BookingLifecycleStage.IDLE) {
      const isStaleInteractive =
        input.startsWith('remind_') ||
        input.startsWith('date_') ||
        input.startsWith('rdate_') ||
        input.startsWith('slot_') ||
        input.startsWith('rslot_') ||
        input.startsWith('window_') ||
        input.startsWith('rwindow_') ||
        input.startsWith('svc_') ||
        input.startsWith('staff_') ||
        ['btn_confirm_yes', 'btn_confirm', 'btn_cancel_yes', 'btn_eta_arrived', 'btn_eta_late_15'].includes(input);
      if (isStaleInteractive) return false;
    }

    return true;
  }

  async sendLifecycleExpirationResponse(
    cleanNumber: string,
    stage: BookingLifecycleStage,
    phoneNumberId?: string,
    salonId?: string,
    whatsAppService?: any,
  ) {
    const isPostBooking = stage === BookingLifecycleStage.POST_BOOKING || stage === BookingLifecycleStage.IDLE;
    const payload = this.templates.buildExpiredActionReply(isPostBooking);
    if (whatsAppService && typeof whatsAppService.sendMetaMessage === 'function') {
      await whatsAppService.sendMetaMessage(cleanNumber, payload, phoneNumberId, salonId);
    } else {
      await this.sender.sendMetaMessage(cleanNumber, payload, phoneNumberId, salonId);
    }
    return payload.bodyText;
  }

  // Multi-tenant in-memory customer user cache (3-min fixed TTL)
  // Eliminates repeated DB round trips on active WhatsApp chats without sliding stale lockouts
  private readonly userCache = new Map<string, {
    user: any;
    salonUser: any;
    cachedAt: number;
  }>();
  private readonly USER_CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes fixed TTL
  private readonly MAX_USER_CACHE_SIZE = 5000;

  private canonicalPhoneKey(phone: string): string {
    const waDigits = PhoneUtility.toWaMeDigits(phone);
    if (waDigits) return waDigits;
    return String(phone || '').replace(/\D/g, '') || String(phone || '').trim();
  }

  public getUserKey(salonId: string, cleanNumber: string): string {
    return `${salonId}:${this.canonicalPhoneKey(cleanNumber)}`;
  }

  public invalidateUserCache(salonId?: string, cleanNumber?: string): void {
    if (!salonId) {
      this.userCache.clear();
      return;
    }

    if (!cleanNumber) {
      const prefix = `${salonId}:`;
      for (const k of this.userCache.keys()) {
        if (k.startsWith(prefix)) {
          this.userCache.delete(k);
        }
      }
      return;
    }

    this.userCache.delete(this.getUserKey(salonId, cleanNumber));
    this.userCache.delete(`${salonId}:${cleanNumber}`);
    for (const variant of PhoneUtility.queryVariants(cleanNumber)) {
      this.userCache.delete(`${salonId}:${variant}`);
    }
  }

  async getOrCreateSession(salonId: string, cleanNumber: string, senderName?: string) {
    const key = this.getUserKey(salonId, cleanNumber);
    const now = Date.now();

    let user: any;
    let salonUser: any;

    // 1. Fast in-memory RAM lookup for User & SalonUser (fixed TTL + Verify-Before-Deny)
    const cached = this.userCache.get(key);
    if (cached && now - cached.cachedAt < this.USER_CACHE_TTL_MS) {
      user = cached.user;
      salonUser = cached.salonUser;

      // Verify-Before-Deny: never reject a user solely from stale cached strike/block state
      const cachedRestricted =
        Boolean(salonUser?.isBookingBlocked) ||
        Number(salonUser?.yearlyNoShowCount ?? 0) >= 3;
      if (
        cachedRestricted &&
        user?.id &&
        typeof this.prisma?.salonUser?.findUnique === 'function'
      ) {
        const freshSalonUser = await this.prisma.salonUser.findUnique({
          where: { salonId_userId: { salonId, userId: user.id } },
        });
        if (freshSalonUser) {
          salonUser = freshSalonUser;
          cached.salonUser = freshSalonUser;
        }
      }
    } else {
      const plusNumber = cleanNumber.startsWith('+') ? cleanNumber : `+${cleanNumber}`;
      const noPlusNumber = cleanNumber.replace(/^\+/, '');

      user = await this.prisma.user.findFirst({
        where: {
          phone: { in: [cleanNumber, plusNumber, noPlusNumber] },
        },
        orderBy: { createdAt: 'asc' },
      });
      if (!user) {
        user = await this.prisma.user.create({
          data: { phone: plusNumber, name: senderName || null },
        });
      }

      salonUser = await this.prisma.salonUser.upsert({
        where: { salonId_userId: { salonId, userId: user.id } },
        update: {},
        create: { salonId, userId: user.id },
      });

      if (this.userCache.size >= this.MAX_USER_CACHE_SIZE) {
        const oldestKey = this.userCache.keys().next().value;
        if (oldestKey) this.userCache.delete(oldestKey);
      }

      this.userCache.set(key, { user, salonUser, cachedAt: now });
    }

    // Auto-populate user name from WhatsApp profile if not yet set or placeholder
    if (senderName && (!user.name || user.name === 'WhatsApp Customer' || user.name === 'Customer')) {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: { name: senderName },
      });
      const entry = this.userCache.get(key);
      if (entry) entry.user = user;
    }

    // 2. Fetch Conversation by unique index (Always 100% authoritative and in-sync)
    let conversation = await this.prisma.conversation.findUnique({
      where: { salonId_customerPhone: { salonId, customerPhone: cleanNumber } },
    });

    if (!conversation) {
      conversation = await this.prisma.conversation.create({
        data: {
          salonId,
          customerPhone: cleanNumber,
          customerName: user.name || null,
          state: ConversationState.START,
        },
      });
    }

    return {
      user: { ...user },
      salonUser: { ...salonUser },
      conversation,
    };
  }

  async updateConversationState(
    conversationId: string,
    state: ConversationState,
    activeAppointmentId?: string | null,
    extraData?: any,
  ) {
    this.writeScope.getStore()?.writtenConversationIds.add(conversationId);
    return this.prisma.conversation.update({
      where: { id: conversationId },
      data: {
        state,
        ...(activeAppointmentId !== undefined ? { activeAppointmentId } : {}),
        ...(extraData || {}),
      },
    });
  }

  /**
   * Links the customer's active appointment WITHOUT touching the step (state) or draft.
   * Replaces the old background write that re-saved a stale state snapshot (root cause R5).
   */
  async linkActiveAppointment(conversationId: string, appointmentId: string) {
    return this.prisma.conversation.update({
      where: { id: conversationId },
      data: { activeAppointmentId: appointmentId },
    });
  }
}
