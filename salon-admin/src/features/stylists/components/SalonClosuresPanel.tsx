import { useMemo, useState } from 'react';
import {
  CalendarX2,
  CheckCircle2,
  Clock,
  Lock,
  Plus,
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
import { Card } from '@/components/ui/Card';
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
  { label: string; badgeClass: string }
> = {
  FESTIVAL: {
    label: 'Festival Holiday',
    badgeClass:
      'border-violet-500/35 bg-violet-500/12 text-violet-700 dark:text-violet-300',
  },
  HOLIDAY: {
    label: 'Planned Holiday',
    badgeClass:
      'border-indigo-500/35 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
  },
  EMERGENCY_CLOSURE: {
    label: 'Emergency Close',
    badgeClass:
      'border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300',
  },
  OTHER: {
    label: 'Renovation / Other',
    badgeClass: 'border-hairline bg-canvas text-ink-secondary',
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
    <Card className="flex flex-col p-3.5 sm:p-5 lg:col-span-5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-extrabold text-ink">
            Store Closures &amp; Holidays
          </h2>
          <p className="truncate text-[11px] text-ink-muted">
            Instant store closing or planned festival dates
          </p>
        </div>

        <Button
          size="sm"
          disabled={busy}
          onClick={() => onOpenCloseModal()}
          className="hidden shrink-0 whitespace-nowrap sm:inline-flex"
        >
          <Plus size={14} /> Close Salon
        </Button>
      </div>

      {/* Quick Emergency Grid (3 uniform buttons cleanly aligned on mobile & desktop) */}
      <div className="mt-2.5 grid grid-cols-3 gap-1.5">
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
          {isTomorrowWeeklyOff ? 'Tomorrow Off' : 'Close Tomorrow'}
        </button>
      </div>

      {/* Editorial Underline Tabs */}
      <div
        role="tablist"
        aria-label="Closures list filter"
        className="mt-3 flex items-center gap-4 border-b border-hairline"
      >
        {[
          { key: 'UPCOMING' as const, label: `Upcoming (${upcoming.length})` },
          {
            key: 'FESTIVALS' as const,
            label: `Festivals (${upcomingFestivals.length})`,
          },
          { key: 'PAST' as const, label: `Past (${past.length})` },
        ].map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.key)}
              className={`border-b-2 pb-2 text-[11px] font-extrabold transition sm:text-xs ${
                active
                  ? 'border-brand text-brand-text'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {tab === 'FESTIVALS' ? (
        upcomingFestivals.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-dashed border-hairline bg-canvas px-4 py-8 text-center">
            <Sparkles size={20} className="mx-auto text-ink-muted" />
            <p className="mt-1.5 text-xs font-bold text-ink">
              No Upcoming Festivals Found This Month
            </p>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              Switch months on the calendar to browse upcoming public holidays.
            </p>
          </div>
        ) : (
          <div className="mt-3 max-h-[420px] space-y-2 overflow-y-auto pr-0.5">
            {upcomingFestivals.map((fest) => (
              <div
                key={`${fest.date}-${fest.name}`}
                className="flex items-center justify-between gap-2 rounded-2xl border border-hairline bg-canvas/85 px-3 py-2.5"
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
                    className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-violet-500/40 bg-violet-500/10 px-2.5 text-[10.5px] font-bold text-violet-700 transition hover:bg-violet-600 hover:text-white dark:text-violet-300"
                  >
                    Close Salon
                  </button>
                )}
              </div>
            ))}
          </div>
        )
      ) : visibleClosures.length === 0 ? (
        <div className="mt-3 rounded-2xl border border-dashed border-hairline bg-canvas px-4 py-8 text-center">
          <CalendarX2 size={20} className="mx-auto text-ink-muted" />
          <p className="mt-1.5 text-xs font-bold text-ink">
            {tab === 'UPCOMING'
              ? 'No Planned Salon Closures'
              : 'No Past Closure Records'}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            {tab === 'UPCOMING'
              ? 'Tap any calendar date or use Quick Close above to mark a store holiday.'
              : 'Completed closures will appear here cleanly.'}
          </p>
        </div>
      ) : (
        <div className="mt-3 max-h-[420px] space-y-2 overflow-y-auto pr-0.5">
          {visibleClosures.map((c) => {
            const isPast = String(c.endDate || c.startDate).slice(0, 10) < todayIso;
            const isActiveToday =
              String(c.startDate).slice(0, 10) <= todayIso &&
              String(c.endDate || c.startDate).slice(0, 10) >= todayIso;
            const meta = TYPE_STYLES[c.closureType] || TYPE_STYLES.OTHER;
            const spanDays = computeLeaveDayCount(c.startDate, c.endDate);

            return (
              <div
                key={c.id}
                className={`rounded-2xl border p-3 ${
                  isActiveToday
                    ? 'border-rose-500/40 bg-rose-500/[0.08]'
                    : isPast
                      ? 'border-hairline/60 bg-canvas/50 opacity-75'
                      : 'border-hairline bg-canvas/85'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[9.5px] font-bold ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                    {isActiveToday ? (
                      <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[9.5px] font-extrabold text-rose-700 dark:text-rose-200">
                        Closed Today
                      </span>
                    ) : null}
                  </div>

                  <span className="text-[10.5px] font-bold text-ink-muted">
                    {c.isPartialDay && c.startTime && c.endTime ? (
                      <span className="inline-flex items-center gap-1">
                        <Clock size={10} />
                        {formatTimeCompact12h(c.startTime)}–
                        {formatTimeCompact12h(c.endTime)}
                      </span>
                    ) : (
                      `${spanDays} ${spanDays === 1 ? 'Day' : 'Days'}`
                    )}
                  </span>
                </div>

                <div className="mt-1.5 text-xs font-extrabold text-ink">
                  {c.reason || meta.label}
                </div>
                <div className="mt-0.5 text-[11px] font-semibold text-ink-secondary">
                  {c.startDate === c.endDate
                    ? formatShortDateLabel(c.startDate)
                    : `${formatShortDateLabel(c.startDate)} → ${formatShortDateLabel(
                        c.endDate,
                      )}`}
                </div>
                {c.notes ? (
                  <p className="mt-1 rounded-lg bg-surface/80 px-2 py-1 text-[10.5px] text-ink-muted">
                    Note: {c.notes}
                  </p>
                ) : null}

                {!isPast ? (
                  <div className="mt-2.5 flex justify-end border-t border-hairline/60 pt-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onSetReopenTarget(c)}
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-hairline bg-surface px-2.5 text-[10.5px] font-bold text-ink transition hover:border-emerald-500/50 hover:text-emerald-700"
                    >
                      <RotateCcw size={11} /> Reopen Store
                    </button>
                  </div>
                ) : (
                  <div className="mt-2 flex items-center gap-1 border-t border-hairline/50 pt-1.5 text-[10.5px] font-semibold text-ink-muted">
                    <Lock size={10} /> Historical closure · Locked
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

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
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4">
          <p className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs font-medium text-emerald-900 dark:text-emerald-200">
            Removing this closure immediately restores normal salon hours so
            clients can book appointments via WhatsApp again.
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
    </Card>
  );
}
