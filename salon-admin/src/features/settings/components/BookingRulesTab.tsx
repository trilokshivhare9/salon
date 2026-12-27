import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  CalendarX2,
  Clock,
  Save,
} from 'lucide-react';
import type { PersonalProfileSalon } from '@/features/settings/types';
import { validateBookingPolicyInput } from '@/features/settings/utils/settings-helpers';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';

interface BookingRulesTabProps {
  salon: PersonalProfileSalon;
  isSaving: boolean;
  onSave: (payload: {
    maxAdvanceDays: number;
    cancelWindowHours: number;
    allowSpecificStylist: boolean;
  }) => Promise<unknown>;
}

const ADVANCE_DAY_PRESETS = [
  { label: '3d', value: 3 },
  { label: '7d', value: 7 },
  { label: '14d', value: 14 },
  { label: '30d', value: 30 },
];

const CANCEL_HOUR_PRESETS = [
  { label: 'Anytime', value: 0 },
  { label: '1h', value: 1 },
  { label: '2h', value: 2 },
  { label: '4h', value: 4 },
];

export function BookingRulesTab({
  salon,
  isSaving,
  onSave,
}: BookingRulesTabProps) {
  const { salonSlug } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [maxAdvanceDays, setMaxAdvanceDays] = useState<number>(
    salon.maxAdvanceDays ?? 3,
  );
  const [cancelWindowHours, setCancelWindowHours] = useState<number>(
    salon.cancelWindowHours ?? 2,
  );
  const [allowSpecificStylist, setAllowSpecificStylist] = useState<boolean>(
    salon.allowSpecificStylist ?? true,
  );

  useEffect(() => {
    setMaxAdvanceDays(salon.maxAdvanceDays ?? 3);
    setCancelWindowHours(salon.cancelWindowHours ?? 2);
    setAllowSpecificStylist(salon.allowSpecificStylist ?? true);
  }, [salon.maxAdvanceDays, salon.cancelWindowHours, salon.allowSpecificStylist]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const check = validateBookingPolicyInput({
      maxAdvanceDays,
      cancelWindowHours,
    });
    if (!check.valid) {
      showToast(check.message || 'Check booking rule values.', 'error');
      return;
    }

    try {
      await onSave({
        maxAdvanceDays,
        cancelWindowHours,
        allowSpecificStylist,
      });
      showToast('Booking rules updated!', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to save booking rules.',
        'error',
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Clean List-Row Settings Card (Linear / Apple style) */}
      <Card className="divide-y divide-hairline overflow-hidden p-0">
        <form onSubmit={handleSubmit}>
          {/* Row 1: Advance Booking Window */}
          <div className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
            <div>
              <h2 className="text-sm font-extrabold text-ink">
                Advance Booking Window
              </h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Clients can book up to <strong>{maxAdvanceDays} days</strong> in advance on WhatsApp.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {ADVANCE_DAY_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => setMaxAdvanceDays(preset.value)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                    maxAdvanceDays === preset.value
                      ? 'border-brand bg-brand text-white'
                      : 'border-hairline bg-canvas text-ink-secondary hover:border-brand'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
              <input
                aria-label="Custom advance days"
                type="number"
                min={1}
                max={90}
                value={maxAdvanceDays}
                onChange={(e) =>
                  setMaxAdvanceDays(
                    Math.max(1, Math.min(90, Number(e.target.value) || 1)),
                  )
                }
                className="h-8 w-14 rounded-lg border border-hairline bg-canvas px-2 text-center text-xs font-bold text-ink outline-none focus:border-brand"
              />
            </div>
          </div>

          {/* Row 2: Cancellation Notice Window */}
          <div className="flex flex-col justify-between gap-4 border-t border-hairline p-5 sm:flex-row sm:items-center sm:p-6">
            <div>
              <h2 className="text-sm font-extrabold text-ink">
                Free Cancellation Notice
              </h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {cancelWindowHours === 0
                  ? 'Clients can cancel anytime without a late warning.'
                  : `Cancelling within ${cancelWindowHours}h of the slot counts as late.`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {CANCEL_HOUR_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => setCancelWindowHours(preset.value)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                    cancelWindowHours === preset.value
                      ? 'border-amber-600 bg-amber-600 text-white'
                      : 'border-hairline bg-canvas text-ink-secondary hover:border-amber-500'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
              <input
                aria-label="Custom cancellation hours"
                type="number"
                min={0}
                max={72}
                value={cancelWindowHours}
                onChange={(e) =>
                  setCancelWindowHours(
                    Math.max(0, Math.min(72, Number(e.target.value) || 0)),
                  )
                }
                className="h-8 w-14 rounded-lg border border-hairline bg-canvas px-2 text-center text-xs font-bold text-ink outline-none focus:border-brand"
              />
            </div>
          </div>

          {/* Row 3: Choose Specific Stylist */}
          <div className="flex items-center justify-between gap-4 border-t border-hairline p-5 sm:p-6">
            <div>
              <h2 className="text-sm font-extrabold text-ink">
                Let Clients Pick a Stylist
              </h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {allowSpecificStylist
                  ? 'Clients can choose a specialist or pick Any Available.'
                  : 'StyleSlot automatically picks the best open chair.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={allowSpecificStylist}
              onClick={() => setAllowSpecificStylist((v) => !v)}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition ${
                allowSpecificStylist ? 'bg-brand' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${
                  allowSpecificStylist ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex justify-end border-t border-hairline bg-canvas/50 px-5 py-3.5 sm:px-6">
            <Button type="submit" disabled={isSaving} className="w-full sm:w-auto">
              <Save size={15} />
              {isSaving ? 'Saving...' : 'Save Booking Rules'}
            </Button>
          </div>
        </form>
      </Card>

      {/* Compact 3-Column Quick Shortcuts */}
      <div className="grid gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => navigate(`/admin/${salonSlug}/salon-hours`)}
          className="flex items-center justify-between rounded-2xl border border-hairline bg-surface px-4 py-3.5 text-left transition hover:border-mintborder"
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
          className="flex items-center justify-between rounded-2xl border border-hairline bg-surface px-4 py-3.5 text-left transition hover:border-mintborder"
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
          className="flex items-center justify-between rounded-2xl border border-hairline bg-surface px-4 py-3.5 text-left transition hover:border-mintborder"
        >
          <span className="flex items-center gap-2.5 text-xs font-extrabold text-ink">
            <Bell size={16} className="text-amber-500" />
            Alerts &amp; Sound
          </span>
          <ArrowRight size={14} className="text-ink-muted" />
        </button>
      </div>
    </div>
  );
}
