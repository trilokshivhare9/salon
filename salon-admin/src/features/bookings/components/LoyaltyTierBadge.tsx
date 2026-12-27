import { Award, Crown, Repeat, UserPlus } from 'lucide-react';
import type { LoyaltyTier } from '@/features/bookings/types';
import { getLoyaltyTierMeta } from '@/features/bookings/utils/client-loyalty';

const TIER_ICONS: Record<LoyaltyTier, typeof Crown> = {
  VIP: Crown,
  GOLD: Award,
  RETURNING: Repeat,
  NEW: UserPlus,
};

interface LoyaltyTierBadgeProps {
  tier: LoyaltyTier;
  verbose?: boolean;
  className?: string;
}

export function LoyaltyTierBadge({
  tier,
  verbose = false,
  className = '',
}: LoyaltyTierBadgeProps) {
  const meta = getLoyaltyTierMeta(tier);
  const Icon = TIER_ICONS[tier];

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border font-extrabold tracking-wide ${
        verbose
          ? 'px-2.5 py-0.5 text-[11px]'
          : 'px-2 py-0.5 text-[10.5px] leading-none'
      } ${meta.badgeClass} ${className}`}
    >
      <Icon size={verbose ? 11 : 10} strokeWidth={2.5} />
      <span>{verbose ? meta.label : meta.shortLabel}</span>
    </span>
  );
}
