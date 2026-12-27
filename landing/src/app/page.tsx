import type { Metadata } from 'next';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { HeroSection } from '@/components/sections/HeroSection';
import { LiveStatsStrip } from '@/components/sections/LiveStatsStrip';
import { ProductShowcaseSection } from '@/components/sections/ProductShowcaseSection';
import { FeaturesSection } from '@/components/sections/FeaturesSection';
import { BeforeAfterSection } from '@/components/sections/BeforeAfterSection';
import { HowItWorksSection } from '@/components/sections/HowItWorksSection';
import { PricingSection } from '@/components/sections/PricingSection';
import { FaqSection } from '@/components/sections/FaqSection';
import { CtaBanner } from '@/components/sections/CtaBanner';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  buildFaqJsonLd,
  buildPageMetadata,
  buildSoftwareApplicationJsonLd,
} from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'StyleSlot — WhatsApp Salon Appointment Booking Software (0% Commission)',
  description:
    'Free Early Access WhatsApp-first salon appointment booking software in India. Zero app installs, zero double-bookings, live chair queue & automated WhatsApp reminders.',
  path: '/',
});

export default function HomePage() {
  return (
    <>
      <JsonLd data={[buildSoftwareApplicationJsonLd(), buildFaqJsonLd()]} />
      <Navbar />
      <main className="overflow-x-clip">
        <HeroSection />
        <LiveStatsStrip />
        <ProductShowcaseSection />
        <FeaturesSection />
        <BeforeAfterSection />
        <HowItWorksSection />
        <PricingSection />
        <FaqSection />
        <CtaBanner />
      </main>
      <Footer />
    </>
  );
}
