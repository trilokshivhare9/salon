import { Injectable, Optional } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../../../../database/prisma.service';
import { RedisService } from '../../../../database/redis.service';
import { TokenService } from './token.service';

const SESSION_CACHE_TTL_SEC = 120;
const ADMIN_CACHE_TTL_SEC = 60;

@Injectable()
export class SessionService {
  constructor(
    private prisma: PrismaService,
    private tokenService: TokenService,
    @Optional() private readonly redisService?: RedisService,
  ) {}

  private sessionCacheKey(sessionId: string): string {
    return `styleslot:auth:sess:${sessionId}`;
  }

  private adminCacheKey(adminId: string): string {
    return `styleslot:auth:admin:${adminId}`;
  }

  private async invalidateSessionCacheIds(sessionIds: string[]): Promise<void> {
    if (!this.redisService?.isReady() || sessionIds.length === 0) return;
    const keys = sessionIds.map((id) => this.sessionCacheKey(id));
    await this.redisService.client.del(...keys).catch(() => {});
  }

  async invalidateAdminAuthCache(adminId: string): Promise<void> {
    if (!this.redisService?.isReady() || !adminId) return;
    await this.redisService.client.del(this.adminCacheKey(adminId)).catch(() => {});
  }

  async getCachedAdminProfile(adminId: string): Promise<any | null> {
    if (!this.redisService?.isReady() || !adminId) return null;
    try {
      const raw = await this.redisService.client.get(this.adminCacheKey(adminId));
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async setCachedAdminProfile(adminId: string, adminProfile: any): Promise<void> {
    if (!this.redisService?.isReady() || !adminId || !adminProfile) return;
    try {
      await this.redisService.client.set(
        this.adminCacheKey(adminId),
        JSON.stringify(adminProfile),
        'EX',
        ADMIN_CACHE_TTL_SEC,
      );
    } catch {
      // Non-blocking cache write
    }
  }

  /**
   * Creates a new UserSession record in PostgreSQL DB.
   * Supports optional Prisma transaction client (`tx`) for atomic registration transactions.
   */
  async createSession(
    adminId: string,
    userAgent?: string,
    ipAddress?: string,
    familyId?: string,
    tx?: any,
  ) {
    const db = tx || this.prisma;
    const sessionFamilyId = familyId || uuidv4();
    const rawRefreshToken = this.tokenService.generateRefreshToken();
    const tokenHash = this.tokenService.hashToken(rawRefreshToken);
    const expiresAt = this.tokenService.calculateExpiryDate(60);

    const session = await db.userSession.create({
      data: {
        adminId,
        tokenHash,
        familyId: sessionFamilyId,
        expiresAt,
        userAgent: userAgent || null,
        ipAddress: ipAddress || null,
      },
    });

    return {
      session,
      rawRefreshToken,
    };
  }

  /**
   * Finds session by raw refresh token (hashing raw token first).
   */
  async findSessionByToken(rawRefreshToken: string) {
    if (!rawRefreshToken || typeof rawRefreshToken !== 'string') {
      return null;
    }
    const tokenHash = this.tokenService.hashToken(rawRefreshToken);
    return this.prisma.userSession.findUnique({
      where: { tokenHash },
      include: { admin: { include: { salon: true } } },
    });
  }

  /**
   * Executes Refresh Token Rotation (RTR):
   * 1. Revokes the existing session and clears its Redis validation cache.
   * 2. Creates a new session under the same familyId.
   */
  async rotateSession(existingSession: any, userAgent?: string, ipAddress?: string) {
    await this.prisma.userSession.update({
      where: { id: existingSession.id },
      data: { isRevoked: true, revokedAt: new Date() },
    });
    await this.invalidateSessionCacheIds([existingSession.id]);

    return this.createSession(
      existingSession.adminId,
      userAgent || existingSession.userAgent,
      ipAddress || existingSession.ipAddress,
      existingSession.familyId,
    );
  }

  /**
   * Token Family Revocation protocol triggered on refresh token reuse.
   * Revokes all active sessions sharing the familyId.
   */
  async revokeFamily(familyId: string) {
    const active = await this.prisma.userSession.findMany({
      where: { familyId, isRevoked: false },
      select: { id: true, adminId: true },
    });
    await this.prisma.userSession.updateMany({
      where: { familyId },
      data: { isRevoked: true, revokedAt: new Date() },
    });
    await this.invalidateSessionCacheIds(active.map((s) => s.id));
    if (active[0]?.adminId) {
      await this.invalidateAdminAuthCache(active[0].adminId);
    }
  }

  /**
   * Single session revocation (logout).
   */
  async revokeSessionByToken(rawRefreshToken: string) {
    if (!rawRefreshToken) return;
    const tokenHash = this.tokenService.hashToken(rawRefreshToken);
    const matches = await this.prisma.userSession.findMany({
      where: { tokenHash },
      select: { id: true, adminId: true },
    });
    await this.prisma.userSession.updateMany({
      where: { tokenHash },
      data: { isRevoked: true, revokedAt: new Date() },
    });
    await this.invalidateSessionCacheIds(matches.map((m) => m.id));
    if (matches[0]?.adminId) {
      await this.invalidateAdminAuthCache(matches[0].adminId);
    }
  }

  /**
   * Revokes all active sessions for a user (logout-all or password reset).
   */
  async revokeAllUserSessions(adminId: string) {
    const active = await this.prisma.userSession.findMany({
      where: { adminId, isRevoked: false },
      select: { id: true },
    });
    await this.prisma.userSession.updateMany({
      where: { adminId, isRevoked: false },
      data: { isRevoked: true, revokedAt: new Date() },
    });
    await this.invalidateSessionCacheIds(active.map((s) => s.id));
    await this.invalidateAdminAuthCache(adminId);
  }

  /**
   * Revokes all other active sessions for an admin while keeping currentSessionId active.
   */
  async revokeOtherUserSessions(adminId: string, currentSessionId?: string) {
    const whereClause: any = {
      adminId,
      isRevoked: false,
      ...(currentSessionId ? { id: { not: currentSessionId } } : {}),
    };
    const active = await this.prisma.userSession.findMany({
      where: whereClause,
      select: { id: true },
    });
    if (active.length === 0) return;

    await this.prisma.userSession.updateMany({
      where: { id: { in: active.map((s) => s.id) } },
      data: { isRevoked: true, revokedAt: new Date() },
    });
    await this.invalidateSessionCacheIds(active.map((s) => s.id));
    await this.invalidateAdminAuthCache(adminId);
  }

  /**
   * Validates a session by ID (used by JwtStrategy) with short-TTL Redis caching.
   */
  async validateSession(sessionId: string): Promise<boolean> {
    if (!sessionId) return false;

    if (this.redisService?.isReady()) {
      try {
        const cached = await this.redisService.client.get(this.sessionCacheKey(sessionId));
        if (cached === '1') return true;
        if (cached === '0') return false;
      } catch {
        // Fallback to PostgreSQL below
      }
    }

    const session = await this.prisma.userSession.findUnique({
      where: { id: sessionId },
    });
    const isValid = Boolean(session && !session.isRevoked && new Date() <= session.expiresAt);

    if (this.redisService?.isReady()) {
      await this.redisService.client
        .set(this.sessionCacheKey(sessionId), isValid ? '1' : '0', 'EX', SESSION_CACHE_TTL_SEC)
        .catch(() => {});
    }

    return isValid;
  }
}
