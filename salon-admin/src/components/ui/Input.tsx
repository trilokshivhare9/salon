import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { CheckCircle2 } from 'lucide-react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  validBadge?: boolean;
  rightSlot?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, hint, validBadge, rightSlot, className = '', id, ...rest },
  ref,
) {
  return (
    <div className="w-full">
      {label ? (
        <label
          htmlFor={id}
          className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-ink-secondary"
        >
          <span>{label}</span>
          {validBadge && !error ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-text">
              <CheckCircle2 size={12} /> Valid
            </span>
          ) : null}
        </label>
      ) : null}

      <div
        className={`flex h-11 w-full items-center gap-2 rounded-xl border bg-canvas px-3.5 transition focus-within:bg-surface ${
          error
            ? 'border-red-500/75 focus-within:border-red-500'
            : 'border-hairline focus-within:border-brand'
        }`}
      >
        <input
          ref={ref}
          id={id}
          className={`min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-ink-muted outline-none ${className}`}
          {...rest}
        />
        {rightSlot ? <div className="shrink-0">{rightSlot}</div> : null}
      </div>

      {error ? (
        <p role="alert" className="mt-1 text-[11.5px] font-medium text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-[11px] text-ink-muted">{hint}</p>
      ) : null}
    </div>
  );
});
