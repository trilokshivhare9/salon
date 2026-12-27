import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  Optional,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { AdminRole, DayOfWeek, SalonStatus, WhatsAppMode } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { seedDefaultSalonCategories } from '../../../common/constants/default-salon-categories';
import { SalonCodeUtility } from '../../../common/utils/salon-code.utility';
import { TimeUtility } from '../../../common/utils/time.utility';
import { PrismaService } from '../../../database/prisma.service';
import { RedisService } from '../../../database/redis.service';
import { MailService } from '../mail/mail.service';
import { RegisterPublicSalonDto } from './dto/register-public-salon.dto';
import {
  ConfirmRegistrationEmailOtpDto,
  SendRegistrationEmailOtpDto,
} from './dto/verify-registration-email.dto';

export interface PublicSalonRegistrationResult {
  id: string;
  name: string;
  slug: string;
  salonCode: string;
  ownerName: string;
  email: string;
  phone: string;
  city: string;
  status: SalonStatus;
  whatsappMode: WhatsAppMode;
  welcomeEmailSent?: boolean;
}

export interface CheckSalonCodeResult {
  code: string;
  available: boolean;
  reason?: 'INVALID_FORMAT' | 'RESERVED' | 'TAKEN';
  message: string;
  suggestions: string[];
}

const REG_OTP_TTL_SEC = 10 * 60;
const REG_COOLDOWN_TTL_SEC = 60;
const REG_VERIFIED_TOKEN_TTL_SEC = 30 * 60;
const REG_MAX_OTP_ATTEMPTS = 5;

const ALL_DAYS: DayOfWeek[] = [
  DayOfWeek.MONDAY,
  DayOfWeek.TUESDAY,
  DayOfWeek.WEDNESDAY,
  DayOfWeek.THURSDAY,
  DayOfWeek.FRIDAY,
  DayOfWeek.SATURDAY,
  DayOfWeek.SUNDAY,
];

@Injectable()
export class PublicOnboardingService {
  private readonly logger = new Logger(PublicOnboardingService.name);
  private readonly memoryOtpStore = new Map<
    string,
    { otpHash: string; attempts: number; expiresAt: number; cooldownUntil: number }
  >();
  private readonly memoryVerifiedTokens = new Map<
    string,
    { email: string; expiresAt: number }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
    @Optional() private readonly redisService?: RedisService,
  ) {}

  private maskEmail(email: string): string {
    const parts = email.split('@');
    if (parts.length !== 2) return '***@***.com';
    const local = parts[0];
    const maskedLocal =
      local.length > 2 ? `${local.slice(0, 2)}***` : `${local.slice(0, 1)}***`;
    return `${maskedLocal}@${parts[1]}`;
  }

  private otpRedisKey(email: string): string {
    return `styleslot:reg:otp:${email}`;
  }

  private cooldownRedisKey(email: string): string {
    return `styleslot:reg:otp-cd:${email}`;
  }

  private verifiedRedisKey(token: string): string {
    return `styleslot:reg:verified:${token}`;
  }

  async sendRegistrationEmailOtp(dto: SendRegistrationEmailOtpDto) {
    if (dto.website && dto.website.trim().length > 0) {
      throw new BadRequestException('Invalid verification request.');
    }

    const email = dto.email.toLowerCase().trim();
    const existing = await this.prisma.admin.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(
        `An account with email '${email}' already exists. Please sign in or use a different email.`,
      );
    }

    const now = Date.now();
    if (this.redisService?.isReady()) {
      const cdTtl = await this.redisService.client.ttl(this.cooldownRedisKey(email));
      if (cdTtl > 0) {
        throw new BadRequestException(
          `Please wait ${cdTtl}s before requesting another verification code.`,
        );
      }
    } else {
      const mem = this.memoryOtpStore.get(email);
      if (mem && mem.cooldownUntil > now) {
        const waitSec = Math.ceil((mem.cooldownUntil - now) / 1000);
        throw new BadRequestException(
          `Please wait ${waitSec}s before requesting another verification code.`,
        );
      }
    }

    const rawOtp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = crypto.createHash('sha256').update(rawOtp).digest('hex');

    if (this.redisService?.isReady()) {
      await this.redisService.client.set(
        this.otpRedisKey(email),
        JSON.stringify({ otpHash, attempts: 0 }),
        'EX',
        REG_OTP_TTL_SEC,
      );
      await this.redisService.client.set(
        this.cooldownRedisKey(email),
        '1',
        'EX',
        REG_COOLDOWN_TTL_SEC,
      );
    } else {
      this.memoryOtpStore.set(email, {
        otpHash,
        attempts: 0,
        expiresAt: now + REG_OTP_TTL_SEC * 1000,
        cooldownUntil: now + REG_COOLDOWN_TTL_SEC * 1000,
      });
    }

    await this.mailService.sendRegistrationEmailOtp(
      email,
      rawOtp,
      dto.ownerName?.trim() || 'Salon Owner',
    );

    return {
      success: true,
      maskedEmail: this.maskEmail(email),
      expiresInSeconds: REG_OTP_TTL_SEC,
      cooldownSeconds: REG_COOLDOWN_TTL_SEC,
    };
  }

  async confirmRegistrationEmailOtp(dto: ConfirmRegistrationEmailOtpDto) {
    const email = dto.email.toLowerCase().trim();
    const inputHash = crypto.createHash('sha256').update(dto.otp.trim()).digest('hex');
    const now = Date.now();

    if (this.redisService?.isReady()) {
      const key = this.otpRedisKey(email);
      const raw = await this.redisService.client.get(key);
      if (!raw) {
        throw new BadRequestException(
          'Verification code expired or not found. Please request a new code.',
        );
      }
      const record = JSON.parse(raw) as { otpHash: string; attempts: number };
      if (record.attempts >= REG_MAX_OTP_ATTEMPTS) {
        await this.redisService.client.del(key);
        throw new BadRequestException(
          'Too many wrong attempts. Please request a new verification code.',
        );
      }
      if (record.otpHash !== inputHash) {
        const nextAttempts = record.attempts + 1;
        if (nextAttempts >= REG_MAX_OTP_ATTEMPTS) {
          await this.redisService.client.del(key);
          throw new BadRequestException(
            'Too many wrong attempts. Please request a new verification code.',
          );
        }
        const remainingTtl = Math.max(60, await this.redisService.client.ttl(key));
        await this.redisService.client.set(
          key,
          JSON.stringify({ otpHash: record.otpHash, attempts: nextAttempts }),
          'EX',
          remainingTtl,
        );
        throw new BadRequestException(
          `Incorrect code. ${REG_MAX_OTP_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
        );
      }

      await this.redisService.client.del(key);
    } else {
      const record = this.memoryOtpStore.get(email);
      if (!record || now > record.expiresAt) {
        this.memoryOtpStore.delete(email);
        throw new BadRequestException(
          'Verification code expired or not found. Please request a new code.',
        );
      }
      if (record.otpHash !== inputHash) {
        record.attempts += 1;
        if (record.attempts >= REG_MAX_OTP_ATTEMPTS) {
          this.memoryOtpStore.delete(email);
          throw new BadRequestException(
            'Too many wrong attempts. Please request a new verification code.',
          );
        }
        throw new BadRequestException(
          `Incorrect code. ${REG_MAX_OTP_ATTEMPTS - record.attempts} attempt(s) remaining.`,
        );
      }
      this.memoryOtpStore.delete(email);
    }

    const token = crypto.randomBytes(24).toString('hex');
    if (this.redisService?.isReady()) {
      await this.redisService.client.set(
        this.verifiedRedisKey(token),
        email,
        'EX',
        REG_VERIFIED_TOKEN_TTL_SEC,
      );
    } else {
      this.memoryVerifiedTokens.set(token, {
        email,
        expiresAt: now + REG_VERIFIED_TOKEN_TTL_SEC * 1000,
      });
    }

    return {
      verified: true,
      emailVerificationToken: token,
      expiresInSeconds: REG_VERIFIED_TOKEN_TTL_SEC,
    };
  }

  private async verifyEmailTokenOrThrow(email: string, token: string): Promise<void> {
    const cleanToken = (token || '').trim();
    if (!cleanToken) {
      throw new BadRequestException(
        'Please verify your owner email via OTP before registering.',
      );
    }
    if (this.redisService?.isReady()) {
      const savedEmail = await this.redisService.client.get(
        this.verifiedRedisKey(cleanToken),
      );
      if (!savedEmail || savedEmail !== email) {
        throw new BadRequestException(
          'Email verification expired or does not match. Please verify your email again.',
        );
      }
      return;
    }

    const rec = this.memoryVerifiedTokens.get(cleanToken);
    if (!rec || Date.now() > rec.expiresAt || rec.email !== email) {
      this.memoryVerifiedTokens.delete(cleanToken);
      throw new BadRequestException(
        'Email verification expired or does not match. Please verify your email again.',
      );
    }
  }

  private async consumeEmailToken(token: string): Promise<void> {
    const cleanToken = (token || '').trim();
    if (!cleanToken) return;
    if (this.redisService?.isReady()) {
      await this.redisService.client.del(this.verifiedRedisKey(cleanToken)).catch(() => {});
    }
    this.memoryVerifiedTokens.delete(cleanToken);
  }

  private normalizePhoneNumber(rawPhone: string): string {
    const cleaned = (rawPhone || '').replace(/[\s\-()]/g, '');
    if (/^[6-9]\d{9}$/.test(cleaned)) {
      return `+91${cleaned}`;
    }
    return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
  }

  private async suggestAvailableSalonCodes(requestedCode: string, limit = 3): Promise<string[]> {
    const suffixMatch = /^([A-Z0-9]{3,17})(\d{2})$/.exec(requestedCode);
    const cleanRoot = suffixMatch
      ? suffixMatch[1]
      : requestedCode.replace(/\d+$/, '') || requestedCode;
    const prefix = cleanRoot.slice(0, 17).padEnd(3, 'X');
    const pool = new Set<string>();

    for (let i = 1; i <= 9; i += 1) {
      pool.add(`${prefix}${String(i).padStart(2, '0')}`);
    }
    pool.add(`${prefix}99`);
    pool.add(`${requestedCode.slice(0, 17)}02`);
    pool.delete(requestedCode);

    const candidates = Array.from(pool).filter(
      (c) => SalonCodeUtility.isValidFormat(c) && !SalonCodeUtility.isReserved(c),
    );
    if (candidates.length === 0) return [];

    const existingRows = await this.prisma.salon.findMany({
      where: { salonCode: { in: candidates } },
      select: { salonCode: true },
    });
    const taken = new Set(existingRows.map((row) => row.salonCode));
    return candidates.filter((c) => !taken.has(c)).slice(0, limit);
  }

  /**
   * Checks whether a Salon Code is valid, unreserved, and available without exposing salon PII.
   * When taken or reserved, returns clean non-colliding suggestions in a single batch query.
   */
  async checkSalonCodeAvailability(rawCode: string): Promise<CheckSalonCodeResult> {
    const code = SalonCodeUtility.normalize(rawCode || '');

    if (!SalonCodeUtility.isValidFormat(code)) {
      return {
        code,
        available: false,
        reason: 'INVALID_FORMAT',
        message: 'Use 3–20 uppercase letters or numbers (e.g. LUXEC01).',
        suggestions: [],
      };
    }

    if (SalonCodeUtility.isReserved(code)) {
      const suggestions = await this.suggestAvailableSalonCodes(code);
      return {
        code,
        available: false,
        reason: 'RESERVED',
        message: `'${code}' is a reserved WhatsApp bot command. Try another code.`,
        suggestions,
      };
    }

    const existing = await this.prisma.salon.findUnique({
      where: { salonCode: code },
      select: { id: true },
    });

    if (existing) {
      const suggestions = await this.suggestAvailableSalonCodes(code);
      return {
        code,
        available: false,
        reason: 'TAKEN',
        message: `#${code} is already in use. Pick one below or customize.`,
        suggestions,
      };
    }

    return {
      code,
      available: true,
      message: `#${code} is available.`,
      suggestions: [],
    };
  }

  private async generateUniqueSalonCode(name: string): Promise<string> {
    const clean = SalonCodeUtility.normalize(name);
    let prefix = clean.slice(0, 5);
    if (prefix.length < 3) {
      prefix = (prefix || 'SLON').padEnd(3, 'X');
    }

    let index = 1;
    let code = `${prefix}${String(index).padStart(2, '0')}`;
    while (
      SalonCodeUtility.isReserved(code) ||
      (await this.prisma.salon.findUnique({ where: { salonCode: code }, select: { id: true } }))
    ) {
      index += 1;
      code = `${prefix}${String(index).padStart(2, '0')}`;
    }
    return code;
  }

  private async generateUniqueSlug(name: string): Promise<string> {
    const baseSlug =
      (name || '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'salon';

    let slug = baseSlug;
    let suffix = 1;
    while (await this.prisma.salon.findUnique({ where: { slug }, select: { id: true } })) {
      slug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }
    return slug;
  }

  async registerSalon(dto: RegisterPublicSalonDto): Promise<PublicSalonRegistrationResult> {
    if (dto.website && dto.website.trim().length > 0) {
      throw new BadRequestException('Invalid registration submission.');
    }

    const email = dto.email.toLowerCase().trim();
    await this.verifyEmailTokenOrThrow(email, dto.emailVerificationToken);

    const phone = this.normalizePhoneNumber(dto.phone);
    const localTenDigits = phone.replace(/^\+91/, '').replace(/[^\d]/g, '');
    const phoneVariants = Array.from(new Set([phone, phone.replace(/^\+/, ''), localTenDigits])).filter(
      Boolean,
    );

    const openTime = dto.openTime || '09:00';
    const closeTime = dto.closeTime || '21:00';
    if (openTime >= closeTime) {
      throw new BadRequestException('Closing time must be later than opening time.');
    }

    // Build validated 7-day operating schedule
    const scheduleMap = new Map<
      DayOfWeek,
      { dayOfWeek: DayOfWeek; isClosed: boolean; startTime: string; endTime: string }
    >();
    const closedDay =
      dto.closedDay && dto.closedDay !== 'NONE' ? (dto.closedDay as DayOfWeek) : null;

    for (const day of ALL_DAYS) {
      scheduleMap.set(day, {
        dayOfWeek: day,
        isClosed: closedDay === day,
        startTime: openTime,
        endTime: closeTime,
      });
    }

    if (Array.isArray(dto.schedule) && dto.schedule.length > 0) {
      for (const item of dto.schedule) {
        const sTime = item.startTime || openTime;
        const eTime = item.endTime || closeTime;
        if (!item.isClosed && sTime >= eTime) {
          throw new BadRequestException(
            `Closing time must be after opening time for ${item.dayOfWeek.toLowerCase()}.`,
          );
        }
        scheduleMap.set(item.dayOfWeek, {
          dayOfWeek: item.dayOfWeek,
          isClosed: Boolean(item.isClosed),
          startTime: sTime,
          endTime: eTime,
        });
      }
    }

    const openDays = Array.from(scheduleMap.values())
      .filter((d) => !d.isClosed)
      .map((d) => d.dayOfWeek);
    if (openDays.length === 0) {
      throw new BadRequestException('Please keep at least 1 working day open.');
    }

    // Validate optional daily/custom breaks
    const validatedBreaks: Array<{
      title: string;
      startTime: string;
      endTime: string;
      days: DayOfWeek[];
    }> = [];
    if (Array.isArray(dto.breaks)) {
      for (const brk of dto.breaks) {
        if (brk.startTime >= brk.endTime) {
          throw new BadRequestException(
            `Break "${brk.title}" end time must be later than its start time.`,
          );
        }
        const targetDays =
          Array.isArray(brk.days) && brk.days.length > 0 ? brk.days : openDays;
        if (targetDays.length > 0) {
          validatedBreaks.push({
            title: brk.title.trim() || 'Break',
            startTime: brk.startTime,
            endTime: brk.endTime,
            days: targetDays,
          });
        }
      }
    }

    const [existingByEmail, existingByPhone, superAdmin] = await Promise.all([
      this.prisma.admin.findUnique({ where: { email }, select: { id: true } }),
      this.prisma.admin.findFirst({
        where: { phone: { in: phoneVariants } },
        select: { id: true },
      }),
      this.prisma.admin.findFirst({
        where: { role: AdminRole.SUPER_ADMIN },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      }),
    ]);

    if (existingByEmail) {
      throw new ConflictException(
        `An account with email '${email}' already exists. Please sign in or use a different email.`,
      );
    }

    if (existingByPhone) {
      throw new ConflictException(
        'An owner account with this mobile number already exists. Please sign in from Salon Login.',
      );
    }

    if (!superAdmin) {
      throw new InternalServerErrorException(
        'Platform onboarding is temporarily unavailable. Please contact support.',
      );
    }

    let salonCode: string;
    if (dto.salonCode) {
      salonCode = SalonCodeUtility.normalize(dto.salonCode);
      if (!SalonCodeUtility.isValidFormat(salonCode)) {
        throw new BadRequestException('Salon code must be 3-20 uppercase letters or numbers.');
      }
      if (SalonCodeUtility.isReserved(salonCode)) {
        throw new BadRequestException(
          `Salon code '${salonCode}' is a reserved WhatsApp command keyword. Please pick another.`,
        );
      }
      const existingCode = await this.prisma.salon.findUnique({
        where: { salonCode },
        select: { id: true },
      });
      if (existingCode) {
        throw new ConflictException(
          `Salon code '${salonCode}' is already in use. Please enter a different Salon Code (e.g. '${salonCode.slice(0, 16)}02').`,
        );
      }
    } else {
      salonCode = await this.generateUniqueSalonCode(dto.name);
    }

    const slug = await this.generateUniqueSlug(dto.name);
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(dto.password, salt);

    const hasCoords =
      dto.latitude !== undefined &&
      dto.longitude !== undefined &&
      !Number.isNaN(dto.latitude) &&
      !Number.isNaN(dto.longitude);

    const resolvedMapsUrl =
      dto.googleMapsUrl?.trim() ||
      (hasCoords ? `https://www.google.com/maps?q=${dto.latitude},${dto.longitude}` : null);

    const created = await this.prisma.$transaction(async (tx) => {
      const salon = await tx.salon.create({
        data: {
          createdByAdminId: superAdmin.id,
          name: dto.name.trim(),
          slug,
          salonCode,
          phone,
          email,
          address: dto.address?.trim() || null,
          city: dto.city.trim(),
          latitude: hasCoords ? Number(dto.latitude) : null,
          longitude: hasCoords ? Number(dto.longitude) : null,
          googleMapsUrl: resolvedMapsUrl,
          locationType: dto.locationType || (hasCoords ? 'GPS' : 'MANUAL'),
          timezone: TimeUtility.DEFAULT_TIMEZONE,
          status: SalonStatus.INACTIVE,
          defaultStartTime: openTime,
          defaultEndTime: closeTime,
        },
      });

      await tx.admin.create({
        data: {
          salonId: salon.id,
          name: dto.ownerName.trim(),
          email,
          phone,
          passwordHash,
          role: AdminRole.SALON_OWNER,
        },
      });

      await tx.salonWorkingHours.createMany({
        data: Array.from(scheduleMap.values()).map((row) => ({
          salonId: salon.id,
          dayOfWeek: row.dayOfWeek,
          isClosed: row.isClosed,
          startTime: row.startTime,
          endTime: row.endTime,
        })),
      });

      if (validatedBreaks.length > 0 && (tx as any).salonBreak) {
        await (tx as any).salonBreak.createMany({
          data: validatedBreaks.map((b) => ({
            salonId: salon.id,
            title: b.title,
            startTime: b.startTime,
            endTime: b.endTime,
            days: b.days,
          })),
        });
      }

      await tx.whatsAppAccount.create({
        data: {
          salonId: salon.id,
          mode: WhatsAppMode.SHARED,
          phoneNumberId: null,
          displayPhoneNumber: null,
          isActive: true,
        },
      });

      await seedDefaultSalonCategories(tx, salon.id);

      return salon;
    });

    await this.consumeEmailToken(dto.emailVerificationToken);

    const welcomeRes = await this.mailService
      .sendSalonWelcomeEmail({
        toEmail: email,
        ownerName: dto.ownerName.trim(),
        salonName: created.name,
        salonCode: created.salonCode || salonCode,
        slug: created.slug,
        phone,
        whatsappMode: WhatsAppMode.SHARED,
      })
      .catch((err: any) => {
        this.logger.warn(
          `[PublicOnboarding] Welcome email dispatch warning for ${email}: ${err?.message || err}`,
        );
        return { sent: false };
      });

    this.logger.log(
      `[PublicOnboarding] Registered salon slug=${created.slug} code=${created.salonCode} city=${created.city}`,
    );

    return {
      id: created.id,
      name: created.name,
      slug: created.slug,
      salonCode: created.salonCode || salonCode,
      ownerName: dto.ownerName.trim(),
      email,
      phone,
      city: created.city || dto.city.trim(),
      status: created.status,
      whatsappMode: WhatsAppMode.SHARED,
      welcomeEmailSent: Boolean(welcomeRes?.sent),
    };
  }
}
