import type { ReactNode } from 'react';

interface CardProps {
  children: ReactNode;
  className?: string;
}

export function Card({ children, className = '' }: CardProps) {
  return (
    <div
      className={`min-w-0 rounded-2xl border border-hairline bg-surface p-5 shadow-sm sm:p-6 ${className}`}
    >
      {children}
    </div>
  );
}
