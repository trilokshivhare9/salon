import { Loader2 } from 'lucide-react';

interface StatusToggleSwitchProps {
  active: boolean;
  onToggle: () => void;
  disabled?: boolean;
  loading?: boolean;
  size?: 'sm' | 'md';
  ariaLabel?: string;
  title?: string;
  className?: string;
}

/**
 * Reusable Active / Inactive On-Off switch for salon services and stylists.
 */
export function StatusToggleSwitch({
  active,
  onToggle,
  disabled = false,
  loading = false,
  size = 'sm',
  ariaLabel,
  title,
  className = '',
}: StatusToggleSwitchProps) {
  const isMd = size === 'md';
  const isDisabled = disabled || loading;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={active}
      aria-label={ariaLabel ?? (active ? 'Active — switch to Inactive' : 'Inactive — switch to Active')}
      title={title ?? (active ? 'Active — click to set Inactive' : 'Inactive — click to set Active')}
      disabled={isDisabled}
      onClick={onToggle}
      className={`inline-flex shrink-0 items-center transition disabled:cursor-not-allowed disabled:opacity-60 ${
        isMd
          ? 'h-8 gap-2 rounded-xl border pl-2 pr-2.5 text-xs font-extrabold sm:h-9 sm:px-3'
          : 'h-7 gap-1.5 rounded-full border pl-1.5 pr-2.5 text-[11px] font-bold'
      } ${
        active
          ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-200'
          : 'border-hairline bg-canvas text-ink-muted hover:border-slate-400/50 hover:text-ink'
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`relative inline-flex shrink-0 items-center rounded-full p-0.5 transition-colors ${
          isMd ? 'h-[18px] w-8' : 'h-4 w-7'
        } ${
          active
            ? 'bg-emerald-600'
            : 'bg-slate-400/75 dark:bg-slate-600'
        }`}
      >
        <span
          className={`inline-flex items-center justify-center rounded-full bg-white shadow-xs transition-transform ${
            isMd
              ? `h-3.5 w-3.5 ${active ? 'translate-x-3.5' : 'translate-x-0'}`
              : `h-3 w-3 ${active ? 'translate-x-3' : 'translate-x-0'}`
          }`}
        >
          {loading ? (
            <Loader2
              size={isMd ? 9 : 8}
              className="animate-spin text-emerald-700"
            />
          ) : null}
        </span>
      </span>

      <span className="leading-none">
        {active ? 'Active' : 'Inactive'}
      </span>
    </button>
  );
}
