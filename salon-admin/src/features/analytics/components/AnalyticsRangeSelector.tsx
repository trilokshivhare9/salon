import type { AnalyticsRange } from '@/features/analytics/types';

const RANGE_OPTIONS: Array<{ value: AnalyticsRange; label: string }> = [
  { value: '7d', label: '7 Days' },
  { value: '30d', label: '30 Days' },
  { value: '6m', label: '6 Months' },
  { value: '12m', label: '12 Months' },
  { value: 'all', label: 'All Time' },
];

interface AnalyticsRangeSelectorProps {
  value: AnalyticsRange;
  onChange: (next: AnalyticsRange) => void;
}

export function AnalyticsRangeSelector({
  value,
  onChange,
}: AnalyticsRangeSelectorProps) {
  return (
    <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
      {RANGE_OPTIONS.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-[11.5px] font-bold transition sm:rounded-xl sm:px-3.5 sm:py-2 sm:text-xs ${
              active
                ? 'border-brand bg-brand text-white shadow-sm'
                : 'border-hairline bg-surface text-ink-secondary hover:border-brand/50 hover:text-ink'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
