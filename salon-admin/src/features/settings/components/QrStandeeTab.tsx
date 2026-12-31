import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  MapPin,
  MessageCircle,
  Printer,
  Scissors,
  Share2,
  Sparkles,
  Users,
} from 'lucide-react';
import type { PersonalProfileSalon } from '@/features/settings/types';
import {
  buildWhatsAppQrInfo,
  generateQrDataUrl,
  generateStandeePosterPngBlob,
} from '@/features/settings/utils/settings-helpers';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

interface QrStandeeTabProps {
  salon: PersonalProfileSalon;
}

export function QrStandeeTab({ salon }: QrStandeeTabProps) {
  const { salonSlug } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const waInfo = useMemo(() => buildWhatsAppQrInfo(salon), [salon]);
  const [qrSrc, setQrSrc] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<'wa' | 'web' | 'code' | null>(null);
  const [standeeOpen, setStandeeOpen] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);

  useEffect(() => {
    let active = true;
    generateQrDataUrl(waInfo.targetUrl, 360)
      .then((url) => {
        if (active) setQrSrc(url);
      })
      .catch(() => {
        if (active) setQrSrc('');
      });
    return () => {
      active = false;
    };
  }, [waInfo.targetUrl]);

  const copyValue = async (val: string, key: 'wa' | 'web' | 'code', msg: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      showToast(msg, 'success');
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      showToast('Could not copy automatically — please copy manually.', 'error');
    }
  };

  const cleanLocation = useMemo(() => {
    const raw = [salon.address, salon.city]
      .filter(Boolean)
      .join(', ')
      .trim();
    if (!raw) return 'Location not added yet';
    return [...new Set(raw.split(',').map((s) => s.trim()).filter(Boolean))].join(', ');
  }, [salon.address, salon.city]);

  const handleDownloadPoster = async () => {
    setDownloadingPng(true);
    try {
      const blob = await generateStandeePosterPngBlob({
        salonName: salon.name,
        locationText: cleanLocation,
        phoneText: salon.phone || undefined,
        waInfo,
      });
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `${salon.slug || 'salon'}-whatsapp-qr-standee.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      showToast('A5 QR standee PNG downloaded!', 'success');
    } catch {
      showToast('Could not generate PNG download.', 'error');
    } finally {
      setDownloadingPng(false);
    }
  };

  const serviceCount = salon._count?.services ?? 0;
  const stylistCount = salon._count?.stylists ?? 0;

  return (
    <div className="min-w-0 space-y-3 sm:space-y-5">
      {/* Main Clean Counter QR Showcase */}
      <div className="min-w-0 overflow-hidden rounded-2xl border border-hairline bg-surface shadow-sm">
        <div className="grid min-w-0 md:grid-cols-12">
          {/* Left Stage: Compact QR on Mobile, Generous Showcase on Desktop */}
          <div className="flex min-w-0 flex-row items-center gap-3.5 border-b border-hairline bg-gradient-to-br from-tint via-tint/50 to-surface p-3.5 sm:flex-col sm:justify-center sm:p-8 sm:text-center md:col-span-5 md:border-b-0 md:border-r">
            <div className="shrink-0 rounded-2xl border border-mintborder bg-white p-2 shadow-sm sm:rounded-3xl sm:p-3.5">
              {qrSrc ? (
                <img
                  src={qrSrc}
                  alt={`WhatsApp Booking QR for ${salon.name}`}
                  width={124}
                  height={124}
                  className="h-[108px] w-[108px] rounded-xl sm:h-[184px] sm:w-[184px]"
                />
              ) : (
                <div className="flex h-[108px] w-[108px] items-center justify-center rounded-xl bg-slate-100 text-[11px] font-semibold text-slate-500 sm:h-[184px] sm:w-[184px]">
                  Loading QR...
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1 text-left sm:flex-none sm:text-center">
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-brand-text sm:hidden">
                <MessageCircle size={12} />
                WhatsApp Ready
              </span>
              <h2 className="mt-0.5 truncate text-base font-extrabold text-ink sm:hidden">
                {salon.name}
              </h2>
              <p className="mt-0.5 text-[11px] font-medium text-ink-secondary sm:mt-3 sm:text-xs sm:font-semibold">
                Scan camera to book on WhatsApp
              </p>

              {waInfo.salonCode ? (
                <button
                  type="button"
                  onClick={() =>
                    copyValue(waInfo.salonCode, 'code', 'Salon Code copied!')
                  }
                  className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-mintborder bg-surface px-3 py-1 text-[11px] font-extrabold text-brand-text shadow-2xs transition hover:border-brand sm:px-3.5 sm:text-xs"
                >
                  <span>Code: #{waInfo.salonCode}</span>
                  {copiedKey === 'code' ? (
                    <Check size={12} className="text-brand" />
                  ) : (
                    <Copy size={12} className="text-ink-muted" />
                  )}
                </button>
              ) : null}
            </div>
          </div>

          {/* Right Stage: Balanced Booking Channels (WhatsApp + Web) */}
          <div className="flex min-w-0 flex-col justify-between gap-4 p-3.5 sm:p-6 md:col-span-7">
            <div className="min-w-0">
              <div className="hidden flex-wrap items-center justify-between gap-2 sm:flex">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-tint px-2.5 py-0.5 text-[11px] font-bold text-brand-text">
                  <MessageCircle size={13} />
                  WhatsApp Booking Ready
                </span>
                <span className="font-mono text-xs font-medium text-ink-muted">
                  {waInfo.displayPhone}
                </span>
              </div>

              <h2 className="mt-2.5 hidden truncate text-lg font-extrabold text-ink sm:block sm:text-xl">
                {salon.name}
              </h2>
              <p className="flex min-w-0 items-center gap-1.5 text-xs text-ink-secondary sm:mt-1 sm:text-[13px]">
                <MapPin size={13} className="shrink-0 text-ink-muted" />
                <span className="min-w-0 truncate">{cleanLocation}</span>
              </p>

              {/* Primary Standee Action */}
              <div className="mt-3 sm:mt-4">
                <button
                  type="button"
                  onClick={() => setStandeeOpen(true)}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2 text-center text-xs font-bold text-white shadow-sm transition hover:bg-brand-hover sm:min-h-[44px] sm:text-sm"
                >
                  <Printer size={15} className="shrink-0" />
                  <span>Preview &amp; Download Counter Standee (A5)</span>
                </button>
              </div>
            </div>

            {/* Structured Channel Rows (Replaces Empty Space) */}
            <div className="space-y-2.5">
              {/* Channel 1: WhatsApp Booking */}
              <div className="rounded-xl border border-hairline bg-canvas/70 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                      <MessageCircle size={14} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-ink">
                        WhatsApp Booking Link
                      </p>
                      <p className="truncate text-[11px] text-ink-muted">
                        Clients scan or tap to book in 20 seconds
                      </p>
                    </div>
                  </div>
                </div>
                <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      copyValue(
                        waInfo.targetUrl,
                        'wa',
                        'WhatsApp booking link copied!',
                      )
                    }
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-hairline bg-surface px-2 text-[11px] font-bold text-ink transition hover:border-brand hover:text-brand sm:text-xs"
                  >
                    {copiedKey === 'wa' ? (
                      <Check size={12} className="shrink-0 text-brand" />
                    ) : (
                      <Copy size={12} className="shrink-0" />
                    )}
                    <span className="truncate">
                      {copiedKey === 'wa' ? 'Copied' : 'Copy Link'}
                    </span>
                  </button>

                  <a
                    href={waInfo.shareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-mintborder bg-tint px-2 text-[11px] font-bold text-brand-text transition hover:bg-brand hover:text-white sm:text-xs"
                  >
                    <Share2 size={12} className="shrink-0" />
                    <span className="truncate">Share</span>
                  </a>

                  <a
                    href={waInfo.targetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-hairline bg-surface px-2 text-[11px] font-bold text-ink transition hover:border-brand hover:text-brand sm:text-xs"
                  >
                    <ExternalLink size={12} className="shrink-0" />
                    <span className="truncate">Test Bot</span>
                  </a>
                </div>
              </div>

              {/* Channel 2: Direct Web Booking Page */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline bg-canvas/70 p-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                    <Globe size={14} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-ink">
                      Web Booking Page{' '}
                      <span className="font-mono font-bold text-brand-text">
                        @{salon.slug}
                      </span>
                    </p>
                    <p className="truncate text-[11px] text-ink-muted">
                      Share in Instagram bio or Google profile
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      copyValue(waInfo.bookingUrl, 'web', 'Web booking link copied!')
                    }
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-hairline bg-surface px-2.5 text-[11px] font-bold text-ink transition hover:border-brand hover:text-brand"
                  >
                    {copiedKey === 'web' ? (
                      <Check size={12} className="text-brand" />
                    ) : (
                      <Copy size={12} />
                    )}
                    {copiedKey === 'web' ? 'Copied' : 'Copy'}
                  </button>
                  <a
                    href={waInfo.bookingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-hairline bg-surface px-2.5 text-[11px] font-bold text-ink transition hover:border-brand hover:text-brand"
                  >
                    Open <ExternalLink size={11} />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Clickable Summary Strip */}
      <div className="grid min-w-0 grid-cols-3 gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => salonSlug && navigate(`/admin/${salonSlug}/services`)}
          className="group min-w-0 rounded-2xl border border-hairline bg-surface px-3 py-2.5 text-left transition hover:border-mintborder sm:px-4 sm:py-3.5"
        >
          <div className="flex items-center justify-between gap-1 text-[10.5px] font-bold text-ink-muted sm:text-[11px]">
            <span className="flex min-w-0 items-center gap-1.5 truncate">
              <Scissors size={12} className="shrink-0 text-brand" />
              Services
            </span>
            <ArrowRight
              size={12}
              className="hidden shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5 sm:inline"
            />
          </div>
          <div className="mt-1 text-base font-extrabold text-ink sm:text-lg">
            {serviceCount}
          </div>
        </button>

        <button
          type="button"
          onClick={() => salonSlug && navigate(`/admin/${salonSlug}/stylists`)}
          className="group min-w-0 rounded-2xl border border-hairline bg-surface px-3 py-2.5 text-left transition hover:border-mintborder sm:px-4 sm:py-3.5"
        >
          <div className="flex items-center justify-between gap-1 text-[10.5px] font-bold text-ink-muted sm:text-[11px]">
            <span className="flex min-w-0 items-center gap-1.5 truncate">
              <Users size={12} className="shrink-0 text-violet-500" />
              Stylists
            </span>
            <ArrowRight
              size={12}
              className="hidden shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5 sm:inline"
            />
          </div>
          <div className="mt-1 text-base font-extrabold text-ink sm:text-lg">
            {stylistCount}
          </div>
        </button>

        <div className="min-w-0 rounded-2xl border border-hairline bg-surface px-3 py-2.5 sm:px-4 sm:py-3.5">
          <div className="truncate text-[10.5px] font-bold text-ink-muted sm:text-[11px]">
            Bot Mode
          </div>
          <div className="mt-1 truncate text-xs font-extrabold text-brand-text sm:text-base">
            {waInfo.isShared ? 'Central Bot' : 'Dedicated'}
          </div>
        </div>
      </div>

      {/* Printable A5 Standee Modal */}
      <Modal
        open={standeeOpen}
        onClose={() => setStandeeOpen(false)}
        title="Printable A5 Reception Standee"
        subtitle={`Ready for acrylic desk stand or mirror sticker — ${salon.name}`}
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">
          <div className="rounded-2xl border-2 border-mintborder bg-white p-5 text-center text-slate-900 shadow-sm">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#109648] px-3.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white">
              <Sparkles size={11} />
              Book in 20 Seconds on WhatsApp
            </div>
            <h3 className="mt-3 text-xl font-black tracking-tight text-slate-900">
              {salon.name}
            </h3>
            <p className="mt-1 text-xs font-medium text-slate-600">{cleanLocation}</p>

            <div className="mx-auto mt-4 inline-flex flex-col items-center rounded-2xl border-2 border-[#109648] bg-white p-3">
              {qrSrc ? (
                <img
                  src={qrSrc}
                  alt="Standee QR"
                  width={172}
                  height={172}
                  className="h-[172px] w-[172px]"
                />
              ) : null}
              <span className="mt-2 rounded-full bg-slate-100 px-3 py-0.5 text-[10px] font-extrabold text-slate-700">
                SCAN WITH CAMERA OR LENS
              </span>
            </div>

            {waInfo.salonCode ? (
              <div className="mt-3">
                <span className="inline-block rounded-full border border-[#ccebd8] bg-[#eaf7ef] px-4 py-1 text-xs font-extrabold text-[#1b6b3e]">
                  Salon Code: #{waInfo.salonCode}
                </span>
              </div>
            ) : null}

      <div className="mt-4 grid min-w-0 grid-cols-3 gap-1.5 text-left sm:gap-2">
        <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-2 text-center">
          <div className="text-[10.5px] font-extrabold text-slate-900 sm:text-[11px]">
            1. Scan QR
          </div>
          <div className="text-[9.5px] text-slate-500 sm:text-[10px]">
            Phone camera
          </div>
        </div>
        <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-2 text-center">
          <div className="truncate text-[10.5px] font-extrabold text-[#109648] sm:text-[11px]">
            2. {waInfo.step2Text}
          </div>
          <div className="text-[9.5px] text-slate-500 sm:text-[10px]">
            Opens WhatsApp
          </div>
        </div>
        <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-2 text-center">
          <div className="text-[10.5px] font-extrabold text-slate-900 sm:text-[11px]">
            3. Book Chair
          </div>
          <div className="text-[9.5px] text-slate-500 sm:text-[10px]">
            Instant receipt
          </div>
        </div>
      </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              onClick={handleDownloadPoster}
              disabled={downloadingPng}
              className="flex-1"
            >
              <Download size={15} />
              {downloadingPng ? 'Generating PNG...' : 'Download PNG Poster (A5)'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => window.print()}
              className="sm:w-auto"
            >
              <Printer size={15} />
              Print / PDF
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
