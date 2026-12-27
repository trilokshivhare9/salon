import Link from 'next/link';
import { Mail, MessageCircle, Phone } from 'lucide-react';
import { SEO_PILLAR_LIST } from '@/config/seo-pages';
import { SITE_CONFIG } from '@/config/site';
import { BrandLogo } from '@/components/ui/BrandLogo';

export function Footer() {
  return (
    <footer className="border-t border-hairline bg-surface py-9 sm:py-12">
      <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-10">
        <div className="grid gap-8 md:grid-cols-12 md:gap-10">
          <div className="md:col-span-4">
            <Link href="/">
              <BrandLogo compact />
            </Link>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-ink-secondary">
              WhatsApp-first salon appointment booking software, stylist scheduling, walk-in queue control, and automated client reminders with 0% commission.
            </p>
            <div className="mt-4 space-y-1.5 text-xs font-medium text-ink-secondary">
              <p className="font-bold text-ink">
                For Product Info &amp; Demo: {SITE_CONFIG.founderName}
              </p>
              <p>
                <a
                  href={`tel:${SITE_CONFIG.salesPhoneE164}`}
                  className="inline-flex items-center gap-1.5 transition hover:text-brand"
                >
                  <Phone size={12} className="text-brand" />
                  Call: {SITE_CONFIG.salesPhoneDisplay}
                </a>
              </p>
              <p>
                <a
                  href={SITE_CONFIG.getProductInfoWhatsAppLink()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 transition hover:text-brand"
                >
                  <MessageCircle size={12} className="text-brand" />
                  WhatsApp: {SITE_CONFIG.salesPhoneDisplay}
                </a>
              </p>
              <p>
                <a
                  href={`mailto:${SITE_CONFIG.salesEmail}`}
                  className="inline-flex items-center gap-1.5 transition hover:text-brand"
                >
                  <Mail size={12} className="text-brand" />
                  {SITE_CONFIG.salesEmail}
                </a>
              </p>
            </div>
            <p className="mt-4 text-xs text-ink-muted">
              © {new Date().getFullYear()} {SITE_CONFIG.companyName}. Built for modern salons &amp; studios.
            </p>
          </div>

          <div className="md:col-span-5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
              Salon Solutions
            </h3>
            <nav
              aria-label="Salon booking solutions"
              className="mt-3 flex flex-col gap-2 text-sm font-medium text-ink-secondary"
            >
              {SEO_PILLAR_LIST.map((item) => (
                <Link
                  key={item.slug}
                  href={`/${item.slug}`}
                  className="transition hover:text-brand"
                >
                  {item.navLabel}
                </Link>
              ))}
            </nav>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
              Platform &amp; Legal
            </h3>
            <nav
              aria-label="Platform and legal links"
              className="mt-3 flex flex-col gap-2 text-sm font-medium text-ink-secondary"
            >
              <a href={SITE_CONFIG.loginUrl} className="transition hover:text-brand">
                Salon Login
              </a>
              <Link href="/register" className="transition hover:text-brand">
                Register Salon
              </Link>
              <Link href="/privacy" className="transition hover:text-brand">
                Privacy Policy
              </Link>
              <Link href="/terms" className="transition hover:text-brand">
                Terms of Service
              </Link>
              <Link href="/data-deletion" className="transition hover:text-brand">
                Data Deletion
              </Link>
            </nav>
          </div>
        </div>
      </div>
    </footer>
  );
}
