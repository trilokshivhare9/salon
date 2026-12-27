import { ArrowRight, CheckCircle2, LogIn, Mail, MessageCircle, Phone, Sparkles } from 'lucide-react';
import { SITE_CONFIG } from '@/config/site';
import { RegisterCtaLink } from '@/components/ui/RegisterCtaLink';
import { Reveal } from '@/components/ui/Reveal';

export function CtaBanner() {
  return (
    <section className="bg-canvas py-10 sm:py-16 lg:py-20">
      <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-10">
        <Reveal>
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#064e2b] via-[#0b6b3a] to-[#10894a] p-5 text-white shadow-xl sm:rounded-3xl sm:p-10 lg:p-12">
          <div className="relative z-10 grid min-w-0 items-center gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Left Primary Pitch & Actions */}
            <div className="min-w-0 lg:col-span-7">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-1 text-xs font-bold text-white">
                <Sparkles size={13} />
                Free Early Access • 0% Commission • Ready in 5 Mins
              </div>

              <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-white sm:text-3xl lg:text-4xl lg:leading-tight">
                Ready to Make Booking Effortless at Your Salon?
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-emerald-50/90 sm:text-base">
                Claim your Salon Code, scan your printed rate card with AI, and accept 20-second WhatsApp &amp; walk-in bookings without double-booking a single chair.
              </p>

              <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold text-emerald-100 sm:text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={15} className="text-emerald-300" />
                  Central WhatsApp active day 1
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={15} className="text-emerald-300" />
                  No credit card required
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={15} className="text-emerald-300" />
                  Clients pay at your salon
                </span>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-2.5 sm:mt-7 sm:gap-3">
                <RegisterCtaLink
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-white px-5 text-xs font-extrabold text-[#0b6b3a] shadow-sm transition hover:bg-emerald-50 sm:h-12 sm:px-6 sm:text-sm"
                >
                  Register Free
                  <ArrowRight size={16} />
                </RegisterCtaLink>
                <a
                  href={SITE_CONFIG.loginUrl}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 text-xs font-bold text-white transition hover:bg-white/20 sm:h-12 sm:px-6 sm:text-sm"
                >
                  <LogIn size={15} />
                  Salon Login
                </a>
              </div>
            </div>

            {/* Right Direct Founder Walkthrough & Support Card */}
            <div className="min-w-0 lg:col-span-5">
              <div className="rounded-2xl border border-white/20 bg-black/20 p-5 backdrop-blur-sm sm:p-6">
                <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-200">
                  Live Demo &amp; Onboarding Help
                </div>
                <p className="mt-1.5 text-base font-bold text-white">
                  Want a quick walkthrough? Contact {SITE_CONFIG.founderName}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-emerald-100/85 sm:text-sm">
                  See a live test booking on WhatsApp or get help configuring your stylists &amp; services.
                </p>

                <div className="mt-5 space-y-2.5">
                  <a
                    href={SITE_CONFIG.getProductInfoWhatsAppLink()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-400"
                  >
                    <span className="inline-flex items-center gap-2">
                      <MessageCircle size={16} />
                      WhatsApp for Product Details
                    </span>
                    <ArrowRight size={15} />
                  </a>

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <a
                      href={`tel:${SITE_CONFIG.salesPhoneE164}`}
                      className="flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-white/20"
                    >
                      <Phone size={14} className="text-emerald-200" />
                      {SITE_CONFIG.salesPhoneDisplay}
                    </a>
                    <a
                      href={`mailto:${SITE_CONFIG.salesEmail}`}
                      className="flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-white/20"
                    >
                      <Mail size={14} className="text-emerald-200 shrink-0" />
                      <span className="truncate">{SITE_CONFIG.salesEmail}</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
