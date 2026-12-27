import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Optional,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RedisService } from '../../../../../database/redis.service';

export const WEB_FLOW_RATE_LIMIT_KEY = 'web_flow_rate_limit';

export interface WebFlowRateLimitOptions {
  bucket: string;
  limit: number;
  windowSec: number;
}

export const WebFlowRateLimit = (options: WebFlowRateLimitOptions) =>
  SetMetadata(WEB_FLOW_RATE_LIMIT_KEY, options);

const DEFAULT_RATE_LIMIT: WebFlowRateLimitOptions = {
  bucket: 'default',
  limit: 40,
  windowSec: 60,
};

/**
 * Protects unauthenticated @Public() WhatsApp Web-Flow endpoints from token guessing,
 * scraping, or confirm flooding via Redis atomic counters with memory fallback.
 */
@Injectable()
export class WhatsAppWebFlowRateLimitGuard implements CanActivate {
  private readonly memoryCounters = new Map<string, { count: number; resetAt: number }>();

  constructor(
    @Optional() private readonly reflector?: Reflector,
    @Optional() private readonly redisService?: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    if (!req) return true;

    const options =
      this.reflector?.get<WebFlowRateLimitOptions>(WEB_FLOW_RATE_LIMIT_KEY, context.getHandler()) ||
      DEFAULT_RATE_LIMIT;

    const clientIp = this.extractClientIp(req);
    const key = `wa:webflow:rl:${options.bucket}:${clientIp}`;

    const allowed = await this.consumeQuota(key, options.limit, options.windowSec);
    if (!allowed) {
      throw new HttpException(
        'Too many booking requests. Please wait a moment and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }

  private extractClientIp(req: any): string {
    const forwarded = req.headers?.['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
      return forwarded.split(',')[0].trim();
    }
    return req.ip || req.socket?.remoteAddress || 'unknown';
  }

  private async consumeQuota(key: string, limit: number, windowSec: number): Promise<boolean> {
    try {
      if (this.redisService?.isReady()) {
        const count = await this.redisService.client.incr(key);
        if (count === 1) {
          await this.redisService.client.expire(key, windowSec);
        }
        return count <= limit;
      }
    } catch {
      // Fall through cleanly to bounded in-memory limiter
    }

    const now = Date.now();
    const entry = this.memoryCounters.get(key);
    if (!entry || now > entry.resetAt) {
      this.memoryCounters.set(key, { count: 1, resetAt: now + windowSec * 1000 });
      if (this.memoryCounters.size > 5000) {
        const oldestKey = this.memoryCounters.keys().next().value;
        if (oldestKey) this.memoryCounters.delete(oldestKey);
      }
      return true;
    }

    entry.count += 1;
    return entry.count <= limit;
  }
}
