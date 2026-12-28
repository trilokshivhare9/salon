import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  hideSubtitleOnMobile?: boolean;
  maxWidthClass?: string;
  panelClassName?: string;
}

function findScrollableWithin(
  target: EventTarget | null,
  boundary: HTMLElement | null,
): HTMLElement | null {
  let node = target instanceof HTMLElement ? target : null;
  while (node && node !== boundary) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      node.scrollHeight > node.clientHeight + 1
    ) {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
  hideSubtitleOnMobile = false,
  maxWidthClass = 'max-w-lg',
  panelClassName = '',
}: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);

    const dialogEl = dialogRef.current;
    const onTouchMove = (e: TouchEvent) => {
      if (!dialogEl) return;
      const scrollable = findScrollableWithin(e.target, dialogEl);
      if (!scrollable && e.cancelable) {
        e.preventDefault();
      }
    };
    dialogEl?.addEventListener('touchmove', onTouchMove, { passive: false });

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.removeEventListener('keydown', onKeyDown);
      dialogEl?.removeEventListener('touchmove', onTouchMove);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-hairline bg-surface shadow-2xl sm:max-h-[90dvh] sm:rounded-3xl ${maxWidthClass} ${panelClassName}`}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-hairline px-4 py-3 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-extrabold text-ink sm:text-lg">
              {title}
            </h2>
            {subtitle ? (
              <p
                className={`mt-0.5 text-xs text-ink-muted ${
                  hideSubtitleOnMobile ? 'hidden sm:block' : ''
                }`}
              >
                {subtitle}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-hairline bg-canvas text-ink-muted transition hover:text-ink"
          >
            <X size={16} />
          </button>
        </div>

        <div className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-4 py-3.5 sm:px-5 sm:py-4">
          {children}
        </div>

        {footer ? (
          <div className="shrink-0 border-t border-hairline bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-3.5">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
