import type { ServiceTargetGender } from '@/features/services/types';

export const SALON_CATEGORY_ICONS = [
  '✂️',
  '💈',
  '💇',
  '💆',
  '💅',
  '🧖',
  '🧔',
  '💄',
  '🧴',
  '🧼',
  '✨',
  '🌿',
  '🎨',
  '👁️',
  '🪒',
  '🌸',
  '🎀',
  '👑',
  '⭐',
  '💎',
  '💖',
  '🔥',
  '🏷️',
  '📂',
] as const;

export function guessCategoryIcon(name?: string | null): string {
  const n = String(name || '').toLowerCase();
  if (!n) return '✂️';
  if (/beard|shave|mustache|trim/i.test(n)) return '🧔';
  if (/color|dye|highlight|tint|foil|bleach/i.test(n)) return '🎨';
  if (/skin|facial|cleanup|face|glow|derma|peel|hydra/i.test(n)) return '🧴';
  if (/massage|spa|reflexology|relax|aromatherapy/i.test(n)) return '💆';
  if (/nail|manicure|pedicure|polish|gel/i.test(n)) return '💅';
  if (/makeup|bridal|cosmetics|lip|glam/i.test(n)) return '💄';
  if (/wax|threading|laser/i.test(n)) return '✨';
  if (/eye|lash|brow/i.test(n)) return '👁️';
  if (/package|combo|special|vip|offer/i.test(n)) return '👑';
  if (/wash|shampoo|soap/i.test(n)) return '🧼';
  return '✂️';
}

const KEYWORD_ICON_MAP: Record<string, string> = {
  scissors: '✂️',
  scissor: '✂️',
  cut: '✂️',
  barber: '💈',
  hair: '💇',
  massage: '💆',
  nails: '💅',
  nail: '💅',
  spa: '🧖',
  beard: '🧔',
  shave: '🪒',
  makeup: '💄',
  skin: '🧴',
  skincare: '🧴',
  facial: '🧖',
  sparkles: '✨',
  sparkle: '✨',
  star: '⭐',
  crown: '👑',
  diamond: '💎',
  heart: '💖',
  eye: '👁️',
  art: '🎨',
  zap: '⚡',
  tag: '🏷️',
  folder: '📂',
};

export function formatCategoryIcon(
  rawIcon?: string | null,
  fallbackName?: string | null,
): string {
  const str = String(rawIcon || '').trim();
  if (!str) return guessCategoryIcon(fallbackName);
  const lower = str.toLowerCase();
  if (lower in KEYWORD_ICON_MAP) return KEYWORD_ICON_MAP[lower];
  if (str.startsWith('<')) return guessCategoryIcon(fallbackName);
  return str;
}

export function normalizeTargetGender(raw?: string | null): ServiceTargetGender {
  const g = String(raw || 'UNISEX')
    .trim()
    .toUpperCase();
  if (g === 'MALE' || g === 'MEN' || g === 'MAN' || g === 'GENTS') return 'MALE';
  if (g === 'FEMALE' || g === 'WOMEN' || g === 'WOMAN' || g === 'LADIES') {
    return 'FEMALE';
  }
  if (g === 'KIDS' || g === 'CHILD' || g === 'CHILDREN') return 'KIDS';
  return 'UNISEX';
}

export function getAudienceBadgeMeta(raw?: string | null): {
  gender: ServiceTargetGender;
  label: string;
  pillClass: string;
} {
  const gender = normalizeTargetGender(raw);
  switch (gender) {
    case 'MALE':
      return {
        gender,
        label: 'Men',
        pillClass:
          'border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300',
      };
    case 'FEMALE':
      return {
        gender,
        label: 'Women',
        pillClass:
          'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300',
      };
    case 'KIDS':
      return {
        gender,
        label: 'Kids',
        pillClass:
          'border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-300',
      };
    default:
      return {
        gender: 'UNISEX',
        label: 'Unisex',
        pillClass:
          'border-indigo-500/35 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
      };
  }
}
