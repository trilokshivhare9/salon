import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowUpRight,
  BellRing,
  CheckCheck,
  MessageSquare,
  ShieldAlert,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useNotifications } from '@/features/notifications/context/NotificationsContext';
import type {
  AlertCategory,
  NotificationsPageTab,
} from '@/features/notifications/types';
import { formatRelativeTime } from '@/features/notifications/utils/notification-mappers';
import { ActionRequiredList } from '@/features/notifications/components/ActionRequiredList';
import { WhatsAppLogsPanel } from '@/features/notifications/components/WhatsAppLogsPanel';
import { Card } from '@/components/ui/Card';

type ActivityFilter = 'ALL' | 'UNREAD' | AlertCategory;

export function NotificationsPage() {
  const navigate = useNavigate();
  const {
    salonSlug,
    connectionState,
    alerts,
    unreadCount,
    actionRequired,
    whatsappLogs,
    whatsappLogsLoading,
    whatsappLogsError,
    refetchWhatsAppLogs,
    preferences,
    browserPermission,
    toggleSound,
    enableBrowserAlerts,
    markRead,
    markAllRead,
    clearHistory,
    dismissFailedLog,
  } = useNotifications();

  const userPickedTabRef = useRef(false);
  const [tab, setTab] = useState<NotificationsPageTab>(() =>
    actionRequired.length > 0 ? 'actions' : 'activity',
  );
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('ALL');

  // Auto-focus Action Needed once when urgent items hydrate before user manually switches tabs
  useEffect(() => {
    if (!userPickedTabRef.current && actionRequired.length > 0) {
      setTab('actions');
    }
  }, [actionRequired.length]);

  const handleSelectTab = (next: NotificationsPageTab) => {
    userPickedTabRef.current = true;
    setTab(next);
  };

  const failedWaCount = useMemo(
    () => whatsappLogs.filter((l) => l.status === 'FAILED').length,
    [whatsappLogs],
  );

  const filteredAlerts = useMemo(() => {
    return alerts.filter((a) => {
      if (activityFilter === 'UNREAD') return !a.isRead;
      if (activityFilter !== 'ALL') return a.category === activityFilter;
      return true;
    });
  }, [alerts, activityFilter]);

  if (!salonSlug) return null;

  return (
    <div className="min-w-0 space-y-4">
      {/* Unified Header Card + Underline Tabs */}
      <div className="rounded-2xl border border-hairline bg-surface px-3.5 pt-3.5 shadow-sm sm:rounded-3xl sm:px-6 sm:pt-5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-lg font-extrabold tracking-tight text-ink sm:text-2xl">
                Notifications &amp; Alerts
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${
                  connectionState === 'connected'
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                    : 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    connectionState === 'connected'
                      ? 'bg-emerald-500'
                      : 'bg-amber-500'
                  }`}
                />
                {connectionState === 'connected'
                  ? 'Live'
                  : connectionState === 'reconnecting'
                    ? 'Reconnecting'
                    : 'Connecting'}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-ink-secondary sm:text-sm">
              Real-time bookings, client arrivals &amp; urgent follow-ups
            </p>
          </div>

          {/* Sound + Browser Alert Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={toggleSound}
              className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-bold transition ${
                preferences.soundEnabled
                  ? 'border-mintborder bg-tint text-brand-text'
                  : 'border-hairline bg-canvas text-ink-muted hover:text-ink'
              }`}
            >
              {preferences.soundEnabled ? (
                <Volume2 size={13} />
              ) : (
                <VolumeX size={13} />
              )}
              <span>{preferences.soundEnabled ? 'Sound On' : 'Muted'}</span>
            </button>

            {browserPermission !== 'unsupported' ? (
              <button
                type="button"
                onClick={() => void enableBrowserAlerts()}
                disabled={
                  browserPermission === 'granted' &&
                  preferences.browserAlertsEnabled
                }
                className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-bold transition ${
                  browserPermission === 'granted' &&
                  preferences.browserAlertsEnabled
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-hairline bg-canvas text-ink-secondary hover:border-mintborder hover:text-ink'
                }`}
              >
                <BellRing size={13} />
                <span>
                  {browserPermission === 'granted' &&
                  preferences.browserAlertsEnabled
                    ? 'Device Alerts On'
                    : 'Enable Device Alerts'}
                </span>
              </button>
            ) : null}
          </div>
        </div>

        {/* Underline Tabs */}
        <div
          role="tablist"
          aria-label="Notifications sections"
          className="no-scrollbar mt-3 flex items-center gap-5 overflow-x-auto border-t border-hairline/70 pt-0.5 sm:mt-4 sm:gap-6 sm:pt-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'actions'}
            onClick={() => handleSelectTab('actions')}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 py-2.5 text-xs font-extrabold transition sm:text-sm ${
              tab === 'actions'
                ? 'border-brand text-brand-text'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            <ShieldAlert size={14} />
            <span>Action Needed</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                actionRequired.length > 0
                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-200'
                  : 'bg-canvas text-ink-muted'
              }`}
            >
              {actionRequired.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'activity'}
            onClick={() => handleSelectTab('activity')}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 py-2.5 text-xs font-extrabold transition sm:text-sm ${
              tab === 'activity'
                ? 'border-brand text-brand-text'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            <Activity size={14} />
            <span>Live Feed</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                unreadCount > 0
                  ? 'bg-tint text-brand-text'
                  : 'bg-canvas text-ink-muted'
              }`}
            >
              {unreadCount > 0 ? `${unreadCount} new` : alerts.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'logs'}
            onClick={() => handleSelectTab('logs')}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 py-2.5 text-xs font-extrabold transition sm:text-sm ${
              tab === 'logs'
                ? 'border-brand text-brand-text'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            <MessageSquare size={14} />
            <span>WhatsApp Log</span>
            {failedWaCount > 0 ? (
              <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-200">
                {failedWaCount} failed
              </span>
            ) : null}
          </button>
        </div>
      </div>

      {/* Tab 1: Action Required */}
      {tab === 'actions' ? (
        <Card className="p-3.5 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-ink">
                Unresolved Floor Actions
              </h2>
              <p className="text-[11px] text-ink-muted">
                Items clear automatically once accepted, confirmed, resolved, or dismissed
              </p>
            </div>
          </div>

          <ActionRequiredList
            items={actionRequired}
            salonSlug={salonSlug}
            onDismissFailedLog={dismissFailedLog}
          />
        </Card>
      ) : null}

      {/* Tab 2: Live Activity Feed */}
      {tab === 'activity' ? (
        <Card className="p-3.5 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  { key: 'ALL', label: 'All' },
                  { key: 'UNREAD', label: `Unread (${unreadCount})` },
                  { key: 'BOOKING', label: 'Bookings' },
                  { key: 'FLOOR', label: 'Arrivals & ETA' },
                  { key: 'CANCELLATION', label: 'Cancelled' },
                ] as Array<{ key: ActivityFilter; label: string }>
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setActivityFilter(f.key)}
                  className={`shrink-0 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                    activityFilter === f.key
                      ? 'border-mintborder bg-tint text-brand-text'
                      : 'border-hairline bg-canvas text-ink-muted hover:text-ink'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              {unreadCount > 0 ? (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex h-8 items-center gap-1 rounded-xl border border-hairline bg-canvas px-2.5 text-[11px] font-bold text-ink hover:border-mintborder"
                >
                  <CheckCheck size={12} /> Mark All Read
                </button>
              ) : null}
              {alerts.length > 0 ? (
                <button
                  type="button"
                  onClick={clearHistory}
                  className="inline-flex h-8 items-center gap-1 rounded-xl border border-hairline bg-canvas px-2.5 text-[11px] font-bold text-ink-muted hover:border-rose-500/40 hover:text-rose-600"
                >
                  <Trash2 size={12} /> Clear
                </button>
              ) : null}
            </div>
          </div>

          {filteredAlerts.length === 0 ? (
            <div className="mt-3 rounded-2xl border border-dashed border-hairline bg-canvas px-4 py-10 text-center">
              <Activity size={20} className="mx-auto text-ink-muted" />
              <p className="mt-2 text-xs font-bold text-ink">
                No Activity in This Filter
              </p>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Live WhatsApp bookings, client lounge arrivals, and cancellations are captured here automatically.
              </p>
            </div>
          ) : (
            <div className="mt-3 space-y-2">
              {filteredAlerts.map((a) => {
                const badgeCls =
                  a.severity === 'urgent' || a.severity === 'danger'
                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-200'
                    : a.severity === 'warning'
                      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
                      : a.severity === 'success'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-sky-500/15 text-sky-700 dark:text-sky-300';

                return (
                  <div
                    key={a.id}
                    onClick={() => markRead(a.id)}
                    className={`flex items-start justify-between gap-3 rounded-2xl border p-3 transition ${
                      a.isRead
                        ? 'border-hairline/70 bg-canvas/55'
                        : 'border-mintborder/60 bg-tint/40'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!a.isRead ? (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-brand" />
                        ) : null}
                        {a.badgeText ? (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold ${badgeCls}`}
                          >
                            {a.badgeText}
                          </span>
                        ) : null}
                        <span className="truncate text-xs font-extrabold text-ink">
                          {a.title}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-ink-secondary">
                        {a.body}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span className="text-[10.5px] font-semibold text-ink-muted">
                        {formatRelativeTime(a.createdAt)}
                      </span>
                      {a.appointmentId ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            markRead(a.id);
                            navigate(
                              `/admin/${salonSlug}/bookings/${a.appointmentId}`,
                            );
                          }}
                          className="inline-flex items-center gap-0.5 rounded-lg border border-hairline bg-surface px-2 py-0.5 text-[10.5px] font-bold text-ink hover:border-mintborder"
                        >
                          View <ArrowUpRight size={10} />
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      ) : null}

      {/* Tab 3: WhatsApp Delivery & Replies Log */}
      {tab === 'logs' ? (
        <WhatsAppLogsPanel
          logs={whatsappLogs}
          loading={whatsappLogsLoading}
          error={whatsappLogsError}
          onRefresh={refetchWhatsAppLogs}
        />
      ) : null}
    </div>
  );
}
