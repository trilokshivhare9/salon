import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Phone,
  X,
  Zap,
} from 'lucide-react';
import {
  AppointmentStatus,
  normalizeAppointmentStatus,
} from '@/config/booking-enums';
import type { QueueItem } from '@/features/desk/types';
import {
  getCutoffBypassAction,
  type DeskNextStatus,
} from '@/features/desk/utils/appointment-actions';
import { selectUrgentAttentionBookings } from '@/features/bookings/utils/booking-filters';
import { formatTime12h } from '@/lib/utils/date-time';

interface UrgentAttentionPanelProps<T extends QueueItem> {
  items: T[];
  salonSlug: string;
  busyId?: string | null;
  onAcceptQuick?: (id: string) => Promise<unknown> | void;
  onDeclineQuick?: (id: string, reason?: string) => Promise<unknown> | void;
  onAdvanceStatus?: (
    id: string,
    nextStatus: DeskNextStatus,
    reason?: string,
  ) => Promise<unknown> | void;
  onOpenDetail?: (item: T) => void;
  className?: string;
}

export function UrgentAttentionPanel<T extends QueueItem>({
  items,
  salonSlug,
  busyId = null,
  onAcceptQuick,
  onDeclineQuick,
  onAdvanceStatus,
  onOpenDetail,
  className = '',
}: UrgentAttentionPanelProps<T>) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [expanded, setExpanded] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [localBusyId, setLocalBusyId] = useState<string | null>(null);

  const urgentEntries = useMemo(
    () => selectUrgentAttentionBookings(items, nowMs),
    [items, nowMs],
  );

  useEffect(() => {
    if (urgentEntries.length === 0) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [urgentEntries.length]);

  if (urgentEntries.length === 0) return null;

  const hasCriticalRed = urgentEntries.some((entry) => entry.clock.urgent);
  const topEntry = urgentEntries[0];
  const visibleEntries = mobileOpen
    ? urgentEntries
    : expanded
      ? urgentEntries
      : urgentEntries.slice(0, 2);
  const hiddenCount = urgentEntries.length - visibleEntries.length;

  const runAction = async (id: string, fn: () => Promise<unknown> | void) => {
    if (localBusyId || busyId === id) return;
    setLocalBusyId(id);
    try {
      await fn();
    } finally {
      setLocalBusyId(null);
    }
  };

  return (
    <section
      aria-label="Urgent bookings requiring attention"
      className={`min-w-0 overflow-hidden rounded-2xl border p-2.5 shadow-sm sm:p-3.5 ${
        hasCriticalRed
          ? 'border-red-500/45 bg-gradient-to-br from-red-500/10 via-red-500/[0.03] to-surface ring-1 ring-red-500/15'
          : 'border-amber-500/45 bg-gradient-to-br from-amber-500/10 via-amber-500/[0.03] to-surface'
      } ${className}`}
    >
      {/* Mobile Compact Header Trigger */}
      <button
        type="button"
        onClick={() => setMobileOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 text-left sm:hidden"
        aria-expanded={mobileOpen}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${
              hasCriticalRed
                ? 'bg-red-600 text-white'
                : 'bg-amber-500 text-white'
            }`}
          >
            {hasCriticalRed ? <AlertTriangle size={14} /> : <Zap size={14} />}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-extrabold text-ink">
                Urgent ({urgentEntries.length})
              </span>
              {topEntry?.clock.countdownText ? (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold tabular-nums ${
                    topEntry.clock.urgent
                      ? 'bg-red-600 text-white'
                      : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {topEntry.clock.countdownText}
                </span>
              ) : null}
            </div>
            {!mobileOpen && topEntry ? (
              <p className="truncate text-[10.5px] font-medium text-ink-secondary">
                Next: {topEntry.item.customer?.name || 'Client'} ·{' '}
                {formatTime12h(topEntry.item.startAt)}
              </p>
            ) : null}
          </div>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-hairline bg-surface px-2.5 py-1 text-[11px] font-bold text-ink">
          {mobileOpen ? 'Hide' : 'Review'}
          {mobileOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </span>
      </button>

      {/* Desktop Header */}
      <div className="hidden items-center justify-between gap-2 sm:flex">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${
              hasCriticalRed
                ? 'bg-red-600 text-white'
                : 'bg-amber-500 text-white'
            }`}
          >
            {hasCriticalRed ? <AlertTriangle size={14} /> : <Zap size={14} />}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-sm font-extrabold text-ink">
                Urgent Attention ({urgentEntries.length})
              </h2>
              {hasCriticalRed ? (
                <span className="inline-flex rounded-full bg-red-600/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-red-700 dark:text-red-300">
                  Action Now
                </span>
              ) : null}
            </div>
            <p className="truncate text-[11px] font-medium text-ink-secondary">
              Expiring requests &amp; silent client cutoffs pinned to top
            </p>
          </div>
        </div>

        {urgentEntries.length > 2 ? (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="shrink-0 rounded-lg border border-hairline bg-surface px-2.5 py-1 text-[11px] font-bold text-ink transition hover:bg-canvas"
          >
            {expanded ? 'Show less' : `+${hiddenCount} more`}
          </button>
        ) : null}
      </div>

      <div
        className={`${
          mobileOpen
            ? 'mt-2.5 grid grid-cols-1 gap-2'
            : 'hidden sm:mt-2.5 sm:grid sm:grid-cols-1 sm:gap-2.5 md:grid-cols-2'
        }`}
      >
        {visibleEntries.map(({ item, clock }) => {
          const status = normalizeAppointmentStatus(item.status);
          const isQuick = status === AppointmentStatus.PENDING_ACCEPTANCE;
          const isReschedule = status === AppointmentStatus.PENDING_RESCHEDULE;
          const cutoffBypass = getCutoffBypassAction(status, clock.actionType);
          const isRowBusy = busyId === item.id || localBusyId === item.id;
          const servicesText =
            item.services.map((s) => s.name).join(' + ') || 'Salon Service';
          const detailPath = `/admin/${salonSlug}/bookings/${item.id}`;

          const statusReasonText =
            isReschedule && item.proposedStartAt
              ? `Reschedule → ${formatTime12h(item.proposedStartAt)}`
              : clock.badgeLabel;

          const shortBypassLabel =
            cutoffBypass?.nextStatus === AppointmentStatus.ON_THE_WAY
              ? 'On The Way'
              : cutoffBypass?.label;

          return (
            <div
              key={item.id}
              className={`flex min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-l-[3px] bg-surface/95 p-2.5 shadow-2xs sm:p-3 ${
                clock.urgent
                  ? 'border-red-500/35 border-l-red-600'
                  : 'border-amber-500/35 border-l-amber-500'
              }`}
            >
              {/* Info Block */}
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    {onOpenDetail ? (
                      <button
                        type="button"
                        onClick={() => onOpenDetail(item)}
                        className="truncate text-left text-[13px] font-extrabold text-ink hover:text-brand-text"
                      >
                        {item.customer?.name || 'WhatsApp Client'}
                      </button>
                    ) : (
                      <Link
                        to={detailPath}
                        state={{ booking: item }}
                        className="truncate text-[13px] font-extrabold text-ink hover:text-brand-text"
                      >
                        {item.customer?.name || 'WhatsApp Client'}
                      </Link>
                    )}

                    <span className="shrink-0 rounded bg-canvas px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-ink-secondary">
                      {formatTime12h(item.startAt)}
                    </span>
                  </div>

                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold tabular-nums sm:text-[10.5px] ${
                      clock.urgent
                        ? 'bg-red-600 text-white'
                        : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {clock.urgent && !clock.expired ? (
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                    ) : null}
                    {clock.countdownText || clock.badgeLabel}
                  </span>
                </div>

                <div className="mt-1 flex items-center gap-1.5 text-[11px] text-ink-secondary">
                  <span
                    className={`shrink-0 font-bold ${
                      clock.urgent
                        ? 'text-red-700 dark:text-red-300'
                        : 'text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {statusReasonText}
                  </span>
                  <span className="text-ink-muted">·</span>
                  <span className="truncate text-ink-muted">
                    {servicesText} ({item.stylist?.name || 'Any Stylist'})
                  </span>
                </div>
              </div>

              {/* Balanced Compact Action Row */}
              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-hairline/60 pt-2">
                <div className="flex items-center gap-1.5">
                  {item.customer?.phone ? (
                    <a
                      href={`tel:${item.customer.phone}`}
                      aria-label={`Call ${item.customer.name || 'client'}`}
                      className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg border border-hairline bg-canvas px-2.5 text-[11px] font-bold text-ink transition hover:border-mintborder hover:bg-tint"
                    >
                      <Phone size={11} className="text-brand" />
                      <span>Call</span>
                    </a>
                  ) : null}
                </div>

                <div className="flex items-center gap-1.5">
                  {isQuick && onAcceptQuick && onDeclineQuick ? (
                    <>
                      <button
                        type="button"
                        disabled={isRowBusy}
                        onClick={() =>
                          runAction(item.id, () =>
                            onDeclineQuick(item.id, 'Salon chair busy'),
                          )
                        }
                        aria-label={`Decline ${item.customer?.name || 'request'}`}
                        className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg border border-red-500/35 bg-red-500/10 px-2.5 text-[11px] font-bold text-red-600 transition hover:bg-red-600 hover:text-white disabled:opacity-50 dark:text-red-400"
                      >
                        <X size={12} /> Decline
                      </button>
                      <button
                        type="button"
                        disabled={isRowBusy}
                        onClick={() => runAction(item.id, () => onAcceptQuick(item.id))}
                        className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg bg-brand px-3 text-[11px] font-bold text-white shadow-2xs transition hover:bg-brand-hover disabled:opacity-50"
                      >
                        {isRowBusy ? (
                          <Loader2 size={11} className="animate-spin" />
                        ) : (
                          <Check size={12} />
                        )}
                        Accept
                      </button>
                    </>
                  ) : null}

                  {!isQuick && cutoffBypass && onAdvanceStatus ? (
                    <button
                      type="button"
                      disabled={isRowBusy}
                      onClick={() =>
                        runAction(item.id, () =>
                          onAdvanceStatus(
                            item.id,
                            cutoffBypass.nextStatus,
                            cutoffBypass.reason,
                          ),
                        )
                      }
                      className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg bg-brand px-3 text-[11px] font-bold text-white shadow-2xs transition hover:bg-brand-hover disabled:opacity-50"
                    >
                      {isRowBusy ? (
                        <Loader2 size={11} className="animate-spin" />
                      ) : (
                        <CheckCircle2 size={12} />
                      )}
                      <span className="sm:hidden">{shortBypassLabel}</span>
                      <span className="hidden sm:inline">{cutoffBypass.label}</span>
                    </button>
                  ) : null}

                  {onOpenDetail ? (
                    <button
                      type="button"
                      onClick={() => onOpenDetail(item)}
                      className={`${
                        isReschedule ? 'inline-flex' : 'hidden sm:inline-flex'
                      } h-7 items-center gap-0.5 whitespace-nowrap rounded-lg border border-hairline bg-surface px-2.5 text-[11px] font-bold text-brand-text transition hover:bg-tint`}
                    >
                      {isReschedule ? 'View Slot' : 'Open'} <ArrowUpRight size={12} />
                    </button>
                  ) : (
                    <Link
                      to={detailPath}
                      state={{ booking: item }}
                      className={`${
                        isReschedule ? 'inline-flex' : 'hidden sm:inline-flex'
                      } h-7 items-center gap-0.5 whitespace-nowrap rounded-lg border border-hairline bg-surface px-2.5 text-[11px] font-bold text-brand-text transition hover:bg-tint`}
                    >
                      {isReschedule ? 'View Slot' : 'Open'} <ArrowUpRight size={12} />
                    </Link>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
