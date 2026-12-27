import { useState } from 'react';
import { Check, Loader2, X, Zap } from 'lucide-react';
import type { QueueItem } from '@/features/desk/types';
import { formatTime12h } from '@/lib/utils/date-time';
import { Modal } from '@/components/ui/Modal';

interface QuickRequestsPanelProps {
  requests: QueueItem[];
  onAccept: (id: string) => Promise<unknown>;
  onDecline: (id: string, reason?: string) => Promise<unknown>;
  drawerOpen: boolean;
  onDrawerChange: (open: boolean) => void;
  hideInlineBanner?: boolean;
}

export function QuickRequestsPanel({
  requests,
  onAccept,
  onDecline,
  drawerOpen,
  onDrawerChange,
  hideInlineBanner = false,
}: QuickRequestsPanelProps) {
  const [busyId, setBusyId] = useState<string | null>(null);

  if (hideInlineBanner && !drawerOpen) return null;
  if (requests.length === 0 && !drawerOpen) return null;

  const runAction = async (id: string, fn: () => Promise<unknown>) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  const renderRow = (req: QueueItem) => {
    const servicesText =
      req.services.map((s) => s.name).join(' + ') || 'Salon Service';
    const isBusy = busyId === req.id;

    return (
      <div
        key={req.id}
        className="flex items-center justify-between gap-3 rounded-xl border border-hairline bg-surface p-3"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-bold text-ink">
              {req.customer?.name || 'WhatsApp Client'}
            </span>
            <span className="shrink-0 rounded-md bg-canvas px-1.5 py-0.5 text-[11px] font-bold text-brand">
              {formatTime12h(req.startAt)}
            </span>
          </div>
          <div className="mt-0.5 truncate text-xs text-ink-secondary">
            {servicesText} • {req.stylist?.name || 'Any Stylist'} • ₹
            {Number(req.totalPrice || 0)}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => runAction(req.id, () => onDecline(req.id, 'Salon chair busy'))}
            aria-label="Decline request"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-red-500/35 bg-red-500/10 text-red-600 transition hover:bg-red-600 hover:text-white disabled:opacity-50 dark:text-red-400"
          >
            <X size={16} />
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => runAction(req.id, () => onAccept(req.id))}
            aria-label="Accept request"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand px-3.5 text-xs font-bold text-white transition hover:bg-brand-hover disabled:opacity-50"
          >
            {isBusy ? <Loader2 size={14} className="animate-spin" /> : <Check size={15} />}
            Accept
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      {!hideInlineBanner && requests.length > 0 ? (
        <section className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Zap size={16} className="text-amber-500" />
              <h2 className="text-sm font-extrabold text-ink">
                Urgent Quick Requests ({requests.length})
              </h2>
            </div>
            {requests.length > 2 ? (
              <button
                type="button"
                onClick={() => onDrawerChange(true)}
                className="text-xs font-bold text-brand hover:underline"
              >
                View all ({requests.length}) →
              </button>
            ) : null}
          </div>

          <div className="space-y-2">{requests.slice(0, 2).map(renderRow)}</div>
        </section>
      ) : null}

      <Modal
        open={drawerOpen}
        onClose={() => onDrawerChange(false)}
        title={`Pending Quick Requests (${requests.length})`}
        subtitle="15-minute urgent WhatsApp booking requests waiting for salon approval"
      >
        {requests.length === 0 ? (
          <p className="py-6 text-center text-sm text-ink-muted">
            All pending quick booking requests have been handled.
          </p>
        ) : (
          <div className="space-y-2.5">{requests.map(renderRow)}</div>
        )}
      </Modal>
    </>
  );
}
