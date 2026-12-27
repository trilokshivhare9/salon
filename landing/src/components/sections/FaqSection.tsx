'use client';

import { useState } from 'react';
import { MessageCircle, Minus, Phone, Plus } from 'lucide-react';
import { FAQS, SITE_CONFIG } from '@/config/site';
import { Reveal } from '@/components/ui/Reveal';

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number>(0);

  return (
    <section id="faq" className="border-b border-hairline bg-surface py-12 sm:py-16 lg:py-20">
      <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-10">
        <div className="grid min-w-0 gap-8 lg:grid-cols-12 lg:items-start lg:gap-12">
          {/* Clean Editorial Left Intro */}
          <Reveal className="min-w-0 lg:col-span-4 lg:sticky lg:top-24">
            <div className="text-xs font-extrabold uppercase tracking-wider text-brand">
              FAQ
            </div>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
              Quick Answers
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary sm:text-base">
              Still deciding? Here is everything salon owners ask before starting.
            </p>

            <div className="mt-6 rounded-2xl border border-hairline bg-canvas p-5">
              <div className="text-xs font-extrabold text-ink">
                Prefer speaking directly?
              </div>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                Reach {SITE_CONFIG.founderName} on WhatsApp or call for a quick live demo.
              </p>
              <div className="mt-3.5 flex flex-wrap gap-2">
                <a
                  href={SITE_CONFIG.getProductInfoWhatsAppLink()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-bold text-white transition hover:bg-brand-hover"
                >
                  <MessageCircle size={13} />
                  WhatsApp
                </a>
                <a
                  href={`tel:${SITE_CONFIG.salesPhoneE164}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-surface px-3.5 py-2 text-xs font-bold text-ink transition hover:border-brand hover:text-brand"
                >
                  <Phone size={13} className="text-brand" />
                  {SITE_CONFIG.salesPhoneDisplay}
                </a>
              </div>
            </div>
          </Reveal>

          {/* Clean Hairline Accordion List — Zero Box-on-Box Clutter */}
          <Reveal delayMs={60} className="min-w-0 lg:col-span-8">
            <div className="divide-y divide-hairline border-y border-hairline">
              {FAQS.map((item, idx) => {
                const isOpen = openIndex === idx;
                return (
                  <div key={item.question}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                      className="flex w-full items-center justify-between gap-4 py-5 text-left transition hover:text-brand focus-visible:outline-none focus-visible:text-brand"
                    >
                      <span className="text-sm font-bold text-ink sm:text-base">
                        {item.question}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition ${
                          isOpen
                            ? 'border-brand bg-brand text-white'
                            : 'border-hairline bg-canvas text-ink-muted'
                        }`}
                      >
                        {isOpen ? <Minus size={14} /> : <Plus size={14} />}
                      </span>
                    </button>
                    {isOpen ? (
                      <div className="animate-tab-in pb-5 pr-8">
                        <p className="text-sm leading-relaxed text-ink-secondary sm:text-[15px]">
                          {item.answer}
                        </p>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
