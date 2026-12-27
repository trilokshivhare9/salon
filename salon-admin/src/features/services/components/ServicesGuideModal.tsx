import { Camera, CheckCircle2, PauseCircle, Users } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';

interface ServicesGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function ServicesGuideModal({ open, onClose }: ServicesGuideModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Menu & Pricing Guide"
      subtitle="Simple guide to organizing services for WhatsApp & reception bookings"
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-3.5 text-xs">
        <div className="rounded-xl border border-indigo-500/35 bg-indigo-500/[0.08] p-3">
          <div className="flex items-center gap-1.5 font-extrabold text-indigo-700 dark:text-indigo-300">
            <Camera size={14} /> AI Scan Menu (Rate Card Upload)
          </div>
          <p className="mt-1 text-[11px] leading-snug text-ink-secondary">
            Snap or upload a photo of your printed menu or rate card. AI reads every category, service name, price, and duration — and lets you review &amp; edit everything before importing.
          </p>
        </div>

        <div className="rounded-xl border border-amber-500/40 bg-amber-500/[0.08] p-3">
          <div className="flex items-center gap-1.5 font-extrabold text-amber-800 dark:text-amber-300">
            <Users size={14} /> &ldquo;No Stylist&rdquo; Warning
          </div>
          <p className="mt-1 text-[11px] leading-snug text-ink-secondary">
            Customers can only book a service when at least <strong>1 active stylist</strong> is assigned to perform it. Tap any service to check or assign stylists in one tap.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.08] p-2.5">
            <div className="flex items-center gap-1.5 font-extrabold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 size={13} /> Live Active
            </div>
            <p className="mt-0.5 text-[11px] text-ink-secondary">
              Visible to clients on WhatsApp and available for Walk-In bookings.
            </p>
          </div>

          <div className="rounded-xl border border-hairline bg-canvas p-2.5">
            <div className="flex items-center gap-1.5 font-extrabold text-ink">
              <PauseCircle size={13} /> Inactive
            </div>
            <p className="mt-0.5 text-[11px] text-ink-secondary">
              Temporarily hidden from WhatsApp without losing history or deleting it.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-hairline bg-canvas p-3">
          <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
            Audience &amp; Duration Rules
          </div>
          <div className="flex flex-wrap gap-1.5">
            <span className="rounded-lg border border-sky-500/35 bg-sky-500/12 px-2 py-0.5 font-bold text-sky-700 dark:text-sky-300">
              Men
            </span>
            <span className="rounded-lg border border-rose-500/35 bg-rose-500/12 px-2 py-0.5 font-bold text-rose-700 dark:text-rose-300">
              Women
            </span>
            <span className="rounded-lg border border-indigo-500/35 bg-indigo-500/12 px-2 py-0.5 font-bold text-indigo-700 dark:text-indigo-300">
              Unisex
            </span>
            <span className="rounded-lg border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 font-bold text-amber-800 dark:text-amber-300">
              Kids
            </span>
          </div>
          <p className="mt-2 text-[11px] text-ink-muted">
            Durations use 15-minute booking slots (minimum <strong>30 mins</strong>, e.g. 30m, 45m, 60m, 90m) and price starts at <strong>₹1</strong>.
          </p>
        </div>
      </div>
    </Modal>
  );
}
