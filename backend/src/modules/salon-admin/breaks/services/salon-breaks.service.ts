import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Logger,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { PrismaService } from '../../../../database/prisma.service';
import { DayOfWeek } from '@prisma/client';
import { CreateFacilityBreakDto } from '../dto/create-facility-break.dto';
import { UpdateFacilityBreakDto } from '../dto/update-facility-break.dto';
import { UpdateRoutineBreakDto, DeleteRoutineBreakDto } from '../dto/routine-break.dto';
import { BreakPropagationEngine } from './break-propagation.engine';
import { AppointmentsService } from '../../appointments/appointments.service';
import { SalonBreaksListResponse, RoutineBreakSummary } from '../interfaces/break.interface';

const ALL_DAYS: DayOfWeek[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
];

const DAY_LABELS: Record<DayOfWeek, string> = {
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
  SATURDAY: 'Saturday',
  SUNDAY: 'Sunday',
};

const HH_MM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

function formatTime12hLabel(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h24 = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h24) || Number.isNaN(m)) return hhmm;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

@Injectable()
export class SalonBreaksService {
  private readonly logger = new Logger(SalonBreaksService.name);

  constructor(
    private prisma: PrismaService,
    private propagationEngine: BreakPropagationEngine,
    @Inject(forwardRef(() => AppointmentsService))
    private appointmentsService: AppointmentsService,
  ) {}

  /**
   * Retrieves all salon facility breaks with routine break groupings.
   */
  async getSalonBreaks(salonId: string, dayOfWeek?: DayOfWeek): Promise<SalonBreaksListResponse> {
    const rawBreaks = await this.prisma.salonBreak.findMany({
      where: {
        salonId,
        ...(dayOfWeek ? { days: { has: dayOfWeek } } : {}),
      },
      orderBy: { startTime: 'asc' },
    });

    const byDay: Record<string, any[]> = {
      MONDAY: [],
      TUESDAY: [],
      WEDNESDAY: [],
      THURSDAY: [],
      FRIDAY: [],
      SATURDAY: [],
      SUNDAY: [],
    };

    const routineBreaks: RoutineBreakSummary[] = [];

    for (const b of rawBreaks) {
      for (const d of b.days) {
        if (byDay[d]) {
          byDay[d].push({
            id: b.id,
            title: b.title,
            startTime: b.startTime,
            endTime: b.endTime,
            createdAt: b.createdAt,
            updatedAt: b.updatedAt,
          });
        }
      }

      routineBreaks.push({
        routineKey: `${b.title}_${b.startTime}_${b.endTime}`,
        salonBreakId: b.id,
        title: b.title,
        startTime: b.startTime,
        endTime: b.endTime,
        days: b.days,
        breakIds: Object.fromEntries(b.days.map((d) => [d, b.id])),
      });
    }

    return {
      totalBreaks: rawBreaks.length,
      routineBreaks,
      byDay,
    };
  }

  /**
   * Validates title, HH:mm time format, minimum 15-min duration, and deduplicates target weekdays.
   */
  private normalizeBreakInput(
    rawTitle: string,
    startTime: string,
    endTime: string,
    rawDays: DayOfWeek[],
  ): { title: string; startTime: string; endTime: string; days: DayOfWeek[] } {
    const title = String(rawTitle || '').trim();
    if (!title) {
      throw new BadRequestException('Break name cannot be empty.');
    }
    if (!HH_MM_REGEX.test(startTime) || !HH_MM_REGEX.test(endTime)) {
      throw new BadRequestException('Break start and end times must be in HH:mm format.');
    }
    if (startTime >= endTime) {
      throw new BadRequestException('Break start time must be earlier than break end time.');
    }

    const [sH, sM] = startTime.split(':').map(Number);
    const [eH, eM] = endTime.split(':').map(Number);
    const duration = eH * 60 + (eM || 0) - (sH * 60 + (sM || 0));
    if (duration < 15) {
      throw new BadRequestException('Break duration must be at least 15 minutes.');
    }

    const days = Array.from(new Set(rawDays));
    if (days.length === 0) {
      throw new BadRequestException('Select at least one open day for this break.');
    }

    return { title, startTime, endTime, days };
  }

  /**
   * Ensures a store break sits inside configured open salon hours and never re-opens closed days.
   */
  private async assertBreakWithinSalonHours(
    tx: any,
    salonId: string,
    days: DayOfWeek[],
    startTime: string,
    endTime: string,
  ): Promise<void> {
    if (typeof tx.salonWorkingHours?.findMany !== 'function') return;

    const hoursRows = await tx.salonWorkingHours.findMany({
      where: { salonId, dayOfWeek: { in: days } },
    });
    if (!Array.isArray(hoursRows) || hoursRows.length === 0) return;

    const byDay = new Map<DayOfWeek, any>(hoursRows.map((h: any) => [h.dayOfWeek, h]));
    for (const day of days) {
      const sh = byDay.get(day);
      if (!sh) continue;
      if (sh.isClosed) {
        throw new BadRequestException(
          `Your salon is closed on ${DAY_LABELS[day]}. Store breaks can only be scheduled on open days.`,
        );
      }
      if (startTime < sh.startTime || endTime > sh.endTime) {
        throw new BadRequestException(
          `Break timing (${formatTime12hLabel(startTime)} – ${formatTime12hLabel(endTime)}) must fall inside ${DAY_LABELS[day]} salon hours (${formatTime12hLabel(sh.startTime)} – ${formatTime12hLabel(sh.endTime)}).`,
        );
      }
    }
  }

  /**
   * Prevents overlapping store-wide breaks on shared weekdays.
   */
  private async assertNoBreakOverlap(
    tx: any,
    salonId: string,
    days: DayOfWeek[],
    startTime: string,
    endTime: string,
    ignoreBreakId?: string,
  ): Promise<void> {
    if (typeof tx.salonBreak?.findMany !== 'function') return;

    const existingBreaks = await tx.salonBreak.findMany({
      where: {
        salonId,
        ...(ignoreBreakId ? { id: { not: ignoreBreakId } } : {}),
      },
    });
    if (!Array.isArray(existingBreaks)) return;

    for (const b of existingBreaks) {
      const sharesDay = Array.isArray(b.days) && b.days.some((d: DayOfWeek) => days.includes(d));
      if (!sharesDay) continue;
      if (b.startTime < endTime && b.endTime > startTime) {
        throw new ConflictException(
          `Break timing overlaps "${b.title}" (${formatTime12hLabel(b.startTime)} – ${formatTime12hLabel(b.endTime)}). Please pick a non-overlapping time.`,
        );
      }
    }
  }

  /**
   * Emits SSE refresh and proposes reschedules for any bookings overlapping the break window.
   */
  private async broadcastAndResolveBreakConflicts(
    salonId: string,
    params: {
      action: string;
      breakId: string;
      title: string;
      startTime: string;
      endTime: string;
      days: DayOfWeek[];
      reasonPrefix: string;
    },
  ): Promise<{ affectedBookingsCount: number; rescheduledCount: number }> {
    this.appointmentsService.emitSalonEvent(salonId, 'STAFF_UPDATED', {
      action: params.action,
      breakId: params.breakId,
      title: params.title,
      days: params.days,
    });

    let affectedBookingsCount = 0;
    let rescheduledCount = 0;

    for (const day of params.days) {
      try {
        const res = await this.appointmentsService.resolveScheduleConflicts({
          salonId,
          scope: 'SALON',
          dayOfWeek: day,
          breakHours: { startTime: params.startTime, endTime: params.endTime },
          isClosedOrOff: false,
          reason: `${params.reasonPrefix} (${params.title}) on ${day} (${params.startTime}–${params.endTime})`,
        });
        affectedBookingsCount += Number(res?.totalAffected || 0);
        rescheduledCount += Number(res?.rescheduledCount || 0);
      } catch (conflictErr: any) {
        this.logger.error(
          `[BreakConflictResolver] Failed resolving ${params.action} conflicts on ${day}: ${conflictErr?.message || conflictErr}`,
        );
      }
    }

    return { affectedBookingsCount, rescheduledCount };
  }

  /**
   * Creates a facility break across one or multiple open days atomically.
   */
  async createFacilityBreak(salonId: string, dto: CreateFacilityBreakDto) {
    const salon = await this.prisma.salon.findUnique({ where: { id: salonId } });
    if (!salon) throw new NotFoundException('Salon not found.');

    const rawDays: DayOfWeek[] = dto.days && dto.days.length > 0
      ? dto.days
      : (dto.dayOfWeek ? [dto.dayOfWeek] : ALL_DAYS);

    const { title, startTime, endTime, days: targetDays } =
      this.normalizeBreakInput(dto.title, dto.startTime, dto.endTime, rawDays);

    const result = await this.prisma.$transaction(async (tx) => {
      // 1. Strictly validate against open salon working hours (never expand or reopen closed days)
      await this.assertBreakWithinSalonHours(tx, salonId, targetDays, startTime, endTime);

      // 2. Check if an identical routine break already exists so we can merge days safely
      const existing = await tx.salonBreak.findFirst({
        where: { salonId, startTime, endTime, title },
      });

      const mergedDays = existing
        ? Array.from(new Set([...existing.days, ...targetDays]))
        : targetDays;

      await this.assertNoBreakOverlap(
        tx,
        salonId,
        mergedDays,
        startTime,
        endTime,
        existing?.id,
      );

      let salonBreak;
      if (existing) {
        salonBreak = await tx.salonBreak.update({
          where: { id: existing.id },
          data: { days: mergedDays },
        });
      } else {
        salonBreak = await tx.salonBreak.create({
          data: {
            salonId,
            title,
            startTime,
            endTime,
            days: mergedDays,
          },
        });
      }

      // 3. Propagate to non-customized active stylists
      const { propagatedCount } = await this.propagationEngine.propagateSalonBreak(tx, {
        salonId,
        salonBreakId: salonBreak.id,
        days: salonBreak.days,
        title,
        startTime,
        endTime,
      });

      return {
        salonBreak,
        propagatedStylistsCount: propagatedCount,
      };
    });

    const { affectedBookingsCount, rescheduledCount } =
      await this.broadcastAndResolveBreakConflicts(salonId, {
        action: 'CREATE_FACILITY_BREAK',
        breakId: result.salonBreak.id,
        title,
        startTime,
        endTime,
        days: targetDays,
        reasonPrefix: 'Salon facility break',
      });

    const message =
      affectedBookingsCount > 0
        ? `Store break added. ${affectedBookingsCount} overlapping booking(s) sent reschedule options via WhatsApp.`
        : 'Store-wide break added.';

    return {
      title,
      startTime,
      endTime,
      days: targetDays,
      breakId: result.salonBreak.id,
      propagatedStylistsCount: result.propagatedStylistsCount,
      affectedBookingsCount,
      rescheduledCount,
      message,
      breaks: [result.salonBreak],
    };
  }

  /**
   * Updates a specific salon facility break by ID.
   */
  async updateFacilityBreak(salonId: string, breakId: string, dto: UpdateFacilityBreakDto) {
    const existing = await this.prisma.salonBreak.findFirst({
      where: { id: breakId, salonId },
    });
    if (!existing) throw new NotFoundException('Salon break not found.');

    const { title: newTitle, startTime: newStart, endTime: newEnd, days } =
      this.normalizeBreakInput(
        dto.title ?? existing.title,
        dto.startTime ?? existing.startTime,
        dto.endTime ?? existing.endTime,
        existing.days,
      );

    const updated = await this.prisma.$transaction(async (tx) => {
      await this.assertBreakWithinSalonHours(tx, salonId, days, newStart, newEnd);
      await this.assertNoBreakOverlap(tx, salonId, days, newStart, newEnd, breakId);

      // 1. Update master salon facility break
      const sb = await tx.salonBreak.update({
        where: { id: breakId },
        data: {
          title: newTitle,
          startTime: newStart,
          endTime: newEnd,
        },
      });

      // 2. In-place sync for stylists who currently inherit this break (uncustomized).
      // Opted-out stylists have no row with salonBreakId and stay opted out.
      // Customized stylists (isCustomized === true) have their custom hours preserved.
      await tx.stylistBreak.updateMany({
        where: {
          salonBreakId: sb.id,
          isCustomized: false,
        },
        data: {
          title: sb.title,
          startTime: sb.startTime,
          endTime: sb.endTime,
          days: sb.days,
        },
      });

      return sb;
    });

    const { affectedBookingsCount, rescheduledCount } =
      await this.broadcastAndResolveBreakConflicts(salonId, {
        action: 'UPDATE_FACILITY_BREAK',
        breakId,
        title: newTitle,
        startTime: newStart,
        endTime: newEnd,
        days: updated.days,
        reasonPrefix: 'Salon facility break updated',
      });

    return {
      ...updated,
      affectedBookingsCount,
      rescheduledCount,
    };
  }

  /**
   * Updates a routine break pattern across its active days.
   */
  async updateRoutineBreak(salonId: string, dto: UpdateRoutineBreakDto) {
    const {
      title,
      startTime,
      endTime,
      days: targetDays,
    } = this.normalizeBreakInput(dto.title, dto.startTime, dto.endTime, dto.days);

    const { salonBreakId, breakIds } = dto;
    const targetId = salonBreakId || (breakIds ? Object.values(breakIds)[0] : null);

    let existingBreak = targetId
      ? await this.prisma.salonBreak.findFirst({ where: { id: targetId, salonId } })
      : null;

    if (!existingBreak) {
      existingBreak = await this.prisma.salonBreak.findFirst({
        where: {
          salonId,
          OR: [
            { title, startTime, endTime },
            ...(dto.originalStartTime && dto.originalEndTime
              ? [{ startTime: dto.originalStartTime, endTime: dto.originalEndTime }]
              : []),
          ],
        },
      });
    }

    if (existingBreak) {
      const updated = await this.prisma.$transaction(async (tx) => {
        await this.assertBreakWithinSalonHours(tx, salonId, targetDays, startTime, endTime);
        await this.assertNoBreakOverlap(tx, salonId, targetDays, startTime, endTime, existingBreak.id);

        const sb = await tx.salonBreak.update({
          where: { id: existingBreak.id },
          data: {
            title,
            startTime,
            endTime,
            days: targetDays,
          },
        });

        // In-place sync for stylists who currently inherit this break (uncustomized).
        // Opted-out stylists have no row with salonBreakId and stay opted-out.
        // Customized stylists (isCustomized === true) have their custom hours preserved.
        await tx.stylistBreak.updateMany({
          where: {
            salonBreakId: sb.id,
            isCustomized: false,
          },
          data: {
            title: sb.title,
            startTime: sb.startTime,
            endTime: sb.endTime,
            days: sb.days,
          },
        });

        // Propagate cleanly for any active uncustomized stylists (including newly covered days)
        await this.propagationEngine.propagateSalonBreak(tx, {
          salonId,
          salonBreakId: sb.id,
          days: sb.days,
          title: sb.title,
          startTime: sb.startTime,
          endTime: sb.endTime,
        });

        return sb;
      });

      const { affectedBookingsCount, rescheduledCount } =
        await this.broadcastAndResolveBreakConflicts(salonId, {
          action: 'UPDATE_ROUTINE_BREAK',
          breakId: updated.id,
          title: updated.title,
          startTime: updated.startTime,
          endTime: updated.endTime,
          days: updated.days,
          reasonPrefix: 'Salon facility break updated',
        });

      const message =
        affectedBookingsCount > 0
          ? `Break updated. ${affectedBookingsCount} overlapping booking(s) sent reschedule options via WhatsApp.`
          : 'Salon break updated.';

      return {
        success: true,
        breakId: updated.id,
        title: updated.title,
        startTime: updated.startTime,
        endTime: updated.endTime,
        days: updated.days,
        affectedBookingsCount,
        rescheduledCount,
        message,
        breaks: [updated],
      };
    }

    return this.createFacilityBreak(salonId, {
      title,
      startTime,
      endTime,
      days: targetDays,
    });
  }

  /**
   * Deletes a single facility break by ID.
   */
  async deleteFacilityBreak(salonId: string, breakId: string) {
    const existing = await this.prisma.salonBreak.findFirst({
      where: { id: breakId, salonId },
    });
    if (!existing) throw new NotFoundException('Salon break not found.');

    await this.prisma.$transaction(async (tx) => {
      await this.propagationEngine.cleanupPropagatedBreaks(tx, breakId);
      await tx.salonBreak.delete({ where: { id: breakId } });
    });

    this.appointmentsService.emitSalonEvent(salonId, 'STAFF_UPDATED', {
      action: 'DELETE_FACILITY_BREAK',
      breakId,
    });

    return { success: true, message: 'Facility break deleted successfully.' };
  }

  /**
   * Deletes a routine break matching ID, title, or time window.
   */
  async deleteRoutineBreak(salonId: string, dto: DeleteRoutineBreakDto) {
    const { title, startTime, endTime, salonBreakId, breakIds } = dto;

    const targetId = salonBreakId || (breakIds ? Object.values(breakIds)[0] : null);

    const matchingBreaks = await this.prisma.salonBreak.findMany({
      where: {
        salonId,
        OR: [
          ...(targetId ? [{ id: targetId }] : []),
          {
            startTime,
            endTime,
            ...(title ? { title } : {}),
          },
        ],
      },
    });

    if (matchingBreaks.length === 0) {
      return { success: true, deletedCount: 0 };
    }

    await this.prisma.$transaction(async (tx) => {
      for (const b of matchingBreaks) {
        await this.propagationEngine.cleanupPropagatedBreaks(tx, b.id);
        await tx.salonBreak.delete({ where: { id: b.id } });
      }
    });

    this.appointmentsService.emitSalonEvent(salonId, 'STAFF_UPDATED', {
      action: 'DELETE_ROUTINE_BREAK',
      startTime,
      endTime,
    });

    return { success: true, deletedCount: matchingBreaks.length };
  }
}
