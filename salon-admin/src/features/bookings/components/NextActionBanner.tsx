import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Phone, Timer } from 'lucide-react';
import { deskQueryKeys } from '@/features/desk/hooks/useDeskData';
import type { NextActionClockInfo } from '@/features/bookings/utils/booking-filters';
import type { CutoffBypassSpec } from '@/features/desk/utils/appointment-actions';

const CONTAINER_TONES: Record<NextActionClockInfo['tone'], string> = {
  emerald:
    'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
  teal: 'border-teal-500/35 bg-teal-500/10 text-teal-800 dark:text-teal-300',
  sky: 'border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-300',
  amber:
    'border-amber-500/40 bg-amber-500/12 text-amber-900 dark:text-amber-300',
  rose: 'border-red-500/50 bg-red-500/12 text-red-800 ring-1 ring-red-500/25 dark:text-red-300',
  neutral: 'border-hairline bg-canvas text-ink-secondary',
};

const COUNTDOWN_PILL_TONES: Record<NextActionClockInfo['tone'], string> = {
  emerald: 'bg-surface/90 text-emerald-700 dark:text-emerald-300',
  teal: 'bg-surface/90 text-teal-700 dark:text-teal-300',
  sky: 'bg-surface/90 text-sky-700 dark:text-sky-300',
  amber: 'bg-surface/90 text-amber-800 dark:text-amber-300',
  rose: 'bg-red-600 text-white shadow-sm',
  neutral: 'bg-surface/90 text-ink',
};

interface NextActionBannerProps {
  clock: NextActionClockInfo;
  customerPhone?: string | null;
  cutoffBypass?: CutoffBypassSpec | null;
  busy?: boolean;
  onSkipCutoff?: (spec: CutoffBypassSpec) => void;
  compact?: boolean;
  className?: string;
}

export function NextActionBanner({
  clock,
  customerPhone,
  cutoffBypass,
  busy = false,
  onSkipCutoff,
  compact = false,
  className = '',
}: NextActionBannerProps) {
  const queryClient = useQueryClient();
  const syncedExpiryRef = useRef(false);

  // Fallback sync after timer hits 0 so card status updates even if an SSE packet dropped
  useEffect(() => {
    if (!clock.expired) {
      syncedExpiryRef.current = false;
      return;
    }
    if (syncedExpiryRef.current) return;
    syncedExpiryRef.current = true;
    const sync = () => {
      void queryClient.invalidateQueries({ queryKey: deskQueryKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
    };
    const fastTimer = setTimeout(sync, 4_000);
    const tickTimer = setTimeout(sync, 16_500);
    return () => {
      clearTimeout(fastTimer);
      clearTimeout(tickTimer);
    };
  }, [clock.expired, queryClient]);

  if (!clock.countdownText) return null;

  if (compact) {
    return (
      <div
        className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-[11px] ${
          CONTAINER_TONES[clock.tone]
        } ${className}`}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          {clock.urgent ? (
            <AlertTriangle size={12} className="shrink-0 text-red-600 dark:text-red-400" />
          ) : (
            <Timer size={12} className="shrink-0 opacity-85" />
          )}
          <span className="truncate font-bold">{clock.badgeLabel}</span>
          <span className="hidden truncate text-[10.5px] opacity-80 sm:inline">
            · {clock.titleLabel}
          </span>
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-extrabold tabular-nums ${
            COUNTDOWN_PILL_TONES[clock.tone]
          }`}
        >
          {clock.urgent && !clock.expired ? (
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
          ) : null}
          {clock.urgent && !clock.expired
            ? `Urgent • ${clock.countdownText}`
            : clock.countdownText}
        </span>
      </div>
    );
  }

  const hasControls =
    (clock.showCallAction && Boolean(customerPhone)) ||
    Boolean(cutoffBypass && onSkipCutoff);

  return (
    <div
      className={`rounded-xl border px-2.5 py-2 text-[11px] sm:px-3 ${
        CONTAINER_TONES[clock.tone]
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {clock.urgent ? (
              <AlertTriangle size={13} className="shrink-0 text-red-600 dark:text-red-400" />
            ) : (
              <Timer size={12} className="shrink-0" />
            )}
            <span className="truncate font-extrabold">
              {clock.badgeLabel}
              {!clock.helperHint ? ':' : ''}
            </span>
            {!clock.helperHint ? (
              <span className="truncate font-medium opacity-90">{clock.titleLabel}</span>
            ) : null}
          </div>

          {clock.helperHint ? (
            <p className="mt-0.5 pl-[18px] text-[10.5px] font-medium leading-snug opacity-85">
              {clock.titleLabel} • {clock.helperHint}
            </p>
          ) : null}
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-extrabold tabular-nums ${
            COUNTDOWN_PILL_TONES[clock.tone]
          }`}
        >
          {clock.urgent && !clock.expired ? (
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
            </span>
          ) : null}
          {clock.urgent && !clock.expired
            ? `Urgent • ${clock.countdownText}`
            : clock.countdownText}
        </span>
      </div>

      {hasControls ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-current/15 pt-1.5">
          {clock.showCallAction && customerPhone ? (
            <a
              href={`tel:${customerPhone}`}
              className="inline-flex items-center gap-1 rounded-lg bg-surface px-2.5 py-1 text-[11px] font-bold text-ink shadow-sm transition hover:bg-tint"
            >
              <Phone size={11} className="text-brand" />
              Call Client
            </a>
          ) : null}

          {cutoffBypass && onSkipCutoff ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onSkipCutoff(cutoffBypass)}
              className="inline-flex items-center gap-1 rounded-lg bg-brand px-2.5 py-1 text-[11px] font-bold text-white shadow-sm transition hover:bg-brand-hover disabled:opacity-50"
            >
              <CheckCircle2 size={11} />
              {cutoffBypass.label}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
