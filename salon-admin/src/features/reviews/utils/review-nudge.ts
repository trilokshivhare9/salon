export interface WorkingHoursRule {
  dayOfWeek: string;
  isClosed?: boolean;
  isOff?: boolean;
  startTime?: string;
  endTime?: string;
}

export interface ReviewNudgeDismissState {
  dismissCount: number;
  nextEligibleAtMs: number;
  lastDismissedAtMs: number;
}

export interface EvaluateReviewNudgeInput {
  salonId?: string | null;
  googleReviewUrl?: string | null;
  pathname: string;
  nowMs?: number;
  timezone?: string | null;
  salonCreatedAt?: string | null;
  workingHours?: WorkingHoursRule[];
  servicesCount?: number;
  stylistsCount?: number;
  completedVisitsCount?: number;
  positiveReviewsCount?: number;
  dismissState?: ReviewNudgeDismissState | null;
  ignoreTimeWindow?: boolean;
}

export interface ReviewNudgeDecision {
  visible: boolean;
  reason:
    | 'SHOW_URGENT'
    | 'SHOW_STANDARD'
    | 'HAS_REVIEW_URL'
    | 'SUPPRESSED_ROUTE'
    | 'CATALOG_NOT_READY'
    | 'CLOSED_OR_BEFORE_WINDOW'
    | 'SNOOZED'
    | 'INSUFFICIENT_SCORE';
  variant: 'URGENT_OPPORTUNITY' | 'STANDARD';
  triggerScore: number;
  title: string;
  description: string;
}

const WEEKDAY_MAP: Record<string, string> = {
  sun: 'SUNDAY',
  mon: 'MONDAY',
  tue: 'TUESDAY',
  wed: 'WEDNESDAY',
  thu: 'THURSDAY',
  fri: 'FRIDAY',
  sat: 'SATURDAY',
};

const STORAGE_PREFIX = 'styleslot_review_nudge_v1:';
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;

export function parseHHmmMinutes(timeStr?: string | null): number | null {
  if (!timeStr) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return hh * 60 + mm;
}

export function getZonedClockParts(
  epochMs: number,
  timezone?: string | null,
): { dayOfWeek: string; minutesSinceMidnight: number } {
  const tz = (timezone || 'Asia/Kolkata').trim() || 'Asia/Kolkata';
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    const parts = formatter.formatToParts(new Date(epochMs));
    const weekdayRaw = (parts.find((p) => p.type === 'weekday')?.value || 'Mon')
      .slice(0, 3)
      .toLowerCase();
    const hourRaw = Number(parts.find((p) => p.type === 'hour')?.value || 0);
    const minuteRaw = Number(parts.find((p) => p.type === 'minute')?.value || 0);
    const normalizedHour = hourRaw === 24 ? 0 : hourRaw;
    return {
      dayOfWeek: WEEKDAY_MAP[weekdayRaw] || 'MONDAY',
      minutesSinceMidnight: normalizedHour * 60 + minuteRaw,
    };
  } catch {
    const dt = new Date(epochMs);
    const days = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
    return {
      dayOfWeek: days[dt.getDay()] || 'MONDAY',
      minutesSinceMidnight: dt.getHours() * 60 + dt.getMinutes(),
    };
  }
}

export function resolveDayWindow(
  dayOfWeek: string,
  workingHours?: WorkingHoursRule[],
): { isOpenDay: boolean; openMinutes: number; closeMinutes: number } {
  if (!workingHours || workingHours.length === 0) {
    return { isOpenDay: true, openMinutes: 9 * 60, closeMinutes: 21 * 60 };
  }
  const match = workingHours.find(
    (entry) => String(entry.dayOfWeek || '').toUpperCase() === dayOfWeek,
  );
  if (!match) {
    return { isOpenDay: false, openMinutes: 9 * 60, closeMinutes: 21 * 60 };
  }
  if (match.isClosed || match.isOff) {
    return { isOpenDay: false, openMinutes: 9 * 60, closeMinutes: 21 * 60 };
  }
  const openMinutes = parseHHmmMinutes(match.startTime) ?? 9 * 60;
  const closeMinutes = parseHHmmMinutes(match.endTime) ?? 21 * 60;
  return { isOpenDay: true, openMinutes, closeMinutes };
}

export function getSnoozeDaysForDismissCount(nextDismissCount: number): number {
  if (nextDismissCount <= 2) return 1;
  if (nextDismissCount === 3) return 3;
  return 7;
}

export function computeNextEligibleTimestamp(
  nowMs: number,
  nextDismissCount: number,
  workingHours?: WorkingHoursRule[],
  timezone?: string | null,
): number {
  const minDaysAhead = getSnoozeDaysForDismissCount(nextDismissCount);

  for (let offset = minDaysAhead; offset <= minDaysAhead + 14; offset++) {
    const candidateAnchor = nowMs + offset * ONE_DAY_MS;
    const zoned = getZonedClockParts(candidateAnchor, timezone);
    const window = resolveDayWindow(zoned.dayOfWeek, workingHours);
    if (!window.isOpenDay) continue;

    const targetMinutes = Math.min(window.openMinutes + 60, window.closeMinutes - 1);
    const pass1 = candidateAnchor + (targetMinutes - zoned.minutesSinceMidnight) * 60_000;
    const verify = getZonedClockParts(pass1, timezone);
    return pass1 + (targetMinutes - verify.minutesSinceMidnight) * 60_000;
  }

  return nowMs + minDaysAhead * ONE_DAY_MS;
}

export function loadReviewNudgeDismissState(
  salonId?: string | null,
): ReviewNudgeDismissState | null {
  if (!salonId || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${salonId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ReviewNudgeDismissState>;
    if (
      typeof parsed.dismissCount === 'number' &&
      typeof parsed.nextEligibleAtMs === 'number'
    ) {
      return {
        dismissCount: parsed.dismissCount,
        nextEligibleAtMs: parsed.nextEligibleAtMs,
        lastDismissedAtMs: Number(parsed.lastDismissedAtMs || 0),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function recordReviewNudgeDismissal(
  salonId: string,
  nowMs: number,
  workingHours?: WorkingHoursRule[],
  timezone?: string | null,
): ReviewNudgeDismissState {
  const prev = loadReviewNudgeDismissState(salonId);
  const dismissCount = (prev?.dismissCount || 0) + 1;
  const nextState: ReviewNudgeDismissState = {
    dismissCount,
    nextEligibleAtMs: computeNextEligibleTimestamp(
      nowMs,
      dismissCount,
      workingHours,
      timezone,
    ),
    lastDismissedAtMs: nowMs,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(`${STORAGE_PREFIX}${salonId}`, JSON.stringify(nextState));
    } catch {
      // Ignore storage failures in private browsing
    }
  }
  return nextState;
}

export function evaluateGoogleReviewNudge(
  input: EvaluateReviewNudgeInput,
): ReviewNudgeDecision {
  const nowMs = input.nowMs ?? Date.now();
  const positiveReviews = Math.max(0, Number(input.positiveReviewsCount || 0));
  const completedVisits = Math.max(0, Number(input.completedVisitsCount || 0));
  const hasCatalogReady =
    Number(input.servicesCount || 0) >= 1 && Number(input.stylistsCount || 0) >= 1;
  const ageReady = input.salonCreatedAt
    ? nowMs - Date.parse(input.salonCreatedAt) >= FORTY_EIGHT_HOURS_MS
    : true;

  const triggerScore =
    positiveReviews * 3 +
    completedVisits * 2 +
    (hasCatalogReady ? 1 : 0) +
    (ageReady ? 1 : 0);

  const variant: ReviewNudgeDecision['variant'] =
    positiveReviews > 0 ? 'URGENT_OPPORTUNITY' : 'STANDARD';

  const title =
    positiveReviews > 0
      ? `Turn ${positiveReviews} happy visit${positiveReviews === 1 ? '' : 's'} into Google reviews`
      : 'Get more 5★ Google reviews automatically';
  const description =
    positiveReviews > 0
      ? 'Clients tapped 😍 Loved It! on WhatsApp. Add your Google Review link so fans post in 1 tap.'
      : 'Add your Google Review link so clients who tap 😍 Loved It! get a 1-tap review button.';

  if (input.googleReviewUrl && input.googleReviewUrl.trim().length > 0) {
    return {
      visible: false,
      reason: 'HAS_REVIEW_URL',
      variant,
      triggerScore,
      title,
      description,
    };
  }

  const normalizedPath = (input.pathname || '').toLowerCase();
  if (
    normalizedPath.includes('/settings') ||
    normalizedPath.includes('/login') ||
    normalizedPath.includes('/forgot-password')
  ) {
    return {
      visible: false,
      reason: 'SUPPRESSED_ROUTE',
      variant,
      triggerScore,
      title,
      description,
    };
  }

  if (!hasCatalogReady && positiveReviews === 0) {
    return {
      visible: false,
      reason: 'CATALOG_NOT_READY',
      variant,
      triggerScore,
      title,
      description,
    };
  }

  if (
    input.dismissState &&
    Number.isFinite(input.dismissState.nextEligibleAtMs) &&
    nowMs < input.dismissState.nextEligibleAtMs
  ) {
    return {
      visible: false,
      reason: 'SNOOZED',
      variant,
      triggerScore,
      title,
      description,
    };
  }

  if (!input.ignoreTimeWindow) {
    const clock = getZonedClockParts(nowMs, input.timezone);
    const window = resolveDayWindow(clock.dayOfWeek, input.workingHours);
    const eligibleFromMinutes = window.openMinutes + 60;
    const isInsideOpenWindow =
      window.isOpenDay &&
      clock.minutesSinceMidnight >= eligibleFromMinutes &&
      clock.minutesSinceMidnight < window.closeMinutes;

    if (!isInsideOpenWindow) {
      return {
        visible: false,
        reason: 'CLOSED_OR_BEFORE_WINDOW',
        variant,
        triggerScore,
        title,
        description,
      };
    }
  }

  if (triggerScore < 2) {
    return {
      visible: false,
      reason: 'INSUFFICIENT_SCORE',
      variant,
      triggerScore,
      title,
      description,
    };
  }

  return {
    visible: true,
    reason: positiveReviews > 0 ? 'SHOW_URGENT' : 'SHOW_STANDARD',
    variant,
    triggerScore,
    title,
    description,
  };
}
