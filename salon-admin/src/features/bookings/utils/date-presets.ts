import type { BookingDatePreset } from '@/features/bookings/types';
import { getLocalIsoDate } from '@/lib/utils/date-time';

function shiftDays(base: Date, deltaDays: number): Date {
  const next = new Date(base.getTime());
  next.setDate(next.getDate() + deltaDays);
  return next;
}

export function resolveBookingDateRange(
  preset: BookingDatePreset,
  selectedDate: string,
  customEnd: string,
  now = new Date(),
): { startDate: string; endDate: string } {
  const todayIso = getLocalIsoDate(now);

  switch (preset) {
    case 'day': {
      const target = selectedDate || todayIso;
      return { startDate: target, endDate: target };
    }
    case 'tomorrow': {
      const tmrw = getLocalIsoDate(shiftDays(now, 1));
      return { startDate: tmrw, endDate: tmrw };
    }
    case 'next7d':
      return {
        startDate: todayIso,
        endDate: getLocalIsoDate(shiftDays(now, 6)),
      };
    case 'upcoming30d':
      return {
        startDate: todayIso,
        endDate: getLocalIsoDate(shiftDays(now, 30)),
      };
    case 'past7d':
      return {
        startDate: getLocalIsoDate(shiftDays(now, -6)),
        endDate: todayIso,
      };
    case 'custom': {
      const start = selectedDate || todayIso;
      const end = customEnd && customEnd >= start ? customEnd : start;
      return { startDate: start, endDate: end };
    }
  }
}

export const BOOKING_DATE_PRESETS: Array<{ value: BookingDatePreset; label: string }> = [
  { value: 'day', label: 'Today / Pick Date' },
  { value: 'tomorrow', label: 'Tomorrow' },
  { value: 'next7d', label: 'Next 7 Days' },
  { value: 'upcoming30d', label: 'All Upcoming (30d)' },
  { value: 'past7d', label: 'Past 7 Days' },
  { value: 'custom', label: 'Custom Range' },
];

export function formatActiveRangeTag(
  preset: BookingDatePreset,
  selectedDate: string,
  customEnd: string,
  now = new Date(),
): string {
  const todayIso = getLocalIsoDate(now);
  switch (preset) {
    case 'day':
      if (!selectedDate || selectedDate === todayIso) return 'Today';
      return new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
      });
    case 'tomorrow':
      return 'Tomorrow';
    case 'next7d':
      return 'Next 7 Days';
    case 'upcoming30d':
      return 'All Upcoming';
    case 'past7d':
      return 'Past 7 Days';
    case 'custom': {
      const start = new Date(`${selectedDate || todayIso}T00:00:00`).toLocaleDateString(
        'en-IN',
        { day: 'numeric', month: 'short' },
      );
      const end = new Date(`${customEnd || selectedDate || todayIso}T00:00:00`).toLocaleDateString(
        'en-IN',
        { day: 'numeric', month: 'short' },
      );
      return start === end ? start : `${start} – ${end}`;
    }
  }
}
