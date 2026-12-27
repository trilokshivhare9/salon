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
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';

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
  title: string;
  startTime: string;
  endTime: string;
}> = [
  { title: 'Lunch Break', startTime: '13:30', endTime: '14:30' },
  { title: 'Afternoon Tea', startTime: '16:30', endTime: '17:00' },
  { title: 'Evening Break', startTime: '18:00', endTime: '18:30' },
];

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

  return (
    <div className="space-y-4">
      <Card className="p-3 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-amber-500/25 to-orange-500/15 text-amber-700 dark:text-amber-300 sm:h-8 sm:w-8 sm:rounded-xl">
              <Coffee size={15} />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-extrabold text-ink sm:text-base">
                Scheduled Breaks ({routineBreaks.length})
              </h2>
              <p className="hidden text-[11px] text-ink-muted sm:block">
                WhatsApp booking slots automatically skip these daily break times
              </p>
            </div>
          </div>

          <Button
            size="sm"
            onClick={() => openModalWithPreset()}
            className="h-8 shrink-0"
          >
            <Plus size={14} /> Add Break
          </Button>
        </div>

        {/* 1-Row Horizontal Scroll Quick Templates on Mobile, Wrap on Desktop */}
        <div className="no-scrollbar mt-2.5 flex items-center gap-1.5 overflow-x-auto rounded-xl border border-hairline bg-canvas p-2 sm:flex-wrap">
          <span className="inline-flex shrink-0 items-center gap-1 text-[10.5px] font-bold text-ink-muted">
            <Sparkles size={11} className="text-brand" /> Quick:
          </span>
          {QUICK_BREAK_PRESETS.map((p) => (
            <button
              key={p.title}
              type="button"
              onClick={() => openModalWithPreset(p)}
              className="shrink-0 rounded-lg border border-hairline bg-surface px-2.5 py-1 text-[11px] font-bold text-ink transition hover:border-amber-500/40 hover:bg-amber-500/10"
            >
              + {p.title.replace(' Break', '')} ({formatTimeCompact12h(p.startTime)}–
              {formatTimeCompact12h(p.endTime)})
            </button>
          ))}
        </div>

        {/* Active Break Cards — Rich Multi-Color Depth & Visual Weekday Pills */}
        {routineBreaks.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-dashed border-hairline bg-canvas px-4 py-10 text-center">
            <Coffee size={22} className="mx-auto text-ink-muted" />
            <p className="mt-2 text-xs font-bold text-ink">
              No Daily Breaks Configured
            </p>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              Add a lunch or tea break above so clients don&apos;t book during rest hours.
            </p>
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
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
                  className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 shadow-sm transition hover:shadow-md ${
                    isSalonInherited
                      ? 'border-indigo-500/35 bg-gradient-to-br from-indigo-500/[0.08] via-surface to-surface'
                      : 'border-amber-500/35 bg-gradient-to-br from-amber-500/[0.09] via-surface to-surface'
                  }`}
                >
                  {/* Top Row: Icon + Title/Source + Edit/Reset/Delete */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                          isSalonInherited
                            ? 'border-indigo-500/30 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                            : 'border-amber-500/35 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        <Coffee size={17} />
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-extrabold text-ink">
                          {brk.title}
                        </h3>
                        <span
                          className={`mt-0.5 inline-block rounded-full px-2 py-0 text-[10px] font-bold leading-4 ${
                            isSalonInherited
                              ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                              : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {isSalonInherited
                            ? brk.isCustomized
                              ? 'Custom Override'
                              : 'Salon Default Break'
                            : 'Personal Break'}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => openEditBreak(brk)}
                        title="Edit break timing"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-hairline bg-surface text-ink-muted transition hover:border-mintborder hover:text-ink"
                      >
                        <Pencil size={13} />
                      </button>

                      {brk.salonBreakId && brk.isCustomized ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void onResetBreak(brk.id)}
                          title="Reset to salon break timing"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-hairline bg-surface text-ink-muted transition hover:border-indigo-500/40 hover:text-indigo-600"
                        >
                          <RotateCcw size={13} />
                        </button>
                      ) : null}

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onDeleteBreak(brk.id)}
                        title="Delete break"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-hairline bg-surface text-ink-muted transition hover:border-red-500/40 hover:text-red-600"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Middle: Highlighted Time Window Box */}
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-hairline/70 bg-canvas/80 px-3 py-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold tabular-nums text-ink">
                      <Clock size={13} className="text-sky-600 dark:text-sky-400" />
                      {formatTimeCompact12h(brk.startTime)} –{' '}
                      {formatTimeCompact12h(brk.endTime)}
                    </span>
                    <span className="rounded-lg bg-sky-500/12 px-2 py-0.5 text-[11px] font-bold tabular-nums text-sky-800 dark:text-sky-300">
                      {mins} mins
                    </span>
                  </div>

                  {/* Bottom: Visual 7-Day Repeat Pills */}
                  <div className="grid grid-cols-7 gap-1">
                    {DAY_ORDER.map((day) => {
                      const active = activeDaySet.has(day);
                      return (
                        <div
                          key={day}
                          title={`${SHORT_DAYS[day]}: ${
                            active ? 'Break scheduled' : 'No break'
                          }`}
                          className={`flex items-center justify-center rounded-lg border py-1 text-[10.5px] font-extrabold ${
                            active
                              ? isSalonInherited
                                ? 'border-indigo-500/35 bg-indigo-500/15 text-indigo-800 dark:text-indigo-200'
                                : 'border-amber-500/35 bg-amber-500/15 text-amber-900 dark:text-amber-200'
                              : 'border-hairline/60 bg-canvas/60 text-ink-muted/60'
                          }`}
                        >
                          {LETTER_DAYS[day]}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Store Breaks Available to Copy */}
        {inheritableBreaks.length > 0 ? (
          <div className="mt-4 rounded-xl border border-indigo-500/25 bg-indigo-500/[0.06] p-3">
            <div className="mb-1.5 text-[11px] font-extrabold text-indigo-800 dark:text-indigo-200">
              Main Salon Breaks Not Yet Added for {stylistName}:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {inheritableBreaks.map((sb) => (
                <button
                  key={sb.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void onInheritBreak(sb.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-surface px-2.5 py-1.5 text-[11px] font-bold text-indigo-700 transition hover:bg-indigo-500/15 dark:text-indigo-300"
                >
                  <Plus size={11} />
                  Copy {sb.title} ({formatTimeCompact12h(sb.startTime)}–
                  {formatTimeCompact12h(sb.endTime)})
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </Card>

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
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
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
              className="h-10 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold text-ink outline-none focus:border-brand"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-bold text-ink">
                Start Time
              </label>
              <select
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="h-10 w-full rounded-xl border border-hairline bg-canvas px-2.5 text-xs font-semibold text-ink outline-none focus:border-brand"
              >
                {timeOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-ink">
                End Time
              </label>
              <select
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="h-10 w-full rounded-xl border border-hairline bg-canvas px-2.5 text-xs font-semibold text-ink outline-none focus:border-brand"
              >
                {timeOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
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
                    {SHORT_DAYS[day]}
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
