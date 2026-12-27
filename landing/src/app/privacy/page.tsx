import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { SITE_CONFIG } from '@/config/site';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Privacy Policy',
  description:
    'How StyleSlot protects customer WhatsApp numbers, booking sessions, and salon tenant data.',
  path: '/privacy',
});

export default function PrivacyPage() {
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
            <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">Privacy Policy</h1>
            <p className="mt-1 text-xs text-ink-muted">
              Effective Date: December 2026 • {SITE_CONFIG.brandName} ({SITE_CONFIG.country})
            </p>

            <section className="mt-7 space-y-5 text-sm leading-relaxed text-ink-secondary">
              <div>
                <h2 className="text-base font-bold text-ink">1. Information We Collect</h2>
                <p className="mt-1.5">
                  When booking a salon visit or signing in as a salon partner, {SITE_CONFIG.brandName} processes only your WhatsApp phone number, display name, service preferences, and appointment records for the chosen salon.
                </p>
              </div>
              <div>
                <h2 className="text-base font-bold text-ink">2. Purpose of Processing</h2>
                <p className="mt-1.5">
                  Customer information is used strictly to calculate live slot availability, prevent double-bookings, and send booking confirmations, arrival updates, and reschedule/cancellation replies on WhatsApp.
                </p>
              </div>
              <div>
                <h2 className="text-base font-bold text-ink">3. WhatsApp Link &amp; Session Hardening</h2>
                <p className="mt-1.5">
                  Customer booking links expire after 24 hours, store only SHA-256 hashed tokens server-side, apply Referrer-Policy isolation, and never expose personal phone numbers in URL paths.
                </p>
              </div>
              <div>
                <h2 className="text-base font-bold text-ink">4. Zero Data Selling &amp; Tenant Isolation</h2>
                <p className="mt-1.5">
                  We never sell or rent customer data to third parties. Every salon&apos;s customers, appointments, and staff schedules are strictly isolated per salon tenant.
                </p>
              </div>
              <div>
                <h2 className="text-base font-bold text-ink">5. Contact</h2>
                <p className="mt-1.5">
                  Privacy inquiries or deletion requests may be sent to{' '}
                  <a href={`mailto:${SITE_CONFIG.contactEmail}`} className="font-semibold text-brand underline">
                    {SITE_CONFIG.contactEmail}
                  </a>.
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
