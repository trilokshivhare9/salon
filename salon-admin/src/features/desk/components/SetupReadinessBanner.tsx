import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Plus,
  Sparkles,
} from 'lucide-react';
import type { SetupReadinessResult } from '@/features/desk/utils/floor-metrics';

interface SetupReadinessBannerProps {
  salonSlug: string;
  readiness: SetupReadinessResult;
  closureAlert?: {
    isClosedToday: boolean;
    closureType: string | null;
    closureReason: string | null;
  } | null;
}

export function SetupReadinessBanner({
  salonSlug,
  readiness,
  closureAlert,
}: SetupReadinessBannerProps) {
  const hasService = readiness.serviceCount >= 1;
  const hasStylist = readiness.stylistCount >= 1;

  return (
    <div className="space-y-2.5 sm:space-y-3">
      {closureAlert?.isClosedToday ? (
        <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs font-bold text-red-600 dark:text-red-400 sm:px-4 sm:py-3 sm:text-sm">
          <div className="flex min-w-0 items-center gap-2">
            <AlertTriangle size={15} className="shrink-0" />
            <span className="truncate sm:whitespace-normal">
              Closed Today ({closureAlert.closureType || 'Holiday'}):{' '}
              {closureAlert.closureReason || 'Scheduled closure'}
            </span>
          </div>
          <Link
            to={`/admin/${salonSlug}/salon-closures`}
            className="shrink-0 rounded-lg border border-red-500/30 bg-surface/70 px-2.5 py-1 text-[11px] font-bold hover:bg-red-500/10 sm:text-xs"
          >
            Closures →
          </Link>
        </div>
      ) : null}

      {readiness.isSetupRequired ? (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3 sm:p-4">
          {/* Header Row: fixed icon + title + top-right readiness pill */}
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex min-w-0 items-start gap-2.5">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-300">
                <Sparkles size={15} />
              </span>
              <div className="min-w-0">
                <div className="text-[13px] font-extrabold leading-tight text-ink sm:text-sm">
                  Finish Setup to Go Live
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-ink-secondary sm:text-xs">
                  Add 1 service &amp; 1 stylist to unlock WhatsApp booking.
                </p>
              </div>
            </div>

            <span className="shrink-0 rounded-full border border-amber-500/35 bg-surface px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-amber-700 dark:text-amber-300 sm:px-2.5 sm:text-xs">
              {readiness.readySteps}/2 Ready
            </span>
          </div>

          {/* Slim 2-step visual progress bar */}
          <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:max-w-xs">
            <span
              className={`h-1 rounded-full transition-colors ${
                hasService ? 'bg-brand' : 'bg-amber-500/25'
              }`}
            />
            <span
              className={`h-1 rounded-full transition-colors ${
                hasStylist ? 'bg-brand' : 'bg-amber-500/25'
              }`}
            />
          </div>

          {/* Full-width 2-col tap targets on mobile, tidy inline pills on desktop */}
          <div className="mt-2.5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <Link
              to={`/admin/${salonSlug}/services`}
              className={`flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold transition active:scale-[0.98] sm:px-3 sm:py-1.5 ${
                hasService
                  ? 'border-mintborder bg-tint text-brand-text'
                  : 'border-amber-500/25 bg-surface text-ink hover:border-brand'
              }`}
            >
              <span className="flex min-w-0 items-center gap-1.5 truncate">
                {hasService ? (
                  <CheckCircle2 size={14} className="shrink-0 text-brand" />
                ) : (
                  <Plus size={14} className="shrink-0 text-amber-600 dark:text-amber-300" />
                )}
                <span className="truncate">
                  {hasService
                    ? `${readiness.serviceCount} Service${readiness.serviceCount > 1 ? 's' : ''}`
                    : 'Add Service'}
                </span>
              </span>
              {!hasService ? (
                <ChevronRight size={13} className="shrink-0 text-ink-muted sm:hidden" />
              ) : null}
            </Link>

            <Link
              to={`/admin/${salonSlug}/stylists`}
              className={`flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold transition active:scale-[0.98] sm:px-3 sm:py-1.5 ${
                hasStylist
                  ? 'border-mintborder bg-tint text-brand-text'
                  : 'border-amber-500/25 bg-surface text-ink hover:border-brand'
              }`}
            >
              <span className="flex min-w-0 items-center gap-1.5 truncate">
                {hasStylist ? (
                  <CheckCircle2 size={14} className="shrink-0 text-brand" />
                ) : (
                  <Plus size={14} className="shrink-0 text-amber-600 dark:text-amber-300" />
                )}
                <span className="truncate">
                  {hasStylist
                    ? `${readiness.stylistCount} Stylist${readiness.stylistCount > 1 ? 's' : ''}`
                    : 'Add Stylist'}
                </span>
              </span>
              {!hasStylist ? (
                <ChevronRight size={13} className="shrink-0 text-ink-muted sm:hidden" />
              ) : null}
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
