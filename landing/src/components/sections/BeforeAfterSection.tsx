import { Check, Minus } from 'lucide-react';
import { BEFORE_AFTER_ROWS } from '@/config/site';
import { Reveal } from '@/components/ui/Reveal';

export function BeforeAfterSection() {
  return (
    <section className="border-b border-hairline bg-surface py-12 sm:py-16 lg:py-20">
      <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-10">
        <Reveal>
          <div className="max-w-2xl">
            <div className="text-xs font-extrabold uppercase tracking-wider text-brand">
              Why Salons Switch
            </div>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
              Leave Paper Diaries &amp; WhatsApp Chaos Behind
            </h2>
          </div>
        </Reveal>

        <Reveal delayMs={60}>
          <div className="mt-7 overflow-hidden rounded-2xl border border-hairline bg-surface shadow-sm sm:mt-8 sm:rounded-3xl">
            {/* Table Header */}
            <div className="hidden grid-cols-12 border-b border-hairline bg-canvas px-6 py-3.5 text-xs font-extrabold uppercase tracking-wider md:grid">
              <div className="col-span-3 text-ink-muted">Daily Task</div>
              <div className="col-span-4 text-ink-muted">Old Diary &amp; Personal Phone</div>
              <div className="col-span-5 text-brand-text">With StyleSlot</div>
            </div>

            {/* Clean Hairline Rows — Crisp Mobile Labels + Desktop Table */}
            <div className="divide-y divide-hairline">
              {BEFORE_AFTER_ROWS.map((row) => (
                <div
                  key={row.topic}
                  className="grid gap-2.5 px-4 py-4 transition hover:bg-canvas/60 sm:px-6 sm:py-5 md:grid-cols-12 md:items-center md:gap-6"
                >
                  <div className="text-xs font-extrabold uppercase tracking-wider text-ink-muted sm:text-sm sm:normal-case sm:tracking-normal sm:text-ink md:col-span-3">
                    {row.topic}
                  </div>
                  <div className="flex items-start gap-2.5 text-xs text-ink-muted sm:text-sm md:col-span-4">
                    <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400">
                      <Minus size={11} strokeWidth={3} />
                    </span>
                    <span>{row.before}</span>
                  </div>
                  <div className="flex items-start gap-2.5 text-xs font-semibold text-ink sm:text-sm md:col-span-5">
                    <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-brand text-white">
                      <Check size={11} strokeWidth={3} />
                    </span>
                    <span>{row.after}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
