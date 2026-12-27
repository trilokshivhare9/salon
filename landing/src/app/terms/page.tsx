import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { SITE_CONFIG } from '@/config/site';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Terms of Service',
  description:
    'Terms governing use of the StyleSlot scheduling and WhatsApp automation platform.',
  path: '/terms',
});

export default function TermsPage() {
  return (
    <>
      <Navbar />
      <main className="min-h-[70vh] bg-canvas py-12 sm:py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="rounded-2xl border border-hairline bg-surface p-6 sm:p-10">
            <Link
              href="/"
              className="mb-6 inline-flex items-center gap-2 rounded-xl border border-hairline bg-canvas px-3.5 py-2 text-xs font-semibold text-ink hover:border-brand"
            >
              <ArrowLeft size={14} /> Back to Home
            </Link>
            <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">Terms of Service</h1>
            <p className="mt-1 text-xs text-ink-muted">
              Effective Date: December 2026 • {SITE_CONFIG.brandName}
            </p>

            <section className="mt-7 space-y-5 text-sm leading-relaxed text-ink-secondary">
              <div>
                <h2 className="text-base font-bold text-ink">1. Software Platform Role</h2>
                <p className="mt-1.5">
                  {SITE_CONFIG.brandName} provides appointment scheduling, live floor queue tools, and WhatsApp notifications to independent salons. In-person services and payments at the salon are fulfilled directly by each participating salon.
                </p>
              </div>
              <div>
                <h2 className="text-base font-bold text-ink">2. Appointments &amp; No-Show Policy</h2>
                <p className="mt-1.5">
                  Customers can reschedule or cancel via WhatsApp within each salon&apos;s configured notice window. Repeated unnotified no-shows may temporarily restrict automated booking at that salon.
                </p>
              </div>
              <div>
                <h2 className="text-base font-bold text-ink">3. Salon Partner Responsibilities</h2>
                <p className="mt-1.5">
                  Salons are responsible for maintaining accurate working hours, service prices, specialist availability, and prompt counter confirmation of walk-in requests.
                </p>
              </div>
            </section>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
