import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarX2,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import type { PersonalProfileSalon } from '@/features/settings/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

interface BookingRulesTabProps {
  salon: PersonalProfileSalon;
  isSaving: boolean;
  onSave: (payload: {
    autoCancelOn15mNoReply: boolean;
  }) => Promise<unknown>;
}

// Deferred for future release: maxAdvanceDays, cancelWindowHours, allowSpecificStylist

export function BookingRulesTab({
  salon,
  isSaving,
  onSave,
}: BookingRulesTabProps) {
  const { salonSlug } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [autoCancelOn15mNoReply, setAutoCancelOn15mNoReply] = useState<boolean>(
    salon.autoCancelOn15mNoReply ?? false,
  );
  const [pendingTarget, setPendingTarget] = useState<boolean | null>(null);

  useEffect(() => {
    setAutoCancelOn15mNoReply(salon.autoCancelOn15mNoReply ?? false);
  }, [salon.autoCancelOn15mNoReply]);

  const handleConfirmToggle = async () => {
    if (pendingTarget === null) return;
    const nextValue = pendingTarget;

    try {
      await onSave({ autoCancelOn15mNoReply: nextValue });
      setAutoCancelOn15mNoReply(nextValue);
      setPendingTarget(null);
      showToast(
        nextValue
          ? '15-minute auto-cancel turned ON.'
          : '15-minute auto-cancel turned OFF.',
        'success',
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to save booking rule.',
        'error',
      );
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Clean Single-Rule Card */}
      <Card className="p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border sm:h-10 sm:w-10 ${
                autoCancelOn15mNoReply
                  ? 'border-amber-300/80 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300'
                  : 'border-emerald-300/80 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
              }`}
            >
              {autoCancelOn15mNoReply ? (
                <AlertTriangle size={17} />
              ) : (
                <ShieldCheck size={17} />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h2 className="text-[13.5px] font-extrabold leading-snug text-ink sm:text-[15px]">
                  15-Min No-Reply Auto-Cancel
                </h2>
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                    autoCancelOn15mNoReply
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200'
                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200'
                  }`}
                >
                  {autoCancelOn15mNoReply ? 'ON' : 'OFF · Default'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-label="15-Min No-Reply Auto-Cancel"
            aria-checked={autoCancelOn15mNoReply}
            disabled={isSaving}
            onClick={() => setPendingTarget(!autoCancelOn15mNoReply)}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
              autoCancelOn15mNoReply
                ? 'bg-brand'
                : 'bg-slate-300 dark:bg-slate-600'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                autoCancelOn15mNoReply ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-ink-secondary sm:pl-[52px] sm:text-[13px]">
          {autoCancelOn15mNoReply
            ? "If a client doesn't reply within 10 mins of the 15-min WhatsApp check, their booking cancels automatically and adds 1 strike."
            : "Clients get a friendly 15-min WhatsApp reminder. If they don't reply in time, their booking stays confirmed with no strike."}
        </p>
      </Card>

      {/* Compact Quick Shortcuts */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
        <button
          type="button"
          onClick={() => navigate(`/admin/${salonSlug}/salon-hours`)}
          className="flex items-center justify-between rounded-2xl border border-hairline bg-surface px-4 py-3 text-left transition hover:border-mintborder"
        >
          <span className="flex items-center gap-2.5 text-xs font-extrabold text-ink">
            <Clock size={16} className="text-brand" />
            Salon Timings
          </span>
          <ArrowRight size={14} className="text-ink-muted" />
        </button>

        <button
          type="button"
          onClick={() => navigate(`/admin/${salonSlug}/salon-closures`)}
          className="flex items-center justify-between rounded-2xl border border-hairline bg-surface px-4 py-3 text-left transition hover:border-mintborder"
        >
          <span className="flex items-center gap-2.5 text-xs font-extrabold text-ink">
            <CalendarX2 size={16} className="text-rose-500" />
            Holidays &amp; Off Days
          </span>
          <ArrowRight size={14} className="text-ink-muted" />
        </button>

        <button
          type="button"
          onClick={() => navigate(`/admin/${salonSlug}/notifications`)}
          className="flex items-center justify-between rounded-2xl border border-hairline bg-surface px-4 py-3 text-left transition hover:border-mintborder"
        >
          <span className="flex items-center gap-2.5 text-xs font-extrabold text-ink">
            <Bell size={16} className="text-amber-500" />
            Alerts &amp; Sound
          </span>
          <ArrowRight size={14} className="text-ink-muted" />
        </button>
      </div>

      {/* Simple Confirmation Alert */}
      <Modal
        open={pendingTarget !== null}
        onClose={() => {
          if (!isSaving) setPendingTarget(null);
        }}
        title={
          pendingTarget
            ? 'Turn ON Auto-Cancel?'
            : 'Turn OFF Auto-Cancel?'
        }
        maxWidthClass="max-w-md"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              disabled={isSaving}
              onClick={() => setPendingTarget(null)}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={pendingTarget ? 'danger' : 'primary'}
              disabled={isSaving}
              onClick={() => void handleConfirmToggle()}
              className="w-full sm:w-auto"
            >
              {isSaving
                ? 'Saving...'
                : pendingTarget
                  ? 'Yes, Turn On'
                  : 'Yes, Turn Off'}
            </Button>
          </div>
        }
      >
        <div className="p-4 sm:p-5">
          {pendingTarget ? (
            <div className="space-y-2 rounded-2xl border border-amber-300/70 bg-amber-50/70 p-3.5 text-xs leading-relaxed text-ink-secondary dark:border-amber-500/30 dark:bg-amber-500/10">
              <p className="font-bold text-ink">
                If a client ignores the 15-min WhatsApp check for 10 mins:
              </p>
              <ul className="list-disc space-y-1 pl-4">
                <li>
                  Their booking will be <strong>cancelled automatically</strong>{' '}
                  and <strong>1 strike</strong> will be added.
                </li>
                <li>
                  Applies only to upcoming reminders — ongoing visits won&apos;t
                  cancel unexpectedly.
                </li>
              </ul>
            </div>
          ) : (
            <div className="space-y-2 rounded-2xl border border-emerald-300/70 bg-emerald-50/70 p-3.5 text-xs leading-relaxed text-ink-secondary dark:border-emerald-500/30 dark:bg-emerald-500/10">
              <p className="font-bold text-ink">
                Clients still get the 15-min WhatsApp reminder, and:
              </p>
              <ul className="list-disc space-y-1 pl-4">
                <li>
                  If they don&apos;t reply in time, their booking{' '}
                  <strong>stays Confirmed</strong> with no strike.
                </li>
                <li>
                  Any booking currently waiting on a 10-min reply countdown
                  stays confirmed right away.
                </li>
              </ul>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
