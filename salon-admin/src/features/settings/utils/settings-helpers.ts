import QRCode from 'qrcode';
import { ENV } from '@/config/env';
import type {
  ParsedAddressParts,
  PasswordStrengthResult,
  PersonalProfileSalon,
  WhatsAppQrInfo,
} from '@/features/settings/types';

export function parseAddressParts(
  rawAddress?: string | null,
  existingCity?: string | null,
  existingState?: string | null,
): ParsedAddressParts {
  const addr = (rawAddress || '').trim();
  const pinMatch = addr.match(/\b(\d{6})\b/);
  const pincode = pinMatch ? pinMatch[1] : '';

  const cleaned = addr
    .replace(/\s*-\s*\d{6}\b/g, '')
    .replace(/\bPIN:\s*\d{6}\b/gi, '')
    .trim();

  let street = '';
  let landmark = '';

  if (cleaned.includes(',')) {
    const parts = cleaned
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    street = parts[0] || '';
    landmark = parts.slice(1).join(', ');
  } else {
    street = cleaned;
  }

  return {
    street,
    landmark,
    city: (existingCity || '').trim(),
    state: (existingState || '').trim(),
    pincode,
  };
}

export function composeAddressString(street: string, landmark: string): string {
  return [street.trim(), landmark.trim()].filter(Boolean).join(', ');
}

export function isRawGpsCoordinateUrl(url: string): boolean {
  const clean = (url || '').trim();
  if (!clean) return false;
  return (
    /(maps\.google\.com|google\.[a-z.]+\/maps)\/?\?q=-?\d+(\.\d+)?,-?\d+(\.\d+)?/i.test(
      clean,
    ) ||
    /^https?:\/\/(www\.)?google\.[a-z.]+\/maps\/@-?\d+(\.\d+)?,-?\d+(\.\d+)?/i.test(
      clean,
    )
  );
}

export function buildGoogleMapsDirectionsUrl(params: {
  latitude?: number | null;
  longitude?: number | null;
  googleMapsUrl?: string | null;
  addressParts?: Array<string | null | undefined>;
}): string {
  if (
    typeof params.latitude === 'number' &&
    typeof params.longitude === 'number' &&
    !Number.isNaN(params.latitude) &&
    !Number.isNaN(params.longitude)
  ) {
    return `https://www.google.com/maps/dir/?api=1&destination=${params.latitude},${params.longitude}`;
  }

  if (params.googleMapsUrl && params.googleMapsUrl.startsWith('http')) {
    return params.googleMapsUrl;
  }

  const query = (params.addressParts || [])
    .map((x) => (x || '').trim())
    .filter(Boolean)
    .join(', ');

  return query
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
    : '';
}

export function buildWhatsAppQrInfo(
  salon?: Partial<PersonalProfileSalon> | null,
  originOverride?: string,
): WhatsAppQrInfo {
  const s = salon || {};
  const slug = (s.slug || 'salon').trim();
  const origin = originOverride || ENV.publicBookingUrl;
  const bookingUrl = `${origin.replace(/\/+$/, '')}/#book/${slug}`;
  const salonCode = (s.salonCode || '').trim().toUpperCase();
  const mode = (s.whatsappMode || 'SHARED').toUpperCase();
  const isShared = mode !== 'DEDICATED';

  const displayDigits = (s.whatsappDisplayPhoneNumber || '').replace(/\D/g, '');
  let whatsappUrl = s.whatsappBookingUrl || '';

  if (!whatsappUrl && displayDigits.length >= 10) {
    const text = isShared && salonCode ? `Hi_${salonCode}` : 'Hi';
    whatsappUrl = `https://wa.me/${displayDigits}?text=${encodeURIComponent(text)}`;
  }

  const hasWaUrl = Boolean(whatsappUrl);
  const targetUrl = whatsappUrl || bookingUrl;
  const salonName = (s.name || 'our salon').trim();

  const shareText = hasWaUrl
    ? `Book your appointment with ${salonName} on WhatsApp: ${targetUrl}`
    : `Book your appointment with ${salonName} online: ${bookingUrl}`;

  return {
    isShared,
    mode,
    salonCode,
    bookingUrl,
    whatsappUrl,
    hasWaUrl,
    targetUrl,
    shareUrl: `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`,
    displayPhone: displayDigits
      ? `+${displayDigits}`
      : hasWaUrl
        ? 'Central WhatsApp'
        : 'Not linked yet',
    step2Text: isShared && salonCode ? `Send "Hi_${salonCode}"` : 'Send "Hi"',
    badgeLabel: isShared
      ? salonCode
        ? `Central Bot • #${salonCode}`
        : 'Central Shared Bot'
      : displayDigits
        ? `Dedicated Bot (+${displayDigits})`
        : 'Dedicated Bot',
  };
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const minLengthMet = password.length >= 8;
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);

  if (!password) {
    return {
      score: 0,
      label: 'Enter a password',
      tone: 'neutral',
      minLengthMet: false,
      hasUppercaseOrDigit: false,
      hasSymbol: false,
    };
  }

  let rawScore = 0;
  if (minLengthMet) rawScore += 1;
  if (hasLower && (hasUpper || hasDigit)) rawScore += 1;
  if (hasDigit && (hasUpper || hasSymbol)) rawScore += 1;
  if (password.length >= 12 && hasSymbol) rawScore += 1;

  const score = Math.min(4, Math.max(1, rawScore)) as 1 | 2 | 3 | 4;
  if (!minLengthMet || score === 1) {
    return {
      score: 1,
      label: minLengthMet ? 'Weak — add numbers or capitals' : 'Too short (min 8 chars)',
      tone: 'rose',
      minLengthMet,
      hasUppercaseOrDigit: hasUpper || hasDigit,
      hasSymbol,
    };
  }
  if (score === 2) {
    return {
      score: 2,
      label: 'Fair — add a symbol for stronger protection',
      tone: 'amber',
      minLengthMet,
      hasUppercaseOrDigit: hasUpper || hasDigit,
      hasSymbol,
    };
  }
  if (score === 3) {
    return {
      score: 3,
      label: 'Good password',
      tone: 'brand',
      minLengthMet,
      hasUppercaseOrDigit: hasUpper || hasDigit,
      hasSymbol,
    };
  }
  return {
    score: 4,
    label: 'Strong password',
    tone: 'brand',
    minLengthMet,
    hasUppercaseOrDigit: hasUpper || hasDigit,
    hasSymbol,
  };
}

export function validateBookingPolicyInput(input: {
  maxAdvanceDays: number;
  cancelWindowHours: number;
}): { valid: boolean; message?: string } {
  if (
    !Number.isInteger(input.maxAdvanceDays) ||
    input.maxAdvanceDays < 1 ||
    input.maxAdvanceDays > 90
  ) {
    return {
      valid: false,
      message: 'Advance booking window must be between 1 and 90 days.',
    };
  }
  if (
    !Number.isInteger(input.cancelWindowHours) ||
    input.cancelWindowHours < 0 ||
    input.cancelWindowHours > 72
  ) {
    return {
      valid: false,
      message: 'Cancellation notice window must be between 0 and 72 hours.',
    };
  }
  return { valid: true };
}

export async function generateQrDataUrl(targetUrl: string, size = 320): Promise<string> {
  return QRCode.toDataURL(targetUrl || 'https://styleslot.in', {
    width: size,
    margin: 1,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
    errorCorrectionLevel: 'M',
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function generateStandeePosterPngBlob(params: {
  salonName: string;
  locationText: string;
  phoneText?: string;
  waInfo: WhatsAppQrInfo;
}): Promise<Blob> {
  const qrDataUrl = await generateQrDataUrl(params.waInfo.targetUrl, 600);
  const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('QR image decode failed'));
    img.src = qrDataUrl;
  });

  const W = 1240;
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Outer card frame
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 42, 42, W - 84, H - 84, 34);
  ctx.stroke();

  // Top emerald pill
  ctx.fillStyle = '#109648';
  drawRoundedRect(ctx, W / 2 - 280, 96, 560, 58, 29);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BOOK IN 20 SECONDS ON WHATSAPP', W / 2, 133);

  // Salon Name
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 70px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(params.salonName.slice(0, 26), W / 2, 240);

  // Meta row
  ctx.fillStyle = '#475569';
  ctx.font = '600 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const meta = [params.locationText, params.phoneText].filter(Boolean).join('   •   ');
  if (meta) {
    ctx.fillText(meta.slice(0, 80), W / 2, 296);
  }

  // QR Box
  const qrBoxSize = 620;
  const qrBoxX = (W - qrBoxSize) / 2;
  const qrBoxY = 360;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#109648';
  ctx.lineWidth = 6;
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 36);
  ctx.fill();
  ctx.stroke();
  ctx.drawImage(qrImg, qrBoxX + 45, qrBoxY + 45, qrBoxSize - 90, qrBoxSize - 90);

  // Scan badge
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, W / 2 - 310, 1024, 620, 52, 26);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#334155';
  ctx.font = '800 21px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('SCAN WITH PHONE CAMERA OR GOOGLE LENS', W / 2, 1057);

  // Code pill
  ctx.fillStyle = '#eaf7ef';
  ctx.strokeStyle = '#ccebd8';
  drawRoundedRect(ctx, W / 2 - 220, 1100, 440, 62, 31);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1b6b3e';
  ctx.font = '800 30px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(
    params.waInfo.salonCode
      ? `Salon Code: #${params.waInfo.salonCode}`
      : 'Direct WhatsApp Booking',
    W / 2,
    1141,
  );

  // Direct link strip
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#e2e8f0';
  drawRoundedRect(ctx, 96, 1196, W - 192, 126, 22);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 32px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(
    params.waInfo.hasWaUrl
      ? `WhatsApp Booking: ${params.waInfo.displayPhone}`
      : 'Online Booking Link',
    W / 2,
    1248,
  );
  ctx.fillStyle = '#475569';
  ctx.font = '600 24px ui-monospace, Menlo, monospace';
  ctx.fillText(params.waInfo.targetUrl.slice(0, 64), W / 2, 1294);

  // 3 step cards
  const steps = [
    { title: '1. Scan QR', sub: 'Open phone camera', color: '#0f172a' },
    { title: `2. ${params.waInfo.step2Text}`, sub: 'Opens WhatsApp bot', color: '#109648' },
    { title: '3. Book Slot', sub: 'Pick service & stylist', color: '#0f172a' },
  ];
  const gap = 24;
  const cardW = (W - 192 - gap * 2) / 3;
  steps.forEach((st, idx) => {
    const cx = 96 + idx * (cardW + gap);
    const cy = 1356;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, cx, cy, cardW, 182, 22);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = st.color;
    ctx.font = '800 25px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(st.title, cx + cardW / 2, cy + 78);
    ctx.fillStyle = '#64748b';
    ctx.font = '600 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(st.sub, cx + cardW / 2, cy + 122);
  });

  // Footer
  ctx.fillStyle = '#64748b';
  ctx.font = '600 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('Zero App Downloads  •  Powered by StyleSlot', W / 2, 1648);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png'),
  );
  if (!blob) throw new Error('Unable to export PNG standee');
  return blob;
}
