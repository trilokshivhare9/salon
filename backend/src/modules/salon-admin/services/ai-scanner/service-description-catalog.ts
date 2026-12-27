export interface MarketServiceDescriptionInput {
  name: string;
  category?: string;
  targetGender?: string;
  durationMinutes?: number;
}

interface RuleEntry {
  keywords: string[];
  describe: (input: { name: string; gender: string; duration: number }) => string;
}

const MARKET_SERVICE_RULES: RuleEntry[] = [
  {
    keywords: ['haircut & beard', 'haircut and beard', 'cut & shave', 'cut and shave', 'grooming combo', 'hair + beard'],
    describe: () => 'Precision haircut, hair wash, crisp beard shaping, and clean styling set.',
  },
  {
    keywords: ['haircut', 'hair cut', 'layers', 'step cut', 'bob cut', 'fade', 'undercut', 'trim'],
    describe: ({ name, gender }) => {
      if (name.includes('beard') || name.includes('mustache')) {
        return 'Neat beard trimming and razor line-up finished with soothing skin lotion.';
      }
      if (gender === 'FEMALE') {
        return 'Hair wash, precision haircut tailored to your style, and blow-dry set finish.';
      }
      if (gender === 'MALE') {
        return 'Precision haircut, refreshing hair wash, and clean hair setting.';
      }
      if (gender === 'KIDS') {
        return 'Gentle, comfortable kids haircut with neat comb and hair setting.';
      }
      return 'Consultation, hair wash, precision haircut, and clean blow-dry set finish.';
    },
  },
  {
    keywords: ['hair wash', 'wash & blow', 'blow dry', 'blowdry', 'ironing', 'straightening', 'curls', 'tongs', 'hair styling', 'hair set'],
    describe: ({ name }) => {
      if (name.includes('wash') && !name.includes('blow') && !name.includes('dry')) {
        return 'Deep cleansing shampoo wash, nourishing conditioner rinse, and gentle towel dry.';
      }
      if (name.includes('iron') || name.includes('curl') || name.includes('tong')) {
        return 'Heat-protectant prep with sleek straightening or curls and lasting hair set.';
      }
      return 'Cleansing hair wash, conditioning rinse, and smooth blow-dry hair set.';
    },
  },
  {
    keywords: ['beard spa', 'beard', 'shave', 'mustache'],
    describe: ({ name }) => {
      if (name.includes('shave')) {
        return 'Hot towel soften, smooth clean shave, and calming aftershave balm.';
      }
      if (name.includes('spa') || name.includes('color')) {
        return 'Beard cleanse, nourishing conditioning treatment, sharp trim, and balm finish.';
      }
      return 'Warm towel prep, sharp beard shaping, razor line-up, and soothing beard balm.';
    },
  },
  {
    keywords: ['root touch', 'touch up', 'touch-up', 'grey coverage'],
    describe: () => 'Seamless grey coverage along roots and parting with conditioning wash and set.',
  },
  {
    keywords: ['balayage', 'ombre', 'highlights', 'streaks', 'global color', 'hair color', 'hair colour', 'fashion color'],
    describe: ({ name }) => {
      if (name.includes('highlight') || name.includes('balayage') || name.includes('streak') || name.includes('ombre')) {
        return 'Custom dimensional hair coloring with protective care, conditioning wash, and blow-dry.';
      }
      return 'Rich ammonia-safe hair coloring, nourishing wash rinse, and smooth blow-dry finish.';
    },
  },
  {
    keywords: ['keratin', 'botox', 'smoothening', 'rebonding', 'cysteine', 'nanoplastia'],
    describe: () => 'Frizz-control smoothing treatment, heat lock sealing, wash, and silky straight finish.',
  },
  {
    keywords: ['hair spa', 'protein spa', 'dandruff', 'hair fall', 'hairfall', 'scalp treatment'],
    describe: ({ name }) => {
      if (name.includes('dandruff') || name.includes('scalp')) {
        return 'Clarifying scalp cleanse, soothing massage, steam therapy, and gentle wash finish.';
      }
      return 'Nourishing cream massage, gentle steam therapy, hair wash, and smooth blow-dry.';
    },
  },
  {
    keywords: ['head massage', 'oil massage', 'champi'],
    describe: () => 'Relaxing warm oil scalp, neck, and shoulder massage for stress relief.',
  },
  {
    keywords: ['clean up', 'cleanup', 'de-tan', 'detan', 'tan removal'],
    describe: ({ name }) => {
      if (name.includes('tan')) {
        return 'Gentle skin cleanse, de-tan brightening pack, light massage, and soothing moisturizer.';
      }
      return 'Pore cleansing, gentle exfoliation, blackhead removal, and calming face mask.';
    },
  },
  {
    keywords: ['facial', 'hydra', 'o3+', 'gold', 'diamond', 'fruit', 'brightening'],
    describe: () => 'Deep cleansing, gentle scrub, relaxing facial massage, glow pack, and moisturizer.',
  },
  {
    keywords: ['bleach'],
    describe: () => 'Skin-safe cream bleach application with calming pre-care and cooling soothing gel.',
  },
  {
    keywords: ['threading', 'eyebrow', 'upper lip', 'forehead', 'chin'],
    describe: () => 'Clean precision facial threading and shaping finished with soothing cooling gel.',
  },
  {
    keywords: ['rica', 'wax', 'waxing', 'underarm', 'full arms', 'full legs', 'bikini'],
    describe: ({ name }) => {
      if (name.includes('rica') || name.includes('peel')) {
        return 'Gentle low-heat Italian wax hair removal with soothing post-wax skin oil.';
      }
      return 'Hygienic wax hair removal finished with cooling aloe soothing lotion.';
    },
  },
  {
    keywords: ['pedicure'],
    describe: ({ name }) => {
      if (name.includes('spa') || name.includes('crystal')) {
        return 'Warm soak, heel scrub, cuticle care, mud mask, relaxing foot massage, and polish.';
      }
      return 'Warm foot soak, nail shaping, heel scrub, relaxing massage, and polish finish.';
    },
  },
  {
    keywords: ['manicure'],
    describe: ({ name }) => {
      if (name.includes('spa') || name.includes('crystal')) {
        return 'Hand soak, cuticle care, exfoliating scrub, mask, relaxing hand massage, and polish.';
      }
      return 'Nail trim and shaping, cuticle care, hand massage, and clean nail polish.';
    },
  },
  {
    keywords: ['nail extension', 'gel polish', 'nail art', 'acrylic'],
    describe: () => 'Nail prep and shaping with long-lasting chip-free gel finish and cuticle oil.',
  },
  {
    keywords: ['bridal', 'bride', 'party makeup', 'engagement', 'reception', 'hd makeup', 'airbrush', 'makeup', 'groom'],
    describe: ({ name }) => {
      if (name.includes('bridal') || name.includes('bride') || name.includes('engagement')) {
        return 'Skin prep, long-wear HD bridal makeup, custom hairstyling, and outfit draping.';
      }
      if (name.includes('groom')) {
        return 'Skin cleanup, sharp beard grooming, natural matte base finish, and hair setting.';
      }
      return 'Skin prep, long-lasting event makeup look, hairstyling, and clean draping finish.';
    },
  },
  {
    keywords: ['saree draping', 'draping'],
    describe: () => 'Neat pleating, pin-setting, and comfortable outfit draping for a crisp hold.',
  },
  {
    keywords: ['body polish', 'body scrub', 'body massage', 'full body spa'],
    describe: () => 'Full-body exfoliating scrub or massage to relax muscles and refresh skin.',
  },
  {
    keywords: ['massage'],
    describe: () => 'Relaxing tension-relief massage using soothing oils for comfort and recovery.',
  },
];

/**
 * Generates an accurate, customer-friendly description for any salon service based on
 * real-world Indian/unisex service menu standards. Used both as instant deterministic fallback
 * and for missing menu-scan descriptions.
 */
export function buildMarketServiceDescription(input: MarketServiceDescriptionInput): string {
  const cleanName = String(input.name || '').trim();
  const cleanCategory = String(input.category || '').trim();
  const gender = String(input.targetGender || 'UNISEX').toUpperCase();
  const duration = Number(input.durationMinutes) || 30;
  const lowerName = cleanName.toLowerCase();
  const lowerCategory = cleanCategory.toLowerCase();

  // Prioritize service name matches before category fallback (e.g. "Rica Waxing" in "Waxing & Threading")
  if (lowerName) {
    for (const rule of MARKET_SERVICE_RULES) {
      if (rule.keywords.some((kw) => lowerName.includes(kw))) {
        return rule.describe({ name: lowerName, gender, duration });
      }
    }
  }

  if (lowerCategory) {
    for (const rule of MARKET_SERVICE_RULES) {
      if (rule.keywords.some((kw) => lowerCategory.includes(kw))) {
        return rule.describe({ name: lowerName || lowerCategory, gender, duration });
      }
    }
  }

  const label = cleanName || cleanCategory || 'salon';
  return `Professional ${label} session with consultation, clean prep, and neat finishing care.`;
}
