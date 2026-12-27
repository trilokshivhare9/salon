import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import type { AuthAdminUser } from '@/lib/auth/session-storage';

interface WorkspaceCardProps {
  salonSlug: string;
  user: AuthAdminUser;
  isClosedToday?: boolean;
  onNavigate?: () => void;
  compact?: boolean;
}

function getInitials(name?: string | null): string {
  const clean = (name || 'S').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function WorkspaceCard({
  salonSlug,
  user,
  isClosedToday = false,
  onNavigate,
  compact = false,
}: WorkspaceCardProps) {
  const salonName = user.salon?.name || 'Salon Workspace';
  const isLive = user.salon?.status === 'ACTIVE' || user.salon?.status === 'LIVE';
  const initials = getInitials(salonName);

  const statusText = isClosedToday ? 'Closed Today' : isLive ? 'Live' : 'Setup';
  const statusPillClass = isClosedToday
    ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
    : isLive
      ? 'bg-tint text-brand-text'
      : 'bg-amber-500/12 text-amber-700 dark:text-amber-300';
  const dotClass = isClosedToday
    ? 'bg-rose-500'
    : isLive
      ? 'bg-emerald-500'
      : 'bg-amber-500';

  return (
    <Link
      to={`/admin/${salonSlug}/settings`}
      onClick={onNavigate}
      title="Open Store & Settings"
      className={`group flex items-center gap-2.5 rounded-2xl border border-hairline bg-canvas/75 transition hover:border-mintborder hover:bg-tint/30 ${
        compact ? 'p-2' : 'p-2.5'
      }`}
    >
      {/* Monogram Avatar with Corner Live Status Dot */}
      <span
        className={`relative flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-emerald-700 font-extrabold tracking-tight text-white shadow-xs ${
          compact ? 'h-8 w-8 text-[11px]' : 'h-9 w-9 text-xs'
        }`}
      >
        {initials}
        <span
          className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-surface ${dotClass}`}
        />
      </span>

      {/* Salon Name + Inline Status + Owner */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[13px] font-extrabold text-ink">
            {salonName}
          </span>
          <span
            className={`inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[9.5px] font-extrabold leading-none ${statusPillClass}`}
          >
            {statusText}
          </span>
        </div>
        <div className="mt-0.5 truncate text-[11px] font-medium text-ink-muted">
          {user.name || user.email}
        </div>
      </div>

      <ChevronRight
        size={14}
        className="shrink-0 text-ink-muted transition group-hover:translate-x-0.5 group-hover:text-brand"
      />
    </Link>
  );
}
