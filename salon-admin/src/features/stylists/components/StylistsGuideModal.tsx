import {
  Building2,
  CalendarOff,
  Clock,
  PauseCircle,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';

interface StylistsGuideModalProps {
  open: boolean;
  onClose: () => void;
}

const GUIDE_ITEMS = [
  {
    icon: Clock,
    tone: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    title: 'Weekly Timings & Off Days',
    text: 'By default, stylists follow your main salon hours. Switch any stylist to Custom Timings if they arrive late, leave early, or have a different weekly off day.',
  },
  {
    icon: CalendarOff,
    tone: 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300',
    title: 'Mark Leave (Full Day or Few Hours)',
    text: 'Use Leave for sick days or planned time off. We check existing appointments first and warn you before blocking their calendar.',
  },
  {
    icon: Building2,
    tone: 'border-indigo-500/35 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
    title: 'Salon Closed Day & Holidays',
    text: 'No stylist can be scheduled on a day the whole salon is closed (like weekly Tuesday off or Diwali). Edit whole-store days under Salon Hours.',
  },
  {
    icon: PauseCircle,
    tone: 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300',
    title: 'Inactive vs Remove Stylist',
    text: 'Switching a stylist to Inactive hides them from new WhatsApp bookings temporarily while keeping history safe. Reassign upcoming bookings before setting them Inactive or removing them.',
  },
];

export function StylistsGuideModal({ open, onClose }: StylistsGuideModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Stylists & Timings Guide"
      subtitle="How daily timings, breaks, leaves & salon holidays work together"
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-2.5">
        {GUIDE_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="flex items-start gap-3 rounded-2xl border border-hairline bg-canvas/75 p-3"
            >
              <span
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${item.tone}`}
              >
                <Icon size={15} />
              </span>
              <div className="min-w-0">
                <h3 className="text-xs font-extrabold text-ink">
                  {item.title}
                </h3>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-secondary">
                  {item.text}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
