import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Optional,
} from '@nestjs/common';
import { RedisService } from '../../../database/redis.service';

const REGISTER_LIMIT_PER_WINDOW = 10;
const OTP_SEND_LIMIT_PER_WINDOW = 25;
const CODE_CHECK_LIMIT_PER_WINDOW = 120;
const RATE_WINDOW_SEC = 60 * 60; // 1 hour

/**
 * Protects public self-onboarding against automated spam registration floods
 * while keeping local development & legitimate retries friendly.
 */
@Injectable()
export class PublicOnboardingRateLimitGuard implements CanActivate {
  private readonly memoryCounters = new Map<string, { count: number; resetAt: number }>();

  constructor(@Optional() private readonly redisService?: RedisService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    if (!req) return true;

    const ip = this.extractClientIp(req);

    // Never block local dev testing or loopback requests
    if (process.env.NODE_ENV === 'development' || this.isLoopbackIp(ip)) {
      return true;
    }

    const reqPath = String(req.path || req.url || '').toLowerCase();
    const isCodeCheck = reqPath.includes('check-code');
    const isOtpSend = !isCodeCheck && reqPath.includes('verify-email');
    const bucket = isCodeCheck ? 'code-check' : isOtpSend ? 'otp' : 'register';
    const limit = isCodeCheck
      ? CODE_CHECK_LIMIT_PER_WINDOW
      : isOtpSend
        ? OTP_SEND_LIMIT_PER_WINDOW
        : REGISTER_LIMIT_PER_WINDOW;
    const key = `styleslot:rl:${bucket}:${ip}`;

    const allowed = await this.consumeQuota(key, limit);
    if (!allowed) {
      throw new HttpException(
        isCodeCheck
          ? 'Too many salon code checks from this network. Please pause briefly and try again.'
          : isOtpSend
            ? 'Too many verification code requests. Please wait a few minutes before trying again.'
            : 'Too many registration requests from this network. Please wait a few minutes and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }

  private isLoopbackIp(ip: string): boolean {
    const normalized = ip.trim().toLowerCase();
    return (
      normalized === '127.0.0.1' ||
      normalized === '::1' ||
      normalized === '::ffff:127.0.0.1' ||
      normalized === 'localhost'
    );
  }

  private extractClientIp(req: any): string {
    const forwarded = req.headers?.['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
      return forwarded.split(',')[0].trim();
    }
    return req.ip || req.socket?.remoteAddress || 'unknown';
  }

  private async consumeQuota(key: string, limit: number): Promise<boolean> {
    try {
      if (this.redisService?.isReady()) {
        const count = await this.redisService.client.incr(key);
        if (count === 1) {
          await this.redisService.client.expire(key, RATE_WINDOW_SEC);
        }
        return count <= limit;
      }
    } catch {
      // Fallback safely to bounded memory limiter
    }

    const now = Date.now();
    const entry = this.memoryCounters.get(key);
    if (!entry || now > entry.resetAt) {
      this.memoryCounters.set(key, {
        count: 1,
        resetAt: now + RATE_WINDOW_SEC * 1000,
      });
      if (this.memoryCounters.size > 2000) {
        const oldestKey = this.memoryCounters.keys().next().value;
        if (oldestKey) this.memoryCounters.delete(oldestKey);
      }
      return true;
    }

    entry.count += 1;
    return entry.count <= limit;
  }
}
