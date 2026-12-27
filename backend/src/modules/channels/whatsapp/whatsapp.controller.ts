import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  Res,
  HttpStatus,
  Logger,
  UseGuards,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { Response } from 'express';
import { ConfigService } from '@nestjs/config';
import { WhatsAppService } from './whatsapp.service';
import { WhatsAppWebhookQueue } from './queues/whatsapp-webhook.queue';
import { Public } from '../../../common/decorators/public.decorator';
import { CurrentUser, AuthenticatedUser } from '../../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { PrismaService } from '../../../database/prisma.service';
import { AdminRole, ConversationState, WhatsAppMessageDirection, WhatsAppMode } from '@prisma/client';
import { PhoneUtility } from '../../../common/utils/phone.utility';
import { SalonCodeUtility, RESERVED_SALON_CODES } from '../../../common/utils/salon-code.utility';
import { ActionUtils } from './actions/shared/action-utils';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('whatsapp')
export class WhatsAppController {
  private readonly logger = new Logger(WhatsAppController.name);

  // In-memory instant deduplication ring buffer (Drops Meta retries in < 0.001ms, closing async DB commit race window)
  private static readonly seenMessageIds = new Map<string, number>();
  private static readonly DEDUP_TTL_MS = 10 * 60 * 1000; // 10 minutes
  private static readonly MAX_DEDUP_SIZE = 5000;

  // In-memory phone-to-salon routing cache (10 min TTL)
  // Eliminates 500ms remote DB query on every incoming WhatsApp webhook
  private static readonly phoneToSalonCache = new Map<string, { salon: any; cachedAt: number }>();
  private static readonly ROUTING_CACHE_TTL_MS = 10 * 60 * 1000;
  private static readonly MAX_ROUTING_CACHE_SIZE = 500;

  public static invalidateRouting(phoneNumberId?: string): void {
    if (phoneNumberId) {
      WhatsAppController.phoneToSalonCache.delete(phoneNumberId);
    } else {
      WhatsAppController.phoneToSalonCache.clear();
    }
  }

  private static isReservedKeyword(normalizedLower: string): boolean {
    return RESERVED_SALON_CODES.has((normalizedLower || '').trim().toUpperCase());
  }

  private async clearUserLastActiveSalon(
    params: { userId?: string; fromPhone?: string },
    expectedSalonId?: string,
  ): Promise<void> {
    if (params.userId) {
      await this.prisma.user
        .updateMany({
          where: {
            id: params.userId,
            ...(expectedSalonId ? { lastActiveSalonId: expectedSalonId } : {}),
          },
          data: { lastActiveSalonId: null },
        })
        .catch(() => {});
      return;
    }
    const variants = params.fromPhone ? PhoneUtility.queryVariants(params.fromPhone) : [];
    if (variants.length === 0) return;
    await this.prisma.user
      .updateMany({
        where: {
          phone: { in: variants },
          ...(expectedSalonId ? { lastActiveSalonId: expectedSalonId } : {}),
        },
        data: { lastActiveSalonId: null },
      })
      .catch(() => {});
  }

  private async evaluateSalonReadiness(salonId: string): Promise<{
    salon: any | null;
    exists: boolean;
    isActiveStatus: boolean;
    isReady: boolean;
  }> {
    let catalog: any = null;
    if (typeof this.whatsappService?.getCachedSalonWithCatalog === 'function') {
      catalog = await this.whatsappService.getCachedSalonWithCatalog(salonId);
    } else {
      catalog = await this.prisma.salon.findUnique({
        where: { id: salonId },
        include: {
          services: { where: { status: 'ACTIVE' } },
          stylists: { where: { status: 'ACTIVE' } },
        },
      });
    }

    if (!catalog) {
      return { salon: null, exists: false, isActiveStatus: false, isReady: false };
    }
    const servicesCount = Array.isArray(catalog.services) ? catalog.services.length : 0;
    const staffList = catalog.staff || catalog.stylists || [];
    const staffCount = Array.isArray(staffList) ? staffList.length : 0;
    const isActiveStatus = catalog.status === 'ACTIVE';
    return {
      salon: catalog,
      exists: true,
      isActiveStatus,
      isReady: isActiveStatus && servicesCount >= 1 && staffCount >= 1,
    };
  }

  private async upsertActiveSalonForUser(
    fromPhone: string,
    salonId: string,
    senderName?: string | null,
  ): Promise<void> {
    const canonicalPhone = PhoneUtility.normalizeToE164(fromPhone);
    if (!canonicalPhone) return;
    const variants = PhoneUtility.queryVariants(fromPhone);

    const existing = await this.prisma.user.findFirst({
      where: { phone: { in: variants } },
      orderBy: { createdAt: 'asc' },
      select: { id: true, name: true },
    });

    if (existing) {
      await this.prisma.user.update({
        where: { id: existing.id },
        data: {
          lastActiveSalonId: salonId,
          ...(senderName && (!existing.name || existing.name === 'WhatsApp Customer' || existing.name === 'Customer')
            ? { name: senderName }
            : {}),
        },
      });
    } else {
      await this.prisma.user.create({
        data: {
          phone: canonicalPhone,
          name: senderName || null,
          lastActiveSalonId: salonId,
        },
      });
    }
  }

  private async resolveCentralSwitchOrFallback(params: {
    fromPhone: string;
    senderName?: string | null;
    text: string;
    hasInteractiveId?: boolean;
    phoneNumberId?: string;
    isSimulator?: boolean;
  }): Promise<
    | { kind: 'routed'; salon: any }
    | { kind: 'reply'; logSalonId: string | null; payload: any }
  > {
    const { fromPhone, senderName, text, hasInteractiveId = false, phoneNumberId, isSimulator = false } = params;
    const normalizedText = (text || '').trim().toLowerCase();
    const userVariants = PhoneUtility.queryVariants(fromPhone);
    const existingUser = userVariants.length > 0
      ? await this.prisma.user.findFirst({
          where: { phone: { in: userVariants } },
          orderBy: { createdAt: 'asc' },
          include: {
            lastActiveSalon: {
              include: { whatsappAccount: true },
            },
          },
        })
      : null;

    // 1. Explicit Salon Code ("Hi_<CODE>" / "Hi <CODE>" / "book_<CODE>") OR standalone "<CODE>"
    // Skip completely when an interactive button/list ID was tapped so button titles never trigger code lookups.
    const explicitCmd = !hasInteractiveId
      ? SalonCodeUtility.parseExplicitCommand(text)
      : { matched: false, code: '' };
    const standaloneCode = !hasInteractiveId && !explicitCmd.matched
      ? SalonCodeUtility.parseStandaloneCode(text)
      : null;

    let allowStandaloneCodeLookup = Boolean(standaloneCode);
    if (allowStandaloneCodeLookup && existingUser?.lastActiveSalonId) {
      const activeConv = await this.prisma.conversation.findFirst({
        where: {
          salonId: existingUser.lastActiveSalonId,
          customerPhone: { in: userVariants },
        },
        orderBy: { updatedAt: 'desc' },
        select: { state: true },
      });
      if (
        activeConv?.state === ConversationState.COLLECT_NAME ||
        activeConv?.state === ConversationState.QUICK_BOOK_CODE
      ) {
        allowStandaloneCodeLookup = false;
      }
    }

    const candidateCode = explicitCmd.matched
      ? explicitCmd.code
      : allowStandaloneCodeLookup
        ? standaloneCode
        : null;

    if (candidateCode) {
      const matchedSalon = await this.prisma.salon.findFirst({
        where: { salonCode: { equals: candidateCode, mode: 'insensitive' } },
      });

      if (matchedSalon) {
        if (matchedSalon.status !== 'ACTIVE') {
          await this.clearUserLastActiveSalon({ userId: existingUser?.id, fromPhone }, matchedSalon.id);
          return {
            kind: 'reply',
            logSalonId: matchedSalon.id,
            payload: {
              textBody: `⚠️ *${matchedSalon.name}* (#${matchedSalon.salonCode}) is currently inactive/under setup.\n\nPlease reply with another active *Salon Code* to book.`,
            },
          };
        }

        const readiness = await this.evaluateSalonReadiness(matchedSalon.id);
        if (!readiness.isReady) {
          return {
            kind: 'reply',
            logSalonId: matchedSalon.id,
            payload: {
              textBody: `⚠️ *${matchedSalon.name}* (#${matchedSalon.salonCode}) is currently completing initial setup (services/stylists pending) and is not yet open for WhatsApp bookings.\n\nPlease reply with another active *Salon Code* to book elsewhere.`,
            },
          };
        }

        // Enforce active-booking lock: customer cannot switch salons until current active booking finishes or cancels
        if (existingUser?.id) {
          const lockingAppt = await ActionUtils.findActiveBookingLock(
            this.prisma,
            existingUser.id,
            matchedSalon.id,
          );
          if (lockingAppt) {
            return {
              kind: 'reply',
              logSalonId: lockingAppt.salonId,
              payload: this.whatsappService.buildSalonSwitchLockedReply(lockingAppt, matchedSalon.name),
            };
          }
        }

        await this.upsertActiveSalonForUser(fromPhone, matchedSalon.id, senderName).catch(() => {});
        this.logger.log(`[Meta Webhook] 🔀 Routed ${fromPhone} to salon "${matchedSalon.name}" (#${matchedSalon.salonCode})`);
        return { kind: 'routed', salon: matchedSalon };
      } else if (explicitCmd.matched) {
        return {
          kind: 'reply',
          logSalonId: null,
          payload: {
            textBody: `❌ *Salon Code Not Found*\n\nWe could not find any salon with code *${candidateCode}*.\n\nPlease check your *Salon Code* (e.g. *GLAMO01*) and reply again.`,
          },
        };
      }
    }

    // 2. Returning Customer Fallback: align to active booking's salon if needed, else User.lastActiveSalon
    if (existingUser?.id) {
      const lockingAppt = await ActionUtils.findActiveBookingLock(this.prisma, existingUser.id);
      if (lockingAppt?.salon && lockingAppt.salon.id !== existingUser.lastActiveSalon?.id) {
        const activeSalon = lockingAppt.salon;
        if (
          !isSimulator &&
          activeSalon.whatsappAccount?.mode === WhatsAppMode.DEDICATED &&
          activeSalon.whatsappAccount?.isActive &&
          activeSalon.whatsappAccount?.phoneNumberId &&
          activeSalon.whatsappAccount.phoneNumberId !== phoneNumberId
        ) {
          const dedicatedDigits = PhoneUtility.toWaMeDigits(activeSalon.whatsappAccount.displayPhoneNumber);
          const linkHint = dedicatedDigits
            ? `\n👉 Click here: https://wa.me/${dedicatedDigits}?text=Hi`
            : '';
          return {
            kind: 'reply',
            logSalonId: activeSalon.id,
            payload: {
              textBody: `ℹ️ You have an active booking at *${activeSalon.name}*, which uses its own dedicated WhatsApp number.${linkHint}`,
            },
          };
        }

        await this.upsertActiveSalonForUser(fromPhone, activeSalon.id, senderName).catch(() => {});
        return { kind: 'routed', salon: activeSalon };
      }
    }

    if (existingUser?.lastActiveSalon) {
      const remembered = existingUser.lastActiveSalon;
      const rememberedReadiness =
        remembered.status === 'ACTIVE'
          ? await this.evaluateSalonReadiness(remembered.id)
          : { salon: null, exists: true, isActiveStatus: false, isReady: false };

      if (remembered.status !== 'ACTIVE' || !rememberedReadiness.isReady) {
        await this.clearUserLastActiveSalon({ userId: existingUser.id }, remembered.id);

        const msg =
          remembered.status !== 'ACTIVE'
            ? `⚠️ *${remembered.name}* is currently unavailable.\n\nPlease reply with an active *Salon Code* (e.g. *GLAMO01*) to continue booking.`
            : `⚠️ *${remembered.name}* is currently completing setup and temporarily unavailable for bookings.\n\nPlease reply with another active *Salon Code* (e.g. *GLAMO01*) to book.`;

        return {
          kind: 'reply',
          logSalonId: remembered.id,
          payload: { textBody: msg },
        };
      }

      if (
        !isSimulator &&
        remembered.whatsappAccount?.mode === WhatsAppMode.DEDICATED &&
        remembered.whatsappAccount?.isActive &&
        remembered.whatsappAccount?.phoneNumberId &&
        remembered.whatsappAccount.phoneNumberId !== phoneNumberId
      ) {
        const dedicatedDigits = PhoneUtility.toWaMeDigits(remembered.whatsappAccount.displayPhoneNumber);
        const linkHint = dedicatedDigits
          ? `\n👉 Click here: https://wa.me/${dedicatedDigits}?text=Hi`
          : '';
        return {
          kind: 'reply',
          logSalonId: remembered.id,
          payload: {
            textBody: `ℹ️ *${remembered.name}* now uses its own dedicated WhatsApp number.${linkHint}\n\nOr reply with another *Salon Code* here.`,
          },
        };
      }

      return { kind: 'routed', salon: remembered };
    }

    // 3. Brand-New Customer (no code, no lastActiveSalonId): Ask strictly for Salon Code
    const trimmed = (text || '').trim();
    const isGreeting =
      !trimmed ||
      WhatsAppController.isReservedKeyword(normalizedText) ||
      SalonCodeUtility.isGenericGreeting(text);

    return {
      kind: 'reply',
      logSalonId: null,
      payload: {
        textBody: isGreeting
          ? `👋 *Welcome to StyleSlot!*\n\nPlease reply with your *Salon Code* (e.g. *GLAMO01*) to start booking.`
          : `❌ *Salon Code Not Found*\n\nWe could not find any salon matching *${trimmed.slice(0, 20).toUpperCase()}*.\n\nPlease reply with your valid *Salon Code* (e.g. *GLAMO01*).`,
      },
    };
  }

  private async getLinkedSalonByPhoneId(phoneNumberId: string): Promise<any> {
    const centralPhoneId = (
      this.configService.get<string>('whatsapp.phoneNumberId') ||
      process.env.WHATSAPP_PHONE_NUMBER_ID ||
      ''
    ).trim();
    if (centralPhoneId && phoneNumberId.trim() === centralPhoneId) {
      return null;
    }

    const now = Date.now();
    const cached = WhatsAppController.phoneToSalonCache.get(phoneNumberId);
    if (cached && now - cached.cachedAt < WhatsAppController.ROUTING_CACHE_TTL_MS) {
      return cached.salon ? { ...cached.salon } : null;
    }

    const linkedSalon = await this.prisma.salon.findFirst({
      where: {
        whatsappAccount: {
          phoneNumberId,
          mode: WhatsAppMode.DEDICATED,
          isActive: true,
        },
      },
    });

    if (WhatsAppController.phoneToSalonCache.size >= WhatsAppController.MAX_ROUTING_CACHE_SIZE) {
      const oldestKey = WhatsAppController.phoneToSalonCache.keys().next().value;
      if (oldestKey) WhatsAppController.phoneToSalonCache.delete(oldestKey);
    }

    WhatsAppController.phoneToSalonCache.set(phoneNumberId, {
      salon: linkedSalon,
      cachedAt: now,
    });

    return linkedSalon ? { ...linkedSalon } : null;
  }

  private isDuplicateWebhook(messageId: string): boolean {
    if (!messageId) return false;
    const now = Date.now();

    // 1. Fast in-memory check (< 0.001ms)
    const seenAt = WhatsAppController.seenMessageIds.get(messageId);
    if (seenAt && now - seenAt < WhatsAppController.DEDUP_TTL_MS) {
      return true;
    }

    // 2. Prevent memory leak: Evict oldest if buffer reaches capacity
    if (WhatsAppController.seenMessageIds.size >= WhatsAppController.MAX_DEDUP_SIZE) {
      const oldestKey = WhatsAppController.seenMessageIds.keys().next().value;
      if (oldestKey) WhatsAppController.seenMessageIds.delete(oldestKey);
    }

    // 3. Mark as seen immediately in RAM before any async execution
    WhatsAppController.seenMessageIds.set(messageId, now);
    return false;
  }

  constructor(
    private readonly whatsappService: WhatsAppService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly webhookQueue: WhatsAppWebhookQueue,
  ) {
    WhatsAppService.registerRoutingInvalidator((phoneNumberId?: string) =>
      WhatsAppController.invalidateRouting(phoneNumberId),
    );
  }

  private resolveScopedSalonId(
    user: AuthenticatedUser,
    requestedSalonId?: string,
    required = true,
  ): string | undefined {
    const cleanRequested = requestedSalonId?.trim() || undefined;
    if (user?.role === AdminRole.SUPER_ADMIN) {
      if (required && !cleanRequested) {
        throw new BadRequestException('salonId is required.');
      }
      return cleanRequested;
    }

    if (!user?.salonId) {
      throw new ForbiddenException('Salon account context is required.');
    }

    if (cleanRequested && cleanRequested !== user.salonId) {
      throw new ForbiddenException('Cross-tenant access attempt rejected.');
    }

    return user.salonId;
  }

  // Meta Cloud API Webhook Verification
  @Public()
  @Get('webhook')
  verifyWebhook(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
    @Res() res: Response,
  ) {
    const expectedToken =
      this.configService.get<string>('whatsapp.verifyToken') ||
      'salon_webhook_verify_token_mvp';

    try {
      const responseChallenge = this.whatsappService.verifyWebhook(
        mode,
        token,
        challenge,
        expectedToken,
      );
      return res.status(HttpStatus.OK).send(responseChallenge);
    } catch (err) {
      return res.status(HttpStatus.FORBIDDEN).send('Forbidden');
    }
  }

  // Meta Cloud API Incoming Webhook Message
  @Public()
  @Post('webhook')
  async handleWebhook(@Body() payload: any, @Res() res: Response) {
    try {
      // Check if entry exists in Meta payload
      const entry = payload?.entry?.[0];
      const changes = entry?.changes?.[0]?.value;
      const message = changes?.messages?.[0];
      const statuses = changes?.statuses?.[0];

      // 1. Log Delivery Status Callbacks (sent, delivered, read, failed)
      if (statuses) {
        const recipient = statuses.recipient_id;
        const status = statuses.status;
        if (status === 'failed') {
          this.logger.error(
            `[Meta Webhook] ❌ WhatsApp Delivery FAILED to ${recipient}: ${JSON.stringify(statuses.errors || statuses)}`,
          );
        } else {
          this.logger.log(`[Meta Webhook] ℹ️ WhatsApp Delivery Status for ${recipient}: ${status}`);
        }
        // Non-blocking async status logging so webhook returns 200 OK immediately (<5ms)
        this.whatsappService.recordStatusLog(statuses).catch((err) => {
          this.logger.error(`Error recording delivery status: ${err.message}`);
        });
      }

      // 2. Process Incoming Messages
      if (message) {
        const fromPhone = message.from;
        const messageId = message.id; // Meta Message ID
        const phoneNumberId = changes.metadata?.phone_number_id;
        const senderName = changes?.contacts?.[0]?.profile?.name || null;

        // 1. Drop stale delayed webhook retries from Meta (e.g. from earlier downtime)
        const messageTimestamp = message.timestamp ? parseInt(message.timestamp, 10) : null;
        if (messageTimestamp) {
          const ageSec = Math.floor(Date.now() / 1000) - messageTimestamp;
          if (ageSec > 180) {
            this.logger.warn(
              `[Meta Webhook] ⏱️ Dropped delayed Meta webhook retry for MsgId "${messageId}" (${ageSec}s old). Preventing phantom execution.`,
            );
            return res.status(HttpStatus.OK).send('EVENT_RECEIVED');
          }
        }

        // 2. In-memory fast RAM deduplication (<0.001ms)
        if (messageId) {
          if (this.isDuplicateWebhook(messageId)) {
            this.logger.warn(
              `[Meta Webhook] 🔁 Fast-path duplicate dropped in RAM for MsgId "${messageId}" from ${fromPhone}.`,
            );
            return res.status(HttpStatus.OK).send('EVENT_RECEIVED');
          }

          // 3. Persistent DB deduplication check across restarts
          const alreadyLogged = await this.prisma.whatsAppLog.findFirst({
            where: { metaMessageId: messageId },
            select: { id: true },
          });
          if (alreadyLogged) {
            this.logger.warn(
              `[Meta Webhook] 🔁 Duplicate dropped (already recorded in DB) for MsgId "${messageId}".`,
            );
            return res.status(HttpStatus.OK).send('EVENT_RECEIVED');
          }
        }

        const text =
          message.text?.body ||
          message.interactive?.button_reply?.title ||
          message.interactive?.list_reply?.title ||
          '';
        const interactiveId =
          message.interactive?.button_reply?.id || message.interactive?.list_reply?.id;
        const normalizedText = text.trim().toLowerCase();

        this.logger.log(
          `[Meta Webhook] 📩 Incoming message from ${fromPhone} [PhoneId: ${phoneNumberId} | MsgId: ${messageId || 'none'}]: "${text}" (interactiveId: ${interactiveId || 'none'})`,
        );

        let salon: any = null;
        const centralPhoneId = (
          this.configService.get<string>('whatsapp.phoneNumberId') ||
          process.env.WHATSAPP_PHONE_NUMBER_ID ||
          ''
        ).trim();
        const isSimulator = !phoneNumberId || phoneNumberId === 'simulator';
        const isCentralNumber = Boolean(centralPhoneId && phoneNumberId === centralPhoneId);

        // 1. Direct DEDICATED Phone ID Routing (strictly non-central 1-to-1 salon numbers only)
        if (!isSimulator && !isCentralNumber) {
          const dedicatedSalon = await this.getLinkedSalonByPhoneId(phoneNumberId);

          if (dedicatedSalon) {
            if (dedicatedSalon.status !== 'ACTIVE') {
              this.logger.warn(
                `[Meta Webhook] ⚠️ Message received for Dedicated WhatsApp Phone ID "${phoneNumberId}", but linked salon "${dedicatedSalon.name}" is ${dedicatedSalon.status}.`,
              );

              await this.whatsappService.recordInboundLog(
                dedicatedSalon.id,
                fromPhone,
                text,
                interactiveId,
                payload,
                messageId,
                phoneNumberId,
              );

              const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
              const recentWarning = await this.prisma.whatsAppLog.findFirst({
                where: {
                  salonId: dedicatedSalon.id,
                  phone: { in: PhoneUtility.queryVariants(fromPhone) },
                  direction: WhatsAppMessageDirection.OUTBOUND,
                  messageText: { contains: 'Status Update' },
                  createdAt: { gte: oneDayAgo },
                },
              });

              if (!recentWarning) {
                await this.whatsappService.sendMetaMessage(
                  fromPhone,
                  { textBody: `⚠️ *${dedicatedSalon.name} Status Update*\n\nThank you for reaching out! Our salon is currently undergoing maintenance/setup and is temporarily inactive for automated WhatsApp bookings.\n\nPlease contact the salon directly or try again later.` },
                  phoneNumberId,
                  dedicatedSalon.id,
                ).catch((err) => this.logger.error(`Failed to send inactive warning message: ${err.message}`));
              }

              return res.status(HttpStatus.OK).send('EVENT_RECEIVED');
            }

            salon = dedicatedSalon;
          }
        }

        // 2. Central SHARED Number Routing (when phoneNumberId is our central .env ID, not a DEDICATED salon)
        if (!salon && !isSimulator) {
          if (centralPhoneId && phoneNumberId !== centralPhoneId) {
            this.logger.warn(
              `[Meta Webhook] ⚠️ Unknown WhatsApp Phone ID "${phoneNumberId}" (neither DEDICATED nor central SHARED). Request dropped.`,
            );
            if (messageId) {
              await this.whatsappService.recordInboundLog(
                null,
                fromPhone,
                text,
                interactiveId,
                payload,
                messageId,
                phoneNumberId,
              );
            }
            return res.status(HttpStatus.OK).send('EVENT_RECEIVED');
          }

          // 2A. Scoped interactive button/list (s:<CODE>:<action>:<apptId> or propose/move_up_<apptId>)
          const unwrappedBtn = ActionUtils.unwrapScopedButtonId(interactiveId);
          if (unwrappedBtn.salonCode) {
            const scopedSalon = await this.prisma.salon.findFirst({
              where: { salonCode: { equals: unwrappedBtn.salonCode, mode: 'insensitive' } },
            });
            if (!scopedSalon) {
              await this.whatsappService.recordInboundLog(
                null,
                fromPhone,
                text,
                interactiveId,
                payload,
                messageId,
                phoneNumberId,
              );
              await this.whatsappService.sendMetaMessage(
                fromPhone,
                { textBody: `❌ This booking action has expired or the salon is no longer active.\n\nPlease reply with your *Salon Code* (e.g. *GLAMO01*) to start a new booking.` },
                phoneNumberId,
              ).catch(() => {});
              return res.status(HttpStatus.OK).send('EVENT_RECEIVED');
            }
            if (scopedSalon.status !== 'ACTIVE') {
              await this.clearUserLastActiveSalon({ fromPhone }, scopedSalon.id);
              await this.whatsappService.recordInboundLog(
                scopedSalon.id,
                fromPhone,
                text,
                interactiveId,
                payload,
                messageId,
                phoneNumberId,
              );
              await this.whatsappService.sendMetaMessage(
                fromPhone,
                { textBody: `⚠️ *${scopedSalon.name}* is currently inactive. Please reply with another *Salon Code* if you want to book elsewhere.` },
                phoneNumberId,
              ).catch(() => {});
              return res.status(HttpStatus.OK).send('EVENT_RECEIVED');
            }
            salon = scopedSalon;
          } else if (unwrappedBtn.appointmentId) {
            const appt = await this.prisma.appointment.findUnique({
              where: { id: unwrappedBtn.appointmentId },
              include: { salon: true },
            });
            if (!appt?.salon) {
              await this.whatsappService.recordInboundLog(
                null,
                fromPhone,
                text,
                interactiveId,
                payload,
                messageId,
                phoneNumberId,
              );
              await this.whatsappService.sendMetaMessage(
                fromPhone,
                { textBody: `❌ This booking action has expired.\n\nPlease reply with your *Salon Code* (e.g. *GLAMO01*) to continue.` },
                phoneNumberId,
              ).catch(() => {});
              return res.status(HttpStatus.OK).send('EVENT_RECEIVED');
            }
            if (appt.salon.status !== 'ACTIVE') {
              await this.clearUserLastActiveSalon({ fromPhone }, appt.salon.id);
              await this.whatsappService.sendMetaMessage(
                fromPhone,
                { textBody: `⚠️ *${appt.salon.name}* is currently inactive. Please reply with another *Salon Code* if you want to book elsewhere.` },
                phoneNumberId,
              ).catch(() => {});
              return res.status(HttpStatus.OK).send('EVENT_RECEIVED');
            }
            salon = appt.salon;
          }

          // 2B–2E. Unified Central Switch (with Active-Booking Lock), Sticky Returning User, or Code Request
          if (!salon) {
            const centralOutcome = await this.resolveCentralSwitchOrFallback({
              fromPhone,
              senderName,
              text,
              hasInteractiveId: Boolean(interactiveId),
              phoneNumberId,
            });
            if (centralOutcome.kind === 'reply') {
              await this.whatsappService.recordInboundLog(
                centralOutcome.logSalonId,
                fromPhone,
                text,
                interactiveId,
                payload,
                messageId,
                phoneNumberId,
              );
              await this.whatsappService.sendMetaMessage(
                fromPhone,
                centralOutcome.payload,
                phoneNumberId,
                centralOutcome.logSalonId || undefined,
              ).catch(() => {});
              return res.status(HttpStatus.OK).send('EVENT_RECEIVED');
            }
            salon = centralOutcome.salon;
          }
        } else if (!salon && isSimulator) {
          // Simulator fallback routing when phoneNumberId is omitted or 'simulator'
          const simCmd = !interactiveId ? SalonCodeUtility.parseExplicitCommand(text) : { matched: false, code: '' };
          if (simCmd.matched && simCmd.code) {
            salon = await this.prisma.salon.findFirst({
              where: {
                OR: [
                  { salonCode: { equals: simCmd.code, mode: 'insensitive' } },
                  { slug: simCmd.code.toLowerCase() },
                ],
              },
            });
          }

          if (!salon || salon.status !== 'ACTIVE') {
            const existingConv = await this.prisma.conversation.findFirst({
              where: { customerPhone: { in: PhoneUtility.queryVariants(fromPhone) } },
              orderBy: { updatedAt: 'desc' },
              include: { salon: true },
            });
            if (existingConv && existingConv.salon?.status === 'ACTIVE') {
              salon = existingConv.salon;
            }
          }

          if (!salon || salon.status !== 'ACTIVE') {
            salon = await this.prisma.salon.findFirst({ where: { status: 'ACTIVE' } });
          }
        }

        // Enqueue to Keyed Actor Queue partitioned by customer's phone number
        this.webhookQueue.enqueue(
          fromPhone || salon?.id || 'unmapped',
          payload,
          async () => {
            // Asynchronous inbound log write without blocking core booking pipeline
            this.whatsappService.recordInboundLog(
              salon?.id || null,
              fromPhone,
              text,
              interactiveId,
              payload,
              messageId,
              phoneNumberId || null,
            ).catch((err) => {
              this.logger.error(`Error recording inbound audit log: ${err.message}`);
            });

            if (salon) {
              this.logger.log(`[Meta Webhook] 🏢 Routed message to salon: "${salon.name}" (${salon.id})`);
              await this.whatsappService.handleIncomingMessage(
                salon.id,
                fromPhone,
                text,
                interactiveId,
                phoneNumberId,
                senderName,
              );
            } else {
              this.logger.warn(`[Meta Webhook] ⚠️ No active salon found to process incoming message from ${fromPhone}`);
            }
          },
        );
      }

      return res.status(HttpStatus.OK).send('EVENT_RECEIVED');
    } catch (err) {
      this.logger.error('[Meta Webhook] Error processing Meta Webhook payload:', err);
      return res.status(HttpStatus.OK).send('EVENT_RECEIVED');
    }
  }

  // Built-in Web Simulator Endpoint (Disabled in production unless explicitly opted in)
  @Public()
  @Post('simulate')
  async simulateMessage(
    @Body()
    body: {
      salonSlug?: string;
      salonCode?: string;
      useCentralRouting?: boolean;
      customerPhone: string;
      messageText: string;
      interactiveId?: string;
    },
  ) {
    if (
      process.env.NODE_ENV === 'production' &&
      process.env.ENABLE_WHATSAPP_SIMULATOR !== 'true'
    ) {
      throw new ForbiddenException('WhatsApp simulator is disabled in production.');
    }
    const phone = body.customerPhone || '+919811122233';
    const text = body.messageText || 'Hi';

    if (body.useCentralRouting) {
      const centralOutcome = await this.resolveCentralSwitchOrFallback({
        fromPhone: phone,
        senderName: 'Simulator Customer',
        text,
        hasInteractiveId: Boolean(body.interactiveId),
        isSimulator: true,
      });

      if (centralOutcome.kind === 'reply') {
        return {
          replyMessage: centralOutcome.payload?.bodyText || centralOutcome.payload?.textBody || '',
          state: 'START',
        };
      }

      const salon = centralOutcome.salon;
      const result = await this.whatsappService.handleIncomingMessage(
        salon.id,
        phone,
        text,
        body.interactiveId,
        'simulator',
        'Simulator Customer',
      );
      return {
        ...result,
        routedSalonName: salon.name,
        routedSalonCode: salon.salonCode,
      };
    }

    const cleanCode = body.salonCode ? SalonCodeUtility.normalize(body.salonCode) : '';
    const salon = cleanCode
      ? await this.prisma.salon.findFirst({ where: { salonCode: { equals: cleanCode, mode: 'insensitive' } } })
      : await this.prisma.salon.findUnique({ where: { slug: body.salonSlug || 'glamour-studio' } });

    if (!salon) {
      return {
        replyMessage: 'Salon not found.',
        state: 'START',
      };
    }

    const result = await this.whatsappService.handleIncomingMessage(
      salon.id,
      phone,
      text,
      body.interactiveId,
      'simulator',
      'Simulator Customer',
    );
    return {
      ...result,
      routedSalonName: salon.name,
      routedSalonCode: salon.salonCode,
    };
  }

  // -------------------------------------------------------------
  // DATABASE AUDIT LOGS ENDPOINT (Check any phone number from DB!)
  // -------------------------------------------------------------
  @Get('logs')
  async getLogs(
    @CurrentUser() user: AuthenticatedUser,
    @Query('phone') phone?: string,
    @Query('salonId') salonId?: string,
    @Query('limit') limit?: string,
  ) {
    const scopedSalonId = this.resolveScopedSalonId(user, salonId, false);
    return this.whatsappService.getLogs({
      phone,
      salonId: scopedSalonId,
      limit: limit ? parseInt(limit, 10) : 50,
    });
  }

  // -------------------------------------------------------------
  // REAL-WORLD META EMBEDDED SIGNUP & MANAGEMENT API
  // -------------------------------------------------------------
  @Get('status')
  async getStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Query('salonId') salonId?: string,
  ) {
    let targetSalonId = this.resolveScopedSalonId(user, salonId, false);
    if (!targetSalonId && user?.role === AdminRole.SUPER_ADMIN) {
      const firstSalon = await this.prisma.salon.findFirst({ where: { status: 'ACTIVE' } });
      targetSalonId = firstSalon?.id || '';
    }
    return this.whatsappService.getSalonWhatsAppStatus(targetSalonId || '');
  }

  @Post('embedded-signup/connect')
  async connectEmbeddedSignup(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      salonId?: string;
      phoneNumberId: string;
      wabaId?: string;
      displayPhoneNumber?: string;
      code?: string;
    },
  ) {
    const salonId = this.resolveScopedSalonId(user, body.salonId, true)!;
    WhatsAppController.invalidateRouting(body.phoneNumberId);
    this.whatsappService.invalidateAccountCache(salonId);
    return this.whatsappService.connectSalonWhatsApp(salonId, body);
  }

  @Post('disconnect')
  async disconnect(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { salonId?: string },
  ) {
    const salonId = this.resolveScopedSalonId(user, body?.salonId, true)!;
    WhatsAppController.invalidateRouting();
    this.whatsappService.invalidateAccountCache(salonId);
    return this.whatsappService.disconnectSalonWhatsApp(salonId);
  }

  // -------------------------------------------------------------
  // TWO-WAY STAFF CHAT & AI BOT CONTROL ENDPOINTS
  // -------------------------------------------------------------
  @Post('chat/send-message')
  async sendChatMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      salonId?: string;
      customerPhone: string;
      messageText: string;
    },
  ) {
    const salonId = this.resolveScopedSalonId(user, body.salonId, true)!;
    return this.whatsappService.sendStaffChatMessage(
      salonId,
      body.customerPhone,
      body.messageText,
    );
  }

  @Post('chat/resume-bot')
  async resumeBot(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      salonId?: string;
      customerPhone: string;
    },
  ) {
    const salonId = this.resolveScopedSalonId(user, body.salonId, true)!;
    return this.whatsappService.resumeBot(salonId, body.customerPhone);
  }

  @Get('chat/history')
  async getChatHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Query('salonId') salonId: string,
    @Query('customerPhone') customerPhone: string,
  ) {
    const scopedSalonId = this.resolveScopedSalonId(user, salonId, true)!;
    return this.whatsappService.getChatHistory(scopedSalonId, customerPhone);
  }
}


