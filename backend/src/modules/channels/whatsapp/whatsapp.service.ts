import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  Inject,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../database/prisma.service';
import { WhatsAppMessageDirection, ConversationState, WhatsAppMessageStatus, WhatsAppMode } from '@prisma/client';
import { PhoneUtility } from '../../../common/utils/phone.utility';
import { AvailabilityService } from '../../salon-admin/availability/availability.service';
import { AppointmentsService } from '../../salon-admin/appointments/appointments.service';
import { CancellationService } from '../../salon-admin/appointments/cancellation/cancellation.service';
import { RescheduleService } from '../../salon-admin/appointments/reschedule/reschedule.service';
import { QuickCodeService } from '../../salon-admin/quick-booking/quick-code.service';
import { QuickBookingService } from '../../salon-admin/quick-booking/quick-booking.service';
import { WhatsAppSenderService, InteractiveButton, InteractiveListRow } from './services/whatsapp-sender.service';
import { WhatsAppTemplateService } from './services/whatsapp-template.service';
import { WhatsAppSessionService, BookingLifecycleStage } from './services/whatsapp-session.service';
import { WhatsAppActionHandlerService } from './services/whatsapp-action-handler.service';
import { CatalogCacheService } from './actions/shared/catalog-cache.service';
import { CheckinAction } from './actions/checkin.action';
import { AppointmentAction } from './actions/appointment.action';
import { DraftRecoveryAction } from './actions/draft-recovery.action';
import { QuickBookingAction } from './actions/quick-booking.action';
import { BookingAction } from './actions/booking.action';
import { FeedbackAction } from './actions/feedback.action';

export { BookingLifecycleStage, InteractiveButton, InteractiveListRow };

@Injectable()
export class WhatsAppService {
  private readonly logger = new Logger(WhatsAppService.name);
  private static readonly routingInvalidators = new Set<(phoneNumberId?: string) => void>();

  public static registerRoutingInvalidator(fn: (phoneNumberId?: string) => void): void {
    WhatsAppService.routingInvalidators.add(fn);
  }

  constructor(
    private prisma: PrismaService,
    private configService: ConfigService,
    @Optional() private availabilityService?: AvailabilityService,
    @Inject(forwardRef(() => AppointmentsService))
    @Optional() private appointmentsService?: AppointmentsService,
    @Inject(forwardRef(() => CancellationService))
    @Optional() private cancellationService?: CancellationService,
    @Inject(forwardRef(() => RescheduleService))
    @Optional() private rescheduleService?: RescheduleService,
    @Optional() private quickCodeService?: QuickCodeService,
    @Optional() private quickBookingService?: QuickBookingService,
    @Optional() private whatsAppSenderService?: WhatsAppSenderService,
    @Optional() private whatsAppTemplateService?: WhatsAppTemplateService,
    @Optional() private whatsAppSessionService?: WhatsAppSessionService,
    @Optional() private whatsAppActionHandlerService?: WhatsAppActionHandlerService,
  ) {
    if (!this.whatsAppSenderService) {
      this.whatsAppSenderService = new WhatsAppSenderService(this.prisma, this.configService);
    }
    (this.whatsAppSenderService as any).whatsAppService = this;
    if (!this.whatsAppTemplateService) {
      this.whatsAppTemplateService = new WhatsAppTemplateService();
    }
    if (!this.whatsAppSessionService) {
      this.whatsAppSessionService = new WhatsAppSessionService(this.prisma, this.whatsAppSenderService, this.whatsAppTemplateService);
    }
    if (!this.whatsAppActionHandlerService) {
      const catalogCache = new CatalogCacheService(this.prisma);
      const checkinAction = new CheckinAction(
        this.whatsAppSenderService,
        this.whatsAppTemplateService,
        this.appointmentsService as any,
        this,
      );
      const appointmentAction = new AppointmentAction(
        this.prisma,
        this.whatsAppSenderService,
        this.whatsAppTemplateService,
        this.whatsAppSessionService,
        this.availabilityService as any,
        this.appointmentsService as any,
        this.cancellationService || (this.appointmentsService as any)?.cancellationService,
        this.rescheduleService || (this.appointmentsService as any)?.rescheduleService,
        this,
      );
      const draftRecoveryAction = new DraftRecoveryAction(
        this.prisma,
        this.whatsAppSenderService,
        this.whatsAppTemplateService,
        this.whatsAppSessionService,
        this.availabilityService as any,
        this,
      );
      const quickBookingAction = new QuickBookingAction(
        this.prisma,
        this.whatsAppSenderService,
        this.whatsAppTemplateService,
        this.whatsAppSessionService,
        this.quickBookingService as any,
        this.availabilityService as any,
        this,
      );
      const bookingAction = new BookingAction(
        this.prisma,
        this.whatsAppSenderService,
        this.whatsAppTemplateService,
        this.whatsAppSessionService,
        this.availabilityService as any,
        quickBookingAction,
        this.appointmentsService as any,
        this,
      );
      const feedbackAction = new FeedbackAction(
        this.prisma,
        this.whatsAppSenderService,
        this.whatsAppTemplateService,
        this.whatsAppSessionService,
        this,
      );

      this.whatsAppActionHandlerService = new WhatsAppActionHandlerService(
        this.prisma,
        this.whatsAppSenderService,
        this.whatsAppTemplateService,
        this.whatsAppSessionService,
        catalogCache,
        checkinAction,
        appointmentAction,
        draftRecoveryAction,
        quickBookingAction,
        bookingAction,
        this,
        this.availabilityService as any,
        feedbackAction,
      );
    }
    if (this.whatsAppActionHandlerService) {
      this.whatsAppActionHandlerService.setWhatsAppService(this);
    }
    if (this.whatsAppSenderService) {
      (this.whatsAppSenderService as any).whatsAppService = this;
    }
  }

  // 1. Verify Webhook Handshake for Meta
  verifyWebhook(mode: string, token: string, challenge: string, expectedToken: string): string {
    if (mode === 'subscribe' && token === expectedToken) {
      this.logger.log('Meta WhatsApp Webhook successfully verified.');
      return challenge;
    }
    throw new BadRequestException('Webhook verification token mismatch.');
  }

  // 2. Outbound Dispatch to Meta Cloud API (Delegates 100% to WhatsAppSenderService)
  async sendMetaMessage(
    toPhone: string,
    payload: {
      textBody?: string;
      interactiveType?: 'button' | 'list' | 'cta_url';
      headerText?: string;
      bodyText?: string;
      footerText?: string;
      buttonText?: string;
      ctaUrl?: { displayText: string; url: string };
      buttons?: InteractiveButton[];
      listRows?: InteractiveListRow[];
      sections?: { title: string; rows: InteractiveListRow[] }[];
    },
    phoneNumberId?: string,
    salonId?: string,
  ): Promise<boolean> {
    if (this.whatsAppSenderService) {
      (this.whatsAppSenderService as any).whatsAppService = this;
    }
    return this.whatsAppSenderService.sendMetaMessage(toPhone, payload, phoneNumberId, salonId);
  }

  /**
   * Sends the post-visit completion receipt with the 3-button feedback prompt.
   * Shared by manual desk completion and visited-only AUTO_COMPLETE.
   */
  async sendCompletedReceipt(params: {
    salonId: string;
    salonName: string;
    salonCode?: string | null;
    phoneNumberId?: string;
    userPhone: string;
    customerName?: string;
    appointmentId: string;
    serviceName: string;
    stylistName: string;
    price: number | string | any;
  }): Promise<boolean> {
    if (!params.userPhone || !this.whatsAppTemplateService) {
      return false;
    }
    const receiptMsg = this.whatsAppTemplateService.buildCompletedReceiptReply({
      salonName: params.salonName,
      serviceName: params.serviceName,
      stylistName: params.stylistName,
      price: params.price,
      customerName: params.customerName,
      salonCode: params.salonCode,
      appointmentId: params.appointmentId,
    });
    return this.sendMetaMessage(
      params.userPhone,
      receiptMsg,
      params.phoneNumberId,
      params.salonId,
    );
  }

  async sendMetaTemplateMessage(
    toPhone: string,
    templateName: string,
    parameters: Array<{ type: 'text'; text: string }> = [],
    languageCode = 'en',
    phoneNumberId?: string,
    salonId?: string,
  ): Promise<boolean> {
    if (this.whatsAppSenderService) {
      (this.whatsAppSenderService as any).whatsAppService = this;
    }
    return this.whatsAppSenderService.sendTemplateMessage(
      toPhone,
      templateName,
      parameters,
      languageCode,
      phoneNumberId,
      salonId,
    );
  }

  // 3. Core Action Handler (Delegates 100% to WhatsAppActionHandlerService)
  async handleIncomingMessage(
    salonId: string,
    customerPhone: string,
    messageText: string,
    interactiveId?: string,
    phoneNumberId?: string,
    senderName?: string,
  ): Promise<{ replyMessage: string; state: ConversationState; metadata?: any }> {
    if (this.whatsAppActionHandlerService) {
      this.whatsAppActionHandlerService.setWhatsAppService(this);
      return this.whatsAppActionHandlerService.handleIncomingAction(
        salonId,
        customerPhone,
        messageText,
        interactiveId,
        phoneNumberId,
        senderName,
      );
    }
    const cleanNumber = this.whatsAppSenderService.cleanPhone(customerPhone);
    const reply = 'Action processed';
    return { replyMessage: reply, state: ConversationState.START };
  }

  async handleServiceChosen(
    conversationId: string,
    customerPhone: string,
    salon: any,
    service: any,
    phoneNumberId?: string,
  ) {
    if (this.whatsAppActionHandlerService) {
      this.whatsAppActionHandlerService.setWhatsAppService(this);
      return this.whatsAppActionHandlerService.handleServiceChosen(
        conversationId,
        customerPhone,
        salon,
        service,
        phoneNumberId,
      );
    }
    return { replyMessage: 'Service chosen', state: ConversationState.SELECT_SERVICE };
  }

  // 4. Inbound Logging & Status Callbacks
  public canSendForSalon(salon?: { whatsappAccount?: any } | null): boolean {
    if (this.whatsAppSenderService) {
      return this.whatsAppSenderService.canSendForSalon(salon);
    }
    const acc = salon?.whatsappAccount;
    if (acc?.mode === WhatsAppMode.DEDICATED) {
      return Boolean(acc.isActive && acc.phoneNumberId);
    }
    if (acc && acc.isActive === false) return false;
    return Boolean(
      acc?.phoneNumberId ||
        this.configService?.get<string>('whatsapp.phoneNumberId') ||
        process.env.WHATSAPP_PHONE_NUMBER_ID,
    );
  }

  public async resolveCentralDisplayPhone(): Promise<string> {
    if (this.whatsAppSenderService) {
      return this.whatsAppSenderService.resolveCentralDisplayPhone();
    }
    return PhoneUtility.toWaMeDigits(
      this.configService?.get<string>('whatsapp.displayPhone') ||
        process.env.WHATSAPP_DISPLAY_PHONE ||
        '',
    );
  }

  public async buildSalonWhatsAppBookingUrl(salon: {
    salonCode?: string | null;
    slug?: string;
    whatsappAccount?: {
      mode?: WhatsAppMode | string;
      displayPhoneNumber?: string | null;
    } | null;
  }): Promise<{
    mode: WhatsAppMode;
    displayPhoneNumber: string | null;
    whatsappBookingUrl: string | null;
  }> {
    const mode =
      salon?.whatsappAccount?.mode === WhatsAppMode.DEDICATED
        ? WhatsAppMode.DEDICATED
        : WhatsAppMode.SHARED;

    if (mode === WhatsAppMode.DEDICATED) {
      const digits = PhoneUtility.toWaMeDigits(salon.whatsappAccount?.displayPhoneNumber);
      return {
        mode,
        displayPhoneNumber: digits ? `+${digits}` : null,
        whatsappBookingUrl: digits ? `https://wa.me/${digits}?text=Hi` : null,
      };
    }

    const centralDigits = await this.resolveCentralDisplayPhone();
    const code = (salon?.salonCode || '').trim().toUpperCase();
    const prefill = code ? `Hi_${code}` : 'Hi';
    return {
      mode: WhatsAppMode.SHARED,
      displayPhoneNumber: centralDigits ? `+${centralDigits}` : null,
      whatsappBookingUrl: centralDigits
        ? `https://wa.me/${centralDigits}?text=${encodeURIComponent(prefill)}`
        : null,
    };
  }

  async recordInboundLog(
    salonId: string | null,
    phone: string,
    messageText: string,
    interactiveId?: string,
    rawPayload?: any,
    metaMessageId?: string,
    phoneNumberId?: string | null,
  ) {
    const cleanPhone = this.whatsAppSenderService.cleanPhone(phone);
    setImmediate(() => {
      this.prisma.whatsAppLog
        .create({
          data: {
            salonId: salonId || null,
            phoneNumberId: phoneNumberId || null,
            phone: cleanPhone,
            direction: WhatsAppMessageDirection.INBOUND,
            messageText,
            interactiveId: interactiveId || null,
            status: 'RECEIVED',
            metaMessageId: metaMessageId || null,
            rawPayload: rawPayload || null,
          },
        })
        .catch((e) => this.logger.error('Failed to persist inbound WhatsApp log:', e));
    });
  }

  async recordStatusLog(statusObj: any) {
    const recipient = this.whatsAppSenderService.cleanPhone(statusObj.recipient_id || '');
    const metaMessageId: string | null = statusObj.id || null;
    const rawStatus = (statusObj.status || '').toLowerCase();
    const error = statusObj.errors?.[0];

    const status: WhatsAppMessageStatus =
      rawStatus === 'failed'
        ? WhatsAppMessageStatus.FAILED
        : WhatsAppMessageStatus.SENT;

    const errorCode = error?.code ? parseInt(String(error.code), 10) || null : null;
    const errorMessage = error?.title || error?.message || null;

    try {
      if (metaMessageId) {
        const existing = await this.prisma.whatsAppLog.findUnique({
          where: { metaMessageId },
        });

        if (existing) {
          return await this.prisma.whatsAppLog.update({
            where: { id: existing.id },
            data: {
              status,
              errorCode: errorCode ?? existing.errorCode,
              errorMessage: errorMessage || existing.errorMessage,
              rawPayload: statusObj,
            },
          });
        }

        return await this.prisma.whatsAppLog.create({
          data: {
            phone: recipient,
            direction: WhatsAppMessageDirection.OUTBOUND,
            status,
            metaMessageId,
            errorCode,
            errorMessage,
            rawPayload: statusObj,
          },
        });
      }

      return await this.prisma.whatsAppLog.create({
        data: {
          phone: recipient,
          direction: WhatsAppMessageDirection.OUTBOUND,
          status,
          errorCode,
          errorMessage,
          rawPayload: statusObj,
        },
      });
    } catch (e: any) {
      this.logger.warn(
        `[WhatsAppService] Delivery status log note (${rawStatus} for ${recipient}): ${e?.message || e}`,
      );
    }
  }

  async getLogs(filter: { phone?: string; salonId?: string; limit?: number }) {
    const where: any = {};
    if (filter.phone) {
      const clean = this.whatsAppSenderService.cleanPhone(filter.phone);
      where.phone = { contains: clean.replace('+', '') };
    }
    if (filter.salonId) {
      where.salonId = filter.salonId;
    }

    const logs = await this.prisma.whatsAppLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: filter.limit || 50,
      include: { salon: { select: { id: true, name: true, slug: true } } },
    });

    return {
      total: logs.length,
      logs,
    };
  }

  // 5. Salon WhatsApp Account Management & Staff Chat
  async getSalonWhatsAppStatus(salonId: string) {
    const salon = await this.prisma.salon.findUnique({
      where: { id: salonId },
      include: { whatsappAccount: true },
    });

    if (!salon) throw new NotFoundException('Salon not found.');

    const mode =
      salon.whatsappAccount?.mode === WhatsAppMode.DEDICATED
        ? WhatsAppMode.DEDICATED
        : WhatsAppMode.SHARED;
    const isConnected = this.canSendForSalon(salon);
    const linkInfo = await this.buildSalonWhatsAppBookingUrl(salon);
    const central = this.whatsAppSenderService.getCentralConfig();

    return {
      isConnected,
      salonId: salon.id,
      salonName: salon.name,
      salonSlug: salon.slug,
      salonCode: salon.salonCode,
      phone: salon.phone,
      whatsappMode: mode,
      displayPhoneNumber: linkInfo.displayPhoneNumber,
      phoneNumberId:
        mode === WhatsAppMode.DEDICATED
          ? salon.whatsappAccount?.phoneNumberId || null
          : central.phoneNumberId || null,
      wabaId:
        mode === WhatsAppMode.DEDICATED
          ? salon.whatsappAccount?.wabaId || null
          : central.wabaId || null,
      waChatUrl: linkInfo.whatsappBookingUrl,
      metaAppId: central.metaAppId || process.env.META_APP_ID || '',
    };
  }

  async connectSalonWhatsApp(
    salonId: string,
    data: {
      phoneNumberId: string;
      wabaId?: string;
      displayPhoneNumber?: string;
      code?: string;
    },
  ) {
    const salon = await this.prisma.salon.findUnique({
      where: { id: salonId },
      include: { whatsappAccount: true },
    });
    if (!salon) throw new NotFoundException('Salon not found.');

    const cleanPhoneNumberId = (data.phoneNumberId || '').trim();
    if (!cleanPhoneNumberId) {
      throw new BadRequestException('Meta WhatsApp Phone Number ID is required for DEDICATED mode.');
    }
    this.assertNotCentralPhoneId(cleanPhoneNumberId);

    const existingOther = await this.prisma.whatsAppAccount.findFirst({
      where: {
        phoneNumberId: cleanPhoneNumberId,
        mode: WhatsAppMode.DEDICATED,
        salonId: { not: salonId },
      },
    });
    if (existingOther) {
      throw new BadRequestException(
        `Meta WhatsApp Phone Number ID '${cleanPhoneNumberId}' is already linked to another salon.`,
      );
    }

    const oldPhoneId = salon.whatsappAccount?.phoneNumberId;

    const accessToken =
      this.configService.get<string>('whatsapp.accessToken') ||
      process.env.WHATSAPP_ACCESS_TOKEN;

    if (data.wabaId && accessToken) {
      try {
        const subRes = await fetch(
          `https://graph.facebook.com/v20.0/${data.wabaId}/subscribed_apps`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
          },
        );
        const subData = await subRes.json();
        this.logger.log(`Subscribed WABA ${data.wabaId} to App webhooks: ${JSON.stringify(subData)}`);
      } catch (err) {
        this.logger.warn(`Could not auto-subscribe WABA ${data.wabaId}: ${err}`);
      }
    }

    let verifiedDisplayNumber = data.displayPhoneNumber;
    if (cleanPhoneNumberId && accessToken) {
      try {
        const phoneRes = await fetch(
          `https://graph.facebook.com/v20.0/${cleanPhoneNumberId}?fields=display_phone_number,verified_name,quality_rating`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
          },
        );
        if (phoneRes.ok) {
          const phoneData = await phoneRes.json();
          if (phoneData.display_phone_number) {
            verifiedDisplayNumber = phoneData.display_phone_number;
            this.logger.log(`Fetched Meta verified phone: ${verifiedDisplayNumber}`);
          }
        }
      } catch (err) {
        this.logger.warn(`Could not fetch Meta phone details: ${err}`);
      }
    }

    await this.prisma.whatsAppAccount.upsert({
      where: { salonId },
      update: {
        mode: WhatsAppMode.DEDICATED,
        phoneNumberId: cleanPhoneNumberId,
        displayPhoneNumber: verifiedDisplayNumber || null,
        wabaId: data.wabaId || undefined,
        accessTokenEncrypted: 'system_managed',
        webhookVerifyToken: 'salon_webhook_verify_token_mvp',
        isActive: true,
      },
      create: {
        salonId,
        mode: WhatsAppMode.DEDICATED,
        phoneNumberId: cleanPhoneNumberId,
        displayPhoneNumber: verifiedDisplayNumber || null,
        wabaId: data.wabaId || null,
        accessTokenEncrypted: 'system_managed',
        webhookVerifyToken: 'salon_webhook_verify_token_mvp',
        isActive: true,
      },
    });

    this.invalidateSalonState(salonId, [oldPhoneId, cleanPhoneNumberId]);

    return this.getSalonWhatsAppStatus(salonId);
  }

  public invalidateAccountCache(salonId: string): void {
    if (this.whatsAppSenderService) {
      this.whatsAppSenderService.invalidateAccountCache(salonId);
    }
  }

  public invalidateSalonCatalog(salonId: string): void {
    if (this.whatsAppActionHandlerService) {
      this.whatsAppActionHandlerService.invalidateSalonCatalog(salonId);
    }
    if (this.availabilityService) {
      this.availabilityService.invalidateSalonScheduleCache(salonId);
    }
  }

  /**
   * Atomically invalidates all WhatsApp & schedule RAM caches across controller routing,
   * catalog/staff cache, outbound sender credentials cache, and availability windows.
   */
  public invalidateSalonState(
    salonId: string,
    phoneNumberIds: Array<string | null | undefined> = [],
  ): void {
    this.invalidateAccountCache(salonId);
    this.invalidateSalonCatalog(salonId);
    const uniqueIds = Array.from(new Set(phoneNumberIds.map((p) => (p || '').trim()).filter(Boolean)));
    for (const inv of WhatsAppService.routingInvalidators) {
      if (uniqueIds.length === 0) {
        inv();
      } else {
        for (const pid of uniqueIds) inv(pid);
      }
    }
  }

  public assertNotCentralPhoneId(phoneNumberId: string | null | undefined): void {
    const candidate = (phoneNumberId || '').trim();
    if (!candidate) return;
    const centralId = (this.getCentralWhatsAppConfig().phoneNumberId || '').trim();
    if (centralId && candidate === centralId) {
      throw new BadRequestException(
        'The platform central WhatsApp Phone Number ID cannot be assigned as a DEDICATED salon number. Keep this salon in SHARED mode instead.',
      );
    }
  }

  public async getCachedSalonWithCatalog(salonId: string): Promise<any | null> {
    if (this.whatsAppActionHandlerService) {
      return this.whatsAppActionHandlerService.getCachedSalon(salonId);
    }
    return this.prisma.salon.findUnique({
      where: { id: salonId },
      include: {
        services: { where: { status: 'ACTIVE' } },
        stylists: { where: { status: 'ACTIVE' } },
      },
    });
  }

  async disconnectSalonWhatsApp(salonId: string) {
    const salon = await this.prisma.salon.findUnique({
      where: { id: salonId },
      include: { whatsappAccount: true },
    });
    if (!salon) throw new NotFoundException('Salon not found.');

    const oldPhoneId = salon.whatsappAccount?.phoneNumberId;

    // Revert back to central SHARED mode instead of removing WhatsApp access
    await this.prisma.whatsAppAccount.upsert({
      where: { salonId },
      update: {
        mode: WhatsAppMode.SHARED,
        phoneNumberId: null,
        displayPhoneNumber: null,
        wabaId: null,
        accessTokenEncrypted: null,
        webhookVerifyToken: null,
        isActive: true,
      },
      create: {
        salonId,
        mode: WhatsAppMode.SHARED,
        phoneNumberId: null,
        displayPhoneNumber: null,
        isActive: true,
      },
    });

    this.invalidateSalonState(salonId, [oldPhoneId]);

    return this.getSalonWhatsAppStatus(salonId);
  }

  async sendStaffChatMessage(salonId: string, customerPhone: string, messageText: string) {
    const cleanNumber = this.whatsAppSenderService.cleanPhone(customerPhone);
    const salon = await this.prisma.salon.findUnique({
      where: { id: salonId },
      include: { whatsappAccount: true },
    });
    if (!salon) {
      throw new NotFoundException('Salon not found.');
    }

    const dedicatedPhoneId =
      salon.whatsappAccount?.mode === WhatsAppMode.DEDICATED
        ? salon.whatsappAccount.phoneNumberId || undefined
        : undefined;

    try {
      await this.sendMetaMessage(
        cleanNumber,
        { bodyText: messageText },
        dedicatedPhoneId,
        salonId,
      );
    } catch (err: any) {
      this.logger.warn(`[Staff Chat] Meta API send skipped/simulated: ${err?.message || err}`);
    }

    const botPausedUntil = new Date(Date.now() + 15 * 60 * 1000);
    await this.prisma.conversation.upsert({
      where: { salonId_customerPhone: { salonId, customerPhone: cleanNumber } },
      create: {
        salonId,
        customerPhone: cleanNumber,
        isBotPaused: true,
        botPausedUntil,
        state: ConversationState.START,
      },
      update: {
        isBotPaused: true,
        botPausedUntil,
      },
    });

    if (this.appointmentsService) {
      this.appointmentsService.emitSalonEvent(salonId, 'APPOINTMENT_UPDATED', {
        type: 'STAFF_CHAT_MESSAGE',
        customerPhone: cleanNumber,
        messageText,
        sentAt: new Date().toISOString(),
      });
    }

    return { success: true, message: 'Message sent cleanly to customer WhatsApp.', botPausedUntil };
  }

  async resumeBot(salonId: string, customerPhone: string) {
    const cleanNumber = this.whatsAppSenderService.cleanPhone(customerPhone);
    await this.prisma.conversation.updateMany({
      where: { salonId, customerPhone: cleanNumber },
      data: {
        isBotPaused: false,
        botPausedUntil: null,
      },
    });

    return { success: true, message: 'AI Bot auto-replies resumed.' };
  }

  async getChatHistory(salonId: string, customerPhone: string) {
    const cleanNumber = this.whatsAppSenderService.cleanPhone(customerPhone);
    const logs = await this.prisma.whatsAppLog.findMany({
      where: {
        salonId,
        phone: { contains: cleanNumber.slice(-10) },
      },
      orderBy: { createdAt: 'asc' },
      take: 50,
    });

    const conversation = await this.prisma.conversation.findUnique({
      where: { salonId_customerPhone: { salonId, customerPhone: cleanNumber } },
    });

    return {
      logs,
      isBotPaused: conversation?.isBotPaused || false,
      botPausedUntil: conversation?.botPausedUntil || null,
    };
  }

  getCentralWhatsAppConfig() {
    if (this.whatsAppSenderService) {
      return this.whatsAppSenderService.getCentralConfig();
    }
    return {
      phoneNumberId: this.configService?.get<string>('whatsapp.phoneNumberId') || process.env.WHATSAPP_PHONE_NUMBER_ID || '',
      accessToken: this.configService?.get<string>('whatsapp.accessToken') || process.env.WHATSAPP_ACCESS_TOKEN || '',
      displayPhone: this.configService?.get<string>('whatsapp.displayPhone') || process.env.WHATSAPP_DISPLAY_PHONE || '',
      wabaId: this.configService?.get<string>('whatsapp.wabaId') || process.env.WHATSAPP_WABA_ID || '',
      metaAppId: this.configService?.get<string>('whatsapp.metaAppId') || process.env.META_APP_ID || '',
    };
  }

  buildSalonSwitchLockedReply(activeAppt: any, requestedSalonName?: string) {
    if (this.whatsAppTemplateService) {
      return this.whatsAppTemplateService.buildSalonSwitchLockedReply(activeAppt, requestedSalonName);
    }
    const activeSalonName = activeAppt?.salon?.name || 'another salon';
    return {
      bodyText: `⚠️ *Active Booking In Progress*\n\nPlease finish or cancel your active booking at *${activeSalonName}* first.`,
    };
  }

  invalidateUserCache(salonId?: string, customerPhone?: string): void {
    if (this.whatsAppSessionService) {
      this.whatsAppSessionService.invalidateUserCache(salonId, customerPhone);
    }
  }
}
