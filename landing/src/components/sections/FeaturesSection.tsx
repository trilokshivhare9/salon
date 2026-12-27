import {
  BellRing,
  Camera,
  MessageCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Reveal } from '@/components/ui/Reveal';

const SIMPLE_HIGHLIGHTS = [
  {
    icon: MessageCircle,
    iconCls: 'border-mintborder bg-tint text-brand',
    title: 'Book Right Inside WhatsApp',
    description:
      'No app to install and no password to remember. Clients tap Book Slot right inside their regular WhatsApp chat.',
  },
  {
    icon: ShieldCheck,
    iconCls: 'border-sky-200 bg-sky-500/10 text-sky-600 dark:border-sky-500/30 dark:text-sky-400',
    title: 'Never Double-Book a Chair',
    description:
      'WhatsApp bookings, counter walk-ins, and staff lunch breaks stay on one live schedule automatically.',
  },
  {
    icon: Camera,
    iconCls: 'border-violet-200 bg-violet-500/10 text-violet-600 dark:border-violet-500/30 dark:text-violet-400',
    title: '1-Photo Menu Setup',
    description:
      'Skip typing every service. Take one photo of your printed price card and your digital menu builds itself.',
  },
  {
    icon: BellRing,
    iconCls: 'border-amber-200 bg-amber-500/10 text-amber-600 dark:border-amber-500/30 dark:text-amber-400',
    title: '0% Commission • Auto Reminders',
    description:
      'Clients confirm before arriving so chairs stay busy, and pay directly at your counter (Cash or UPI).',
  },
];

export function FeaturesSection() {
  return (
    <section id="features" className="border-b border-hairline bg-canvas py-12 sm:py-16 lg:py-20">
      <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-10">
        <Reveal>
          <div className="mx-auto max-w-xl text-center">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-mintborder bg-tint px-3 py-1 text-xs font-bold text-brand-text">
              <Sparkles size={12} />
              Why Salons Pick StyleSlot
            </div>
            <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
              Simple Tools That Actually Save Time
            </h2>
          </div>
        </Reveal>

        <div className="mt-8 grid gap-4 sm:mt-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
          {SIMPLE_HIGHLIGHTS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <Reveal key={item.title} delayMs={idx * 50}>
                <article className="flex h-full flex-col rounded-2xl border border-hairline bg-surface p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-mintborder hover:shadow-md sm:p-6">
                  <span className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border ${item.iconCls}`}>
                    <Icon size={20} />
                  </span>
                  <h3 className="mt-4 text-base font-extrabold text-ink">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                    {item.description}
                  </p>
                </article>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
