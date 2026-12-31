import QRCode from 'qrcode';
import { ENV } from '@/config/env';
import type { SalonProfile } from '@/features/desk/types';

export interface SalonQrTarget {
  targetUrl: string;
  whatsappUrl: string | null;
  bookingFallbackUrl: string;
  salonCode: string;
  displayPhone: string;
  mode: string;
}

export function resolveSalonQrTarget(profile: SalonProfile | null | undefined): SalonQrTarget {
  const slug = profile?.slug || 'salon';
  const salonCode = (profile?.salonCode || '').trim().toUpperCase();
  const mode = profile?.whatsappMode || 'SHARED';
  const displayDigits = (profile?.whatsappDisplayPhoneNumber || '').replace(/\D/g, '');
  const bookingFallbackUrl = `${ENV.landingUrl}/book/${slug}`;

  let whatsappUrl = profile?.whatsappBookingUrl || null;
  if (!whatsappUrl && displayDigits.length >= 10) {
    const text = mode !== 'DEDICATED' && salonCode ? `Hi ${salonCode}` : 'Hi';
    whatsappUrl = `https://wa.me/${displayDigits}?text=${encodeURIComponent(text)}`;
  }

  return {
    targetUrl: whatsappUrl || bookingFallbackUrl,
    whatsappUrl,
    bookingFallbackUrl,
    salonCode,
    displayPhone: displayDigits ? `+${displayDigits}` : 'Central WhatsApp',
    mode,
  };
}

export async function generateQrDataUrl(targetUrl: string): Promise<string> {
  return QRCode.toDataURL(targetUrl, {
    width: 360,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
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

function drawCornerBrackets(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  len: number,
  radius: number,
  color: string,
  lineWidth = 7,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Top-left
  ctx.beginPath();
  ctx.moveTo(x, y + len);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.lineTo(x + len, y);
  ctx.stroke();

  // Top-right
  ctx.beginPath();
  ctx.moveTo(x + w - len, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + len);
  ctx.stroke();

  // Bottom-left
  ctx.beginPath();
  ctx.moveTo(x, y + h - len);
  ctx.lineTo(x, y + h - radius);
  ctx.arcTo(x, y + h, x + radius, y + h, radius);
  ctx.lineTo(x + len, y + h);
  ctx.stroke();

  // Bottom-right
  ctx.beginPath();
  ctx.moveTo(x + w - len, y + h);
  ctx.lineTo(x + w - radius, y + h);
  ctx.arcTo(x + w, y + h, x + w, y + h - radius, radius);
  ctx.lineTo(x + w, y + h - len);
  ctx.stroke();

  ctx.restore();
}

function fitTextWithEllipsis(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  const clean = text.trim();
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let clipped = clean;
  while (clipped.length > 3 && ctx.measureText(`${clipped}...`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}...`;
}

function formatSalonPosterName(raw: string | null | undefined): string {
  const clean = String(raw || 'StyleSlot Salon').trim();
  if (!clean) return 'StyleSlot Salon';
  return clean.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

function formatSalonLocationLine(
  address: string | null | undefined,
  city: string | null | undefined,
): string {
  const addr = String(address || '').trim();
  const c = String(city || '').trim();
  if (addr && c) {
    if (addr.toLowerCase().includes(c.toLowerCase())) {
      return addr;
    }
    return `${addr}, ${c}`;
  }
  return addr || c || 'Scan to pick your stylist & time slot';
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(' ');
        lines.push(fitTextWithEllipsis(ctx, rest, maxWidth));
        return lines;
      }
    }
  }
  lines.push(fitTextWithEllipsis(ctx, current, maxWidth));
  return lines;
}

/**
 * Renders an A5/A4 studio counter poster PNG as a data URL so both live preview
 * and downloaded file output are 100% identical.
 */
export async function renderSalonPosterDataUrl(profile: SalonProfile): Promise<string> {
  const info = resolveSalonQrTarget(profile);
  const w = 1240;
  const h = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');

  const fontStack = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const monoStack = 'ui-monospace, SFMono-Regular, Menlo, Monaco, monospace';

  // 1. Studio neutral background with subtle emerald + champagne ambient washes
  ctx.fillStyle = '#F6FAF7';
  ctx.fillRect(0, 0, w, h);

  const topWash = ctx.createRadialGradient(w * 0.85, h * 0.12, 40, w * 0.85, h * 0.12, 680);
  topWash.addColorStop(0, 'rgba(16, 150, 72, 0.10)');
  topWash.addColorStop(1, 'rgba(16, 150, 72, 0)');
  ctx.fillStyle = topWash;
  ctx.fillRect(0, 0, w, h);

  const bottomWash = ctx.createRadialGradient(w * 0.15, h * 0.88, 30, w * 0.15, h * 0.88, 620);
  bottomWash.addColorStop(0, 'rgba(245, 158, 11, 0.09)');
  bottomWash.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = bottomWash;
  ctx.fillRect(0, 0, w, h);

  // Outer editorial studio frame border
  drawRoundedRect(ctx, 32, 32, w - 64, h - 64, 44);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#CBEAD5';
  ctx.stroke();

  drawRoundedRect(ctx, 48, 48, w - 96, h - 96, 34);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#E4EFE8';
  ctx.stroke();

  // 2. Hero Emerald Studio Header Card
  const hdrX = 78;
  const hdrY = 70;
  const hdrW = w - 156;
  const hdrH = 304;

  ctx.save();
  ctx.shadowColor = 'rgba(6, 78, 59, 0.18)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 12;
  drawRoundedRect(ctx, hdrX, hdrY, hdrW, hdrH, 34);
  const hdrGrad = ctx.createLinearGradient(hdrX, hdrY, hdrX + hdrW, hdrY + hdrH);
  hdrGrad.addColorStop(0, '#064E3B');
  hdrGrad.addColorStop(0.55, '#0C7C3B');
  hdrGrad.addColorStop(1, '#109648');
  ctx.fillStyle = hdrGrad;
  ctx.fill();
  ctx.restore();

  // Subtle decorative sheen circles clipped inside header card
  ctx.save();
  drawRoundedRect(ctx, hdrX, hdrY, hdrW, hdrH, 34);
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.beginPath();
  ctx.arc(hdrX + hdrW - 70, hdrY + 35, 190, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(hdrX + 60, hdrY + hdrH + 10, 145, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Top gold/emerald eyebrow pill
  drawRoundedRect(ctx, w / 2 - 220, hdrY + 28, 440, 42, 21);
  ctx.fillStyle = 'rgba(6, 46, 34, 0.58)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.6)';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FDE68A';
  ctx.font = `800 20px ${fontStack}`;
  ctx.fillText('WHATSAPP CHAIR BOOKING', w / 2, hdrY + 56);

  // Salon name (title-cased cleanly while preserving BrandCase like StyleSlot)
  const salonName = formatSalonPosterName(profile.name);
  const titleFontSize = salonName.length > 26 ? 48 : salonName.length > 18 ? 58 : 66;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${titleFontSize}px ${fontStack}`;
  ctx.fillText(fitTextWithEllipsis(ctx, salonName, hdrW - 90), w / 2, hdrY + 148);

  // Gold accent divider rule
  drawRoundedRect(ctx, w / 2 - 58, hdrY + 174, 116, 5, 2.5);
  ctx.fillStyle = '#FBBF24';
  ctx.fill();

  // Location subtitle (deduplicated city + clean 1-2 line center wrap)
  const locText = formatSalonLocationLine(profile.address, profile.city);
  ctx.fillStyle = '#D1FAE5';
  ctx.font = `600 25px ${fontStack}`;
  const locLines = wrapLines(ctx, locText, hdrW - 120, 2);
  if (locLines.length <= 1) {
    ctx.fillText(locLines[0] || '', w / 2, hdrY + 238);
  } else {
    ctx.fillText(locLines[0], w / 2, hdrY + 224);
    ctx.fillText(locLines[1], w / 2, hdrY + 258);
  }

  // 3. Elevated Center QR Standee Card
  const cardX = 170;
  const cardY = 408;
  const cardW = w - 340;
  const cardH = 876;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 16;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 40);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 40);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#B7E4C7';
  ctx.stroke();

  // High-visibility Book Slot headline right above QR
  ctx.fillStyle = '#064E3B';
  ctx.font = `800 44px ${fontStack}`;
  ctx.fillText('Scan QR to Book Your Slot', w / 2, cardY + 66);

  ctx.fillStyle = '#059669';
  ctx.font = `700 22px ${fontStack}`;
  ctx.fillText('Point phone camera or WhatsApp scanner below', w / 2, cardY + 104);

  // Larger Framed QR Container + Designer Corner Brackets
  const frameSize = 590;
  const frameX = (w - frameSize) / 2;
  const frameY = cardY + 132;

  drawRoundedRect(ctx, frameX, frameY, frameSize, frameSize, 28);
  ctx.fillStyle = '#F9FCFA';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#E2EFE7';
  ctx.stroke();

  drawCornerBrackets(ctx, frameX - 4, frameY - 4, frameSize + 8, frameSize + 8, 50, 30, '#109648', 7);

  const qrSize = 540;
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, info.targetUrl, {
    width: qrSize,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });
  ctx.drawImage(qrCanvas, (w - qrSize) / 2, frameY + (frameSize - qrSize) / 2, qrSize, qrSize);

  // Tight balanced code / send-instruction capsule inside QR card
  const pillW = info.salonCode ? 600 : 560;
  const pillH = 74;
  const pillX = (w - pillW) / 2;
  const pillY = cardY + cardH - 104;

  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 37);
  ctx.fillStyle = '#ECFDF5';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#A7F3D0';
  ctx.stroke();

  if (info.salonCode) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#065F46';
    ctx.font = `700 26px ${fontStack}`;
    ctx.fillText(`Send "Hi ${info.salonCode}"`, pillX + 34, pillY + 46);

    const badgeW = 276;
    const badgeH = 50;
    const badgeX = pillX + pillW - badgeW - 12;
    const badgeY = pillY + 12;
    drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 25);
    ctx.fillStyle = '#0C7C3B';
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 25px ${monoStack}`;
    ctx.fillText(`CODE: ${info.salonCode}`, badgeX + badgeW / 2, badgeY + 34);
  } else {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#065F46';
    ctx.font = `700 26px ${fontStack}`;
    ctx.fillText('Tap link after scan to book on WhatsApp', w / 2, pillY + 46);
  }

  // 4. 3-Step Visual Booking Strip
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0F172A';
  ctx.font = `800 30px ${fontStack}`;
  ctx.fillText('Book Your Chair in 3 Quick Steps', w / 2, 1344);

  const steps = [
    {
      num: '1',
      badgeBg: '#109648',
      title: 'Scan QR',
      sub: 'Opens WhatsApp',
      cardBg: '#FFFFFF',
      border: '#D1FAE5',
    },
    {
      num: '2',
      badgeBg: '#0C7C3B',
      title: 'Tap Send',
      sub: info.salonCode ? `Auto-filled "Hi ${info.salonCode}"` : 'Auto-filled "Hi"',
      cardBg: '#FFFFFF',
      border: '#D1FAE5',
    },
    {
      num: '3',
      badgeBg: '#D97706',
      title: 'Pick Slot',
      sub: 'Service, stylist & time',
      cardBg: '#FFFBEB',
      border: '#FDE68A',
    },
  ];

  const colGap = 28;
  const startX = 96;
  const stepW = (w - startX * 2 - colGap * 2) / 3;
  const stepY = 1378;
  const stepH = 186;

  steps.forEach((st, idx) => {
    const sx = startX + idx * (stepW + colGap);
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.04)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    drawRoundedRect(ctx, sx, stepY, stepW, stepH, 24);
    ctx.fillStyle = st.cardBg;
    ctx.fill();
    ctx.restore();

    drawRoundedRect(ctx, sx, stepY, stepW, stepH, 24);
    ctx.lineWidth = 2;
    ctx.strokeStyle = st.border;
    ctx.stroke();

    // Number circle badge
    ctx.beginPath();
    ctx.arc(sx + stepW / 2, stepY + 46, 23, 0, Math.PI * 2);
    ctx.fillStyle = st.badgeBg;
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 24px ${fontStack}`;
    ctx.fillText(st.num, sx + stepW / 2, stepY + 55);

    ctx.fillStyle = '#0F172A';
    ctx.font = `800 26px ${fontStack}`;
    ctx.fillText(fitTextWithEllipsis(ctx, st.title, stepW - 28), sx + stepW / 2, stepY + 112);

    ctx.fillStyle = '#475569';
    ctx.font = `600 21px ${fontStack}`;
    ctx.fillText(fitTextWithEllipsis(ctx, st.sub, stepW - 24), sx + stepW / 2, stepY + 150);
  });

  // 5. Trust Highlights & Powered-By Footer (highlights styleslot.in)
  ctx.textAlign = 'center';
  ctx.fillStyle = '#047857';
  ctx.font = `700 24px ${fontStack}`;
  ctx.fillText('Zero App Install   •   Live Stylist Availability   •   Pay at Salon', w / 2, 1618);

  const preText = 'Powered by ';
  const brandText = 'styleslot.in';
  const postText = '  •  Smart Salon Booking';
  ctx.font = `600 22px ${fontStack}`;
  const wPre = ctx.measureText(preText).width;
  const wPost = ctx.measureText(postText).width;
  ctx.font = `800 23px ${fontStack}`;
  const wBrand = ctx.measureText(brandText).width;
  const totalFooterW = wPre + wBrand + wPost;
  let fx = (w - totalFooterW) / 2;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = `600 22px ${fontStack}`;
  ctx.fillText(preText, fx, 1676);
  fx += wPre;

  ctx.fillStyle = '#0C7C3B';
  ctx.font = `800 23px ${fontStack}`;
  ctx.fillText(brandText, fx, 1676);
  fx += wBrand;

  ctx.fillStyle = '#64748B';
  ctx.font = `600 22px ${fontStack}`;
  ctx.fillText(postText, fx, 1676);

  return canvas.toDataURL('image/png');
}

export async function downloadSalonPosterPng(profile: SalonProfile): Promise<void> {
  const pngUrl = await renderSalonPosterDataUrl(profile);
  const link = document.createElement('a');
  link.href = pngUrl;
  link.download = `${profile.slug || 'salon'}-whatsapp-qr-poster.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
