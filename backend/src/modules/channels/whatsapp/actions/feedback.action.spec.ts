import {
  AppointmentStatus,
  ConversationState,
  FeedbackReason,
  FeedbackSentiment,
  FeedbackStatus,
} from '@prisma/client';
import { FeedbackAction } from './feedback.action';
import { WhatsAppButtonId } from '../services/whatsapp-sender.service';
import { WhatsAppTemplateService } from '../services/whatsapp-template.service';

describe('FeedbackAction (One-Time Lock & Anti-Waste)', () => {
  const templates = new WhatsAppTemplateService();

  const buildHarness = (overrides?: {
    salon?: any;
    appointment?: any;
    existingFeedback?: any;
    createRejectError?: any;
    updateManyCount?: number;
    state?: ConversationState;
    activeAppointmentId?: string | null;
  }) => {
    let feedbackRecord = overrides?.existingFeedback ?? null;

    const prisma: any = {
      appointment: {
        findFirst: jest.fn().mockResolvedValue(
          overrides?.appointment === undefined
            ? {
                id: 'appt-1',
                salonId: 'salon-1',
                stylistId: 'stylist-1',
                salonUserId: 'su-1',
                serviceNameSnapshot: 'Haircut',
                stylist: { id: 'stylist-1', name: 'Aman' },
                service: { name: 'Haircut' },
              }
            : overrides.appointment,
        ),
      },
      appointmentFeedback: {
        findUnique: jest.fn().mockImplementation(async () => feedbackRecord),
        create: jest.fn().mockImplementation(async ({ data }) => {
          if (overrides?.createRejectError) {
            throw overrides.createRejectError;
          }
          feedbackRecord = {
            id: 'fb-1',
            comment: null,
            reasonTag: null,
            createdAt: new Date('2027-01-01T00:00:00Z'),
            ...data,
          };
          return feedbackRecord;
        }),
        updateMany: jest.fn().mockImplementation(async ({ data }) => {
          const count = overrides?.updateManyCount ?? 1;
          if (count > 0 && feedbackRecord) {
            feedbackRecord = { ...feedbackRecord, ...data };
          }
          return { count };
        }),
      },
    };

    const sender: any = { sendMetaMessage: jest.fn().mockResolvedValue(true) };
    const session: any = { updateConversationState: jest.fn().mockResolvedValue({}) };
    const whatsAppService: any = { sendMetaMessage: jest.fn().mockResolvedValue(true) };
    const eventsService: any = { emitSalonEvent: jest.fn() };

    const action = new FeedbackAction(
      prisma,
      sender,
      templates,
      session,
      whatsAppService,
      eventsService,
    );

    const ctx: any = {
      salonId: 'salon-1',
      customerPhone: '+919999999999',
      cleanNumber: '919999999999',
      input: WhatsAppButtonId.FEEDBACK_GREAT,
      normalizedInput: 'btn_feedback_great',
      salon: {
        id: 'salon-1',
        name: 'Royal Cuts',
        salonCode: 'ROY1',
        googleMapsUrl: 'https://maps.google.com/?q=22.7196,75.8577',
        googleReviewUrl: null,
        ...(overrides?.salon || {}),
      },
      user: { id: 'user-1', name: 'Trilok' },
      salonUser: { id: 'su-1' },
      conversation: {
        id: 'conv-1',
        state: overrides?.state || ConversationState.START,
        activeAppointmentId: overrides?.activeAppointmentId ?? null,
      },
      activeAppointment: null,
      targetAppointment: null,
      pendingAppointment: null,
      explicitAppointmentId: 'appt-1',
      phoneNumberId: 'phone-1',
      senderName: 'Trilok',
      tz: 'Asia/Kolkata',
    };

    return { action, prisma, session, whatsAppService, eventsService, ctx };
  };

  it('stores 5★ POSITIVE and sends cta_url when salon.googleReviewUrl is configured', async () => {
    const { action, prisma, session, whatsAppService, ctx } = buildHarness({
      salon: { googleReviewUrl: 'https://g.page/r/royal-cuts/review' },
    });

    const result = await action.handleButton(ctx);

    expect(prisma.appointmentFeedback.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          salonId: 'salon-1',
          appointmentId: 'appt-1',
          rating: 5,
          sentiment: FeedbackSentiment.POSITIVE,
          status: FeedbackStatus.SUBMITTED,
          googleReviewSent: true,
        }),
      }),
    );
    expect(session.updateConversationState).toHaveBeenCalledWith(
      'conv-1',
      ConversationState.START,
      null,
    );
    expect(whatsAppService.sendMetaMessage).toHaveBeenCalledWith(
      '919999999999',
      expect.objectContaining({
        interactiveType: 'cta_url',
        ctaUrl: {
          displayText: '⭐ Google Review',
          url: 'https://g.page/r/royal-cuts/review',
        },
      }),
      'phone-1',
      'salon-1',
    );
    expect(result.state).toBe(ConversationState.START);
  });

  it('never falls back to googleMapsUrl GPS link when googleReviewUrl is unset', async () => {
    const { action, prisma, whatsAppService, ctx } = buildHarness({
      salon: {
        googleMapsUrl: 'https://maps.google.com/?q=22.7196,75.8577',
        googleReviewUrl: null,
      },
    });

    await action.handleButton(ctx);

    expect(prisma.appointmentFeedback.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ googleReviewSent: false }),
      }),
    );
    const sentPayload = whatsAppService.sendMetaMessage.mock.calls[0][1];
    expect(sentPayload.interactiveType).toBe('button');
    expect(sentPayload.ctaUrl).toBeUndefined();
    expect(sentPayload.bodyText).not.toContain('maps.google.com');
  });

  it('silently ignores repeat or conflicting rating clicks with 0 WhatsApp messages sent', async () => {
    const { action, prisma, whatsAppService, eventsService, ctx } = buildHarness({
      existingFeedback: {
        id: 'fb-1',
        rating: 5,
        sentiment: FeedbackSentiment.POSITIVE,
        status: FeedbackStatus.SUBMITTED,
      },
    });
    ctx.input = WhatsAppButtonId.FEEDBACK_UNHAPPY;

    const result = await action.handleButton(ctx);

    expect(prisma.appointmentFeedback.create).not.toHaveBeenCalled();
    expect(whatsAppService.sendMetaMessage).not.toHaveBeenCalled();
    expect(eventsService.emitSalonEvent).not.toHaveBeenCalled();
    expect(result.replyMessage).toBe('');
  });

  it('handles parallel double-tap P2002 race atomically with 0 extra replies', async () => {
    const p2002Error: any = new Error('Unique constraint failed');
    p2002Error.code = 'P2002';

    const { action, whatsAppService, eventsService, ctx } = buildHarness({
      createRejectError: p2002Error,
    });
    ctx.input = WhatsAppButtonId.FEEDBACK_BETTER;

    const result = await action.handleButton(ctx);

    expect(whatsAppService.sendMetaMessage).not.toHaveBeenCalled();
    expect(eventsService.emitSalonEvent).not.toHaveBeenCalled();
    expect(result.replyMessage).toBe('');
  });

  it('handles Could Be Better (3★) and enters COLLECT_FEEDBACK_NOTE with follow-up tags', async () => {
    const { action, prisma, session, whatsAppService, ctx } = buildHarness();
    ctx.input = WhatsAppButtonId.FEEDBACK_BETTER;

    const result = await action.handleButton(ctx);

    expect(prisma.appointmentFeedback.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          rating: 3,
          sentiment: FeedbackSentiment.NEUTRAL,
          status: FeedbackStatus.SUBMITTED,
        }),
      }),
    );
    expect(session.updateConversationState).toHaveBeenCalledWith(
      'conv-1',
      ConversationState.COLLECT_FEEDBACK_NOTE,
      'appt-1',
    );
    const payload = whatsAppService.sendMetaMessage.mock.calls[0][1];
    expect(payload.buttons).toHaveLength(3);
    expect(payload.buttons.map((b: any) => b.title)).toEqual([
      '⏳ Wait Time',
      '✂️ Service Quality',
      '💬 Type a Note',
    ]);
    expect(result.state).toBe(ConversationState.COLLECT_FEEDBACK_NOTE);
  });

  it('handles Not Happy (1★), sets NEEDS_ATTENTION, and emits owner SSE alerts', async () => {
    const { action, prisma, eventsService, ctx } = buildHarness();
    ctx.input = WhatsAppButtonId.FEEDBACK_UNHAPPY;

    await action.handleButton(ctx);

    expect(prisma.appointmentFeedback.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          rating: 1,
          sentiment: FeedbackSentiment.NEGATIVE,
          status: FeedbackStatus.NEEDS_ATTENTION,
        }),
      }),
    );
    expect(eventsService.emitSalonEvent).toHaveBeenCalledWith(
      'salon-1',
      'FEEDBACK_RECEIVED',
      expect.objectContaining({ sentiment: FeedbackSentiment.NEGATIVE }),
    );
    expect(eventsService.emitSalonEvent).toHaveBeenCalledWith(
      'salon-1',
      'NOTIFICATIONS_UPDATED',
      expect.objectContaining({ type: 'FEEDBACK_NEEDS_ATTENTION' }),
    );
  });

  it('silently ignores duplicate or disallowed Step-2 tag clicks when atomic claim fails', async () => {
    const { action, prisma, whatsAppService, ctx } = buildHarness({
      updateManyCount: 0,
      existingFeedback: {
        id: 'fb-1',
        rating: 3,
        sentiment: FeedbackSentiment.NEUTRAL,
        reasonTag: FeedbackReason.WAIT_TIME,
      },
    });
    ctx.input = WhatsAppButtonId.FEEDBACK_TAG_QUALITY;

    const result = await action.handleButton(ctx);

    expect(prisma.appointmentFeedback.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          appointmentId: 'appt-1',
          sentiment: { not: FeedbackSentiment.POSITIVE },
          status: { not: FeedbackStatus.RESOLVED },
          reasonTag: null,
          comment: null,
        }),
      }),
    );
    expect(whatsAppService.sendMetaMessage).not.toHaveBeenCalled();
    expect(result.replyMessage).toBe('');
  });

  it('records typed comment in COLLECT_FEEDBACK_NOTE atomically and resets conversation to START', async () => {
    const { action, prisma, session, whatsAppService, ctx } = buildHarness({
      state: ConversationState.COLLECT_FEEDBACK_NOTE,
      activeAppointmentId: 'appt-1',
      existingFeedback: {
        id: 'fb-1',
        rating: 1,
        sentiment: FeedbackSentiment.NEGATIVE,
        reasonTag: FeedbackReason.OTHER,
        comment: null,
      },
    });
    ctx.input = 'Waited 25 minutes past my slot time';
    ctx.explicitAppointmentId = undefined;

    const result = await action.handleTypedNote(ctx);

    expect(prisma.appointment.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'appt-1',
          salonId: 'salon-1',
          salonUser: { userId: 'user-1' },
          status: AppointmentStatus.COMPLETED,
        },
      }),
    );
    expect(prisma.appointmentFeedback.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          appointmentId: 'appt-1',
          salonId: 'salon-1',
          sentiment: { not: FeedbackSentiment.POSITIVE },
          comment: null,
        },
        data: {
          comment: 'Waited 25 minutes past my slot time',
        },
      }),
    );
    expect(session.updateConversationState).toHaveBeenCalledWith(
      'conv-1',
      ConversationState.START,
      null,
    );
    expect(whatsAppService.sendMetaMessage).toHaveBeenCalled();
    expect(result.state).toBe(ConversationState.START);
  });

  it('ignores feedback buttons silently when no matching COMPLETED appointment exists', async () => {
    const { action, prisma, whatsAppService, ctx } = buildHarness({
      appointment: null,
    });

    const result = await action.handleButton(ctx);

    expect(prisma.appointmentFeedback.create).not.toHaveBeenCalled();
    expect(whatsAppService.sendMetaMessage).not.toHaveBeenCalled();
    expect(result.replyMessage).toBe('');
  });
});
