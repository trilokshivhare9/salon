export function getLocalIsoDate(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTime12h(input: string | Date | null | undefined): string {
  if (!input) return '--';
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) return '--';
    return input.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  }

  const trimmed = String(input).trim();
  const hhmm = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (hhmm) {
    const h = Number(hhmm[1]);
    const m = hhmm[2];
    const ampm = h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 || 12;
    return `${hour12}:${m} ${ampm}`;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

/**
 * Returns local HH:mm rounded up to next 5-minute mark for instant walk-in booking.
 */
export function getNextWalkInTimeHHmm(now = new Date()): string {
  const copy = new Date(now.getTime());
  const mins = copy.getMinutes();
  const rounded = Math.ceil(mins / 5) * 5;
  copy.setMinutes(rounded, 0, 0);
  const h = String(copy.getHours()).padStart(2, '0');
  const m = String(copy.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}
