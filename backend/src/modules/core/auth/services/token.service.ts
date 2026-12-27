import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { JwtPayload } from '../jwt.strategy';

const DEFAULT_ACCESS_TTL = '15m';
const DEFAULT_ACCESS_TTL_SEC = 900;

export function parseDurationToSeconds(raw: string | number | undefined): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.floor(raw);
  }
  const str = String(raw || '').trim().toLowerCase();
  if (!str) return DEFAULT_ACCESS_TTL_SEC;
  if (/^\d+$/.test(str)) return parseInt(str, 10);

  const match = /^(\d+)\s*([smhd])$/.exec(str);
  if (!match) return DEFAULT_ACCESS_TTL_SEC;

  const value = parseInt(match[1], 10);
  switch (match[2]) {
    case 's':
      return value;
    case 'm':
      return value * 60;
    case 'h':
      return value * 3600;
    case 'd':
      return value * 86400;
    default:
      return DEFAULT_ACCESS_TTL_SEC;
  }
}

@Injectable()
export class TokenService {
  constructor(
    private jwtService: JwtService,
    @Optional() private readonly configService?: ConfigService,
  ) {}

  hashToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }

  generateRefreshToken(): string {
    return `rt_${uuidv4()}_${crypto.randomBytes(16).toString('hex')}`;
  }

  calculateExpiryDate(days: number = 60): Date {
    const dt = new Date();
    dt.setDate(dt.getDate() + days);
    return dt;
  }

  getAccessTokenExpiresIn(): string {
    return (
      this.configService?.get<string>('jwt.expiresIn') ||
      process.env.JWT_EXPIRES_IN ||
      DEFAULT_ACCESS_TTL
    );
  }

  getAccessTokenExpiresInSeconds(): number {
    return parseDurationToSeconds(this.getAccessTokenExpiresIn());
  }

  generateAccessToken(payload: JwtPayload): string {
    return this.jwtService.sign(payload, {
      expiresIn: this.getAccessTokenExpiresIn(),
    });
  }
}
