import { useMemo, useState } from 'react';
import {
  CalendarX2,
  CheckCircle2,
  Clock,
  Lock,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type {
  SalonCalendarFestival,
  SalonClosureRecord,
  SalonClosureType,
  SalonDayWorkingHour,
} from '@/features/stylists/types';
import {
  computeLeaveDayCount,
  formatShortDateLabel,
} from '@/features/stylists/utils/break-and-leave-helpers';
import { getDayEnumFromIso } from '@/features/stylists/utils/salon-closure-helpers';
import {
  formatTimeCompact12h,
  toIsoLocalDate,
} from '@/features/stylists/utils/schedule-summary';
import type { ClosurePresetDraft } from '@/features/stylists/components/ScheduleClosureModal';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

type PanelTab = 'UPCOMING' | 'FESTIVALS' | 'PAST';

interface SalonClosuresPanelProps {
  closures: SalonClosureRecord[];
  festivals: SalonCalendarFestival[];
  salonHours: SalonDayWorkingHour[];
  todayIso: string;
  busy?: boolean;
  onOpenCloseModal: (preset?: ClosurePresetDraft) => void;
  onReopenClosure: (id: string) => Promise<unknown>;
  reopenTarget: SalonClosureRecord | null;
  onSetReopenTarget: (closure: SalonClosureRecord | null) => void;
}

const TYPE_STYLES: Record<
  SalonClosureType,
  { label: string; badgeClass: string; cardClass: string }
> = {
  FESTIVAL: {
    label: 'Festival',
    badgeClass:
      'border-violet-500/35 bg-violet-500/12 text-violet-700 dark:text-violet-300',
    cardClass:
      'border-violet-500/35 bg-gradient-to-br from-violet-500/[0.09] via-surface to-surface shadow-[0_4px_14px_-6px_rgba(139,92,246,0.18)]',
  },
  HOLIDAY: {
    label: 'Holiday',
    badgeClass:
      'border-teal-500/35 bg-teal-500/12 text-teal-800 dark:text-teal-200',
    cardClass:
      'border-teal-500/35 bg-gradient-to-br from-teal-500/[0.09] via-surface to-surface shadow-[0_4px_14px_-6px_rgba(20,184,166,0.18)]',
  },
  EMERGENCY_CLOSURE: {
    label: 'Emergency',
    badgeClass:
      'border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300',
    cardClass:
      'border-rose-500/35 bg-gradient-to-br from-rose-500/[0.09] via-surface to-surface shadow-[0_4px_14px_-6px_rgba(244,63,94,0.2)]',
  },
  OTHER: {
    label: 'Other',
    badgeClass:
      'border-amber-500/35 bg-amber-500/12 text-amber-900 dark:text-amber-200',
    cardClass:
      'border-amber-500/35 bg-gradient-to-br from-amber-500/[0.09] via-surface to-surface shadow-[0_4px_14px_-6px_rgba(245,158,11,0.18)]',
  },
};

function getOffsetIso(days: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + days);
  return toIsoLocalDate(dt);
}

export function SalonClosuresPanel({
  closures,
  festivals,
  salonHours,
  todayIso,
  busy = false,
  onOpenCloseModal,
  onReopenClosure,
  reopenTarget,
  onSetReopenTarget,
}: SalonClosuresPanelProps) {
  const [tab, setTab] = useState<PanelTab>('UPCOMING');

  const tomorrowIso = getOffsetIso(1);
  const salonByDay = useMemo(
    () => new Map(salonHours.map((h) => [h.dayOfWeek, h])),
    [salonHours],
  );
  const isTodayWeeklyOff = Boolean(
    salonByDay.get(getDayEnumFromIso(todayIso))?.isClosed,
  );
  const isTomorrowWeeklyOff = Boolean(
    salonByDay.get(getDayEnumFromIso(tomorrowIso))?.isClosed,
  );

  const { upcoming, past } = useMemo(() => {
    const up: SalonClosureRecord[] = [];
    const pa: SalonClosureRecord[] = [];
    for (const c of closures) {
      const e = String(c.endDate || c.startDate).slice(0, 10);
      if (e < todayIso) pa.push(c);
      else up.push(c);
    }
    up.sort((a, b) => a.startDate.localeCompare(b.startDate));
    pa.sort((a, b) => b.startDate.localeCompare(a.startDate));
    return { upcoming: up, past: pa };
  }, [closures, todayIso]);

  const upcomingFestivals = useMemo(
    () =>
      festivals
        .filter((f) => f.date >= todayIso)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [festivals, todayIso],
  );

  const visibleClosures = tab === 'UPCOMING' ? upcoming : past;

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-hairline bg-surface shadow-sm lg:col-span-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-hairline/70 bg-gradient-to-r from-amber-500/[0.06] via-violet-500/[0.04] to-transparent px-3.5 py-2.5 sm:px-5 sm:py-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300">
            <Sparkles size={14} />
          </span>
          <h2 className="truncate text-xs font-extrabold text-ink sm:text-sm">
            Closures &amp; Festivals
          </h2>
        </div>

        <span className="shrink-0 rounded-full border border-hairline bg-canvas px-2 py-0.5 text-[10.5px] font-bold tabular-nums text-ink-secondary">
          {upcoming.length} upcoming
        </span>
      </div>

      <div className="space-y-2.5 p-3 sm:p-4">
        {/* Quick Emergency Actions */}
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            disabled={isTodayWeeklyOff}
            onClick={() =>
              onOpenCloseModal({
                type: 'EMERGENCY_CLOSURE',
                startDate: todayIso,
                endDate: todayIso,
                reason: 'Emergency Closure Today',
              })
            }
            className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-2 py-2 text-center text-[10.5px] font-bold text-rose-700 transition hover:bg-rose-500/18 disabled:opacity-45 dark:text-rose-300"
          >
            {isTodayWeeklyOff ? 'Today Off' : 'Close Today'}
          </button>
          <button
            type="button"
            disabled={isTodayWeeklyOff}
            onClick={() =>
              onOpenCloseModal({
                type: 'EMERGENCY_CLOSURE',
                startDate: todayIso,
                endDate: todayIso,
                reason: 'Closing Early Today',
                isPartialDay: true,
              })
            }
            className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-2 py-2 text-center text-[10.5px] font-bold text-amber-800 transition hover:bg-amber-500/18 disabled:opacity-45 dark:text-amber-200"
          >
            Half-Day
          </button>
          <button
            type="button"
            disabled={isTomorrowWeeklyOff}
            onClick={() =>
              onOpenCloseModal({
                type: 'HOLIDAY',
                startDate: tomorrowIso,
                endDate: tomorrowIso,
                reason: 'Planned Day Off',
              })
            }
            className="rounded-xl border border-hairline bg-canvas px-2 py-2 text-center text-[10.5px] font-bold text-ink-secondary transition hover:border-mintborder hover:text-ink disabled:opacity-45"
          >
            {isTomorrowWeeklyOff ? 'Tmrw Off' : 'Close Tmrw'}
          </button>
        </div>

        {/* Clean Segmented Tabs */}
        <div
          role="tablist"
          aria-label="Closures list filter"
          className="grid h-[34px] grid-cols-3 items-center gap-0.5 rounded-xl border border-hairline bg-canvas p-0.5"
        >
          {[
            { key: 'UPCOMING' as const, label: 'Upcoming', count: upcoming.length },
            {
              key: 'FESTIVALS' as const,
              label: 'Festivals',
              count: upcomingFestivals.length,
            },
            { key: 'PAST' as const, label: 'Past', count: past.length },
          ].map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.key)}
                className={`flex h-full items-center justify-center gap-1 rounded-[9px] px-1 text-[10.5px] font-bold transition sm:text-[11px] ${
                  active
                    ? 'bg-surface text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <span className="truncate">{t.label}</span>
                <span className="tabular-nums opacity-75">{t.count}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        {tab === 'FESTIVALS' ? (
          upcomingFestivals.length === 0 ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-hairline/70 bg-canvas/60 px-3 py-3">
              <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-ink-muted">
                <Sparkles size={14} className="shrink-0 opacity-75" />
                <span className="truncate">No public festivals this month</span>
              </div>
            </div>
          ) : (
            <div className="max-h-[420px] space-y-2 overflow-y-auto pr-0.5">
              {upcomingFestivals.map((fest) => (
                <div
                  key={`${fest.date}-${fest.name}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-violet-500/25 bg-gradient-to-br from-violet-500/[0.06] via-surface to-surface px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-extrabold text-ink">
                      {fest.name}
                    </div>
                    <div className="text-[11px] font-semibold text-ink-muted">
                      {formatShortDateLabel(fest.date)}
                    </div>
                  </div>

                  {fest.isClosed ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 size={11} /> Closed
                    </span>
                  ) : fest.isSalonWeeklyOff ? (
                    <span className="shrink-0 text-[10.5px] font-semibold text-ink-muted">
                      Weekly Off
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy || !fest.canClose}
                      onClick={() =>
                        onOpenCloseModal({
                          type: 'FESTIVAL',
                          startDate: fest.date,
                          endDate: fest.date,
                          reason: fest.name,
                        })
                      }
                      className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-violet-500/40 bg-violet-500/10 px-2.5 text-[11px] font-bold text-violet-700 transition hover:bg-violet-600 hover:text-white dark:text-violet-300"
                    >
                      Close Store
                    </button>
                  )}
                </div>
              ))}
            </div>
          )
        ) : visibleClosures.length === 0 ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-hairline/70 bg-canvas/60 px-3 py-3">
            <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-ink-muted">
              <CalendarX2 size={14} className="shrink-0 opacity-75" />
              <span className="truncate">
                {tab === 'UPCOMING'
                  ? 'No planned closures scheduled'
                  : 'No past closure history'}
              </span>
            </div>
            <span className="shrink-0 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
              All open
            </span>
          </div>
        ) : (
          <div className="max-h-[420px] space-y-2 overflow-y-auto pr-0.5">
            {visibleClosures.map((c) => {
              const isPast =
                String(c.endDate || c.startDate).slice(0, 10) < todayIso;
              const isActiveToday =
                String(c.startDate).slice(0, 10) <= todayIso &&
                String(c.endDate || c.startDate).slice(0, 10) >= todayIso;
              const meta = TYPE_STYLES[c.closureType] || TYPE_STYLES.OTHER;
              const spanDays = computeLeaveDayCount(c.startDate, c.endDate);
              const customReason =
                c.reason &&
                c.reason.trim().toLowerCase() !== meta.label.toLowerCase()
                  ? c.reason.trim()
                  : '';

              return (
                <div
                  key={c.id}
                  className={`rounded-xl border px-3 py-2.5 transition ${
                    isPast
                      ? 'border-hairline/70 bg-canvas/55 opacity-75'
                      : meta.cardClass
                  }`}
                >
                  {/* Row 1: Date + Span Chip on Left, Type Pill on Right */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="text-[13px] font-extrabold text-ink">
                        {c.startDate === c.endDate
                          ? formatShortDateLabel(c.startDate)
                          : `${formatShortDateLabel(c.startDate)} → ${formatShortDateLabel(
                              c.endDate,
                            )}`}
                      </span>
                      <span className="shrink-0 rounded-md bg-canvas px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-ink-secondary">
                        {c.isPartialDay && c.startTime && c.endTime ? (
                          <span className="inline-flex items-center gap-1">
                            <Clock size={10} />
                            {formatTimeCompact12h(c.startTime)}–
                            {formatTimeCompact12h(c.endTime)}
                          </span>
                        ) : (
                          `${spanDays}d`
                        )}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      {isActiveToday ? (
                        <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-extrabold text-rose-700 dark:text-rose-200">
                          Today
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Row 2: Reason on Left + Compact Reopen Action on Right */}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 flex-1 text-[11px] font-medium text-ink-secondary">
                      {customReason ? (
                        <span className="line-clamp-1">{customReason}</span>
                      ) : isPast ? (
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-ink-muted">
                          <Lock size={10} /> Past closure
                        </span>
                      ) : (
                        <span className="text-[10.5px] text-ink-muted">
                          {c.isPartialDay ? 'Partial hours closed' : 'Full day closed'}
                        </span>
                      )}
                    </div>

                    {!isPast ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onSetReopenTarget(c)}
                        className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/[0.08] px-2 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-500/15 dark:text-emerald-300"
                      >
                        <RotateCcw size={11} /> Reopen
                      </button>
                    ) : null}
                  </div>

                  {c.notes ? (
                    <p className="mt-1.5 rounded-lg border border-hairline/60 bg-surface/80 px-2.5 py-1 text-[10.5px] text-ink-muted">
                      Note: {c.notes}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Reopen Store Confirmation Modal */}
      <Modal
        open={Boolean(reopenTarget)}
        onClose={() => onSetReopenTarget(null)}
        title="Reopen Salon on These Dates?"
        subtitle={
          reopenTarget
            ? `${reopenTarget.reason || reopenTarget.closureType} · ${formatShortDateLabel(
                reopenTarget.startDate,
              )}`
            : ''
        }
        hideSubtitleOnMobile
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4">
          <p className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs font-medium text-emerald-900 dark:text-emerald-200">
            Removing this closure restores normal salon hours so clients can
            book appointments via WhatsApp again.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onSetReopenTarget(null)}
            >
              Keep Closed
            </Button>
            <Button
              size="sm"
              loading={busy}
              onClick={async () => {
                if (!reopenTarget) return;
                const id = reopenTarget.id;
                onSetReopenTarget(null);
                await onReopenClosure(id);
              }}
            >
              Yes, Reopen Store
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
