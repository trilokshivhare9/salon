import type { Metadata } from 'next';
import { PillarPageTemplate } from '@/components/seo/PillarPageTemplate';
import { SEO_PILLAR_PAGES } from '@/config/seo-pages';
import { buildPageMetadata } from '@/lib/seo';

const page = SEO_PILLAR_PAGES['salon-booking-software-indore'];

export const metadata: Metadata = buildPageMetadata({
  title: page.metaTitle,
  description: page.metaDescription,
  path: `/${page.slug}`,
  keywords: page.keywords,
});

export default function SalonBookingSoftwareIndorePage() {
  return <PillarPageTemplate page={page} />;
}
