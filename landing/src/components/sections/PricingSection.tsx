import { RegisterCtaLink } from '@/components/ui/RegisterCtaLink';
import { ArrowRight, CheckCircle2, Clock3, Sparkles } from 'lucide-react';

const EARLY_ACCESS_INCLUDED = [
  'Dedicated Salon Code, booking link & counter QR standee',
  'Unlimited WhatsApp appointments & live walk-in chair queue',
  'Multi-service combo booking & specialist matching',
  'AI Rate-Card Menu Scanner & weekly staff shift management',
  '0% commission — customers pay directly at your salon',
];

const UPCOMING_PLANS_NOTES = [
  'Future plans will only launch after advance notice',
  'No automatic charges or surprise renewals—no card taken today',
  'Optional multi-branch & dedicated WABA add-ons later',
  'Full control of your salon menu and customer booking data',
];

export function PricingSection() {
  return (
    <section id="pricing" className="border-b border-hairline bg-canvas py-12 sm:py-16 lg:py-20">
      <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-2xl text-center">
          <div className="text-xs font-bold uppercase tracking-wider text-brand">
            Pricing &amp; Early Access
          </div>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Start Free Right Now During Early Access
          </h2>
          <p className="mt-3 text-sm text-ink-secondary sm:text-base">
            We have not introduced paid subscriptions yet. Onboard your salon today and run every feature free for now—no credit card required.
          </p>
        </div>

        <div className="mx-auto mt-10 grid max-w-5xl gap-6 lg:grid-cols-2">
          {/* Active Launch Plan — Free For Now */}
          <div className="relative flex flex-col justify-between rounded-3xl border-2 border-brand bg-surface p-6 shadow-md sm:p-8">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-mintborder bg-tint px-3 py-1 text-xs font-bold text-brand-text">
                  <Sparkles size={13} /> Early Access Plan
                </span>
                <span className="rounded-full bg-brand px-2.5 py-0.5 text-[11px] font-bold text-white">
                  Active Now
                </span>
              </div>

              <div className="mt-5 flex items-baseline gap-3">
                <span className="text-4xl font-extrabold tracking-tight text-ink">
                  Free
                </span>
                <span className="text-sm font-semibold text-brand-text">
                  for now (Launch Access)
                </span>
              </div>

              <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary">
                Get full access to StyleSlot Salon Command and automated WhatsApp booking while we roll out to early-access salons.
              </p>

              <ul className="mt-6 space-y-3 border-t border-hairline pt-5 text-sm text-ink-secondary">
                {EARLY_ACCESS_INCLUDED.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-brand" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-7">
              <RegisterCtaLink
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-6 text-sm font-bold text-white transition hover:bg-brand-hover"
              >
                Register Salon Free Now
                <ArrowRight size={17} />
              </RegisterCtaLink>
              <p className="mt-2.5 text-center text-xs text-ink-muted">
                Takes ~30 seconds • No payment method required
              </p>
            </div>
          </div>

          {/* Upcoming Commercial Tiers (No Price Numbers Disclosed) */}
          <div className="flex flex-col justify-between rounded-3xl border border-hairline bg-surface p-6 sm:p-8">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-canvas px-3 py-1 text-xs font-bold text-ink-secondary">
                  <Clock3 size={13} /> Standard Plans
                </span>
                <span className="rounded-full border border-hairline bg-canvas px-2.5 py-0.5 text-[11px] font-semibold text-ink-muted">
                  Coming Later
                </span>
              </div>

              <div className="mt-5">
                <div className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                  Pricing Releasing Soon
                </div>
              </div>

              <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary">
                Flexible commercial plans for single outlets and multi-branch salons will be announced later—only after giving active salons clear advance notice.
              </p>

              <ul className="mt-6 space-y-3 border-t border-hairline pt-5 text-sm text-ink-secondary">
                {UPCOMING_PLANS_NOTES.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-ink-muted" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-7 rounded-2xl border border-hairline bg-canvas px-4 py-3.5 text-xs leading-relaxed text-ink-muted">
              Start on the <strong>Free Early Access Plan</strong> today—test live WhatsApp bookings with real customers before any pricing plan rolls out.
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
