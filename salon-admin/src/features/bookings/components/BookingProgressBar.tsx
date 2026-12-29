import { AlertCircle, Clock, XCircle } from 'lucide-react';
import {
  AppointmentStatus,
  HAPPY_FLOW_STEPS,
  getStatusMeta,
  normalizeAppointmentStatus,
} from '@/config/booking-enums';

interface BookingProgressBarProps {
  status: string;
  size?: 'compact' | 'md';
}

export function BookingProgressBar({
  status: rawStatus,
  size = 'compact',
}: BookingProgressBarProps) {
  const status = normalizeAppointmentStatus(rawStatus);
  const meta = getStatusMeta(status);
  const stepIndex = meta.happyStepIndex;
  const isMd = size === 'md';

  if (stepIndex < 0) {
    const isDanger =
      status === AppointmentStatus.CANCELLED ||
      status === AppointmentStatus.REJECTED;

    return (
      <div
        className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 ${
          isDanger
            ? 'border-red-500/30 bg-red-500/8 text-red-700 dark:text-red-300'
            : 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300'
        } ${isMd ? 'text-xs' : 'text-[11px]'}`}
      >
        {isDanger ? (
          <XCircle size={isMd ? 15 : 13} className="shrink-0" />
        ) : status === AppointmentStatus.PENDING_RESCHEDULE ? (
          <Clock size={isMd ? 15 : 13} className="shrink-0" />
        ) : (
          <AlertCircle size={isMd ? 15 : 13} className="shrink-0" />
        )}
        <span className="min-w-0 truncate font-bold">{meta.conditionSummary}</span>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {/* Always 1 single horizontal row across all 6 stages */}
      <div className={`grid grid-cols-6 ${isMd ? 'gap-1.5 sm:gap-2' : 'gap-1'}`}>
        {HAPPY_FLOW_STEPS.map((step, idx) => {
          const isCurrent = idx === stepIndex && stepIndex < 5;
          const isDoneFinal = stepIndex === 5 && idx === 5;
          const isReached = idx <= stepIndex;

          return (
            <div key={step.status} className="min-w-0 space-y-1">
              <div
                className={`rounded-full transition-all ${
                  isMd ? 'h-1.5 sm:h-2' : 'h-1.5'
                } ${isReached ? step.barClass : 'bg-hairline/90'}`}
              />
              <div
                className={`flex items-center justify-center gap-0.5 truncate text-center font-bold leading-none tracking-tight ${
                  isMd ? 'text-[9px] sm:text-[11px]' : 'text-[8.5px] sm:text-[10px]'
                } ${
                  isCurrent || isDoneFinal
                    ? step.textClass
                    : isReached
                      ? 'text-ink-secondary'
                      : 'text-ink-muted'
                }`}
              >
                {isCurrent ? (
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${step.dotClass}`}
                  />
                ) : null}
                {isMd ? (
                  <>
                    <span className="truncate sm:hidden">{step.shortLabel}</span>
                    <span className="hidden truncate sm:inline">{step.label}</span>
                  </>
                ) : (
                  <span className="truncate">{step.shortLabel}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {isMd ? (
        <div className="text-[11px] font-semibold text-ink-secondary">
          Condition: <span className="text-ink">{meta.conditionSummary}</span>
        </div>
      ) : null}
    </div>
  );
}
