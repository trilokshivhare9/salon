import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { SITE_CONFIG } from '@/config/site';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'User Data Deletion Instructions',
  description:
    'How to request removal of WhatsApp and salon booking data from StyleSlot.',
  path: '/data-deletion',
});

export default function DataDeletionPage() {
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
            <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">
              User Data Deletion Instructions
            </h1>
            <p className="mt-1 text-xs text-ink-muted">
              Meta WhatsApp &amp; Platform Compliance • {SITE_CONFIG.brandName}
            </p>

            <section className="mt-7 space-y-4 text-sm leading-relaxed text-ink-secondary">
              <p>
                You may request permanent deletion of your profile, phone number, and appointment records from {SITE_CONFIG.brandName} at any time:
              </p>
              <ol className="list-decimal space-y-2 pl-5">
                <li>
                  Send an email to{' '}
                  <a href={`mailto:${SITE_CONFIG.contactEmail}`} className="font-semibold text-brand underline">
                    {SITE_CONFIG.contactEmail}
                  </a>{' '}
                  with subject <strong>&ldquo;Data Deletion Request&rdquo;</strong> and include the WhatsApp number used to book.
                </li>
                <li>
                  Or contact us via{' '}
                  <a
                    href={SITE_CONFIG.getDemoWhatsAppLink('Hi StyleSlot team, I would like to request deletion of my booking data.')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-brand underline"
                  >
                    WhatsApp Support
                  </a>
                  . Verified requests are completed within 7 business days.
                </li>
              </ol>
            </section>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
