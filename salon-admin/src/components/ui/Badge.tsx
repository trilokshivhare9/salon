import type { ReactNode } from 'react';

type BadgeTone = 'brand' | 'neutral' | 'warning' | 'danger';

interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}

const TONE_MAP: Record<BadgeTone, string> = {
  brand: 'border-mintborder bg-tint text-brand-text',
  neutral: 'border-hairline bg-canvas text-ink-secondary',
  warning: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  danger: 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400',
};

export function Badge({ tone = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${TONE_MAP[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
