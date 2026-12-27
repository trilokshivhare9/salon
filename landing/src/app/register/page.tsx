import type { Metadata } from 'next';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { SalonRegistrationForm } from '@/components/sections/SalonRegistrationForm';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Register Your Salon Free — StyleSlot Setup',
  description:
    'Create your StyleSlot salon workspace in 30 seconds and launch automated WhatsApp bookings with 0% commission.',
  path: '/register',
});

export default function RegisterSalonPage() {
  return (
    <>
      <Navbar />
      <main className="min-h-[80vh] overflow-x-clip bg-canvas py-5 sm:py-14">
        <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-10">
          <SalonRegistrationForm />
        </div>
      </main>
      <Footer />
    </>
  );
}
