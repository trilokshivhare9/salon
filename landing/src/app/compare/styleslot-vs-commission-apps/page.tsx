import type { Metadata } from 'next';
import { PillarPageTemplate } from '@/components/seo/PillarPageTemplate';
import { SEO_PILLAR_PAGES } from '@/config/seo-pages';
import { buildPageMetadata } from '@/lib/seo';

const page = SEO_PILLAR_PAGES['compare/styleslot-vs-commission-apps'];

export const metadata: Metadata = buildPageMetadata({
  title: page.metaTitle,
  description: page.metaDescription,
  path: `/${page.slug}`,
  keywords: page.keywords,
});

export default function CompareStyleSlotPage() {
  return <PillarPageTemplate page={page} />;
}
