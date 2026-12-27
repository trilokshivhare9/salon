import type { ServiceTargetGender } from '@/features/services/types';

export const SALON_CATEGORY_ICONS = [
  '💇',
  '✂️',
  '💈',
  '🧔',
  '💆',
  '🎨',
  '🪄',
  '🧴',
  '🫧',
  '👁️',
  '✨',
  '💅',
  '💎',
  '💄',
  '🧖',
  '👑',
  '🌸',
  '🎀',
  '⭐',
  '💖',
  '🔥',
  '🏷️',
  '📂',
] as const;

export function guessCategoryIcon(name?: string | null): string {
  const n = String(name || '').toLowerCase();
  if (!n) return '💇';
  if (/package|combo|special|vip|offer/i.test(n)) return '👑';
  if (/beard|shave|mustache|trim/i.test(n)) return '🧔';
  if (/nail\s*art|extension|acrylic|gel\s*nail/i.test(n)) return '💎';
  if (/manicure|pedicure|nail|polish|heel/i.test(n)) return '💅';
  if (/keratin|botox|smoothen|rebond|cysteine|perm|straight/i.test(n)) return '🪄';
  if (/color|colour|dye|highlight|tint|foil|balayage/i.test(n)) return '🎨';
  if (/bleach|de-?tan|detan/i.test(n)) return '🫧';
  if (/thread|lash|eye|brow/i.test(n)) return '👁️';
  if (/wax|laser|hair\s*removal/i.test(n)) return '✨';
  if (/body\s*spa|polish|ubtan|steam/i.test(n)) return '🧖';
  if (/skin|facial|cleanup|clean\s*up|face|glow|derma|peel|hydra/i.test(n)) return '🧴';
  if (/massage|spa|reflexology|relax|aromatherapy|champi/i.test(n)) return '💆';
  if (/makeup|bridal|cosmetics|lip|glam|draping/i.test(n)) return '💄';
  if (/wash|shampoo|soap/i.test(n)) return '🧼';
  return '💇';
}

const KEYWORD_ICON_MAP: Record<string, string> = {
  scissors: '💇',
  scissor: '💇',
  cut: '💇',
  barber: '💈',
  hair: '💇',
  massage: '💆',
  nails: '💅',
  nail: '💅',
  spa: '🧖',
  beard: '🧔',
  user: '🧔',
  shave: '🪒',
  makeup: '💄',
  skin: '🧴',
  skincare: '🧴',
  droplets: '🧴',
  droplet: '🧴',
  facial: '🧴',
  sparkles: '✨',
  sparkle: '✨',
  palette: '🎨',
  brush: '🎨',
  star: '⭐',
  crown: '👑',
  diamond: '💎',
  gem: '💎',
  heart: '💖',
  eye: '👁️',
  wand2: '🪄',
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
  // Never leak raw ASCII token strings (e.g. "palette", "droplets", "user") or HTML into icon slots
  if (str.startsWith('<') || /^[a-z0-9_-\s]+$/i.test(str)) {
    return guessCategoryIcon(fallbackName);
  }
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
