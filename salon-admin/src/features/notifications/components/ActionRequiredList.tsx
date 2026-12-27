import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Clock,
  MessageSquareWarning,
  Phone,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { useDeskMutations } from '@/features/desk/hooks/useDeskMutations';
import type { DeskNextStatus } from '@/features/desk/utils/appointment-actions';
import type { ActionRequiredItem } from '@/features/notifications/types';
import { Button } from '@/components/ui/Button';

interface ActionRequiredListProps {
  items: ActionRequiredItem[];
  salonSlug: string;
  onDismissFailedLog?: (logIds: string | string[]) => void;
  onNavigate?: () => void;
  compact?: boolean;
}

export function ActionRequiredList({
  items,
  salonSlug,
  onDismissFailedLog,
  onNavigate,
  compact = false,
}: ActionRequiredListProps) {
  const navigate = useNavigate();
  const mutations = useDeskMutations();
  const [busyId, setBusyId] = useState<string | null>(null);

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-hairline bg-canvas px-4 py-8 text-center">
        <Sparkles size={20} className="mx-auto text-emerald-500" />
        <p className="mt-2 text-xs font-extrabold text-ink">
          Zero Pending Urgent Actions
        </p>
        <p className="mt-0.5 text-[11px] text-ink-muted">
          Quick requests, cutoff warnings, client delays, and failed WhatsApp alerts will appear here.
        </p>
      </div>
    );
  }

  const handleAcceptQuick = async (item: ActionRequiredItem) => {
    if (!item.appointmentId) return;
    setBusyId(item.id);
    try {
      await mutations.acceptQuickMutation.mutateAsync(item.appointmentId);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeclineQuick = async (item: ActionRequiredItem) => {
    if (!item.appointmentId) return;
    setBusyId(item.id);
    try {
      await mutations.declineQuickMutation.mutateAsync({
        id: item.appointmentId,
        reason: 'Slot unavailable right now',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleBypassCutoff = async (item: ActionRequiredItem) => {
    if (!item.appointmentId || !item.nextBypassStatus) return;
    setBusyId(item.id);
    try {
      await mutations.statusMutation.mutateAsync({
        id: item.appointmentId,
        nextStatus: item.nextBypassStatus as DeskNextStatus,
        reason: item.nextBypassReason,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-2.5">
      {items.map((item) => {
        const isBusy = busyId === item.id;
        const leftAccent =
          item.tone === 'rose'
            ? 'border-hairline border-l-4 border-l-rose-500 bg-surface'
            : item.tone === 'amber'
              ? 'border-hairline border-l-4 border-l-amber-500 bg-surface'
              : 'border-hairline border-l-4 border-l-sky-500 bg-surface';

        const iconColor =
          item.tone === 'rose'
            ? 'bg-rose-500/12 text-rose-600 dark:text-rose-300'
            : item.tone === 'amber'
              ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
              : 'bg-sky-500/12 text-sky-600 dark:text-sky-300';

        const badgeColor =
          item.tone === 'rose'
            ? 'bg-rose-500/12 text-rose-700 dark:text-rose-200'
            : item.tone === 'amber'
              ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
              : 'bg-sky-500/12 text-sky-700 dark:text-sky-200';

        const Icon =
          item.kind === 'WHATSAPP_FAILED'
            ? MessageSquareWarning
            : item.kind === 'CUTOFF_IMMINENT'
              ? ShieldAlert
              : item.kind === 'QUICK_REQUEST'
                ? Clock
                : AlertTriangle;

        return (
          <div
            key={item.id}
            className={`rounded-2xl border p-3 shadow-2xs transition ${leftAccent}`}
          >
            <div className="flex items-start gap-2.5">
              <span
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${iconColor}`}
              >
                <Icon size={15} />
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="truncate text-xs font-extrabold text-ink sm:text-[13px]">
                    {item.title}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeColor}`}
                  >
                    {item.badgeLabel}
                  </span>
                </div>

                <p className="mt-0.5 text-[11px] font-medium text-ink-secondary">
                  {item.subtitle}
                </p>

                {item.errorDetails ? (
                  <p
                    className={`mt-1 rounded-lg bg-canvas px-2 py-1 text-[10.5px] font-semibold text-ink-secondary ${
                      compact ? 'truncate' : ''
                    }`}
                  >
                    {item.errorDetails}
                  </p>
                ) : null}

                {/* 1-Tap Resolution Controls */}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {item.kind === 'QUICK_REQUEST' ? (
                    <>
                      <Button
                        size="sm"
                        loading={isBusy}
                        onClick={() => void handleAcceptQuick(item)}
                        className="h-7 px-2.5 text-[11px]"
                      >
                        <Check size={12} /> Accept
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={isBusy}
                        onClick={() => void handleDeclineQuick(item)}
                        className="h-7 px-2.5 text-[11px]"
                      >
                        <X size={12} /> Decline
                      </Button>
                    </>
                  ) : null}

                  {item.kind === 'CUTOFF_IMMINENT' && item.nextBypassLabel ? (
                    <Button
                      size="sm"
                      loading={isBusy}
                      onClick={() => void handleBypassCutoff(item)}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      <Check size={12} /> {item.nextBypassLabel}
                    </Button>
                  ) : null}

                  {item.customerPhone ? (
                    <a
                      href={`tel:${item.customerPhone}`}
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-hairline bg-canvas px-2.5 text-[11px] font-bold text-ink transition hover:border-mintborder"
                    >
                      <Phone size={11} /> Call
                    </a>
                  ) : null}

                  {item.appointmentId ? (
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate?.();
                        navigate(
                          `/admin/${salonSlug}/bookings/${item.appointmentId}`,
                        );
                      }}
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-hairline bg-canvas px-2.5 text-[11px] font-bold text-ink-secondary transition hover:border-mintborder hover:text-ink"
                    >
                      Details <ArrowUpRight size={11} />
                    </button>
                  ) : null}

                  {item.kind === 'WHATSAPP_FAILED' ? (
                    <>
                      {item.isAccountIssue ? (
                        <button
                          type="button"
                          onClick={() => {
                            onNavigate?.();
                            navigate(`/admin/${salonSlug}/settings`);
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-hairline bg-canvas px-2.5 text-[11px] font-bold text-ink transition hover:border-mintborder"
                        >
                          WhatsApp Setup <ArrowUpRight size={11} />
                        </button>
                      ) : !item.appointmentId ? (
                        <button
                          type="button"
                          onClick={() => {
                            onNavigate?.();
                            navigate(`/admin/${salonSlug}/bookings`);
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-hairline bg-canvas px-2.5 text-[11px] font-bold text-ink transition hover:border-mintborder"
                        >
                          Open Bookings <ArrowUpRight size={11} />
                        </button>
                      ) : null}
                      {onDismissFailedLog ? (
                        <button
                          type="button"
                          onClick={() =>
                            onDismissFailedLog(
                              item.failedLogIds?.length
                                ? item.failedLogIds
                                : item.id.replace(/^wa-fail-/, ''),
                            )
                          }
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-hairline bg-canvas px-2.5 text-[11px] font-bold text-ink-muted hover:text-ink"
                        >
                          Dismiss
                        </button>
                      ) : null}
                    </>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
