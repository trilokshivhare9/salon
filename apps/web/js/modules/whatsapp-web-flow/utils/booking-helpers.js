export const MAX_SELECTED_SERVICES = 5;

export const QUICK_SLOT_WINDOW_MINUTES = 15;

export const AUDIENCE_OPTIONS = [
  { id: 'MALE', label: 'Men', badge: '👨' },
  { id: 'FEMALE', label: 'Women', badge: '👩' },
  { id: 'KIDS', label: 'Kids', badge: '🧒' },
];

export function formatSalonDisplayName(rawName) {
  const clean = String(rawName || 'StyleSlot Salon').trim();
  if (!clean) return 'StyleSlot Salon';
  if (clean === clean.toLowerCase()) {
    return clean.replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return clean;
}

export function formatFirstName(rawName) {
  const clean = String(rawName || '').trim();
  if (!clean) return 'Stylist';
  return clean.split(/\s+/)[0];
}

export function getCategoryColorTone(categoryName) {
  const n = String(categoryName || '').toLowerCase();
  if (/package|combo|special|vip|offer|manicure|pedicure|nail/.test(n)) return 'amber';
  if (/color|colour|dye|highlight|tint|makeup|bridal/.test(n)) return 'rose';
  if (/keratin|botox|smooth|rebond|thread|lash|eye|brow/.test(n)) return 'violet';
  if (/beard|shave|groom|massage|spa|relax/.test(n)) return 'sky';
  if (/bleach|detan|de-tan|skin|facial|cleanup|peel|hydra|wash|body/.test(n)) return 'teal';
  return 'emerald';
}

export function computeEndTime12h(startTimeHhmm, durationMinutes) {
  if (!startTimeHhmm || !startTimeHhmm.includes(':')) return '';
  const [hStr, mStr] = startTimeHhmm.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return '';
  const total = (h * 60 + m + (Number(durationMinutes) || 30)) % (24 * 60);
  const endH = String(Math.floor(total / 60)).padStart(2, '0');
  const endM = String(total % 60).padStart(2, '0');
  return formatTime12h(`${endH}:${endM}`);
}

export function formatCategoryLabel(rawName) {
  const clean = String(rawName || 'General').trim();
  if (clean === clean.toUpperCase() && /[A-Z]/.test(clean)) {
    return clean
      .toLowerCase()
      .replace(/\band\b/g, '&')
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return clean;
}

const CATEGORY_KEYWORD_EMOJIS = {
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

export function guessCategoryEmoji(name) {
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

export function formatCategoryEmoji(rawIcon, fallbackName) {
  const str = String(rawIcon || '').trim();
  if (!str) return guessCategoryEmoji(fallbackName);
  const lower = str.toLowerCase();
  if (lower in CATEGORY_KEYWORD_EMOJIS) return CATEGORY_KEYWORD_EMOJIS[lower];
  if (str.startsWith('<') || /^[a-z0-9_-\s]+$/i.test(str)) {
    return guessCategoryEmoji(fallbackName);
  }
  return str;
}

export function formatPrice(amount) {
  const num = Number(amount) || 0;
  return `₹${num.toLocaleString('en-IN')}`;
}

export function formatDuration(minutes) {
  const m = Number(minutes) || 0;
  if (m < 60) return `${m}m`;
  const hrs = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

export function formatTime12h(hhmm) {
  if (!hhmm || !hhmm.includes(':')) return hhmm || '';
  const [hStr, mStr] = hhmm.split(':');
  const h = parseInt(hStr, 10);
  if (Number.isNaN(h)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${suffix}`;
}

export function getMinutesUntilSlot(dateIso, hhmm, tz, now = new Date()) {
  if (!dateIso || !hhmm || !hhmm.includes(':')) return null;
  try {
    const todayIso = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz || 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
    if (dateIso !== todayIso) return null;

    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz || 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const rawHour = parseInt(parts.find((p) => p.type === 'hour')?.value || '0', 10);
    const curHour = rawHour === 24 ? 0 : rawHour;
    const curMin = parseInt(parts.find((p) => p.type === 'minute')?.value || '0', 10);
    const [slotHour, slotMin] = hhmm.split(':').map((x) => parseInt(x, 10));
    if (Number.isNaN(slotHour) || Number.isNaN(slotMin)) return null;
    return slotHour * 60 + slotMin - (curHour * 60 + curMin);
  } catch {
    return null;
  }
}

export function isSlotWithinMinutes(
  dateIso,
  hhmm,
  tz,
  thresholdMinutes = QUICK_SLOT_WINDOW_MINUTES,
  now = new Date(),
) {
  const diff = getMinutesUntilSlot(dateIso, hhmm, tz, now);
  if (diff === null) return false;
  return diff > 0 && diff <= thresholdMinutes;
}

/**
 * Separates immediate walk-in / quick slots (<= 15 mins from now on Today)
 * from scheduled advance slots so customers are never confused between
 * instant confirmation vs 5-minute salon desk confirmation.
 */
export function splitQuickAndStandardSlots(
  slots = [],
  dateIso,
  tz,
  thresholdMinutes = QUICK_SLOT_WINDOW_MINUTES,
  now = new Date(),
) {
  const quickSlots = [];
  const standardSlots = [];

  for (const slot of slots) {
    const minsLeft = getMinutesUntilSlot(dateIso, slot.startTime, tz, now);
    if (minsLeft !== null && minsLeft > 0 && minsLeft <= thresholdMinutes) {
      quickSlots.push({ ...slot, minsLeft });
    } else {
      standardSlots.push(slot);
    }
  }

  return { quickSlots, standardSlots };
}

export function resolveAvailableGenders(salon) {
  if (Array.isArray(salon?.availableGenders) && salon.availableGenders.length > 0) {
    return salon.availableGenders;
  }
  const set = new Set((salon?.services || []).map((s) => s.targetGender || 'UNISEX'));
  const list = [];
  if (set.has('MALE') || set.has('UNISEX')) list.push('MALE');
  if (set.has('FEMALE') || set.has('UNISEX')) list.push('FEMALE');
  if (set.has('KIDS')) list.push('KIDS');
  return list;
}

export function isServiceAllowedForAudience(serviceGender, audience) {
  if (!audience) return false;
  if (audience === 'MALE') return serviceGender === 'MALE' || serviceGender === 'UNISEX';
  if (audience === 'FEMALE') return serviceGender === 'FEMALE' || serviceGender === 'UNISEX';
  if (audience === 'KIDS') return serviceGender === 'KIDS';
  return false;
}

export function buildDateOptions(timezone, maxAdvanceDays = 3) {
  const days = [];
  const tz = timezone || 'Asia/Kolkata';
  const count = Math.max(1, Math.min(Number(maxAdvanceDays) || 3, 14));
  const now = new Date();

  const isoFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const weekdayFmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' });
  const dayNumFmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, day: 'numeric' });
  const monthFmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, month: 'short' });

  for (let i = 0; i < count; i++) {
    const dt = new Date(now.getTime() + i * 24 * 60 * 60 * 1000);
    days.push({
      iso: isoFmt.format(dt),
      dayLabel: i === 0 ? 'Today' : i === 1 ? 'Tmrw' : weekdayFmt.format(dt),
      dateLabel: `${dayNumFmt.format(dt)} ${monthFmt.format(dt)}`,
    });
  }
  return days;
}

export function groupSlotsByPeriod(slots = []) {
  const groups = {
    morning: [],
    afternoon: [],
    evening: [],
  };
  for (const s of slots) {
    const [hStr] = String(s.startTime || '').split(':');
    const h = parseInt(hStr, 10);
    if (Number.isNaN(h)) continue;
    if (h < 12) groups.morning.push(s);
    else if (h < 17) groups.afternoon.push(s);
    else groups.evening.push(s);
  }
  return [
    { key: 'morning', label: 'Morning', icon: 'sun', items: groups.morning },
    { key: 'afternoon', label: 'Afternoon', icon: 'cloud-sun', items: groups.afternoon },
    { key: 'evening', label: 'Evening', icon: 'moon', items: groups.evening },
  ].filter((g) => g.items.length > 0);
}
