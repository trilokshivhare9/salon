import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Optional,
} from '@nestjs/common';
import { RedisService } from '../../../../database/redis.service';

const AUTH_WINDOW_SEC = 15 * 60; // 15 minutes
const MAX_MEMORY_BUCKETS = 2000;

interface RatePolicy {
  bucket: string;
  limit: number;
  message: string;
}

/**
 * Protects public authentication endpoints against credential stuffing,
 * brute-force OTP guessing, and password-reset email floods while bypassing local dev.
 */
@Injectable()
export class AuthRateLimitGuard implements CanActivate {
  private readonly memoryCounters = new Map<string, { count: number; resetAt: number }>();

  constructor(@Optional() private readonly redisService?: RedisService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    if (!req) return true;

    const ip = this.extractClientIp(req);
    if (process.env.NODE_ENV === 'development' || this.isLoopbackIp(ip)) {
      return true;
    }

    const policy = this.resolvePolicy(String(req.path || req.url || '').toLowerCase());
    const key = `styleslot:auth-rl:${policy.bucket}:${ip}`;
    const allowed = await this.consumeQuota(key, policy.limit);

    if (!allowed) {
      throw new HttpException(policy.message, HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }

  private resolvePolicy(reqPath: string): RatePolicy {
    if (reqPath.includes('refresh')) {
      return {
        bucket: 'refresh',
        limit: 60,
        message: 'Too many session refresh attempts. Please sign in again.',
      };
    }
    if (reqPath.includes('verify-reset-otp') || reqPath.includes('reset-password-otp')) {
      return {
        bucket: 'reset-verify',
        limit: 15,
        message: 'Too many verification attempts. Please wait 15 minutes before trying again.',
      };
    }
    if (reqPath.includes('forgot-password')) {
      return {
        bucket: 'forgot',
        limit: 10,
        message: 'Too many password reset requests. Please wait 15 minutes before trying again.',
      };
    }
    return {
      bucket: 'login',
      limit: 20,
      message: 'Too many sign-in attempts from this network. Please wait 15 minutes and try again.',
    };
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
          await this.redisService.client.expire(key, AUTH_WINDOW_SEC);
        }
        return count <= limit;
      }
    } catch {
      // Fallback to bounded in-memory limiter if Redis is unavailable
    }

    const now = Date.now();
    if (this.memoryCounters.size >= MAX_MEMORY_BUCKETS) {
      for (const [k, v] of this.memoryCounters.entries()) {
        if (now > v.resetAt) this.memoryCounters.delete(k);
      }
    }

    const entry = this.memoryCounters.get(key);
    if (!entry || now > entry.resetAt) {
      this.memoryCounters.set(key, {
        count: 1,
        resetAt: now + AUTH_WINDOW_SEC * 1000,
      });
      return true;
    }

    entry.count += 1;
    return entry.count <= limit;
  }
}
