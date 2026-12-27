import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Clock, Coffee } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/features/auth/hooks';
import type { DayOfWeek, SalonDayWorkingHour } from '@/features/stylists/types';
import { DAY_ORDER } from '@/features/stylists/schemas';
import { useSalonScheduleData } from '@/features/stylists/hooks/useStylistsData';
import { useStylistsMutations } from '@/features/stylists/hooks/useStylistsMutations';
import { computeSalonTimingSummary } from '@/features/stylists/utils/salon-closure-helpers';
import { toMinutes } from '@/features/stylists/utils/schedule-summary';
import { SalonBreaksCard } from '@/features/stylists/components/SalonBreaksCard';
import { SalonOpeningHoursCard } from '@/features/stylists/components/SalonOpeningHoursCard';

const DAY_LABELS: Record<DayOfWeek, string> = {
  MONDAY: 'Monday',
  TUESDAY: 'Tuesday',
  WEDNESDAY: 'Wednesday',
  THURSDAY: 'Thursday',
  FRIDAY: 'Friday',
  SATURDAY: 'Saturday',
  SUNDAY: 'Sunday',
};

export function SalonHoursPage() {
  const { user } = useAuth();

  const { salonHoursQuery, salonBreaksQuery } = useSalonScheduleData();
  const mutations = useStylistsMutations();

  const [draftHours, setDraftHours] = useState<SalonDayWorkingHour[]>([]);
  const [hoursError, setHoursError] = useState('');
  const [activeTab, setActiveTab] = useState<'hours' | 'breaks'>('hours');
  const [confirmCloseAllOpen, setConfirmCloseAllOpen] = useState(false);

  useEffect(() => {
    const serverHours = salonHoursQuery.data?.hours ?? [];
    const byDay = new Map(serverHours.map((h) => [h.dayOfWeek, h]));
    setDraftHours(
      DAY_ORDER.map((day) => {
        const cur = byDay.get(day);
        return {
          dayOfWeek: day,
          isClosed: cur ? Boolean(cur.isClosed) : false,
          startTime: cur?.startTime || '09:00',
          endTime: cur?.endTime || '19:00',
          activeStylistCount: cur?.activeStylistCount,
        };
      }),
    );
    setHoursError('');
  }, [salonHoursQuery.data]);

  const dirtyHours = useMemo(() => {
    const orig = new Map(
      (salonHoursQuery.data?.hours ?? []).map((h) => [h.dayOfWeek, h]),
    );
    return draftHours.some((d) => {
      const o = orig.get(d.dayOfWeek);
      if (!o) return true;
      return (
        d.isClosed !== Boolean(o.isClosed) ||
        d.startTime !== o.startTime ||
        d.endTime !== o.endTime
      );
    });
  }, [draftHours, salonHoursQuery.data]);

  const salonBreaks = useMemo(
    () => salonBreaksQuery.data ?? [],
    [salonBreaksQuery.data],
  );

  const summary = useMemo(
    () => computeSalonTimingSummary(draftHours, salonBreaks),
    [draftHours, salonBreaks],
  );

  if (!user?.salon) return null;

  const submitHoursUpdate = async () => {
    await mutations.updateSalonHoursMutation.mutateAsync(
      draftHours.map((d) => ({
        dayOfWeek: d.dayOfWeek,
        isClosed: d.isClosed,
        startTime: d.startTime,
        endTime: d.endTime,
      })),
    );
  };

  const handleSaveHours = async () => {
    setHoursError('');
    for (const d of draftHours) {
      if (!d.isClosed && toMinutes(d.startTime) >= toMinutes(d.endTime)) {
        setHoursError(
          `${DAY_LABELS[d.dayOfWeek]}: Opening time must be earlier than closing time.`,
        );
        return;
      }
    }

    if (draftHours.length > 0 && draftHours.every((d) => d.isClosed)) {
      setConfirmCloseAllOpen(true);
      return;
    }

    await submitHoursUpdate();
  };

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      {/* Unified Header Card + Clean Underline Tabs */}
      <div className="rounded-2xl border border-hairline bg-surface px-3.5 pt-3.5 shadow-sm sm:rounded-3xl sm:px-6 sm:pt-5">
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-extrabold tracking-tight text-ink sm:text-2xl">
              Salon Timings &amp; Breaks
            </h1>
            <p className="mt-0.5 truncate text-[11px] text-ink-secondary sm:text-sm">
              {summary.closedDaysLabel}
            </p>
          </div>

          <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
            <Clock size={11} />
            <span>{summary.todayStatusText}</span>
          </span>
        </div>

        {/* Sleek Editorial Underline Tabs */}
        <div
          role="tablist"
          aria-label="Salon timings tabs"
          className="mt-3 flex items-center gap-5 border-t border-hairline/70 pt-0.5 sm:mt-4 sm:gap-6 sm:pt-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'hours'}
            onClick={() => setActiveTab('hours')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 py-2.5 text-xs font-extrabold transition sm:gap-2 sm:text-sm ${
              activeTab === 'hours'
                ? 'border-brand text-brand-text'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            <Clock size={13} />
            <span>Opening Hours</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                activeTab === 'hours'
                  ? 'bg-tint text-brand-text'
                  : 'bg-canvas text-ink-muted'
              }`}
            >
              {summary.openDaysCount}/7
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'breaks'}
            onClick={() => setActiveTab('breaks')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 py-2.5 text-xs font-extrabold transition sm:gap-2 sm:text-sm ${
              activeTab === 'breaks'
                ? 'border-brand text-brand-text'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            <Coffee size={13} />
            <span>Store Breaks</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                activeTab === 'breaks'
                  ? 'bg-tint text-brand-text'
                  : 'bg-canvas text-ink-muted'
              }`}
            >
              {salonBreaks.length}
            </span>
          </button>
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'hours' ? (
        <SalonOpeningHoursCard
          draftHours={draftHours}
          loading={salonHoursQuery.isLoading}
          saving={mutations.updateSalonHoursMutation.isPending}
          dirty={dirtyHours}
          error={hoursError}
          onChangeHours={(next) => {
            setHoursError('');
            setDraftHours(next);
          }}
          onSave={handleSaveHours}
        />
      ) : (
        <SalonBreaksCard
          breaks={salonBreaks}
          salonHours={draftHours}
          busy={
            mutations.createSalonBreakMutation.isPending ||
            mutations.updateSalonBreakMutation.isPending ||
            mutations.deleteSalonBreakMutation.isPending
          }
          onAddBreak={(payload) =>
            mutations.createSalonBreakMutation.mutateAsync(payload)
          }
          onUpdateBreak={(payload) =>
            mutations.updateSalonBreakMutation.mutateAsync(payload)
          }
          onDeleteBreak={(payload) =>
            mutations.deleteSalonBreakMutation.mutateAsync(payload)
          }
        />
      )}

      {/* Confirm Closing All 7 Days Modal */}
      <Modal
        open={confirmCloseAllOpen}
        onClose={() => setConfirmCloseAllOpen(false)}
        title="Mark Salon Closed All 7 Days?"
        subtitle="Confirm before saving weekly off on every day"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/12 p-3 text-xs font-medium text-amber-900 dark:text-amber-200">
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" />
            <span>
              All 7 weekdays are switched <strong>Off</strong>. Customers will not be able to book any slots on WhatsApp until at least one day is set <strong>Open</strong>.
            </span>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConfirmCloseAllOpen(false)}
            >
              Keep Reviewing
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={mutations.updateSalonHoursMutation.isPending}
              onClick={async () => {
                setConfirmCloseAllOpen(false);
                await submitHoursUpdate();
              }}
            >
              Yes, Mark All Off
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
