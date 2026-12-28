import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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
  className?: string;
}

function formatReadableTime(label: string): string {
  return label.replace(/^0(?=\d:)/, '');
}

/**
 * Compact custom 15-minute slot picker replacing oversized native OS select menus.
 */
export function TimeSlotSelect({
  label,
  value,
  options,
  onChange,
  disabled = false,
  className = '',
}: TimeSlotSelectProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const activeOptionRef = useRef<HTMLButtonElement>(null);
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
  }>({ left: 0, width: 200 });

  const selectedOption = options.find((o) => o.value === value);
  const displayLabel = formatReadableTime(selectedOption?.label || value);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const width = Math.max(rect.width, 196);
    const left = Math.min(
      Math.max(8, rect.left),
      Math.max(8, window.innerWidth - width - 8),
    );

    if (spaceBelow < 240 && spaceAbove > spaceBelow) {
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
  }, [open]);

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label || 'Select time'}
        onClick={() => setOpen((v) => !v)}
        className={`flex h-9 w-full items-center justify-between gap-1.5 rounded-xl border bg-surface px-2.5 text-xs font-extrabold tabular-nums text-ink transition focus:outline-none ${
          open
            ? 'border-brand ring-2 ring-brand/15'
            : 'border-hairline hover:border-mintborder'
        } disabled:opacity-55`}
      >
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <Clock
            size={12}
            className={open ? 'shrink-0 text-brand' : 'shrink-0 text-ink-muted'}
          />
          <span className="truncate">{displayLabel}</span>
        </span>
        <ChevronDown
          size={14}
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
              className="z-[140] max-h-56 touch-pan-y overflow-y-auto overscroll-contain rounded-2xl border border-hairline bg-surface p-1.5 shadow-2xl"
            >
              <div className="grid grid-cols-2 gap-1">
                {options.map((opt) => {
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
                      className={`flex items-center justify-between gap-1 rounded-xl px-2 py-1.5 text-[11px] font-bold tabular-nums transition ${
                        active
                          ? 'bg-brand text-white shadow-2xs'
                          : 'bg-canvas/70 text-ink hover:bg-tint hover:text-brand-text'
                      }`}
                    >
                      <span className="truncate">
                        {formatReadableTime(opt.label)}
                      </span>
                      {active ? (
                        <Check size={11} strokeWidth={3} className="shrink-0" />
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
