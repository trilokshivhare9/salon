import {
  ConflictException,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../../../../database/prisma.service';
import { RedisService } from '../../../../../database/redis.service';
import { WhatsAppWebFlowReceipt } from '../whatsapp-web-flow.types';
import {
  WebFlowSessionIntent,
  WebFlowSessionMetadata,
  WebFlowSessionRecord,
  WebFlowSessionStatus,
} from './whatsapp-web-flow-session.types';

const WEB_FLOW_TTL_MS = 24 * 60 * 60 * 1000;
const WEB_FLOW_TTL_SEC = 24 * 60 * 60;
const SESSION_PREFIX = 'wa:webflow:sess:';
const RECEIPT_PREFIX = 'wa:webflow:receipt:';
const LOCK_PREFIX = 'wa:webflow:lock:';
const SUBMIT_LOCK_TTL_SEC = 15;
const MAX_MEMORY_ENTRIES = 2000;

@Injectable()
export class WhatsAppWebFlowSessionStore {
  private readonly logger = new Logger(WhatsAppWebFlowSessionStore.name);
  private readonly memorySessions = new Map<string, WebFlowSessionRecord>();
  private readonly memoryReceipts = new Map<string, { receipt: WhatsAppWebFlowReceipt; exp: number }>();
  private readonly memoryLocks = new Set<string>();

  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly redisService?: RedisService,
  ) {}

  private hasDbModel(): boolean {
    return Boolean((this.prisma as any)?.whatsAppWebSession);
  }

  private setMemorySession(record: WebFlowSessionRecord): void {
    this.memorySessions.set(record.tokenHash, record);
    if (this.memorySessions.size > MAX_MEMORY_ENTRIES) {
      const oldestKey = this.memorySessions.keys().next().value;
      if (oldestKey) this.memorySessions.delete(oldestKey);
    }
  }

  private setMemoryReceipt(key: string, receipt: WhatsAppWebFlowReceipt): void {
    this.memoryReceipts.set(key, { receipt, exp: Date.now() + WEB_FLOW_TTL_MS });
    if (this.memoryReceipts.size > MAX_MEMORY_ENTRIES) {
      const oldestKey = this.memoryReceipts.keys().next().value;
      if (oldestKey) this.memoryReceipts.delete(oldestKey);
    }
  }

  private mapDbRow(row: any): WebFlowSessionRecord {
    return {
      id: row.id,
      tokenHash: row.tokenHash,
      nonce: row.tokenHash,
      salonId: row.salonId,
      salonSlug: row.salonSlug,
      customerPhone: row.customerPhone,
      phoneNumberId: row.phoneNumberId || '',
      conversationId: row.conversationId,
      intent: (row.intent || 'BOOK') as WebFlowSessionIntent,
      metadata: (row.metadataJson as WebFlowSessionMetadata) || null,
      status: row.status as WebFlowSessionStatus,
      exp: new Date(row.expiresAt).getTime(),
      appointmentId: row.appointmentId || null,
      receipt: (row.receiptJson as WhatsAppWebFlowReceipt) || null,
      isLegacy: false,
    };
  }

  private async writeRedisSession(record: WebFlowSessionRecord): Promise<void> {
    try {
      if (!this.redisService?.isReady()) return;
      const ttlSec = Math.max(60, Math.floor((record.exp - Date.now()) / 1000));
      await this.redisService.client.set(
        `${SESSION_PREFIX}${record.tokenHash}`,
        JSON.stringify(record),
        'EX',
        ttlSec,
      );
    } catch (err: any) {
      this.logger.warn(`[WebFlowStore] Redis session cache write fallback: ${err?.message || err}`);
    }
  }

  private async deleteRedisSessions(tokenHashes: string[]): Promise<void> {
    if (!tokenHashes.length) return;
    try {
      if (!this.redisService?.isReady()) return;
      const keys = tokenHashes.map((h) => `${SESSION_PREFIX}${h}`);
      await this.redisService.client.del(...keys);
    } catch (err: any) {
      this.logger.warn(`[WebFlowStore] Redis session delete fallback: ${err?.message || err}`);
    }
  }

  /**
   * Revokes all open ACTIVE sessions for a customer within a salon (e.g. on fresh booking link).
   * Preserves already-CONSUMED sessions so existing confirmation receipts remain viewable.
   */
  async revokeActiveForCustomer(salonId: string, customerPhone: string): Promise<number> {
    const revokedHashes: string[] = [];
    const now = new Date();

    for (const [hash, rec] of this.memorySessions.entries()) {
      if (rec.salonId === salonId && rec.customerPhone === customerPhone && rec.status === 'ACTIVE') {
        rec.status = 'REVOKED';
        this.memorySessions.set(hash, rec);
        revokedHashes.push(hash);
      }
    }

    if (this.hasDbModel()) {
      try {
        const activeRows = await (this.prisma as any).whatsAppWebSession.findMany({
          where: { salonId, customerPhone, status: 'ACTIVE' },
          select: { id: true, tokenHash: true },
        });
        if (activeRows.length > 0) {
          for (const row of activeRows) {
            if (!revokedHashes.includes(row.tokenHash)) {
              revokedHashes.push(row.tokenHash);
            }
          }
          await (this.prisma as any).whatsAppWebSession.updateMany({
            where: {
              id: { in: activeRows.map((r: any) => r.id) },
              status: 'ACTIVE',
            },
            data: { status: 'REVOKED', revokedAt: now },
          });
        }
      } catch (err: any) {
        this.logger.warn(`[WebFlowStore] Failed revoking previous DB sessions: ${err?.message || err}`);
      }
    }

    await this.deleteRedisSessions(revokedHashes);
    return revokedHashes.length;
  }

  async createSession(record: WebFlowSessionRecord): Promise<WebFlowSessionRecord> {
    let persisted = record;

    if (this.hasDbModel()) {
      try {
        const created = await (this.prisma as any).whatsAppWebSession.create({
          data: {
            tokenHash: record.tokenHash,
            salonId: record.salonId,
            salonSlug: record.salonSlug,
            customerPhone: record.customerPhone,
            phoneNumberId: record.phoneNumberId || null,
            conversationId: record.conversationId,
            intent: record.intent,
            metadataJson: record.metadata || undefined,
            status: 'ACTIVE',
            expiresAt: new Date(record.exp),
          },
        });
        persisted = this.mapDbRow(created);
      } catch (err: any) {
        this.logger.warn(`[WebFlowStore] DB session create fallback: ${err?.message || err}`);
      }
    }

    this.setMemorySession(persisted);
    await this.writeRedisSession(persisted);
    return persisted;
  }

  /**
   * Resolves an opaque session by SHA-256 tokenHash:
   * Redis hot cache -> PostgreSQL persistent store -> in-memory fallback.
   */
  async findByTokenHash(tokenHash: string): Promise<WebFlowSessionRecord | null> {
    try {
      if (this.redisService?.isReady()) {
        const cached = await this.redisService.client.get(`${SESSION_PREFIX}${tokenHash}`);
        if (cached) {
          const parsed = JSON.parse(cached) as WebFlowSessionRecord;
          this.setMemorySession(parsed);
          return parsed;
        }
      }
    } catch (err: any) {
      this.logger.warn(`[WebFlowStore] Redis session read fallback: ${err?.message || err}`);
    }

    if (this.hasDbModel()) {
      try {
        const row = await (this.prisma as any).whatsAppWebSession.findUnique({
          where: { tokenHash },
        });
        if (row) {
          const mapped = this.mapDbRow(row);
          this.setMemorySession(mapped);
          await this.writeRedisSession(mapped);
          return mapped;
        }
        return null;
      } catch (err: any) {
        this.logger.warn(`[WebFlowStore] DB session lookup fallback: ${err?.message || err}`);
      }
    }

    return this.memorySessions.get(tokenHash) || null;
  }

  touchLastAccessed(sessionId: string): void {
    if (!sessionId || sessionId.startsWith('legacy-') || !this.hasDbModel()) return;
    setImmediate(() => {
      (this.prisma as any).whatsAppWebSession
        .update({
          where: { id: sessionId },
          data: { lastAccessedAt: new Date() },
        })
        .catch(() => {});
    });
  }

  /**
   * Atomically marks an ACTIVE opaque session as CONSUMED with its booking receipt.
   */
  async consumeOpaqueSession(
    record: WebFlowSessionRecord,
    appointmentId: string,
    receipt: WhatsAppWebFlowReceipt,
  ): Promise<void> {
    const now = new Date();

    if (this.hasDbModel() && !record.isLegacy) {
      const updated = await (this.prisma as any).whatsAppWebSession.updateMany({
        where: {
          id: record.id,
          status: 'ACTIVE',
          expiresAt: { gt: now },
        },
        data: {
          status: 'CONSUMED',
          appointmentId,
          receiptJson: receipt as any,
          consumedAt: now,
        },
      });

      if (updated?.count === 0) {
        throw new ConflictException('This booking session has already been used or expired.');
      }
    }

    const updatedRecord: WebFlowSessionRecord = {
      ...record,
      status: 'CONSUMED',
      appointmentId,
      receipt,
    };
    this.setMemorySession(updatedRecord);
    await this.writeRedisSession(updatedRecord);
    await this.saveReceipt(record.nonce, receipt);
  }

  async getReceipt(key: string): Promise<WhatsAppWebFlowReceipt | null> {
    try {
      if (this.redisService?.isReady()) {
        const raw = await this.redisService.client.get(`${RECEIPT_PREFIX}${key}`);
        if (raw) {
          return JSON.parse(raw) as WhatsAppWebFlowReceipt;
        }
      }
    } catch (err: any) {
      this.logger.warn(`[WebFlowStore] Redis receipt lookup fallback: ${err?.message || err}`);
    }

    const mem = this.memoryReceipts.get(key);
    if (mem && Date.now() <= mem.exp) {
      return mem.receipt;
    }
    this.memoryReceipts.delete(key);
    return null;
  }

  async saveReceipt(key: string, receipt: WhatsAppWebFlowReceipt): Promise<void> {
    this.setMemoryReceipt(key, receipt);
    try {
      if (this.redisService?.isReady()) {
        await this.redisService.client.set(
          `${RECEIPT_PREFIX}${key}`,
          JSON.stringify(receipt),
          'EX',
          WEB_FLOW_TTL_SEC,
        );
      }
    } catch (err: any) {
      this.logger.warn(`[WebFlowStore] Redis receipt save fallback: ${err?.message || err}`);
    }
  }

  async acquireSubmitLock(key: string): Promise<boolean> {
    try {
      if (this.redisService?.isReady()) {
        const acquired = await this.redisService.client.set(
          `${LOCK_PREFIX}${key}`,
          '1',
          'EX',
          SUBMIT_LOCK_TTL_SEC,
          'NX',
        );
        return acquired === 'OK';
      }
    } catch (err: any) {
      this.logger.warn(`[WebFlowStore] Redis lock fallback: ${err?.message || err}`);
    }

    if (this.memoryLocks.has(key)) {
      return false;
    }
    this.memoryLocks.add(key);
    return true;
  }

  async releaseSubmitLock(key: string): Promise<void> {
    this.memoryLocks.delete(key);
    try {
      if (this.redisService?.isReady()) {
        await this.redisService.client.del(`${LOCK_PREFIX}${key}`);
      }
    } catch {
      // Non-critical; 15s TTL expires automatically
    }
  }
}
