import { HttpException, UnauthorizedException } from '@nestjs/common';
import { AdminRole, SalonStatus } from '@prisma/client';
import * as crypto from 'crypto';
import { AuthService } from '../../../../src/modules/core/auth/auth.service';
import { AuthRateLimitGuard } from '../../../../src/modules/core/auth/guards/auth-rate-limit.guard';
import { SessionService } from '../../../../src/modules/core/auth/services/session.service';
import {
  parseDurationToSeconds,
  TokenService,
} from '../../../../src/modules/core/auth/services/token.service';

describe('Auth Hardening: Token TTL, Rate Limiting, Session Cache & Login Guards', () => {
  describe('TokenService & Duration Parsing', () => {
    it('defaults access JWT lifetime to 15m (900s) and parses duration units accurately', () => {
      const prevTtl = process.env.JWT_EXPIRES_IN;
      delete process.env.JWT_EXPIRES_IN;
      try {
        const jwtMock = { sign: jest.fn().mockReturnValue('signed-jwt') } as any;
        const tokenService = new TokenService(jwtMock);

        expect(tokenService.getAccessTokenExpiresIn()).toBe('15m');
        expect(tokenService.getAccessTokenExpiresInSeconds()).toBe(900);
        expect(parseDurationToSeconds('30m')).toBe(1800);
        expect(parseDurationToSeconds('2h')).toBe(7200);
        expect(parseDurationToSeconds('60d')).toBe(5184000);

        tokenService.generateAccessToken({
          sub: 'adm-1',
          email: 'owner@salon.com',
          role: 'SALON_OWNER',
        });
        expect(jwtMock.sign).toHaveBeenCalledWith(expect.any(Object), { expiresIn: '15m' });
      } finally {
        if (prevTtl !== undefined) {
          process.env.JWT_EXPIRES_IN = prevTtl;
        }
      }
    });
  });

  describe('AuthRateLimitGuard', () => {
    it('allows loopback traffic and throttles excessive remote login attempts', async () => {
      const guard = new AuthRateLimitGuard();
      const loopbackCtx = {
        switchToHttp: () => ({
          getRequest: () => ({ ip: '127.0.0.1', path: '/api/v1/auth/login', headers: {} }),
        }),
      } as any;
      await expect(guard.canActivate(loopbackCtx)).resolves.toBe(true);

      const prevEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      try {
        const remoteCtx = {
          switchToHttp: () => ({
            getRequest: () => ({
              ip: '203.0.113.42',
              path: '/api/v1/auth/login',
              headers: {},
            }),
          }),
        } as any;
        for (let i = 0; i < 20; i += 1) {
          await expect(guard.canActivate(remoteCtx)).resolves.toBe(true);
        }
        await expect(guard.canActivate(remoteCtx)).rejects.toThrow(HttpException);
      } finally {
        process.env.NODE_ENV = prevEnv;
      }
    });
  });

  describe('SessionService Redis Cache & Selective Revocation', () => {
    it('uses Redis session cache to avoid DB hits and clears cache on revocation', async () => {
      const store = new Map<string, string>();
      const redisMock = {
        isReady: () => true,
        client: {
          get: jest.fn(async (k: string) => store.get(k) ?? null),
          set: jest.fn(async (k: string, v: string) => {
            store.set(k, v);
            return 'OK';
          }),
          del: jest.fn(async (...keys: string[]) => {
            keys.forEach((k) => store.delete(k));
            return keys.length;
          }),
        },
      } as any;

      const prismaMock = {
        userSession: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'sess-1',
            isRevoked: false,
            expiresAt: new Date(Date.now() + 60_000),
          }),
          findMany: jest.fn().mockResolvedValue([{ id: 'sess-2' }]),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
      } as any;

      const service = new SessionService(prismaMock, {} as any, redisMock);

      expect(await service.validateSession('sess-1')).toBe(true);
      expect(prismaMock.userSession.findUnique).toHaveBeenCalledTimes(1);

      // Second validation uses Redis cache cleanly with zero DB hits
      expect(await service.validateSession('sess-1')).toBe(true);
      expect(prismaMock.userSession.findUnique).toHaveBeenCalledTimes(1);

      // Selective revocation leaves current session untouched and clears revoked session cache
      store.set('styleslot:auth:sess:sess-2', '1');
      await service.revokeOtherUserSessions('adm-1', 'sess-1');
      expect(store.has('styleslot:auth:sess:sess-1')).toBe(true);
      expect(store.has('styleslot:auth:sess:sess-2')).toBe(false);
    });
  });

  describe('AuthService Login Suspension & Session Invalidation Guards', () => {
    it('blocks login for suspended salons and keeps current session when changing password', async () => {
      const prismaMock = {
        admin: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'adm-1',
            email: 'owner@salon.com',
            name: 'Owner',
            status: 'ACTIVE',
            role: AdminRole.SALON_OWNER,
            salonId: 'sal-1',
            passwordHash: 'hash',
            salon: {
              id: 'sal-1',
              name: 'Demo',
              slug: 'demo',
              status: SalonStatus.SUSPENDED,
            },
          }),
          update: jest.fn().mockResolvedValue({}),
        },
        adminPasswordReset: {
          findFirst: jest.fn(),
          update: jest.fn(),
        },
      } as any;

      const passwordMock = {
        compare: jest.fn().mockResolvedValue(true),
        hash: jest.fn().mockResolvedValue('new-hash'),
      } as any;

      const tokenMock = {
        getAccessTokenExpiresInSeconds: jest.fn().mockReturnValue(900),
      } as any;

      const sessionMock = {
        revokeOtherUserSessions: jest.fn().mockResolvedValue(undefined),
        revokeAllUserSessions: jest.fn().mockResolvedValue(undefined),
      } as any;

      const service = new AuthService(
        prismaMock,
        passwordMock,
        tokenMock,
        sessionMock,
        {} as any,
      );

      await expect(
        service.login({ email: 'owner@salon.com', password: 'Password123' }),
      ).rejects.toThrow(UnauthorizedException);

      await service.changePassword(
        'adm-1',
        { currentPassword: 'OldPassword123', newPassword: 'NewPassword123' },
        'sess-current',
      );
      expect(sessionMock.revokeOtherUserSessions).toHaveBeenCalledWith('adm-1', 'sess-current');

      // Locks OTP immediately on 3rd failed attempt
      const otpHash = crypto.createHash('sha256').update('123456').digest('hex');
      prismaMock.adminPasswordReset.findFirst.mockResolvedValueOnce({
        id: 'rst-1',
        attempts: 2,
        otpHash,
        expiresAt: new Date(Date.now() + 60_000),
      });
      await expect(
        service.verifyResetOtp({ identifier: 'owner@salon.com', otp: '999999' }),
      ).rejects.toThrow(/code locked/i);
      expect(prismaMock.adminPasswordReset.update).toHaveBeenCalledWith({
        where: { id: 'rst-1' },
        data: { attempts: 3, isUsed: true },
      });
    });
  });
});
