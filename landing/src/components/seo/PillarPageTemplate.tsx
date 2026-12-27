import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  LogIn,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { CtaBanner } from '@/components/sections/CtaBanner';
import { RegisterCtaLink } from '@/components/ui/RegisterCtaLink';
import { JsonLd } from '@/components/seo/JsonLd';
import { SEO_PILLAR_PAGES, type SeoPillarPageConfig } from '@/config/seo-pages';
import { SITE_CONFIG } from '@/config/site';
import { buildBreadcrumbJsonLd, buildFaqJsonLd } from '@/lib/seo';

interface PillarPageTemplateProps {
  page: SeoPillarPageConfig;
}

/**
 * Shared editorial SEO landing page template for high-intent StyleSlot solutions & comparisons.
 */
export function PillarPageTemplate({ page }: PillarPageTemplateProps) {
  const breadcrumbs = [
    { name: 'Home', path: '/' },
    { name: page.navLabel, path: `/${page.slug}` },
  ];

  const relatedPages = page.relatedSlugs
    .map((slug) => SEO_PILLAR_PAGES[slug])
    .filter(Boolean);

  return (
    <>
      <JsonLd data={buildBreadcrumbJsonLd(breadcrumbs)} />
      <JsonLd data={buildFaqJsonLd(page.faqs)} />
      <Navbar />
      <main className="bg-canvas">
        {/* Hero */}
        <section className="border-b border-hairline bg-surface py-10 sm:py-14 lg:py-16">
          <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-10">
            <nav
              aria-label="Breadcrumb"
              className="mb-5 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-ink-muted"
            >
              <Link href="/" className="transition hover:text-brand">
                Home
              </Link>
              <ChevronRight size={13} />
              <span className="text-ink-secondary">{page.navLabel}</span>
            </nav>

            <div className="inline-flex items-center gap-2 rounded-full border border-mintborder bg-tint px-3.5 py-1.5 text-xs font-bold text-brand-text">
              <Sparkles size={13} />
              {page.badge}
            </div>

            <h1 className="mt-5 max-w-4xl text-3xl font-extrabold tracking-tight text-ink sm:text-4xl lg:text-[44px] lg:leading-[1.15]">
              {page.h1}
            </h1>

            <p className="mt-4 max-w-3xl text-base leading-relaxed text-ink-secondary sm:text-lg">
              {page.lead}
            </p>

            <div className="mt-6 grid gap-2.5 sm:grid-cols-2 lg:max-w-3xl">
              {page.highlights.map((highlight) => (
                <div
                  key={highlight}
                  className="flex items-center gap-2 rounded-xl border border-hairline bg-canvas px-3.5 py-2.5 text-xs font-semibold text-ink sm:text-sm"
                >
                  <CheckCircle2 size={16} className="shrink-0 text-brand" />
                  <span>{highlight}</span>
                </div>
              ))}
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-2.5">
              <RegisterCtaLink className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-xl bg-brand px-5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-hover">
                Register Salon — Free
                <ArrowRight size={16} />
              </RegisterCtaLink>
              <a
                href={SITE_CONFIG.getCentralWhatsAppUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-xl border border-mintborder bg-tint px-4 text-sm font-bold text-brand-text transition hover:bg-brand hover:text-white"
              >
                <MessageCircle size={15} />
                Try Live WhatsApp Flow
              </a>
              <a
                href={SITE_CONFIG.loginUrl}
                className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-xl border border-hairline bg-canvas px-4 text-sm font-semibold text-ink transition hover:border-brand hover:text-brand"
              >
                <LogIn size={15} />
                Salon Login
              </a>
            </div>
          </div>
        </section>

        {/* Capabilities Grid */}
        <section className="border-b border-hairline py-12 sm:py-16">
          <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-10">
            <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
              {page.featuresHeading}
            </h2>
            <p className="mt-2.5 max-w-3xl text-sm leading-relaxed text-ink-secondary sm:text-base">
              {page.featuresSubheading}
            </p>

            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {page.features.map((feat) => (
                <article
                  key={feat.title}
                  className="rounded-2xl border border-hairline bg-surface p-5 sm:p-6"
                >
                  <h3 className="text-base font-extrabold text-ink">
                    {feat.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                    {feat.description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Optional Comparison Matrix */}
        {page.comparisonRows && page.comparisonRows.length > 0 ? (
          <section className="border-b border-hairline bg-surface py-12 sm:py-16">
            <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-10">
              <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                {page.comparisonHeading}
              </h2>
              <div className="mt-6 overflow-hidden rounded-2xl border border-hairline bg-canvas">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-hairline bg-surface text-xs uppercase tracking-wider text-ink-muted">
                        <th className="px-5 py-3.5 font-bold">Capability</th>
                        <th className="px-5 py-3.5 font-bold text-brand-text">
                          StyleSlot
                        </th>
                        <th className="px-5 py-3.5 font-bold">
                          {page.comparisonAltHeader || 'Other Software'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      {page.comparisonRows.map((row) => (
                        <tr key={row.criterion}>
                          <td className="px-5 py-4 font-semibold text-ink">
                            {row.criterion}
                          </td>
                          <td className="px-5 py-4 font-semibold text-brand-text">
                            {row.styleslot}
                          </td>
                          <td className="px-5 py-4 text-ink-secondary">
                            {row.legacyAlternative}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {/* Steps */}
        <section className="border-b border-hairline py-12 sm:py-16">
          <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-10">
            <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
              {page.stepsHeading}
            </h2>
            <div className="mt-7 grid gap-5 md:grid-cols-3">
              {page.steps.map((step, idx) => (
                <div
                  key={step.title}
                  className="rounded-2xl border border-hairline bg-surface p-6"
                >
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-mintborder bg-tint text-xs font-extrabold text-brand-text">
                    0{idx + 1}
                  </span>
                  <h3 className="mt-4 text-base font-extrabold text-ink">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                    {step.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Page FAQs */}
        <section className="border-b border-hairline bg-surface py-12 sm:py-16">
          <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-10">
            <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
              Frequently Asked Questions
            </h2>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {page.faqs.map((faq) => (
                <div
                  key={faq.question}
                  className="rounded-2xl border border-hairline bg-canvas p-5"
                >
                  <h3 className="text-sm font-extrabold text-ink sm:text-base">
                    {faq.question}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                    {faq.answer}
                  </p>
                </div>
              ))}
            </div>

            {relatedPages.length > 0 ? (
              <div className="mt-10 border-t border-hairline pt-7">
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Explore Related StyleSlot Guides
                </h3>
                <div className="mt-3 flex flex-wrap gap-2.5">
                  {relatedPages.map((rel) => (
                    <Link
                      key={rel.slug}
                      href={`/${rel.slug}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-canvas px-4 py-2 text-xs font-bold text-ink transition hover:border-brand hover:text-brand sm:text-sm"
                    >
                      {rel.navLabel}
                      <ArrowRight size={13} />
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </section>

        <CtaBanner />
      </main>
      <Footer />
    </>
  );
}
