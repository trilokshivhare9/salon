export const MAX_SELECTED_SERVICES = 5;

export const AUDIENCE_OPTIONS = [
  { id: 'MALE', label: 'Men' },
  { id: 'FEMALE', label: 'Women' },
  { id: 'KIDS', label: 'Kids' },
];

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

export function formatPrice(amount) {
  const num = Number(amount) || 0;
  return `₹${num.toLocaleString('en-IN')}`;
}

export function formatDuration(minutes) {
  const m = Number(minutes) || 0;
  if (m < 60) return `${m} mins`;
  const hrs = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs} hr${hrs > 1 ? 's' : ''}`;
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

export function isSlotWithinMinutes(dateIso, hhmm, tz, thresholdMinutes = 15) {
  if (!dateIso || !hhmm || !hhmm.includes(':')) return false;
  try {
    const now = new Date();
    const todayIso = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz || 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
    if (dateIso !== todayIso) return false;

    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz || 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const curHour = parseInt(parts.find((p) => p.type === 'hour')?.value || '0', 10);
    const curMin = parseInt(parts.find((p) => p.type === 'minute')?.value || '0', 10);
    const [slotHour, slotMin] = hhmm.split(':').map((x) => parseInt(x, 10));
    const diff = slotHour * 60 + slotMin - (curHour * 60 + curMin);
    return diff > 0 && diff < thresholdMinutes;
  } catch {
    return false;
  }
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
    { key: 'morning', label: 'Morning', items: groups.morning },
    { key: 'afternoon', label: 'Afternoon', items: groups.afternoon },
    { key: 'evening', label: 'Evening', items: groups.evening },
  ].filter((g) => g.items.length > 0);
}
