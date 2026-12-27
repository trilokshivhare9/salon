import {
  Crown,
  Droplets,
  Flower2,
  HeartHandshake,
  Palette,
  Scissors,
  Sparkles,
  UserCheck,
  Wand2,
  type LucideIcon,
} from 'lucide-react';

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
  sparkles: { icon: Sparkles, tone: 'violet' },
  '✨': { icon: Sparkles, tone: 'violet' },
  palette: { icon: Palette, tone: 'rose' },
  '🎨': { icon: Palette, tone: 'rose' },
  '💄': { icon: Sparkles, tone: 'amber' },
  '💅': { icon: Sparkles, tone: 'rose' },
  '💆': { icon: HeartHandshake, tone: 'sky' },
  '💆‍♀️': { icon: HeartHandshake, tone: 'sky' },
  '🧴': { icon: Droplets, tone: 'teal' },
  droplets: { icon: Droplets, tone: 'teal' },
  '🧔': { icon: UserCheck, tone: 'sky' },
  user: { icon: UserCheck, tone: 'sky' },
  crown: { icon: Crown, tone: 'amber' },
  '👑': { icon: Crown, tone: 'amber' },
  '🌸': { icon: Flower2, tone: 'teal' },
  wand2: { icon: Wand2, tone: 'violet' },
};

export function resolveServiceVisual(
  categoryName?: string | null,
  serviceName?: string | null,
  explicitIcon?: string | null,
): ServiceVisualTheme {
  const combined = `${categoryName || ''} ${serviceName || ''}`.toLowerCase();

  let tone: ServiceVisualTone = 'emerald';
  let icon: LucideIcon = Scissors;

  if (/color|dye|tint|foil|highlight|balayage|bleach|retouch|gloss/.test(combined)) {
    tone = 'rose';
    icon = Palette;
  } else if (/reformation|perm|straight|smooth|keratin|relaxer|rebond|botox/.test(combined)) {
    tone = 'violet';
    icon = Wand2;
  } else if (/makeup|bridal|glam|lash|brow|nail|mani|pedi|lip|party/.test(combined)) {
    tone = 'amber';
    icon = Sparkles;
  } else if (/skin|facial|cleanup|peel|hydra|detan|wash|shampoo|scrub/.test(combined)) {
    tone = 'teal';
    icon = Droplets;
  } else if (/massage|spa|therapy|relax|reflexology|head/.test(combined)) {
    tone = 'sky';
    icon = HeartHandshake;
  } else if (/beard|shave|groom|moustache|mustache/.test(combined)) {
    tone = 'sky';
    icon = UserCheck;
  } else if (/vip|package|combo|senior|director/.test(combined)) {
    tone = 'amber';
    icon = Crown;
  } else if (/wax|thread|laser|floral|herbal/.test(combined)) {
    tone = 'teal';
    icon = Flower2;
  }

  const cleanIcon = String(explicitIcon || '').trim();
  const mappedPreset = ICON_TOKEN_TO_LUCIDE[cleanIcon.toLowerCase()];
  if (mappedPreset && combined.trim() === '') {
    tone = mappedPreset.tone;
    icon = mappedPreset.icon;
  }

  // Always prefer cohesive Lucide SVG vectors on menu cards when a known icon/preset emoji is stored.
  const customEmoji =
    cleanIcon && !mappedPreset && !cleanIcon.startsWith('<') ? cleanIcon : null;

  return {
    tone,
    icon,
    customEmoji,
    ...TONE_STYLES[tone],
  };
}
