import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  LogIn,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import { SITE_CONFIG } from '@/config/site';
import { RegisterCtaLink } from '@/components/ui/RegisterCtaLink';
import { HeroBookingSimulator } from '@/components/sections/HeroBookingSimulator';

export function HeroSection() {
  return (
    <section
      id="live-flow"
      className="relative overflow-hidden border-b border-hairline bg-surface py-5 sm:py-12 lg:py-16"
    >
      {/* Subtle editorial emerald radial spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-[240px] w-[380px] -translate-x-1/2 rounded-full bg-emerald-500/10 blur-3xl sm:h-[420px] sm:w-[780px]"
      />

      <div className="relative z-10 mx-auto grid max-w-[1380px] min-w-0 items-center gap-6 px-4 sm:gap-10 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-10">
        <div className="min-w-0 text-center sm:text-left lg:col-span-6">
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-mintborder bg-tint px-3 py-1 text-[11px] font-bold text-brand-text sm:mb-5 sm:gap-2 sm:px-3.5 sm:py-1.5 sm:text-xs">
            <Sparkles size={12} />
            Free Early Access • 0% Commission
          </div>

          <h1 className="text-[25px] font-extrabold leading-[1.16] tracking-tight text-ink sm:text-4xl lg:text-[46px] lg:leading-[1.12]">
            WhatsApp{' '}
            <span className="text-brand">Salon Appointment Booking Software</span>
          </h1>

          <p className="mx-auto mt-2.5 max-w-xl text-[13.5px] leading-relaxed text-ink-secondary sm:mx-0 sm:mt-4 sm:text-lg">
            Customers book a chair inside{' '}
            <a
              href={SITE_CONFIG.getCentralWhatsAppUrl()}
              target="_blank"
              rel="noopener noreferrer"
              title="Open StyleSlot Centralized Booking WhatsApp"
              className="inline-flex items-center gap-0.5 font-bold text-brand underline-offset-2 hover:underline"
            >
              WhatsApp <ArrowUpRight size={12} />
            </a>{' '}
            in 20 seconds using your Salon Code or QR standee—zero app download, zero double-bookings.
          </p>

          {/* Senior Mobile App CTA Bar: proportional inline buttons, never a stretched slab */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:mt-7 sm:justify-start sm:gap-2.5">
            <RegisterCtaLink
              className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-brand px-4 text-xs font-bold text-white shadow-sm transition hover:bg-brand-hover sm:h-12 sm:px-6 sm:text-sm"
            >
              Register Free
              <ArrowRight size={14} />
            </RegisterCtaLink>
            <a
              href={SITE_CONFIG.getCentralWhatsAppUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-mintborder bg-tint px-3.5 text-xs font-bold text-brand-text transition hover:bg-brand hover:text-white sm:h-12 sm:px-5 sm:text-sm"
            >
              <MessageCircle size={14} className="shrink-0" />
              WhatsApp Demo
            </a>
            <a
              href={SITE_CONFIG.loginUrl}
              className="hidden h-12 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-hairline bg-surface px-4 text-sm font-semibold text-ink transition hover:border-brand hover:text-brand sm:inline-flex"
            >
              <LogIn size={15} className="shrink-0" />
              Salon Login
            </a>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 text-[11px] font-semibold text-ink-muted sm:mt-6 sm:justify-start sm:gap-x-6 sm:text-sm">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 size={12} className="shrink-0 text-brand" /> Free now
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 size={12} className="shrink-0 text-brand" /> 0% commission
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 size={12} className="shrink-0 text-brand" /> 5-min setup
            </span>
            <a
              href={SITE_CONFIG.loginUrl}
              className="inline-flex items-center gap-1 font-bold text-ink-secondary underline-offset-2 hover:text-brand hover:underline sm:hidden"
            >
              Salon Login &rarr;
            </a>
          </div>
        </div>

        <div className="relative min-w-0 lg:col-span-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 -z-0 hidden h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-500/10 blur-3xl sm:block"
          />
          <div className="relative z-10">
            <HeroBookingSimulator />
          </div>
        </div>
      </div>
    </section>
  );
}
