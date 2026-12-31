import { Injectable, Logger, Inject, forwardRef, Optional } from '@nestjs/common';
import {
  AppointmentStatus,
  ConversationState,
  FeedbackReason,
  FeedbackSentiment,
  FeedbackStatus,
} from '@prisma/client';
import { PrismaService } from '../../../../database/prisma.service';
import { AppointmentEventsService } from '../../../salon-admin/appointments/events/appointment-events.service';
import { WhatsAppSenderService, WhatsAppButtonId } from '../services/whatsapp-sender.service';
import { WhatsAppTemplateService } from '../services/whatsapp-template.service';
import { WhatsAppSessionService } from '../services/whatsapp-session.service';
import { WhatsAppService } from '../whatsapp.service';
import { isRawGpsCoordinateUrl } from '../../../../common/utils/location.utility';
import { ActionContext, ActionResult } from './shared/action-context';

const FEEDBACK_BUTTON_CONFIG: Record<
  string,
  { rating: number; sentiment: FeedbackSentiment; status: FeedbackStatus }
> = {
  [WhatsAppButtonId.FEEDBACK_GREAT]: {
    rating: 5,
    sentiment: FeedbackSentiment.POSITIVE,
    status: FeedbackStatus.SUBMITTED,
  },
  [WhatsAppButtonId.FEEDBACK_BETTER]: {
    rating: 3,
    sentiment: FeedbackSentiment.NEUTRAL,
    status: FeedbackStatus.SUBMITTED,
  },
  [WhatsAppButtonId.FEEDBACK_UNHAPPY]: {
    rating: 1,
    sentiment: FeedbackSentiment.NEGATIVE,
    status: FeedbackStatus.NEEDS_ATTENTION,
  },
};

const FEEDBACK_TAG_MAP: Record<string, FeedbackReason> = {
  [WhatsAppButtonId.FEEDBACK_TAG_WAIT]: FeedbackReason.WAIT_TIME,
  [WhatsAppButtonId.FEEDBACK_TAG_QUALITY]: FeedbackReason.SERVICE_QUALITY,
};

@Injectable()
export class FeedbackAction {
  private readonly logger = new Logger(FeedbackAction.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sender: WhatsAppSenderService,
    private readonly templates: WhatsAppTemplateService,
    private readonly session: WhatsAppSessionService,
    @Inject(forwardRef(() => WhatsAppService))
    @Optional() private readonly whatsAppService?: WhatsAppService,
    @Optional() private readonly eventsService?: AppointmentEventsService,
  ) {}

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

  public isFeedbackButton(input: string): boolean {
    return (
      input in FEEDBACK_BUTTON_CONFIG ||
      input in FEEDBACK_TAG_MAP ||
      input === WhatsAppButtonId.FEEDBACK_TAG_NOTE
    );
  }

  private resolveSafeGoogleReviewUrl(salon: any): string | undefined {
    const raw = typeof salon?.googleReviewUrl === 'string' ? salon.googleReviewUrl.trim() : '';
    if (!raw || !/^https?:\/\//i.test(raw)) {
      return undefined;
    }
    // Never treat raw coordinate links as a Google Review link
    if (isRawGpsCoordinateUrl(raw)) {
      return undefined;
    }
    return raw;
  }

  private async resolveCompletedAppointment(ctx: ActionContext) {
    const { salonId, user, conversation, explicitAppointmentId } = ctx;
    const candidateId =
      explicitAppointmentId ||
      (conversation.state === ConversationState.COLLECT_FEEDBACK_NOTE
        ? conversation.activeAppointmentId
        : null);

    if (candidateId) {
      return this.prisma.appointment.findFirst({
        where: {
          id: candidateId,
          salonId,
          salonUser: { userId: user.id },
          status: AppointmentStatus.COMPLETED,
        },
        include: {
          service: { select: { name: true } },
          stylist: { select: { id: true, name: true } },
        },
      });
    }

    return this.prisma.appointment.findFirst({
      where: {
        salonId,
        salonUser: { userId: user.id },
        status: AppointmentStatus.COMPLETED,
      },
      include: {
        service: { select: { name: true } },
        stylist: { select: { id: true, name: true } },
      },
      orderBy: [{ endAt: 'desc' }, { updatedAt: 'desc' }],
    });
  }

  private emitFeedbackNotification(salonId: string, feedback: any, customerName?: string | null) {
    if (!this.eventsService) return;
    this.eventsService.emitSalonEvent(salonId, 'FEEDBACK_RECEIVED', {
      id: feedback.id,
      appointmentId: feedback.appointmentId,
      rating: feedback.rating,
      sentiment: feedback.sentiment,
      status: feedback.status,
      reasonTag: feedback.reasonTag,
      comment: feedback.comment,
      serviceName: feedback.serviceNameSnapshot,
      stylistName: feedback.stylistNameSnapshot,
      customerName: customerName || 'Client',
      createdAt: feedback.updatedAt || feedback.createdAt || new Date().toISOString(),
    });
    if (feedback.status === FeedbackStatus.NEEDS_ATTENTION) {
      this.eventsService.emitSalonEvent(salonId, 'NOTIFICATIONS_UPDATED', {
        type: 'FEEDBACK_NEEDS_ATTENTION',
        feedbackId: feedback.id,
        appointmentId: feedback.appointmentId,
      });
    }
  }

  private async claimFollowUpReason(
    appointmentId: string,
    salonId: string,
    reasonTag: FeedbackReason,
  ): Promise<boolean> {
    const claimed = await this.prisma.appointmentFeedback.updateMany({
      where: {
        appointmentId,
        salonId,
        sentiment: { not: FeedbackSentiment.POSITIVE },
        status: { not: FeedbackStatus.RESOLVED },
        reasonTag: null,
        comment: null,
      },
      data: { reasonTag },
    });
    return (claimed?.count ?? 0) > 0;
  }

  /**
   * Handles one-time rating buttons (`Loved It`, `Could Be Better`, `Not Happy`)
   * and one-time Step-2 follow-up buttons. Duplicate taps are silently ignored (0 msgs).
   */
  async handleButton(ctx: ActionContext): Promise<ActionResult> {
    const { input, salon, salonId, cleanNumber, phoneNumberId, conversation, user } = ctx;
    const appointment = await this.resolveCompletedAppointment(ctx);

    if (!appointment) {
      this.logger.warn(
        `[FeedbackAction] Ignoring feedback button "${input}" — no matching COMPLETED appointment for user=${user.id} salon=${salonId}`,
      );
      return { replyMessage: '', state: conversation.state };
    }

    if (input in FEEDBACK_BUTTON_CONFIG) {
      const cfg = FEEDBACK_BUTTON_CONFIG[input];
      const googleReviewUrl =
        input === WhatsAppButtonId.FEEDBACK_GREAT
          ? this.resolveSafeGoogleReviewUrl(salon)
          : undefined;
      const googleSent = Boolean(googleReviewUrl);

      let saved: any = null;
      try {
        const existing = await this.prisma.appointmentFeedback.findUnique({
          where: { appointmentId: appointment.id },
          select: { id: true },
        });
        if (existing) {
          return { replyMessage: '', state: conversation.state };
        }

        saved = await this.prisma.appointmentFeedback.create({
          data: {
            salonId,
            appointmentId: appointment.id,
            stylistId: appointment.stylistId,
            salonUserId: appointment.salonUserId,
            rating: cfg.rating,
            sentiment: cfg.sentiment,
            status: cfg.status,
            serviceNameSnapshot:
              appointment.serviceNameSnapshot || appointment.service?.name || 'Service',
            stylistNameSnapshot: appointment.stylist?.name || 'Stylist',
            googleReviewSent: googleSent,
          },
        });
      } catch (err: any) {
        if (err?.code === 'P2002') {
          return { replyMessage: '', state: conversation.state };
        }
        throw err;
      }

      this.emitFeedbackNotification(salonId, saved, user?.name);

      if (input === WhatsAppButtonId.FEEDBACK_GREAT) {
        await this.session.updateConversationState(conversation.id, ConversationState.START, null);
        const reply = this.templates.buildFeedbackThanksReply(salon.name, googleReviewUrl);
        await this.sendMessage(cleanNumber, reply, phoneNumberId, salonId);
        return { replyMessage: reply.bodyText, state: ConversationState.START };
      }

      await this.session.updateConversationState(
        conversation.id,
        ConversationState.COLLECT_FEEDBACK_NOTE,
        appointment.id,
      );
      const followUp = this.templates.buildFeedbackFollowUpPrompt(
        salon.name,
        cfg.sentiment === FeedbackSentiment.NEGATIVE ? 'NEGATIVE' : 'NEUTRAL',
        salon.salonCode,
        appointment.id,
      );
      await this.sendMessage(cleanNumber, followUp, phoneNumberId, salonId);
      return { replyMessage: followUp.bodyText, state: ConversationState.COLLECT_FEEDBACK_NOTE };
    }

    if (input === WhatsAppButtonId.FEEDBACK_TAG_NOTE) {
      const claimed = await this.claimFollowUpReason(
        appointment.id,
        salonId,
        FeedbackReason.OTHER,
      );
      if (!claimed) {
        return { replyMessage: '', state: conversation.state };
      }

      await this.session.updateConversationState(
        conversation.id,
        ConversationState.COLLECT_FEEDBACK_NOTE,
        appointment.id,
      );
      const prompt = this.templates.buildFeedbackPromptForNoteReply();
      await this.sendMessage(cleanNumber, prompt, phoneNumberId, salonId);
      return { replyMessage: prompt.bodyText, state: ConversationState.COLLECT_FEEDBACK_NOTE };
    }

    if (input in FEEDBACK_TAG_MAP) {
      const reasonTag = FEEDBACK_TAG_MAP[input];
      const claimed = await this.claimFollowUpReason(appointment.id, salonId, reasonTag);
      if (!claimed) {
        return { replyMessage: '', state: conversation.state };
      }

      const updated = await this.prisma.appointmentFeedback.findUnique({
        where: { appointmentId: appointment.id },
      });
      if (updated) {
        this.emitFeedbackNotification(salonId, updated, user?.name);
      }

      await this.session.updateConversationState(conversation.id, ConversationState.START, null);
      const reply = this.templates.buildFeedbackRecordedReply(salon.name, false);
      await this.sendMessage(cleanNumber, reply, phoneNumberId, salonId);
      return { replyMessage: reply.bodyText, state: ConversationState.START };
    }

    return { replyMessage: '', state: conversation.state };
  }

  /**
   * Handles free-text feedback note typed while in `COLLECT_FEEDBACK_NOTE` state.
   */
  async handleTypedNote(ctx: ActionContext): Promise<ActionResult> {
    const { input, salon, salonId, cleanNumber, phoneNumberId, conversation, user } = ctx;
    const comment = input.trim().slice(0, 1000);
    const appointment = await this.resolveCompletedAppointment(ctx);

    if (!appointment || !comment) {
      await this.session.updateConversationState(conversation.id, ConversationState.START, null);
      return { replyMessage: '', state: ConversationState.START };
    }

    const claimed = await this.prisma.appointmentFeedback.updateMany({
      where: {
        appointmentId: appointment.id,
        salonId,
        sentiment: { not: FeedbackSentiment.POSITIVE },
        comment: null,
      },
      data: { comment },
    });

    await this.session.updateConversationState(conversation.id, ConversationState.START, null);

    if ((claimed?.count ?? 0) === 0) {
      return { replyMessage: '', state: ConversationState.START };
    }

    const updated = await this.prisma.appointmentFeedback.findUnique({
      where: { appointmentId: appointment.id },
    });
    if (updated) {
      this.emitFeedbackNotification(salonId, updated, user?.name);
    }

    const reply = this.templates.buildFeedbackRecordedReply(salon.name, true);
    await this.sendMessage(cleanNumber, reply, phoneNumberId, salonId);
    return { replyMessage: reply.bodyText, state: ConversationState.START };
  }
}
