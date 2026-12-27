import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  BellRing,
  CheckCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useNotifications } from '@/features/notifications/context/NotificationsContext';
import { ActionRequiredList } from '@/features/notifications/components/ActionRequiredList';
import { formatRelativeTime } from '@/features/notifications/utils/notification-mappers';
import { Button } from '@/components/ui/Button';

export function NotificationDrawer() {
  const navigate = useNavigate();
  const {
    salonSlug,
    drawerOpen,
    setDrawerOpen,
    connectionState,
    alerts,
    unreadCount,
    actionRequired,
    preferences,
    toggleSound,
    markRead,
    markAllRead,
    dismissFailedLog,
  } = useNotifications();

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, setDrawerOpen]);

  if (!drawerOpen || !salonSlug) return null;

  const recentAlerts = alerts.slice(0, 12);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) setDrawerOpen(false);
      }}
    >
      <aside
        aria-label="Notifications drawer"
        className="safe-pt safe-pb flex h-full w-full max-w-[400px] flex-col border-l border-hairline bg-surface shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-hairline px-4 py-3.5">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-tint text-brand">
              <BellRing size={16} />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-extrabold text-ink">
                  Notifications
                </h2>
                <span
                  className={`h-2 w-2 rounded-full ${
                    connectionState === 'connected'
                      ? 'bg-emerald-500'
                      : 'bg-amber-500'
                  }`}
                  title={`Live stream: ${connectionState}`}
                />
              </div>
              <p className="text-[11px] font-medium text-ink-muted">
                {actionRequired.length > 0
                  ? `${actionRequired.length} action needed · `
                  : ''}
                {unreadCount} unread
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleSound}
              title={
                preferences.soundEnabled
                  ? 'Mute sound chimes'
                  : 'Enable sound chimes'
              }
              aria-label="Toggle notification sound"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-hairline bg-canvas text-ink-secondary hover:border-mintborder hover:text-ink"
            >
              {preferences.soundEnabled ? (
                <Volume2 size={15} />
              ) : (
                <VolumeX size={15} />
              )}
            </button>

            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={markAllRead}
                title="Mark all as read"
                aria-label="Mark all read"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-hairline bg-canvas text-ink-secondary hover:border-mintborder hover:text-brand"
              >
                <CheckCheck size={15} />
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close notifications"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-hairline bg-canvas text-ink-muted hover:text-ink"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto p-4">
          {actionRequired.length > 0 ? (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                  Action Needed ({actionRequired.length})
                </span>
              </div>
              <ActionRequiredList
                compact
                items={actionRequired.slice(0, 4)}
                salonSlug={salonSlug}
                onDismissFailedLog={dismissFailedLog}
                onNavigate={() => setDrawerOpen(false)}
              />
              {actionRequired.length > 4 ? (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    navigate(`/admin/${salonSlug}/notifications`);
                  }}
                  className="mt-2 inline-flex w-full items-center justify-center gap-1 rounded-xl border border-hairline bg-canvas py-1.5 text-[11px] font-bold text-brand-text hover:border-mintborder"
                >
                  View all {actionRequired.length} urgent actions{' '}
                  <ArrowRight size={11} />
                </button>
              ) : null}
            </div>
          ) : null}

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
                Recent Feed
              </span>
              {alerts.length > 0 ? (
                <span className="text-[10.5px] font-semibold text-ink-muted">
                  Latest {recentAlerts.length}
                </span>
              ) : null}
            </div>

            {recentAlerts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-hairline bg-canvas px-4 py-8 text-center">
                <Bell size={20} className="mx-auto text-ink-muted" />
                <p className="mt-2 text-xs font-bold text-ink">
                  All Caught Up
                </p>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  New WhatsApp bookings, client check-ins, and cancellations will stream here live.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {recentAlerts.map((a) => {
                  const dotColor =
                    a.severity === 'urgent' || a.severity === 'danger'
                      ? 'bg-rose-500'
                      : a.severity === 'warning'
                        ? 'bg-amber-500'
                        : a.severity === 'success'
                          ? 'bg-emerald-500'
                          : 'bg-sky-500';

                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        markRead(a.id);
                        setDrawerOpen(false);
                        if (a.appointmentId) {
                          navigate(
                            `/admin/${salonSlug}/bookings/${a.appointmentId}`,
                          );
                        } else {
                          navigate(`/admin/${salonSlug}/notifications`);
                        }
                      }}
                      className={`w-full rounded-2xl border p-3 text-left transition hover:border-mintborder ${
                        a.isRead
                          ? 'border-hairline/70 bg-canvas/55'
                          : 'border-mintborder/60 bg-tint/45'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <span
                          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                            a.isRead ? 'bg-slate-300 dark:bg-slate-600' : dotColor
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-extrabold text-ink">
                              {a.title}
                            </span>
                            <span className="shrink-0 text-[10px] font-semibold text-ink-muted">
                              {formatRelativeTime(a.createdAt)}
                            </span>
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-secondary">
                            {a.body}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-hairline p-3.5">
          <Button
            className="w-full justify-between"
            variant="secondary"
            onClick={() => {
              setDrawerOpen(false);
              navigate(`/admin/${salonSlug}/notifications`);
            }}
          >
            <span>Open Notifications &amp; Alerts</span>
            <ArrowRight size={14} />
          </Button>
        </div>
      </aside>
    </div>
  );
}
