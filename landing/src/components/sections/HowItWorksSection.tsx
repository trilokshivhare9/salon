import { ArrowRight, QrCode, Camera, Store } from 'lucide-react';
import { Reveal } from '@/components/ui/Reveal';
import { RegisterCtaLink } from '@/components/ui/RegisterCtaLink';

const LAUNCH_STEPS = [
  {
    step: '01',
    icon: Store,
    title: 'Register Your Salon Code',
    description:
      'Pick a code like #MP0901, pin your location, and verify your email in 30 seconds.',
  },
  {
    step: '02',
    icon: Camera,
    title: 'Snap Menu & Add Stylists',
    description:
      'Upload 1 photo of your printed rate card and add your barbers or stylists.',
  },
  {
    step: '03',
    icon: QrCode,
    title: 'Put QR at Counter & Go Live',
    description:
      'Print your QR standee, paste your link in Instagram/Maps, and accept bookings right away.',
  },
];

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="border-b border-hairline bg-canvas py-12 sm:py-16 lg:py-20">
      <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-10">
        <Reveal>
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-xl">
              <div className="text-xs font-extrabold uppercase tracking-wider text-brand">
                5-Minute Setup
              </div>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                Go Live in 3 Simple Steps
              </h2>
            </div>

            <RegisterCtaLink className="inline-flex items-center gap-1.5 text-sm font-bold text-brand hover:underline">
              Start Free Setup <ArrowRight size={15} />
            </RegisterCtaLink>
          </div>
        </Reveal>

        <div className="relative mt-8 grid gap-4 sm:mt-10 sm:gap-6 md:grid-cols-3">
          {/* Subtle connecting horizontal progress line on desktop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-10 right-10 top-7 hidden h-px bg-hairline md:block"
          />

          {LAUNCH_STEPS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <Reveal key={item.step} delayMs={idx * 70}>
                <div className="relative rounded-2xl border border-hairline bg-surface p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-mintborder hover:shadow-md">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-brand text-white shadow-sm">
                      <Icon size={19} />
                    </span>
                    <span className="font-mono text-xs font-extrabold text-brand-text">
                      STEP {item.step}
                    </span>
                  </div>
                  <h3 className="mt-4 text-lg font-extrabold text-ink">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                    {item.description}
                  </p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
