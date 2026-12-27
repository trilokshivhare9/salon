import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { stylistsApi } from '@/features/stylists/api';
import type {
  LeavePreviewConflict,
  StylistDayWorkingHour,
  StylistLeaveRecord,
  StylistProfileRecord,
} from '@/features/stylists/types';
import {
  computeLeaveDayCount,
  findOverlappingLeave,
  formatShortDateLabel,
  validateLeaveBoundariesClient,
} from '@/features/stylists/utils/break-and-leave-helpers';
import { formatTime12h } from '@/lib/utils/date-time';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

interface ExtendLeaveModalProps {
  leave: StylistLeaveRecord | null;
  stylist: StylistProfileRecord;
  stylistHours: StylistDayWorkingHour[];
  existingLeaves: StylistLeaveRecord[];
  busy?: boolean;
  onClose: () => void;
  onSubmit: (leaveId: string, newEndDate: string) => Promise<void>;
}

function addOneDay(isoDate: string): string {
  const dt = new Date(`${String(isoDate).slice(0, 10)}T00:00:00`);
  dt.setDate(dt.getDate() + 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function ExtendLeaveModal({
  leave,
  stylist,
  stylistHours,
  existingLeaves,
  busy = false,
  onClose,
  onSubmit,
}: ExtendLeaveModalProps) {
  const [extendDate, setExtendDate] = useState('');
  const [checking, setChecking] = useState(false);
  const [conflicts, setConflicts] = useState<LeavePreviewConflict[]>([]);
  const [previewErr, setPreviewErr] = useState('');
  const [formErr, setFormErr] = useState('');

  useEffect(() => {
    if (!leave) return;
    setExtendDate(addOneDay(leave.endDate));
    setConflicts([]);
    setPreviewErr('');
    setFormErr('');
  }, [leave]);

  const minNextDate = leave ? addOneDay(leave.endDate) : '';

  const boundaryIssue = useMemo(() => {
    if (!leave || !extendDate) return null;
    if (extendDate <= leave.endDate) {
      return 'New end date must be strictly after the current end date.';
    }
    const overlap = findOverlappingLeave(
      {
        startDate: minNextDate,
        endDate: extendDate,
        isPartialDay: false,
        ignoreLeaveId: leave.id,
      },
      existingLeaves,
    );
    if (overlap) {
      return `Overlaps existing leave (${formatShortDateLabel(overlap.startDate)}).`;
    }
    return validateLeaveBoundariesClient(
      leave.startDate,
      extendDate,
      stylistHours.length > 0 ? stylistHours : stylist.workingHours,
    );
  }, [leave, extendDate, minNextDate, existingLeaves, stylistHours, stylist.workingHours]);

  // Live preview of bookings falling on the extended dates [oldEndDate+1 .. extendDate]
  useEffect(() => {
    if (!leave || !extendDate || extendDate <= leave.endDate || boundaryIssue) {
      setConflicts([]);
      setPreviewErr('');
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setChecking(true);
      setPreviewErr('');
      try {
        const res = await stylistsApi.previewLeave(stylist.id, {
          startDate: minNextDate,
          endDate: extendDate,
        });
        if (!cancelled) setConflicts(res);
      } catch (err) {
        if (!cancelled) {
          setPreviewErr(
            err instanceof Error ? err.message : 'Unable to check extended dates.',
          );
          setConflicts([]);
        }
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [leave, extendDate, minNextDate, stylist.id, boundaryIssue]);

  if (!leave) return null;

  const extraDays =
    extendDate > leave.endDate
      ? computeLeaveDayCount(minNextDate, extendDate)
      : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    if (boundaryIssue) {
      setFormErr(boundaryIssue);
      return;
    }
    await onSubmit(leave.id, extendDate);
  };

  return (
    <Modal
      open={Boolean(leave)}
      onClose={onClose}
      title={`Extend Leave · ${stylist.name}`}
      subtitle={`Currently ends on ${formatShortDateLabel(leave.endDate)}`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-bold text-ink">
            New End Date {extraDays > 0 ? `(+${extraDays} ${extraDays === 1 ? 'Day' : 'Days'})` : ''}
          </label>
          <input
            type="date"
            min={minNextDate}
            value={extendDate}
            onChange={(e) => {
              setExtendDate(e.target.value);
              setFormErr('');
            }}
            className="h-10 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold text-ink outline-none focus:border-brand"
          />
        </div>

        {boundaryIssue ? (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/45 bg-amber-500/12 p-3 text-xs font-semibold text-amber-900 dark:text-amber-200">
            <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-600" />
            <span>{boundaryIssue}</span>
          </div>
        ) : checking ? (
          <div className="flex items-center gap-2 rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs font-semibold text-ink-muted">
            <Loader2 size={14} className="animate-spin text-brand" />
            Checking appointments on added dates...
          </div>
        ) : previewErr ? (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
            {previewErr}
          </div>
        ) : conflicts.length > 0 ? (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs">
            <div className="flex items-center gap-1.5 font-extrabold text-rose-800 dark:text-rose-200">
              <AlertTriangle size={14} />
              {conflicts.length} additional booking
              {conflicts.length === 1 ? '' : 's'} impacted
            </div>
            <p className="mt-0.5 text-[11px] text-rose-700/90 dark:text-rose-300">
              Extending will send WhatsApp reschedule notices for these dates.
            </p>
            <div className="mt-2 max-h-24 space-y-1 overflow-y-auto">
              {conflicts.slice(0, 4).map((c) => {
                const dt = new Date(c.startAt);
                const hhmm = `${String(dt.getHours()).padStart(2, '0')}:${String(
                  dt.getMinutes(),
                ).padStart(2, '0')}`;
                return (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-lg bg-surface/85 px-2 py-1 text-[11px] font-semibold text-ink"
                  >
                    <span className="truncate">
                      {c.customerName} · {c.serviceName}
                    </span>
                    <span className="shrink-0 tabular-nums text-ink-muted">
                      {formatTime12h(hhmm)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 size={14} className="shrink-0 text-emerald-600" />
            No conflicting bookings on the extended dates.
          </div>
        )}

        {formErr ? (
          <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300">
            {formErr}
          </p>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-hairline pt-3">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            loading={busy}
            disabled={Boolean(boundaryIssue)}
          >
            Save Extension
          </Button>
        </div>
      </form>
    </Modal>
  );
}
