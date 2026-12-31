import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Eye,
  Loader2,
  QrCode,
  Share2,
} from 'lucide-react';
import type { SalonProfile } from '@/features/desk/types';
import {
  downloadSalonPosterPng,
  generateQrDataUrl,
  renderSalonPosterDataUrl,
  resolveSalonQrTarget,
} from '@/lib/qr/poster-generator';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

interface StoreQrModalProps {
  open: boolean;
  onClose: () => void;
  profile: SalonProfile | null;
}

function formatSalonTitle(raw: string | null | undefined): string {
  const clean = String(raw || 'StyleSlot Salon').trim();
  if (!clean) return 'StyleSlot Salon';
  return clean.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

export function StoreQrModal({ open, onClose, profile }: StoreQrModalProps) {
  const { showToast } = useToast();
  const [viewMode, setViewMode] = useState<'qr' | 'poster'>('qr');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [posterDataUrl, setPosterDataUrl] = useState<string>('');
  const [loadingPosterPreview, setLoadingPosterPreview] = useState(false);
  const [downloadingPoster, setDownloadingPoster] = useState(false);
  const [copied, setCopied] = useState(false);

  const qrInfo = resolveSalonQrTarget(profile);

  useEffect(() => {
    if (!open) {
      setViewMode('qr');
      setCopied(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !profile || !qrInfo.targetUrl) return;
    let active = true;

    generateQrDataUrl(qrInfo.targetUrl)
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    setLoadingPosterPreview(true);
    renderSalonPosterDataUrl(profile)
      .then((url) => {
        if (active) setPosterDataUrl(url);
      })
      .catch(() => {
        if (active) setPosterDataUrl('');
      })
      .finally(() => {
        if (active) setLoadingPosterPreview(false);
      });

    return () => {
      active = false;
    };
  }, [open, profile, qrInfo.targetUrl]);

  if (!profile) return null;

  const displayName = formatSalonTitle(profile.name);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(qrInfo.targetUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      showToast('Booking link copied!', 'success');
    } catch {
      showToast(qrInfo.targetUrl, 'info');
    }
  };

  const handleDownloadPoster = async () => {
    setDownloadingPoster(true);
    try {
      await downloadSalonPosterPng(profile);
      showToast('Counter QR Poster downloaded!', 'success');
    } catch {
      showToast('Could not generate poster PNG. Try Copy Link instead.', 'error');
    } finally {
      setDownloadingPoster(false);
    }
  };

  const shareText = encodeURIComponent(
    `Book your next visit at ${displayName} on WhatsApp: ${qrInfo.targetUrl}`,
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={viewMode === 'poster' ? 'Printable Counter Poster' : 'Store Booking QR'}
      subtitle={
        viewMode === 'poster'
          ? 'A5 / A4 reception standee preview'
          : 'Clients scan to book on WhatsApp in seconds'
      }
      maxWidthClass="max-w-md"
    >
      <div className="space-y-3.5">
        {/* Stage: Clean Centered QR Standee OR Printable Poster Preview */}
        {viewMode === 'poster' ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-hairline bg-canvas p-3 sm:p-4">
            {posterDataUrl ? (
              <img
                src={posterDataUrl}
                alt={`${displayName} Counter Poster Preview`}
                className="max-h-[48dvh] w-auto rounded-xl border border-emerald-500/25 bg-white object-contain shadow-lg sm:max-h-[52dvh]"
              />
            ) : (
              <div className="flex h-64 w-48 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-hairline bg-surface text-xs text-ink-muted">
                <Loader2 size={20} className="animate-spin text-brand" />
                <span>{loadingPosterPreview ? 'Rendering poster...' : 'Preparing preview...'}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center rounded-2xl border border-emerald-500/25 bg-gradient-to-b from-emerald-500/[0.06] via-canvas to-canvas px-4 py-4 text-center sm:px-5 sm:py-5">
            <h3 className="text-base font-extrabold tracking-tight text-ink sm:text-lg">
              {displayName}
            </h3>

            {qrInfo.salonCode ? (
              <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                <QrCode size={11} />
                <span>Code:</span>
                <span className="font-mono font-extrabold tracking-wide">
                  {qrInfo.salonCode}
                </span>
              </div>
            ) : null}

            {/* Pure White Scannable QR Frame */}
            <div className="mt-3.5 rounded-2xl border border-emerald-500/20 bg-white p-3.5 shadow-sm">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`${displayName} WhatsApp Booking QR`}
                  className="h-44 w-44 rounded-lg sm:h-48 sm:w-48"
                />
              ) : (
                <div className="flex h-44 w-44 items-center justify-center text-slate-400 sm:h-48 sm:w-48">
                  <Loader2 size={22} className="animate-spin text-brand" />
                </div>
              )}
            </div>

            <p className="mt-3 text-xs font-medium text-ink-secondary">
              {qrInfo.salonCode
                ? `Scan QR or send "Hi ${qrInfo.salonCode}" on WhatsApp`
                : 'Scan QR with phone camera or WhatsApp'}
            </p>
          </div>
        )}

        {/* Clean 2x2 Responsive Actions Grid (Mobile + Desktop Parity) */}
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="secondary"
            size="md"
            onClick={() => setViewMode((v) => (v === 'qr' ? 'poster' : 'qr'))}
            className="w-full text-xs sm:text-sm"
          >
            {viewMode === 'poster' ? (
              <>
                <ArrowLeft size={14} /> Back to QR
              </>
            ) : (
              <>
                <Eye size={14} /> Preview Poster
              </>
            )}
          </Button>

          <Button
            size="md"
            loading={downloadingPoster}
            onClick={handleDownloadPoster}
            className="w-full bg-gradient-to-r from-emerald-700 to-emerald-600 text-xs hover:from-emerald-800 hover:to-emerald-700 sm:text-sm"
          >
            <Download size={14} /> Download Poster
          </Button>

          <Button
            variant="secondary"
            size="md"
            onClick={handleCopy}
            className="w-full text-xs sm:text-sm"
          >
            {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
            <span>{copied ? 'Link Copied' : 'Copy Link'}</span>
          </Button>

          <a
            href={`https://api.whatsapp.com/send?text=${shareText}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-mintborder bg-tint px-3 text-xs font-bold text-brand-text transition hover:bg-brand hover:text-white sm:text-sm"
          >
            <Share2 size={14} /> Share WhatsApp
          </a>
        </div>
      </div>
    </Modal>
  );
}
