import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type { WhatsAppLogEntry } from '@/features/notifications/types';
import {
  formatWaLogPreview,
  humanizeWhatsAppError,
} from '@/features/notifications/utils/notification-mappers';
import { formatTime12h } from '@/lib/utils/date-time';
import { Card } from '@/components/ui/Card';

type WaFilter = 'ALL' | 'FAILED' | 'OUTBOUND' | 'INBOUND';

interface WhatsAppLogsPanelProps {
  logs: WhatsAppLogEntry[];
  loading?: boolean;
  error?: string | null;
  onRefresh: () => void;
}

export function WhatsAppLogsPanel({
  logs,
  loading = false,
  error = null,
  onRefresh,
}: WhatsAppLogsPanelProps) {
  const [filter, setFilter] = useState<WaFilter>('ALL');
  const [phoneSearch, setPhoneSearch] = useState('');

  const { failedCount, outboundCount, inboundCount, filtered } = useMemo(() => {
    const cleanQ = phoneSearch.trim().toLowerCase();
    let failed = 0;
    let outbound = 0;
    let inbound = 0;

    for (const l of logs) {
      if (l.status === 'FAILED') failed += 1;
      if (l.direction === 'INBOUND') inbound += 1;
      else outbound += 1;
    }

    const list = logs.filter((l) => {
      if (filter === 'FAILED' && l.status !== 'FAILED') return false;
      if (filter === 'INBOUND' && l.direction !== 'INBOUND') return false;
      if (filter === 'OUTBOUND' && l.direction === 'INBOUND') return false;
      if (cleanQ) {
        const hay = `${l.phone} ${l.messageText || ''}`.toLowerCase();
        if (!hay.includes(cleanQ)) return false;
      }
      return true;
    });

    return {
      failedCount: failed,
      outboundCount: outbound,
      inboundCount: inbound,
      filtered: list,
    };
  }, [logs, filter, phoneSearch]);

  const chips: Array<{
    key: WaFilter;
    label: string;
    count: number;
    danger?: boolean;
  }> = [
    { key: 'ALL', label: 'All', count: logs.length },
    {
      key: 'FAILED',
      label: 'Failed',
      count: failedCount,
      danger: failedCount > 0,
    },
    { key: 'OUTBOUND', label: 'Sent', count: outboundCount },
    { key: 'INBOUND', label: 'Replies', count: inboundCount },
  ];

  return (
    <Card className="p-3.5 sm:p-5">
      {/* Controls Bar */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
            <MessageSquare size={15} />
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-ink">
              WhatsApp Delivery &amp; Replies
            </h2>
            <p className="text-[11px] text-ink-muted">
              Confirm whether booking reminders &amp; updates reached clients
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 sm:w-56">
            <Search
              size={13}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
            />
            <input
              type="search"
              value={phoneSearch}
              onChange={(e) => setPhoneSearch(e.target.value)}
              placeholder="Search mobile or text..."
              className="h-9 w-full rounded-xl border border-hairline bg-canvas pl-8 pr-7 text-xs font-medium text-ink outline-none focus:border-brand"
            />
            {phoneSearch ? (
              <button
                type="button"
                onClick={() => setPhoneSearch('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
              >
                <X size={12} />
              </button>
            ) : null}
          </div>

          <button
            type="button"
            onClick={onRefresh}
            aria-label="Refresh WhatsApp logs"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-hairline bg-canvas text-ink-secondary transition hover:border-mintborder hover:text-brand"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Failed Deliveries Alert Banner */}
      {failedCount > 0 ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-rose-800 dark:text-rose-200">
            <AlertTriangle size={14} className="shrink-0 text-rose-600" />
            <span>
              {failedCount} WhatsApp message{failedCount === 1 ? '' : 's'} failed
              delivery — follow up by phone if needed.
            </span>
          </div>
          {filter !== 'FAILED' ? (
            <button
              type="button"
              onClick={() => setFilter('FAILED')}
              className="rounded-lg bg-rose-600 px-2.5 py-1 text-[10.5px] font-bold text-white hover:bg-rose-700"
            >
              Show Failed
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Filter Chips */}
      <div className="no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {chips.map((c) => {
          const active = filter === c.key;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => setFilter(c.key)}
              className={`shrink-0 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                active
                  ? c.danger
                    ? 'border-rose-500/50 bg-rose-500/15 text-rose-800 dark:text-rose-200'
                    : 'border-mintborder bg-tint text-brand-text'
                  : c.danger
                    ? 'border-rose-500/30 bg-rose-500/[0.06] text-rose-700 dark:text-rose-300'
                    : 'border-hairline bg-canvas text-ink-muted hover:text-ink'
              }`}
            >
              {c.label} ({c.count})
            </button>
          );
        })}
      </div>

      {/* Log List */}
      {loading && logs.length === 0 ? (
        <div className="mt-4 flex items-center justify-center gap-2 py-10 text-xs font-semibold text-ink-muted">
          <Loader2 size={16} className="animate-spin text-brand" /> Loading
          WhatsApp logs...
        </div>
      ) : error ? (
        <div className="mt-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-3 text-xs font-semibold text-amber-900 dark:text-amber-200">
          {error}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-3 rounded-2xl border border-dashed border-hairline bg-canvas px-4 py-10 text-center">
          <MessageSquare size={20} className="mx-auto text-ink-muted" />
          <p className="mt-2 text-xs font-bold text-ink">
            No Matching WhatsApp Messages
          </p>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            {filter === 'FAILED'
              ? 'All recent WhatsApp reminders and confirmations were delivered cleanly.'
              : 'Booking confirmations, reminders, and client replies will show here.'}
          </p>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {filtered.map((l) => {
            const isInbound = l.direction === 'INBOUND';
            const isFailed = l.status === 'FAILED';
            const dt = new Date(l.createdAt);
            const dateStr = Number.isNaN(dt.getTime())
              ? ''
              : dt.toLocaleDateString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                });
            const hhmm = Number.isNaN(dt.getTime())
              ? ''
              : `${String(dt.getHours()).padStart(2, '0')}:${String(
                  dt.getMinutes(),
                ).padStart(2, '0')}`;
            const timeStr = hhmm ? formatTime12h(hhmm) : '';

            return (
              <div
                key={l.id}
                className={`rounded-2xl border p-3 ${
                  isFailed
                    ? 'border-hairline border-l-4 border-l-amber-500 bg-surface'
                    : 'border-hairline bg-canvas/75'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        isInbound
                          ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                          : 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                      }`}
                    >
                      {isInbound ? (
                        <>
                          <ArrowDownLeft size={10} /> Reply
                        </>
                      ) : (
                        <>
                          <ArrowUpRight size={10} /> Sent
                        </>
                      )}
                    </span>
                    <span className="truncate font-mono text-xs font-extrabold text-ink">
                      {l.phone}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[10.5px] font-medium text-ink-muted">
                      {dateStr} {timeStr ? `· ${timeStr}` : ''}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-extrabold ${
                        isFailed
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-200'
                          : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {isFailed ? (
                        'FAILED'
                      ) : isInbound ? (
                        'RECEIVED'
                      ) : (
                        <>
                          <CheckCircle2 size={10} /> DELIVERED
                        </>
                      )}
                    </span>
                  </div>
                </div>

                <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                  {formatWaLogPreview(
                    l.messageText ||
                      (l.hasRawPayload
                        ? 'Interactive WhatsApp payload'
                        : 'Interactive message'),
                  )}
                </p>

                {isFailed ? (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/[0.08] px-2.5 py-1.5 text-[11px]">
                    <span className="font-semibold text-amber-900 dark:text-amber-200">
                      {humanizeWhatsAppError(l.errorMessage, l.errorCode)}
                    </span>
                    <a
                      href={`tel:${l.phone}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-surface px-2 py-0.5 text-[10.5px] font-bold text-ink hover:border-mintborder"
                    >
                      <Phone size={10} /> Call
                    </a>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
