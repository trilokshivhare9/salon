import { useEffect, useState } from 'react';
import { Copy, Download, Loader2, MessageCircle, QrCode, Share2 } from 'lucide-react';
import type { SalonProfile } from '@/features/desk/types';
import {
  downloadSalonPosterPng,
  generateQrDataUrl,
  resolveSalonQrTarget,
} from '@/lib/qr/poster-generator';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

interface StoreQrModalProps {
  open: boolean;
  onClose: () => void;
  profile: SalonProfile | null;
}

export function StoreQrModal({ open, onClose, profile }: StoreQrModalProps) {
  const { showToast } = useToast();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [downloadingPoster, setDownloadingPoster] = useState(false);

  const qrInfo = resolveSalonQrTarget(profile);

  useEffect(() => {
    if (!open || !qrInfo.targetUrl) return;
    let active = true;
    generateQrDataUrl(qrInfo.targetUrl)
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [open, qrInfo.targetUrl]);

  if (!profile) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(qrInfo.targetUrl);
      showToast('WhatsApp booking link copied!', 'success');
    } catch {
      showToast(qrInfo.targetUrl, 'info');
    }
  };

  const handleDownloadPoster = async () => {
    setDownloadingPoster(true);
    try {
      await downloadSalonPosterPng(profile);
      showToast('A5 Counter QR Poster downloaded!', 'success');
    } catch {
      showToast('Could not generate poster PNG. Try Copy Link instead.', 'error');
    } finally {
      setDownloadingPoster(false);
    }
  };

  const shareText = encodeURIComponent(
    `Book your next visit at ${profile.name} directly on WhatsApp: ${qrInfo.targetUrl}`,
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Store Booking QR & Counter Poster"
      subtitle="Place this QR at your reception desk & mirror so clients book in 20 seconds"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-mintborder bg-tint/60 px-4 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold text-brand-text">
            <QrCode size={15} />
            {qrInfo.mode === 'DEDICATED' ? 'Dedicated WABA QR' : 'Central WhatsApp QR'}
          </span>
          {qrInfo.salonCode ? (
            <Badge tone="brand" className="font-mono">
              CODE: {qrInfo.salonCode}
            </Badge>
          ) : null}
        </div>

        {/* Crisp QR Preview Box */}
        <div className="mx-auto flex w-fit flex-col items-center rounded-3xl border-2 border-brand/35 bg-white p-5 shadow-md">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`${profile.name} WhatsApp Booking QR`}
              className="h-48 w-48 rounded-xl"
            />
          ) : (
            <div className="flex h-48 w-48 items-center justify-center text-slate-500">
              <Loader2 size={24} className="animate-spin text-brand" />
            </div>
          )}

          <div className="mt-3 text-center">
            <div className="text-sm font-extrabold text-slate-900">{profile.name}</div>
            <div className="mt-0.5 text-[11px] font-semibold text-slate-500">
              {qrInfo.salonCode ? `Scan or send "Hi ${qrInfo.salonCode}"` : 'Scan to open WhatsApp'}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-hairline bg-canvas px-3.5 py-2.5">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
            Direct Customer Booking URL
          </div>
          <div className="mt-0.5 truncate font-mono text-xs font-semibold text-ink">
            {qrInfo.targetUrl}
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <Button
            size="lg"
            loading={downloadingPoster}
            onClick={handleDownloadPoster}
            className="w-full sm:col-span-2"
          >
            <Download size={16} /> Download Counter QR Poster (PNG)
          </Button>

          <Button variant="secondary" onClick={handleCopy} className="w-full">
            <Copy size={15} /> Copy Booking Link
          </Button>

          <a
            href={`https://api.whatsapp.com/send?text=${shareText}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-mintborder bg-tint px-4 text-sm font-bold text-brand-text transition hover:bg-brand hover:text-white"
          >
            <Share2 size={15} /> Share on WhatsApp
          </a>
        </div>

        <p className="flex items-center justify-center gap-1.5 text-[11px] text-ink-muted">
          <MessageCircle size={12} className="text-brand" />
          Prints cleanly on A5/A4 reception acrylic standees.
        </p>
      </div>
    </Modal>
  );
}
