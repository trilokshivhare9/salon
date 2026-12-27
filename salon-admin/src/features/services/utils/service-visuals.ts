import {
  Crown,
  Droplets,
  Eye,
  Flower2,
  Gem,
  HeartHandshake,
  Palette,
  Scissors,
  Sparkles,
  UserCheck,
  Wand2,
  type LucideIcon,
} from 'lucide-react';
import { formatCategoryIcon } from '@/features/services/utils/category-icons';

export type ServiceVisualTone =
  | 'emerald'
  | 'rose'
  | 'violet'
  | 'amber'
  | 'teal'
  | 'sky';

export interface ServiceVisualTheme {
  tone: ServiceVisualTone;
  icon: LucideIcon;
  customEmoji: string | null;
  iconBoxClass: string;
  dotClass: string;
  cardBorderAccent: string;
  pillClass: string;
  activeFilterClass: string;
}

const TONE_STYLES: Record<
  ServiceVisualTone,
  {
    iconBoxClass: string;
    dotClass: string;
    cardBorderAccent: string;
    pillClass: string;
    activeFilterClass: string;
  }
> = {
  emerald: {
    iconBoxClass:
      'border-emerald-500/25 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    dotClass: 'bg-emerald-500',
    cardBorderAccent: 'border-l-4 border-l-emerald-500',
    pillClass:
      'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    activeFilterClass:
      'border-emerald-500/50 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 shadow-sm',
  },
  rose: {
    iconBoxClass:
      'border-rose-500/25 bg-rose-500/12 text-rose-600 dark:text-rose-300',
    dotClass: 'bg-rose-500',
    cardBorderAccent: 'border-l-4 border-l-rose-500',
    pillClass:
      'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
    activeFilterClass:
      'border-rose-500/50 bg-rose-500/15 text-rose-800 dark:text-rose-200 shadow-sm',
  },
  violet: {
    iconBoxClass:
      'border-violet-500/25 bg-violet-500/12 text-violet-700 dark:text-violet-300',
    dotClass: 'bg-violet-500',
    cardBorderAccent: 'border-l-4 border-l-violet-500',
    pillClass:
      'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300',
    activeFilterClass:
      'border-violet-500/50 bg-violet-500/15 text-violet-800 dark:text-violet-200 shadow-sm',
  },
  amber: {
    iconBoxClass:
      'border-amber-500/25 bg-amber-500/12 text-amber-700 dark:text-amber-300',
    dotClass: 'bg-amber-500',
    cardBorderAccent: 'border-l-4 border-l-amber-500',
    pillClass:
      'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300',
    activeFilterClass:
      'border-amber-500/50 bg-amber-500/15 text-amber-900 dark:text-amber-200 shadow-sm',
  },
  teal: {
    iconBoxClass:
      'border-teal-500/25 bg-teal-500/12 text-teal-700 dark:text-teal-300',
    dotClass: 'bg-teal-500',
    cardBorderAccent: 'border-l-4 border-l-teal-500',
    pillClass:
      'border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300',
    activeFilterClass:
      'border-teal-500/50 bg-teal-500/15 text-teal-800 dark:text-teal-200 shadow-sm',
  },
  sky: {
    iconBoxClass:
      'border-sky-500/25 bg-sky-500/12 text-sky-700 dark:text-sky-300',
    dotClass: 'bg-sky-500',
    cardBorderAccent: 'border-l-4 border-l-sky-500',
    pillClass:
      'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
    activeFilterClass:
      'border-sky-500/50 bg-sky-500/15 text-sky-800 dark:text-sky-200 shadow-sm',
  },
};

const ICON_TOKEN_TO_LUCIDE: Record<
  string,
  { icon: LucideIcon; tone: ServiceVisualTone }
> = {
  scissors: { icon: Scissors, tone: 'emerald' },
  scissor: { icon: Scissors, tone: 'emerald' },
  '✂️': { icon: Scissors, tone: 'emerald' },
  '💇': { icon: Scissors, tone: 'emerald' },
  '💈': { icon: Scissors, tone: 'emerald' },
  sparkles: { icon: Sparkles, tone: 'violet' },
  '✨': { icon: Sparkles, tone: 'teal' },
  palette: { icon: Palette, tone: 'rose' },
  '🎨': { icon: Palette, tone: 'rose' },
  '💄': { icon: Sparkles, tone: 'rose' },
  '💅': { icon: Sparkles, tone: 'amber' },
  '💎': { icon: Gem, tone: 'rose' },
  gem: { icon: Gem, tone: 'rose' },
  '👁️': { icon: Eye, tone: 'violet' },
  eye: { icon: Eye, tone: 'violet' },
  '💆': { icon: HeartHandshake, tone: 'sky' },
  '💆‍♀️': { icon: HeartHandshake, tone: 'sky' },
  '🧖': { icon: HeartHandshake, tone: 'sky' },
  '🧴': { icon: Droplets, tone: 'teal' },
  '🫧': { icon: Droplets, tone: 'teal' },
  droplets: { icon: Droplets, tone: 'teal' },
  '🧔': { icon: UserCheck, tone: 'sky' },
  user: { icon: UserCheck, tone: 'sky' },
  crown: { icon: Crown, tone: 'amber' },
  '👑': { icon: Crown, tone: 'amber' },
  '🌸': { icon: Flower2, tone: 'teal' },
  wand2: { icon: Wand2, tone: 'violet' },
  '🪄': { icon: Wand2, tone: 'violet' },
};

export function resolveServiceVisual(
  categoryName?: string | null,
  serviceName?: string | null,
  explicitIcon?: string | null,
): ServiceVisualTheme {
  const combined = `${categoryName || ''} ${serviceName || ''}`.toLowerCase();

  let tone: ServiceVisualTone = 'emerald';
  let icon: LucideIcon = Scissors;

  if (/package|combo|vip|senior|director/.test(combined)) {
    tone = 'amber';
    icon = Crown;
  } else if (/nail\s*art|extension|acrylic|gel\s*nail/.test(combined)) {
    tone = 'rose';
    icon = Gem;
  } else if (/manicure|pedicure|mani|pedi|nail/.test(combined)) {
    tone = 'amber';
    icon = Sparkles;
  } else if (/thread|lash|eyebrow|brow|eye/.test(combined)) {
    tone = 'violet';
    icon = Eye;
  } else if (/wax|laser|floral|herbal|hair\s*removal/.test(combined)) {
    tone = 'teal';
    icon = Flower2;
  } else if (/keratin|botox|smooth|rebond|cysteine|perm|straight|relaxer/.test(combined)) {
    tone = 'violet';
    icon = Wand2;
  } else if (/color|colour|dye|tint|foil|highlight|balayage|retouch|gloss/.test(combined)) {
    tone = 'rose';
    icon = Palette;
  } else if (/makeup|bridal|glam|draping/.test(combined)) {
    tone = 'rose';
    icon = Sparkles;
  } else if (/bleach|detan|de-tan|skin|facial|cleanup|clean\s*up|peel|hydra|wash|shampoo|scrub/.test(combined)) {
    tone = 'teal';
    icon = Droplets;
  } else if (/beard|shave|groom|moustache|mustache/.test(combined)) {
    tone = 'sky';
    icon = UserCheck;
  } else if (/massage|spa|therapy|relax|reflexology|head|body|polish/.test(combined)) {
    tone = 'sky';
    icon = HeartHandshake;
  }

  const cleanIcon = String(explicitIcon || '').trim();
  const mappedPreset = ICON_TOKEN_TO_LUCIDE[cleanIcon.toLowerCase()];
  if (mappedPreset && combined.trim() === '') {
    tone = mappedPreset.tone;
    icon = mappedPreset.icon;
  }

  // Render colorful Unicode emoji everywhere across menu & category badges (consistent with WhatsApp)
  const resolvedEmoji = formatCategoryIcon(
    cleanIcon || undefined,
    categoryName || serviceName || undefined,
  );
  const customEmoji = resolvedEmoji || null;

  return {
    tone,
    icon,
    customEmoji,
    ...TONE_STYLES[tone],
  };
}
