import {
  BadRequestException,
  ConflictException,
  GoneException,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { RedisService } from '../../../../../database/redis.service';
import {
  WhatsAppWebFlowReceipt,
  WhatsAppWebFlowTokenPayload,
} from '../whatsapp-web-flow.types';
import { WhatsAppWebFlowSessionStore } from './whatsapp-web-flow-session.store';
import {
  CreateWebFlowSessionInput,
  WebFlowSessionRecord,
} from './whatsapp-web-flow-session.types';
import {
  createLegacyAesToken,
  decryptLegacyAesToken,
  generateOpaqueSessionToken,
  hashSessionToken,
  isLegacyEncryptedToken,
  isOpaqueSessionToken,
  maskTokenForLogs,
} from './whatsapp-web-flow-token.util';

const WEB_FLOW_TTL_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class WhatsAppWebFlowSessionService {
  private readonly logger = new Logger(WhatsAppWebFlowSessionService.name);
  private readonly store: WhatsAppWebFlowSessionStore;

  constructor(
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
    @Optional() store?: WhatsAppWebFlowSessionStore,
  ) {
    this.store = store || new WhatsAppWebFlowSessionStore(undefined, redisService);
  }

  private resolveSecret(): string {
    return (
      this.configService.get<string>('whatsapp.webFlowSecret') ||
      process.env.WHATSAPP_WEB_FLOW_SECRET ||
      this.configService.get<string>('jwt.secret') ||
      process.env.JWT_SECRET ||
      'salon-saas-web-flow-fallback-secret'
    );
  }

  /**
   * Issues a hardened, short opaque booking session (`bk_...`, 144-bit entropy)
   * stored by SHA-256 hash in Redis + PostgreSQL.
   * Automatically revokes older unconsumed links for the same salon + customer.
   */
  async issueSession(input: CreateWebFlowSessionInput): Promise<{
    token: string;
    record: WebFlowSessionRecord;
  }> {
    if (input.revokePrevious !== false) {
      const revokedCount = await this.store.revokeActiveForCustomer(
        input.salonId,
        input.customerPhone,
      );
      if (revokedCount > 0) {
        this.logger.log(
          `[WebFlowSession] Revoked ${revokedCount} prior active link(s) for salon=${input.salonSlug}`,
        );
      }
    }

    const token = generateOpaqueSessionToken();
    const tokenHash = hashSessionToken(token);
    const exp = Date.now() + WEB_FLOW_TTL_MS;

    const draftRecord: WebFlowSessionRecord = {
      id: `mem-${tokenHash.slice(0, 16)}`,
      tokenHash,
      nonce: tokenHash,
      salonId: input.salonId,
      salonSlug: input.salonSlug || input.salonId,
      customerPhone: input.customerPhone,
      phoneNumberId: input.phoneNumberId || '',
      conversationId: input.conversationId,
      intent: input.intent || 'BOOK',
      metadata: input.metadata || null,
      status: 'ACTIVE',
      exp,
      appointmentId: null,
      receipt: null,
      isLegacy: false,
    };

    const persisted = await this.store.createSession(draftRecord);
    this.logger.log(
      `[WebFlowSession] Issued opaque session token=${maskTokenForLogs(token)} salon=${persisted.salonSlug} intent=${persisted.intent}`,
    );

    return { token, record: persisted };
  }

  /**
   * Resolves either a hardened opaque token (`bk_...`) or a legacy encrypted AES token.
   * Validates expiry, revocation state, and optional URL salon slug binding.
   */
  async resolveSession(
    rawToken: string,
    expectedSlug?: string,
  ): Promise<WebFlowSessionRecord> {
    const token = (rawToken || '').trim();
    if (!token) {
      throw new BadRequestException('Invalid booking session link.');
    }

    if (isOpaqueSessionToken(token)) {
      const tokenHash = hashSessionToken(token);
      const record = await this.store.findByTokenHash(tokenHash);

      if (!record) {
        throw new BadRequestException('Invalid or unknown booking session link.');
      }

      if (expectedSlug && !this.matchesSalonSlug(expectedSlug, record.salonSlug)) {
        throw new BadRequestException('Invalid booking link for this salon.');
      }

      if (record.status === 'REVOKED') {
        throw new GoneException(
          'A newer booking link was sent in WhatsApp, or this session was reset. Please tap Book Slot again in WhatsApp.',
        );
      }

      if (record.status === 'CONSUMED') {
        const cachedReceipt = record.receipt || (await this.store.getReceipt(record.nonce));
        this.store.touchLastAccessed(record.id);
        return {
          ...record,
          receipt: cachedReceipt,
        };
      }

      if (record.status === 'EXPIRED' || Date.now() > record.exp) {
        throw new GoneException(
          'This booking link has expired after 24 hours. Please tap Book Slot again in WhatsApp.',
        );
      }

      this.store.touchLastAccessed(record.id);
      return record;
    }

    if (isLegacyEncryptedToken(token)) {
      const payload = decryptLegacyAesToken(token, this.resolveSecret());
      if (expectedSlug && payload.salonSlug && !this.matchesSalonSlug(expectedSlug, payload.salonSlug)) {
        throw new BadRequestException('Invalid booking link for this salon.');
      }

      const existingReceipt = await this.store.getReceipt(payload.nonce);
      return {
        id: `legacy-${payload.nonce}`,
        tokenHash: hashSessionToken(token),
        nonce: payload.nonce,
        salonId: payload.salonId,
        salonSlug: payload.salonSlug || payload.salonId,
        customerPhone: payload.customerPhone,
        phoneNumberId: payload.phoneNumberId || '',
        conversationId: payload.conversationId,
        intent: 'BOOK',
        metadata: null,
        status: existingReceipt ? 'CONSUMED' : 'ACTIVE',
        exp: payload.exp,
        appointmentId: existingReceipt?.appointmentId || null,
        receipt: existingReceipt,
        isLegacy: true,
      };
    }

    throw new BadRequestException('Invalid or malformed booking session link.');
  }

  private matchesSalonSlug(expectedSlug: string, actualSlug: string): boolean {
    const a = (expectedSlug || '').trim().toLowerCase();
    const b = (actualSlug || '').trim().toLowerCase();
    if (!a) return true;
    return a === b;
  }

  async consumeSession(
    record: WebFlowSessionRecord,
    appointmentId: string,
    receipt: WhatsAppWebFlowReceipt,
  ): Promise<void> {
    if (record.isLegacy) {
      await this.store.saveReceipt(record.nonce, receipt);
      return;
    }
    await this.store.consumeOpaqueSession(record, appointmentId, receipt);
  }

  async revokeActiveForCustomer(salonId: string, customerPhone: string): Promise<number> {
    return this.store.revokeActiveForCustomer(salonId, customerPhone);
  }

  async acquireSubmitLock(key: string): Promise<boolean> {
    return this.store.acquireSubmitLock(key);
  }

  async releaseSubmitLock(key: string): Promise<void> {
    await this.store.releaseSubmitLock(key);
  }

  async assertLockOrThrow(key: string): Promise<void> {
    const ok = await this.acquireSubmitLock(key);
    if (!ok) {
      throw new ConflictException('Booking submission is already in progress. Please wait.');
    }
  }

  // Legacy synchronous AES helpers retained for 24h backward-compatibility unit tests
  createToken(input: Omit<WhatsAppWebFlowTokenPayload, 'nonce' | 'exp'>): {
    token: string;
    payload: WhatsAppWebFlowTokenPayload;
  } {
    const payload: WhatsAppWebFlowTokenPayload = {
      ...input,
      nonce: crypto.randomBytes(12).toString('hex'),
      exp: Date.now() + WEB_FLOW_TTL_MS,
    };
    const token = createLegacyAesToken(payload, this.resolveSecret());
    return { token, payload };
  }

  verifyToken(token: string): WhatsAppWebFlowTokenPayload {
    return decryptLegacyAesToken(token, this.resolveSecret());
  }

  async getReceipt(nonce: string): Promise<WhatsAppWebFlowReceipt | null> {
    return this.store.getReceipt(nonce);
  }

  async markConsumedWithReceipt(nonce: string, receipt: WhatsAppWebFlowReceipt): Promise<void> {
    await this.store.saveReceipt(nonce, receipt);
  }
}
