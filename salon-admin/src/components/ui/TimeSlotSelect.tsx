import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Clock } from 'lucide-react';

export interface TimeSlotSelectOption {
  value: string;
  label: string;
}

interface TimeSlotSelectProps {
  label?: string;
  value: string;
  options: TimeSlotSelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
  buttonClassName?: string;
}

function formatReadableTime(label: string): string {
  return label.replace(/^0(?=\d:)/, '');
}

function isPmOption(value: string): boolean {
  const hour = parseInt(value.split(':')[0] || '0', 10);
  return hour >= 12;
}

/**
 * Compact custom 15-minute slot picker with AM/PM quick switcher and smart edge alignment.
 */
export function TimeSlotSelect({
  label,
  value,
  options,
  onChange,
  disabled = false,
  compact = false,
  className = '',
  buttonClassName = '',
}: TimeSlotSelectProps) {
  const [open, setOpen] = useState(false);
  const [period, setPeriod] = useState<'AM' | 'PM'>(() =>
    isPmOption(value) ? 'PM' : 'AM',
  );
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const activeOptionRef = useRef<HTMLButtonElement>(null);
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
  }>({ left: 0, width: 176 });

  const selectedOption = options.find((o) => o.value === value);
  const displayLabel = formatReadableTime(selectedOption?.label || value);

  const { amOptions, pmOptions } = useMemo(() => {
    const am: TimeSlotSelectOption[] = [];
    const pm: TimeSlotSelectOption[] = [];
    for (const opt of options) {
      if (isPmOption(opt.value)) {
        pm.push(opt);
      } else {
        am.push(opt);
      }
    }
    return { amOptions: am, pmOptions: pm };
  }, [options]);

  const showPeriodTabs = amOptions.length > 0 && pmOptions.length > 0;
  const visibleOptions = useMemo(() => {
    if (!showPeriodTabs) return options;
    return period === 'PM' ? pmOptions : amOptions;
  }, [showPeriodTabs, period, options, pmOptions, amOptions]);

  useEffect(() => {
    if (open) {
      setPeriod(isPmOption(value) ? 'PM' : 'AM');
    }
  }, [open, value]);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const width = Math.max(rect.width, 120);

    // Align flush-left with trigger unless near right edge of viewport
    const rawLeft =
      rect.left + width > window.innerWidth - 12
        ? rect.right - width
        : rect.left;
    const left = Math.min(
      Math.max(8, rawLeft),
      Math.max(8, window.innerWidth - width - 8),
    );

    if (spaceBelow < 248 && spaceAbove > spaceBelow) {
      setCoords({
        bottom: window.innerHeight - rect.top + 6,
        left,
        width,
      });
    } else {
      setCoords({
        top: rect.bottom + 6,
        left,
        width,
      });
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      activeOptionRef.current?.scrollIntoView({
        block: 'center',
        behavior: 'instant' as ScrollBehavior,
      });
    });

    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey, true);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open, period]);

  return (
    <div className={`relative min-w-0 ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label || 'Select time'}
        onClick={() => setOpen((v) => !v)}
        className={`flex w-full items-center justify-between gap-1 rounded-xl border text-xs font-extrabold tabular-nums text-ink transition focus:outline-none ${
          compact ? 'h-8 px-2 text-[11px] sm:px-2.5 sm:text-xs' : 'h-9 px-2.5'
        } ${
          open
            ? 'border-brand ring-2 ring-brand/15'
            : 'border-hairline hover:border-mintborder'
        } disabled:opacity-55 ${buttonClassName || 'bg-surface'}`}
      >
        <span className="inline-flex min-w-0 items-center gap-1.5">
          {!compact ? (
            <Clock
              size={12}
              className={open ? 'shrink-0 text-brand' : 'shrink-0 text-ink-muted'}
            />
          ) : null}
          <span className="truncate">{displayLabel}</span>
        </span>
        <ChevronDown
          size={compact ? 13 : 14}
          className={`shrink-0 text-ink-muted transition-transform ${
            open ? 'rotate-180 text-brand' : ''
          }`}
        />
      </button>

      {open && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={menuRef}
              role="listbox"
              aria-label={label || 'Time options'}
              style={{
                position: 'fixed',
                top: coords.top,
                bottom: coords.bottom,
                left: coords.left,
                width: coords.width,
              }}
              className="z-[140] overflow-hidden rounded-xl border border-hairline bg-surface shadow-[0_12px_28px_-6px_rgba(15,23,42,0.16)] ring-1 ring-slate-900/5"
            >
              {showPeriodTabs ? (
                <div className="border-b border-hairline bg-canvas/70 p-1">
                  <div className="grid grid-cols-2 gap-0.5 rounded-lg bg-surface p-0.5 ring-1 ring-hairline">
                    <button
                      type="button"
                      onClick={() => setPeriod('AM')}
                      className={`rounded-md py-1 text-[11px] font-extrabold tracking-wide transition ${
                        period === 'AM'
                          ? 'bg-brand text-white shadow-2xs'
                          : 'text-ink-secondary hover:text-ink'
                      }`}
                    >
                      AM
                    </button>
                    <button
                      type="button"
                      onClick={() => setPeriod('PM')}
                      className={`rounded-md py-1 text-[11px] font-extrabold tracking-wide transition ${
                        period === 'PM'
                          ? 'bg-brand text-white shadow-2xs'
                          : 'text-ink-secondary hover:text-ink'
                      }`}
                    >
                      PM
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="max-h-52 touch-pan-y space-y-0.5 overflow-y-auto overscroll-contain p-1">
                {visibleOptions.map((opt) => {
                  const active = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      ref={active ? activeOptionRef : undefined}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-1.5 rounded-lg px-2 py-1.5 text-left text-xs tabular-nums transition ${
                        active
                          ? 'bg-tint font-extrabold text-brand-text'
                          : 'font-semibold text-ink hover:bg-canvas'
                      }`}
                    >
                      <span>{formatReadableTime(opt.label)}</span>
                      {active ? (
                        <Check size={12} strokeWidth={2.75} className="shrink-0 text-brand" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
