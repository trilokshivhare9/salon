import { Bell } from 'lucide-react';
import { useNotifications } from '@/features/notifications/context/NotificationsContext';

interface NotificationBellButtonProps {
  compact?: boolean;
}

export function NotificationBellButton({
  compact = false,
}: NotificationBellButtonProps) {
  const { totalBadgeCount, actionRequired, setDrawerOpen } = useNotifications();
  const hasUrgent = actionRequired.length > 0;
  const badgeText = totalBadgeCount > 9 ? '9+' : String(totalBadgeCount);

  return (
    <button
      type="button"
      onClick={() => setDrawerOpen(true)}
      aria-label={
        totalBadgeCount > 0
          ? `Open notifications (${totalBadgeCount} unread)`
          : 'Open notifications'
      }
      title="Notifications & Alerts"
      className={`relative inline-flex shrink-0 items-center justify-center rounded-xl border border-hairline bg-canvas text-ink transition hover:border-mintborder hover:text-brand active:scale-95 ${
        compact ? 'h-9 w-9' : 'h-10 w-10'
      }`}
    >
      <Bell size={compact ? 16 : 18} />

      {totalBadgeCount > 0 ? (
        <span
          className={`absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9.5px] font-extrabold leading-none text-white ring-2 ring-surface shadow-sm ${
            hasUrgent ? 'bg-rose-600' : 'bg-brand'
          }`}
        >
          {hasUrgent ? (
            <span className="absolute inset-0 animate-ping rounded-full bg-rose-500 opacity-55" />
          ) : null}
          <span className="relative">{badgeText}</span>
        </span>
      ) : null}
    </button>
  );
}
