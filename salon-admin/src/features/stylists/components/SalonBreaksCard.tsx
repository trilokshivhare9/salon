import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Coffee,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  DayOfWeek,
  SalonBreakRoutine,
  SalonDayWorkingHour,
} from '@/features/stylists/types';
import {
  breakFormSchema,
  DAY_ORDER,
  type BreakFormInput,
} from '@/features/stylists/schemas';
import {
  build15MinTimeOptions,
  findOverlappingBreak,
  formatDaysSummary,
  validateBreakAgainstSalonHours,
} from '@/features/stylists/utils/break-and-leave-helpers';
import {
  formatTimeCompact12h,
  toMinutes,
} from '@/features/stylists/utils/schedule-summary';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { ShiftTimeRangeSelects } from '@/features/stylists/components/StylistWorkingHoursTab';

interface SalonBreaksCardProps {
  breaks: SalonBreakRoutine[];
  salonHours: SalonDayWorkingHour[];
  busy?: boolean;
  onAddBreak: (payload: BreakFormInput) => Promise<unknown>;
  onUpdateBreak: (payload: {
    salonBreakId?: string;
    title: string;
    startTime: string;
    endTime: string;
    days: DayOfWeek[];
    originalStartTime?: string;
    originalEndTime?: string;
  }) => Promise<unknown>;
  onDeleteBreak: (payload: {
    salonBreakId?: string;
    title?: string;
    startTime: string;
    endTime: string;
    days?: DayOfWeek[];
  }) => Promise<unknown>;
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

const QUICK_BREAK_PRESETS: Array<{
  title: string;
  startTime: string;
  endTime: string;
}> = [
  { title: 'Lunch Break', startTime: '13:30', endTime: '14:30' },
  { title: 'Afternoon Tea', startTime: '16:30', endTime: '17:00' },
  { title: 'Evening Break', startTime: '18:00', endTime: '18:30' },
];

export function SalonBreaksCard({
  breaks,
  salonHours,
  busy = false,
  onAddBreak,
  onUpdateBreak,
  onDeleteBreak,
}: SalonBreaksCardProps) {
  const openWeekdays = useMemo(() => {
    const open = salonHours.filter((h) => !h.isClosed).map((h) => h.dayOfWeek);
    return open.length > 0 ? open : DAY_ORDER;
  }, [salonHours]);

  const closedDaySet = useMemo(
    () => new Set(salonHours.filter((h) => h.isClosed).map((h) => h.dayOfWeek)),
    [salonHours],
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SalonBreakRoutine | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SalonBreakRoutine | null>(
    null,
  );

  const [title, setTitle] = useState('Lunch Break');
  const [startTime, setStartTime] = useState('13:30');
  const [endTime, setEndTime] = useState('14:30');
  const [days, setDays] = useState<DayOfWeek[]>(openWeekdays);
  const [errorMsg, setErrorMsg] = useState('');

  const timeOptions = useMemo(() => build15MinTimeOptions(6, 23), []);

  const availablePresets = useMemo(
    () =>
      QUICK_BREAK_PRESETS.filter(
        (preset) =>
          !breaks.some(
            (b) =>
              b.startTime === preset.startTime && b.endTime === preset.endTime,
          ),
      ),
    [breaks],
  );

  const openAddModal = (preset?: {
    title: string;
    startTime: string;
    endTime: string;
  }) => {
    setEditing(null);
    setTitle(preset?.title || 'Lunch Break');
    setStartTime(preset?.startTime || '13:30');
    setEndTime(preset?.endTime || '14:30');
    setDays(openWeekdays);
    setErrorMsg('');
    setModalOpen(true);
  };

  const openEditModal = (brk: SalonBreakRoutine) => {
    setEditing(brk);
    setTitle(brk.title);
    setStartTime(brk.startTime);
    setEndTime(brk.endTime);
    const validOpenDays = brk.days.filter((d) => !closedDaySet.has(d));
    setDays(validOpenDays.length > 0 ? validOpenDays : openWeekdays);
    setErrorMsg('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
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

    const boundsError = validateBreakAgainstSalonHours(parsed.data, salonHours);
    if (boundsError) {
      setErrorMsg(boundsError);
      return;
    }

    // Check overlap against existing breaks (ignoring current routine if editing)
    const normalizedExisting = breaks.map((b, idx) => ({
      id: b.id || `${b.title}-${idx}`,
      title: b.title,
      startTime: b.startTime,
      endTime: b.endTime,
      days: b.days,
    }));
    const ignoreIds = editing
      ? [
          normalizedExisting.find(
            (b) =>
              b.id === editing.id ||
              (b.startTime === editing.startTime &&
                b.endTime === editing.endTime &&
                b.title === editing.title),
          )?.id || '',
        ].filter(Boolean)
      : [];

    const overlap = findOverlappingBreak(
      parsed.data,
      normalizedExisting,
      ignoreIds,
    );
    if (overlap) {
      setErrorMsg(
        `Overlaps "${overlap.title}" (${formatTimeCompact12h(
          overlap.startTime,
        )} – ${formatTimeCompact12h(overlap.endTime)}).`,
      );
      return;
    }

    try {
      if (editing) {
        await onUpdateBreak({
          salonBreakId: editing.id,
          ...parsed.data,
          originalStartTime: editing.startTime,
          originalEndTime: editing.endTime,
        });
      } else {
        await onAddBreak(parsed.data);
      }
      setModalOpen(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save store break.',
      );
    }
  };

  return (
    <Card className="p-3 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <Coffee size={14} />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-extrabold text-ink">
              Store-Wide Breaks ({breaks.length})
            </h2>
            <p className="truncate text-[11px] text-ink-muted">
              Blocks booking slots across open store days
            </p>
          </div>
        </div>

        <Button
          size="sm"
          variant="secondary"
          disabled={busy}
          onClick={() => openAddModal()}
          className="shrink-0 whitespace-nowrap"
        >
          <Plus size={13} />
          <span className="sm:hidden">Add</span>
          <span className="hidden sm:inline">Add Break</span>
        </Button>
      </div>

      {/* Quick Presets */}
      {availablePresets.length > 0 ? (
        <div className="mt-2.5 rounded-xl border border-hairline bg-canvas/70 p-2.5">
          <div className="mb-1.5 flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
            <Sparkles size={11} className="text-amber-500" /> Quick Add Break
          </div>
          <div className="flex flex-wrap gap-1.5">
            {availablePresets.map((p) => (
              <button
                key={p.title}
                type="button"
                disabled={busy}
                onClick={() => openAddModal(p)}
                className="rounded-lg border border-hairline bg-surface px-2.5 py-1 text-[11px] font-bold text-ink transition hover:border-mintborder hover:text-brand-text"
              >
                + {p.title} ({formatTimeCompact12h(p.startTime)}–
                {formatTimeCompact12h(p.endTime)})
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {breaks.length === 0 ? (
        <div className="mt-3 rounded-2xl border border-dashed border-hairline bg-canvas px-4 py-7 text-center">
          <Coffee size={20} className="mx-auto text-ink-muted" />
          <p className="mt-1.5 text-xs font-bold text-ink">
            No Store-Wide Breaks Set
          </p>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            Add a daily lunch or tea break above to block slots automatically.
          </p>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {breaks.map((brk) => {
            const mins = Math.max(
              0,
              toMinutes(brk.endTime) - toMinutes(brk.startTime),
            );
            return (
              <div
                key={`${brk.title}-${brk.startTime}-${brk.endTime}`}
                className="flex items-center justify-between gap-2 rounded-2xl border border-hairline bg-canvas/85 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-xs font-extrabold text-ink">
                      {brk.title}
                    </span>
                    <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-200">
                      {mins}m
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] font-semibold tabular-nums text-ink-secondary">
                    {formatTimeCompact12h(brk.startTime)} –{' '}
                    {formatTimeCompact12h(brk.endTime)} ·{' '}
                    <span className="text-ink-muted">
                      {formatDaysSummary(brk.days)}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => openEditModal(brk)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-hairline bg-surface text-ink-muted transition hover:border-mintborder hover:text-brand-text"
                    title="Edit store break"
                    aria-label={`Edit ${brk.title}`}
                  >
                    <Pencil size={12} />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setDeleteTarget(brk)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-hairline bg-surface text-ink-muted transition hover:border-red-500/40 hover:text-red-600"
                    title="Delete store break"
                    aria-label={`Delete ${brk.title}`}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Store Break Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Store-Wide Break' : 'Add Store-Wide Break'}
        subtitle="Inherited automatically by stylists following salon hours"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-ink">
              Break Name *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Lunch Break, Evening Tea"
              maxLength={40}
              className="h-10 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold text-ink outline-none focus:border-brand"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-ink">
              Break Window
            </label>
            <ShiftTimeRangeSelects
              startLabel="Store break start"
              endLabel="Store break end"
              startValue={startTime}
              endValue={endTime}
              options={timeOptions}
              onChangeStart={setStartTime}
              onChangeEnd={setEndTime}
              selectClassName="h-9 border-hairline bg-canvas"
              separator="to"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-bold text-ink">
                Applies On Open Days
              </label>
              <button
                type="button"
                onClick={() => setDays(openWeekdays)}
                className="text-[11px] font-bold text-brand-text hover:underline"
              >
                All Open Days
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {DAY_ORDER.map((day) => {
                const isClosed = closedDaySet.has(day);
                const selected = days.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    disabled={isClosed}
                    title={isClosed ? 'Salon weekly off' : SHORT_DAYS[day]}
                    onClick={() =>
                      setDays((prev) =>
                        prev.includes(day)
                          ? prev.filter((x) => x !== day)
                          : [...prev, day],
                      )
                    }
                    className={`rounded-lg border py-1.5 text-[11px] font-bold transition ${
                      isClosed
                        ? 'cursor-not-allowed border-hairline/40 bg-canvas/40 text-ink-muted/50 line-through'
                        : selected
                          ? 'border-brand bg-brand text-white'
                          : 'border-hairline bg-canvas text-ink-secondary hover:text-ink'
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
              {editing ? 'Update Break' : 'Add Store Break'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Confirm Delete Break Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Remove Store-Wide Break?"
        subtitle={
          deleteTarget
            ? `${deleteTarget.title} (${formatTimeCompact12h(
                deleteTarget.startTime,
              )} – ${formatTimeCompact12h(deleteTarget.endTime)})`
            : ''
        }
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs font-medium text-amber-900 dark:text-amber-200">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-600" />
            <span>
              Removing this break reopens those slots for WhatsApp booking
              across stylists inheriting store breaks.
            </span>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDeleteTarget(null)}
            >
              Keep Break
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={busy}
              onClick={async () => {
                if (!deleteTarget) return;
                const t = deleteTarget;
                setDeleteTarget(null);
                await onDeleteBreak({
                  salonBreakId: t.id,
                  title: t.title,
                  startTime: t.startTime,
                  endTime: t.endTime,
                  days: t.days,
                });
              }}
            >
              Remove Break
            </Button>
          </div>
        </div>
      </Modal>
    </Card>
  );
}
