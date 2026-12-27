import {
  ArrowRight,
  Phone,
  Scissors,
  Unlock,
} from 'lucide-react';
import type { CustomerRecord, StrikeTier } from '@/features/bookings/types';
import {
  classifyLoyaltyTier,
  computeRetentionHealth,
  formatRelativeDaysAgo,
} from '@/features/bookings/utils/client-loyalty';
import { classifyCustomerStrike } from '@/features/bookings/utils/strike-helpers';
import { Button } from '@/components/ui/Button';
import { LoyaltyTierBadge } from '@/features/bookings/components/LoyaltyTierBadge';

const AVATAR_PALETTES = [
  'border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  'border-sky-500/35 bg-sky-500/15 text-sky-700 dark:text-sky-300',
  'border-indigo-500/35 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  'border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-300',
  'border-teal-500/35 bg-teal-500/15 text-teal-700 dark:text-teal-300',
  'border-rose-500/35 bg-rose-500/15 text-rose-700 dark:text-rose-300',
] as const;

const STRIKE_BADGE: Record<StrikeTier, { label: string; classes: string }> = {
  CLEAN: { label: 'Clean', classes: '' },
  WARNING: {
    label: 'Warning',
    classes:
      'border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300',
  },
  BLOCKED: {
    label: 'Blocked',
    classes: 'border-red-500/50 bg-red-600 text-white shadow-sm',
  },
};

function avatarPaletteFor(seedText: string): string {
  let sum = 0;
  for (let i = 0; i < seedText.length; i++) {
    sum += seedText.charCodeAt(i);
  }
  return AVATAR_PALETTES[sum % AVATAR_PALETTES.length];
}

interface ClientDirectoryCardProps {
  client: CustomerRecord;
  unblocking?: boolean;
  onOpenDetail: (client: CustomerRecord) => void;
  onUnblock: (clientId: string) => void;
}

export function ClientDirectoryCard({
  client,
  unblocking = false,
  onOpenDetail,
  onUnblock,
}: ClientDirectoryCardProps) {
  const stats = client.stats || {
    completedVisits: 0,
    upcomingVisits: 0,
    cancelledCount: 0,
    totalSpend: 0,
    avgTicket: 0,
    lastVisitAt: null,
    avgVisitGapDays: null,
    topService: null,
    topStylist: null,
  };

  const strikeTier = classifyCustomerStrike(
    Number(client.yearlyNoShowCount || 0),
    Boolean(client.isBookingBlocked),
  );
  const strikeBadge = STRIKE_BADGE[strikeTier];
  const loyaltyTier = classifyLoyaltyTier(stats.completedVisits);
  const retention = computeRetentionHealth(stats, strikeTier === 'BLOCKED');
  const avatarTone = avatarPaletteFor(client.id || client.name);

  const isHighlightedUrgent =
    strikeTier === 'BLOCKED' ||
    (strikeTier === 'WARNING' && Number(client.yearlyNoShowCount || 0) >= 2) ||
    retention.health === 'OVERDUE';

  const cardSurface =
    strikeTier === 'BLOCKED'
      ? 'border-red-500/60 bg-gradient-to-br from-red-500/12 via-surface to-surface ring-1 ring-red-500/20'
      : isHighlightedUrgent
        ? 'border-amber-500/55 bg-gradient-to-br from-amber-500/12 via-surface to-surface ring-1 ring-amber-500/15'
        : loyaltyTier === 'VIP'
          ? 'border-emerald-500/50 bg-gradient-to-br from-emerald-500/10 via-surface to-surface ring-1 ring-emerald-500/15'
          : strikeTier === 'WARNING'
            ? 'border-amber-500/40 bg-surface'
            : loyaltyTier === 'GOLD'
              ? 'border-amber-500/30 bg-surface'
              : 'border-hairline bg-surface';

  return (
    <div
      className={`flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border p-3 shadow-sm transition hover:border-mintborder hover:shadow-md ${cardSurface}`}
    >
      {/* Compact Header Row */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onOpenDetail(client)}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold ${avatarTone}`}
          >
            {(client.name || 'C').slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h3 className="truncate text-[13.5px] font-extrabold text-ink sm:text-sm">
                {client.name}
              </h3>
              <LoyaltyTierBadge tier={loyaltyTier} />
            </div>
            <div className="truncate font-mono text-[11px] text-ink-muted">
              {client.phone || 'No phone'}
            </div>
          </div>
        </button>

        {strikeTier !== 'CLEAN' ? (
          <span
            className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${strikeBadge.classes}`}
          >
            {strikeBadge.label} {client.yearlyNoShowCount}/3
          </span>
        ) : retention.health === 'OVERDUE' ? (
          <span className="inline-flex shrink-0 items-center rounded-full border border-amber-500/45 bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 dark:text-amber-300">
            Due Back
          </span>
        ) : null}
      </div>

      {/* Single-Line Compact Stat Pills */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
        <span className="inline-flex items-center rounded-lg bg-sky-500/12 px-2 py-0.5 tabular-nums text-sky-700 dark:text-sky-300">
          {stats.completedVisits} {stats.completedVisits === 1 ? 'visit' : 'visits'}
        </span>

        <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/12 px-2 py-0.5 text-amber-800 dark:text-amber-300">
          <span className={`h-1.5 w-1.5 rounded-full ${retention.dotClass}`} />
          {formatRelativeDaysAgo(stats.lastVisitAt)}
        </span>

        <span className="inline-flex items-center rounded-lg bg-indigo-500/12 px-2 py-0.5 tabular-nums text-indigo-700 dark:text-indigo-300">
          ₹{stats.totalSpend.toLocaleString('en-IN')}
        </span>
      </div>

      {/* Compact Footer Row */}
      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-hairline/70 pt-2">
        <span className="inline-flex min-w-0 items-center gap-1 text-[11px] font-medium text-ink-secondary">
          <Scissors size={11} className="shrink-0 text-brand" />
          <span className="truncate">
            {stats.topService
              ? `${stats.topService}${stats.topStylist ? ` • ${stats.topStylist}` : ''}`
              : 'New guest'}
          </span>
        </span>

        <div className="flex shrink-0 items-center gap-1">
          {client.phone ? (
            <a
              href={`tel:${client.phone}`}
              aria-label={`Call ${client.name}`}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-hairline bg-canvas text-brand transition hover:border-mintborder hover:bg-tint"
            >
              <Phone size={12} />
            </a>
          ) : null}

          {strikeTier === 'BLOCKED' ? (
            <Button
              size="sm"
              variant="secondary"
              loading={unblocking}
              onClick={() => onUnblock(client.id)}
              className="h-7 border-emerald-500/40 bg-emerald-500/12 px-2 text-[10.5px] text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
            >
              <Unlock size={11} /> Unblock
            </Button>
          ) : null}

          <button
            type="button"
            onClick={() => onOpenDetail(client)}
            className="inline-flex h-7 items-center gap-1 rounded-lg bg-tint px-2 py-0 text-[11px] font-bold text-brand-text transition hover:bg-brand hover:text-white"
          >
            Profile <ArrowRight size={11} />
          </button>
        </div>
      </div>
    </div>
  );
}
