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

export async function downloadSalonPosterPng(profile: SalonProfile): Promise<void> {
  const info = resolveSalonQrTarget(profile);
  const w = 1240;
  const h = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');

  // Crisp light poster background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, w, h);

  // Top emerald header band
  const grad = ctx.createLinearGradient(0, 0, w, 340);
  grad.addColorStop(0, '#0C7C3B');
  grad.addColorStop(1, '#109648');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, 330);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#D1FAE5';
  ctx.font = 'bold 34px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('SCAN & BOOK ON WHATSAPP', w / 2, 115);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 66px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText((profile.name || 'StyleSlot Salon').slice(0, 28), w / 2, 205);

  ctx.fillStyle = '#ECFDF5';
  ctx.font = '600 30px -apple-system, BlinkMacSystemFont, sans-serif';
  const loc = [profile.address, profile.city].filter(Boolean).join(', ') || 'Instant Chair Booking';
  ctx.fillText(loc.slice(0, 48), w / 2, 270);

  // White elevated QR card
  drawRoundedRect(ctx, 190, 410, 860, 920, 44);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#C4EBCD';
  ctx.stroke();

  // Render crisp QR code onto an offscreen canvas and composite centered
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, info.targetUrl, {
    width: 640,
    margin: 2,
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });
  ctx.drawImage(qrCanvas, (w - 640) / 2, 470, 640, 640);

  if (info.salonCode) {
    drawRoundedRect(ctx, 410, 1155, 420, 92, 24);
    ctx.fillStyle = '#E9F7EF';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#109648';
    ctx.stroke();

    ctx.fillStyle = '#0C7C3B';
    ctx.font = '800 38px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`CODE: ${info.salonCode}`, w / 2, 1215);
  }

  // 3 simple customer steps at bottom
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 34px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('How to Book Your Chair in 20 Seconds:', w / 2, 1435);

  ctx.fillStyle = '#475569';
  ctx.font = '600 30px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(
    `1. Scan QR   •   2. Send ${info.salonCode ? `"Hi ${info.salonCode}"` : '"Hi"'}   •   3. Tap Book Slot`,
    w / 2,
    1505,
  );

  ctx.fillStyle = '#64748B';
  ctx.font = '600 26px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('Powered by StyleSlot • Zero App Install • Pay at Salon', w / 2, 1650);

  const pngUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = pngUrl;
  link.download = `${profile.slug || 'salon'}-whatsapp-qr-poster.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
