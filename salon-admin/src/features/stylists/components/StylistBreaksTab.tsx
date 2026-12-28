import { useMemo, useState } from 'react';
import {
  Clock,
  Coffee,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  DayOfWeek,
  InheritableSalonBreak,
  StylistBreakRecord,
} from '@/features/stylists/types';
import {
  breakFormSchema,
  DAY_ORDER,
  type BreakFormInput,
} from '@/features/stylists/schemas';
import {
  build15MinTimeOptions,
  findOverlappingBreak,
} from '@/features/stylists/utils/break-and-leave-helpers';
import {
  formatTimeCompact12h,
  toMinutes,
} from '@/features/stylists/utils/schedule-summary';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { TimeSlotSelect } from '@/components/ui/TimeSlotSelect';

interface StylistBreaksTabProps {
  stylistName: string;
  routineBreaks: StylistBreakRecord[];
  inheritableBreaks: InheritableSalonBreak[];
  busy?: boolean;
  onAddBreak: (payload: BreakFormInput) => Promise<unknown>;
  onUpdateBreak: (payload: {
    title: string;
    startTime: string;
    endTime: string;
    days: DayOfWeek[];
    originalStartTime?: string;
    originalEndTime?: string;
    salonBreakId?: string | null;
  }) => Promise<unknown>;
  onInheritBreak: (salonBreakId: string) => Promise<unknown>;
  onResetBreak: (breakId: string) => Promise<unknown>;
  onDeleteBreak: (breakId: string) => Promise<unknown>;
}

const SHORT_DAYS: Record<DayOfWeek, string> = {
  MONDAY: 'Mon',
  TUESDAY: 'Tue',
  WEDNESDAY: 'Wed',
  THURSDAY: 'Thu',
  FRIDAY: 'Fri',
  SATURDAY: 'Sat',
  SUNDAY: 'Sun',
};

const TWO_LETTER_DAYS: Record<DayOfWeek, string> = {
  MONDAY: 'Mo',
  TUESDAY: 'Tu',
  WEDNESDAY: 'We',
  THURSDAY: 'Th',
  FRIDAY: 'Fr',
  SATURDAY: 'Sa',
  SUNDAY: 'Su',
};

const LETTER_DAYS: Record<DayOfWeek, string> = {
  MONDAY: 'M',
  TUESDAY: 'T',
  WEDNESDAY: 'W',
  THURSDAY: 'T',
  FRIDAY: 'F',
  SATURDAY: 'S',
  SUNDAY: 'S',
};

const QUICK_BREAK_PRESETS: Array<{
  shortName: string;
  title: string;
  startTime: string;
  endTime: string;
}> = [
  { shortName: 'Lunch', title: 'Lunch Break', startTime: '13:30', endTime: '14:30' },
  { shortName: 'Tea', title: 'Afternoon Tea', startTime: '16:30', endTime: '17:00' },
  { shortName: 'Evening', title: 'Evening Break', startTime: '18:00', endTime: '18:30' },
];

function formatCompactRange(start: string, end: string): string {
  const s = formatTimeCompact12h(start).replace(' AM', 'a').replace(' PM', 'p');
  const e = formatTimeCompact12h(end).replace(' AM', 'a').replace(' PM', 'p');
  return `${s}–${e}`;
}

export function StylistBreaksTab({
  stylistName,
  routineBreaks,
  inheritableBreaks,
  busy = false,
  onAddBreak,
  onUpdateBreak,
  onInheritBreak,
  onResetBreak,
  onDeleteBreak,
}: StylistBreaksTabProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBreak, setEditingBreak] = useState<StylistBreakRecord | null>(
    null,
  );
  const [title, setTitle] = useState('Lunch Break');
  const [startTime, setStartTime] = useState('13:30');
  const [endTime, setEndTime] = useState('14:30');
  const [days, setDays] = useState<DayOfWeek[]>([
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
    'SATURDAY',
  ]);
  const [errorMsg, setErrorMsg] = useState('');

  const timeOptions = useMemo(() => build15MinTimeOptions(6, 23), []);

  const openModalWithPreset = (preset?: {
    title: string;
    startTime: string;
    endTime: string;
  }) => {
    setEditingBreak(null);
    setTitle(preset?.title || 'Lunch Break');
    setStartTime(preset?.startTime || '13:30');
    setEndTime(preset?.endTime || '14:30');
    setDays([
      'MONDAY',
      'TUESDAY',
      'WEDNESDAY',
      'THURSDAY',
      'FRIDAY',
      'SATURDAY',
    ]);
    setErrorMsg('');
    setModalOpen(true);
  };

  const openEditBreak = (brk: StylistBreakRecord) => {
    setEditingBreak(brk);
    setTitle(brk.title);
    setStartTime(brk.startTime);
    setEndTime(brk.endTime);
    setDays(
      brk.days.length > 0
        ? brk.days
        : ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'],
    );
    setErrorMsg('');
    setModalOpen(true);
  };

  const toggleDay = (day: DayOfWeek) => {
    setDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const parsed = breakFormSchema.safeParse({
      title,
      startTime,
      endTime,
      days,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Check break timings.');
      return;
    }

    const overlap = findOverlappingBreak(
      parsed.data,
      routineBreaks,
      editingBreak ? [editingBreak.id] : [],
    );
    if (overlap) {
      setErrorMsg(
        `Overlaps with "${overlap.title}" (${formatTimeCompact12h(
          overlap.startTime,
        )} – ${formatTimeCompact12h(overlap.endTime)}).`,
      );
      return;
    }

    if (editingBreak) {
      await onUpdateBreak({
        title: parsed.data.title,
        startTime: parsed.data.startTime,
        endTime: parsed.data.endTime,
        days: parsed.data.days,
        originalStartTime: editingBreak.startTime,
        originalEndTime: editingBreak.endTime,
        salonBreakId: editingBreak.salonBreakId,
      });
    } else {
      await onAddBreak(parsed.data);
    }
    setModalOpen(false);
  };

  const coveredDaysCount = useMemo(
    () => new Set(routineBreaks.flatMap((b) => b.days)).size,
    [routineBreaks],
  );
  const totalWeeklyBreakMins = useMemo(
    () =>
      routineBreaks.reduce(
        (acc, b) =>
          acc +
          Math.max(0, toMinutes(b.endTime) - toMinutes(b.startTime)) *
            b.days.length,
        0,
      ),
    [routineBreaks],
  );

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 items-start gap-3.5 lg:grid-cols-[minmax(0,1fr)_310px]">
        {/* Left / Main Panel: Scheduled Daily Breaks */}
        <div className="overflow-hidden rounded-2xl border border-amber-500/25 bg-surface shadow-[0_6px_22px_-8px_rgba(245,158,11,0.16)]">
          {/* Sleek Single-Line Header */}
          <div className="flex items-center justify-between gap-2 border-b border-hairline/70 bg-gradient-to-r from-amber-500/[0.08] via-orange-500/[0.04] to-transparent px-3.5 py-2.5 sm:px-5 sm:py-3">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300">
                <Coffee size={14} />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-xs font-extrabold text-ink sm:text-sm">
                  Daily Breaks ({routineBreaks.length})
                </h2>
                <p className="hidden text-[11px] font-medium text-ink-muted sm:block">
                  WhatsApp booking slots automatically skip these break times
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openModalWithPreset()}
              className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-brand px-2.5 text-xs font-bold text-white shadow-2xs transition hover:opacity-95"
            >
              <Plus size={13} strokeWidth={2.5} />
              <span>Add Break</span>
            </button>
          </div>

          <div className="space-y-3 p-3 sm:p-4">
            {/* Mobile / Tablet Quick Add (Moved to Right Sidebar on Desktop lg+) */}
            <div className="lg:hidden">
              <div className="mb-1.5 flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
                <Sparkles
                  size={11}
                  className="text-amber-600 dark:text-amber-400"
                />
                <span>Quick Add</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {QUICK_BREAK_PRESETS.map((p) => (
                  <button
                    key={p.title}
                    type="button"
                    onClick={() => openModalWithPreset(p)}
                    className="flex flex-col items-start rounded-xl border border-hairline bg-canvas/70 px-2.5 py-2 text-left transition hover:border-amber-500/45 hover:bg-amber-500/[0.06]"
                  >
                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-ink">
                      <Plus size={11} className="shrink-0 text-brand" />
                      <span className="truncate">{p.shortName}</span>
                    </span>
                    <span className="mt-0.5 text-[10px] font-semibold tabular-nums text-ink-muted">
                      {formatCompactRange(p.startTime, p.endTime)}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Break Cards List */}
            {routineBreaks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-amber-500/30 bg-amber-500/[0.04] px-4 py-8 text-center">
                <Coffee
                  size={22}
                  className="mx-auto text-amber-600/75 dark:text-amber-400/75"
                />
                <p className="mt-2 text-xs font-extrabold text-ink">
                  No Daily Breaks Set
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-ink-muted">
                  Pick a quick template or click Add Break to block rest hours.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {routineBreaks.map((brk) => {
                  const mins = Math.max(
                    0,
                    toMinutes(brk.endTime) - toMinutes(brk.startTime),
                  );
                  const isSalonInherited = Boolean(brk.salonBreakId);
                  const activeDaySet = new Set(brk.days);

                  return (
                    <div
                      key={`${brk.id}-${brk.startTime}`}
                      className={`rounded-xl border p-3 transition sm:p-4 ${
                        isSalonInherited
                          ? 'border-indigo-500/30 bg-gradient-to-br from-indigo-500/[0.07] via-surface to-surface'
                          : 'border-amber-500/30 bg-gradient-to-br from-amber-500/[0.07] via-surface to-surface'
                      }`}
                    >
                      {/* Top Row: Title + Source Badge + Timing Pill (Desktop) + Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg sm:h-9 sm:w-9 ${
                              isSalonInherited
                                ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            <Coffee size={15} />
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="truncate text-[13px] font-extrabold text-ink sm:text-sm">
                                {brk.title}
                              </h3>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold leading-none ${
                                  isSalonInherited
                                    ? 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300'
                                    : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                }`}
                              >
                                {isSalonInherited
                                  ? brk.isCustomized
                                    ? 'Modified'
                                    : 'Salon Default'
                                  : 'Custom'}
                              </span>
                            </div>
                            {/* Desktop subtle shift line */}
                            <div className="mt-0.5 hidden items-center gap-2 text-xs font-bold tabular-nums text-ink-secondary sm:flex">
                              <span className="inline-flex items-center gap-1 text-ink">
                                <Clock
                                  size={12}
                                  className={
                                    isSalonInherited
                                      ? 'text-indigo-600 dark:text-indigo-400'
                                      : 'text-amber-600 dark:text-amber-400'
                                  }
                                />
                                {formatTimeCompact12h(brk.startTime)} –{' '}
                                {formatTimeCompact12h(brk.endTime)}
                              </span>
                              <span className="rounded-md bg-canvas px-1.5 py-0.5 text-[10.5px] font-extrabold text-ink-muted">
                                {mins}m
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openEditBreak(brk)}
                            title="Edit break timing"
                            aria-label={`Edit ${brk.title}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-hairline bg-surface text-ink-muted transition hover:border-mintborder hover:text-ink sm:h-8 sm:w-8"
                          >
                            <Pencil size={12} />
                          </button>

                          {brk.salonBreakId && brk.isCustomized ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void onResetBreak(brk.id)}
                              title="Reset to salon break timing"
                              aria-label={`Reset ${brk.title}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-hairline bg-surface text-ink-muted transition hover:border-indigo-500/40 hover:text-indigo-600 sm:h-8 sm:w-8"
                            >
                              <RotateCcw size={12} />
                            </button>
                          ) : null}

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void onDeleteBreak(brk.id)}
                            title="Delete break"
                            aria-label={`Delete ${brk.title}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-hairline bg-surface text-ink-muted transition hover:border-red-500/40 hover:text-red-600 sm:h-8 sm:w-8"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>

                      {/* Mobile Inline Time Window + Duration Pill */}
                      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-hairline/60 pt-2 sm:hidden">
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold tabular-nums text-ink">
                          <Clock
                            size={12}
                            className={
                              isSalonInherited
                                ? 'text-indigo-600 dark:text-indigo-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }
                          />
                          {formatTimeCompact12h(brk.startTime)} –{' '}
                          {formatTimeCompact12h(brk.endTime)}
                        </span>
                        <span className="rounded-md bg-canvas px-2 py-0.5 text-[10.5px] font-extrabold tabular-nums text-ink-secondary">
                          {mins}m
                        </span>
                      </div>

                      {/* Crisp Boxed 7-Day Repeat Strip */}
                      <div className="mt-2 grid grid-cols-7 gap-1 sm:mt-3 sm:gap-1.5">
                        {DAY_ORDER.map((day) => {
                          const active = activeDaySet.has(day);
                          return (
                            <div
                              key={day}
                              title={`${SHORT_DAYS[day]}: ${
                                active ? 'Break scheduled' : 'No break'
                              }`}
                              className={`flex h-6 items-center justify-center rounded-md border text-[10px] font-extrabold transition sm:h-7 sm:rounded-lg sm:text-[11px] ${
                                active
                                  ? isSalonInherited
                                    ? 'border-indigo-500/45 bg-indigo-500/14 text-indigo-800 dark:text-indigo-200'
                                    : 'border-amber-500/45 bg-amber-500/14 text-amber-900 dark:text-amber-200'
                                  : 'border-hairline bg-canvas/80 text-ink-muted/70'
                              }`}
                            >
                              <span className="sm:hidden">
                                {LETTER_DAYS[day]}
                              </span>
                              <span className="hidden sm:inline">
                                {SHORT_DAYS[day]}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Mobile Inheritable Salon Breaks */}
            {inheritableBreaks.length > 0 ? (
              <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/[0.06] p-3 lg:hidden">
                <div className="mb-1.5 text-[11px] font-extrabold text-indigo-800 dark:text-indigo-200">
                  Salon Default Breaks Not Added Yet:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {inheritableBreaks.map((sb) => (
                    <button
                      key={sb.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void onInheritBreak(sb.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/35 bg-surface px-2.5 py-1 text-[11px] font-bold text-indigo-700 transition hover:bg-indigo-500/15 dark:text-indigo-300"
                    >
                      <Plus size={11} />
                      <span>
                        {sb.title} ({formatCompactRange(sb.startTime, sb.endTime)})
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {/* Desktop Right Sidebar Rail: Quick Presets + Rest Summary */}
        <div className="hidden lg:flex lg:flex-col lg:gap-3">
          <div className="overflow-hidden rounded-2xl border border-indigo-500/25 bg-surface shadow-[0_6px_22px_-8px_rgba(99,102,241,0.14)]">
            <div className="border-b border-hairline/70 bg-gradient-to-r from-indigo-500/[0.08] via-amber-500/[0.05] to-transparent px-4 py-3">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-ink">
                <Sparkles
                  size={13}
                  className="text-amber-600 dark:text-amber-400"
                />
                <span>Quick Add Presets</span>
              </div>
              <p className="mt-0.5 text-[11px] font-medium text-ink-muted">
                1-click daily break templates
              </p>
            </div>

            <div className="space-y-1.5 p-3">
              {QUICK_BREAK_PRESETS.map((p) => {
                const presetMins = Math.max(
                  0,
                  toMinutes(p.endTime) - toMinutes(p.startTime),
                );
                return (
                  <button
                    key={p.title}
                    type="button"
                    onClick={() => openModalWithPreset(p)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-hairline bg-canvas/65 px-3 py-2 text-left transition hover:border-amber-500/45 hover:bg-amber-500/[0.06]"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-brand/12 text-brand-text">
                        <Plus size={12} strokeWidth={2.5} />
                      </span>
                      <span className="truncate text-xs font-extrabold text-ink">
                        {p.title}
                      </span>
                    </div>
                    <span className="shrink-0 text-[11px] font-bold tabular-nums text-ink-muted">
                      {formatCompactRange(p.startTime, p.endTime)} · {presetMins}m
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-hairline bg-surface p-3.5 shadow-sm">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
              Break Coverage
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-hairline/75 bg-canvas/65 px-3 py-2">
                <div className="text-[10px] font-bold uppercase text-ink-muted">
                  Days Covered
                </div>
                <div className="mt-0.5 text-sm font-extrabold tabular-nums text-ink">
                  {coveredDaysCount}/7 days
                </div>
              </div>
              <div className="rounded-xl border border-hairline/75 bg-canvas/65 px-3 py-2">
                <div className="text-[10px] font-bold uppercase text-ink-muted">
                  Weekly Rest
                </div>
                <div className="mt-0.5 text-sm font-extrabold tabular-nums text-amber-700 dark:text-amber-300">
                  {Math.round((totalWeeklyBreakMins / 60) * 10) / 10}h / wk
                </div>
              </div>
            </div>

            {inheritableBreaks.length > 0 ? (
              <div className="mt-3 border-t border-hairline/70 pt-2.5">
                <div className="mb-1.5 text-[11px] font-extrabold text-indigo-800 dark:text-indigo-200">
                  Copy Salon Default Break
                </div>
                <div className="space-y-1.5">
                  {inheritableBreaks.map((sb) => (
                    <button
                      key={sb.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void onInheritBreak(sb.id)}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-indigo-500/35 bg-indigo-500/[0.06] px-2.5 py-1.5 text-left text-[11px] font-bold text-indigo-700 transition hover:bg-indigo-500/15 dark:text-indigo-300"
                    >
                      <span className="inline-flex items-center gap-1 truncate">
                        <Plus size={11} className="shrink-0" />
                        {sb.title}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {formatCompactRange(sb.startTime, sb.endTime)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Add / Edit Break Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingBreak
            ? `Edit ${editingBreak.title} · ${stylistName}`
            : `Add Break · ${stylistName}`
        }
        subtitle="Select a 15-minute slot break window inside shift hours"
        hideSubtitleOnMobile
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-bold text-ink">
              Break Name *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Lunch Break, Tea Break"
              maxLength={40}
              className="h-9 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold text-ink outline-none focus:border-brand sm:h-10"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-bold text-ink">
                Start Time
              </label>
              <TimeSlotSelect
                label="Break start time"
                value={startTime}
                options={timeOptions}
                onChange={(nextStart) => {
                  setStartTime(nextStart);
                  if (endTime <= nextStart) {
                    const nextValidEnd = timeOptions.find(
                      (o) => o.value > nextStart,
                    );
                    if (nextValidEnd) setEndTime(nextValidEnd.value);
                  }
                }}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-ink">
                End Time
              </label>
              <TimeSlotSelect
                label="Break end time"
                value={endTime}
                options={
                  timeOptions.filter((o) => o.value > startTime).length > 0
                    ? timeOptions.filter((o) => o.value > startTime)
                    : timeOptions
                }
                onChange={setEndTime}
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Repeat on Days ({days.length} selected)
            </label>
            <div className="grid grid-cols-7 gap-1">
              {DAY_ORDER.map((day) => {
                const selected = days.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    className={`rounded-lg border py-1.5 text-[11px] font-bold transition ${
                      selected
                        ? 'border-brand bg-brand text-white'
                        : 'border-hairline bg-canvas text-ink-secondary'
                    }`}
                  >
                    <span className="sm:hidden">{TWO_LETTER_DAYS[day]}</span>
                    <span className="hidden sm:inline">{SHORT_DAYS[day]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {errorMsg ? (
            <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300">
              {errorMsg}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-hairline pt-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={busy}>
              {editingBreak ? 'Update Break' : 'Save Break'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
