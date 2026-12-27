import { Loader2 } from 'lucide-react';

interface SpinnerProps {
  label?: string;
}

export function FullScreenLoader({ label = 'Loading Salon Command...' }: SpinnerProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-canvas px-4 text-center">
      <Loader2 size={28} className="animate-spin text-brand" />
      <p className="text-sm font-semibold text-ink-secondary">{label}</p>
    </div>
  );
}
