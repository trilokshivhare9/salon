import type { Metadata } from 'next';
import { FAQS, SITE_CONFIG } from '@/config/site';

export interface BreadcrumbItem {
  name: string;
  path: string;
}

export interface PageMetadataInput {
  title: string;
  description: string;
  path: string;
  keywords?: string[];
  noIndex?: boolean;
}

export const DEFAULT_SEO_KEYWORDS: string[] = [
  'salon appointment booking software',
  'salon booking software India',
  'WhatsApp salon booking software',
  'free salon booking software India',
  'salon booking software Indore',
  'beauty parlour appointment software',
  'salon management software India',
  'unisex salon appointment app',
  'barbershop appointment software',
  'walk-in queue management salon',
  'zero commission salon booking',
  'StyleSlot',
];

/**
 * Generates consistent canonical, OpenGraph, Twitter, and robot metadata for static Next.js routes.
 */
export function buildPageMetadata({
  title,
  description,
  path,
  keywords,
  noIndex = false,
}: PageMetadataInput): Metadata {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const fullUrl =
    normalizedPath === '/'
      ? SITE_CONFIG.siteUrl
      : `${SITE_CONFIG.siteUrl}${normalizedPath}`;

  return {
    title,
    description,
    keywords: keywords ? [...keywords, ...DEFAULT_SEO_KEYWORDS] : DEFAULT_SEO_KEYWORDS,
    alternates: {
      canonical: normalizedPath,
    },
    robots: noIndex
      ? { index: false, follow: true }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            'max-video-preview': -1,
            'max-image-preview': 'large',
            'max-snippet': -1,
          },
        },
    openGraph: {
      title,
      description,
      url: fullUrl,
      siteName: SITE_CONFIG.brandName,
      locale: 'en_IN',
      type: 'website',
      images: [
        {
          url: '/og-image.png',
          width: 1200,
          height: 630,
          alt: `${SITE_CONFIG.brandName} — WhatsApp Salon Appointment Booking Software`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ['/og-image.png'],
    },
  };
}

export function buildOrganizationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${SITE_CONFIG.siteUrl}/#organization`,
    name: SITE_CONFIG.brandName,
    alternateName: ['StyleSlot India', 'StyleSlot Technologies', 'styleslot.in'],
    legalName: SITE_CONFIG.companyName,
    url: SITE_CONFIG.siteUrl,
    sameAs: [SITE_CONFIG.siteUrl],
    description:
      'StyleSlot (styleslot.in) is a WhatsApp-first salon appointment booking software, live chair queue desk, and walk-in management platform built in India by StyleSlot Technologies with 0% commission.',
    logo: {
      '@type': 'ImageObject',
      url: `${SITE_CONFIG.siteUrl}/favicon.png`,
      width: 512,
      height: 512,
    },
    image: `${SITE_CONFIG.siteUrl}/og-image.png`,
    email: SITE_CONFIG.salesEmail,
    founder: {
      '@type': 'Person',
      name: SITE_CONFIG.founderName,
    },
    foundingDate: '2026',
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Indore',
      addressRegion: 'Madhya Pradesh',
      addressCountry: 'IN',
    },
    areaServed: [
      { '@type': 'City', name: 'Indore' },
      { '@type': 'State', name: 'Madhya Pradesh' },
      { '@type': 'Country', name: 'India' },
    ],
    contactPoint: [
      {
        '@type': 'ContactPoint',
        contactType: 'sales and customer support',
        name: SITE_CONFIG.founderName,
        telephone: SITE_CONFIG.salesPhoneE164,
        email: SITE_CONFIG.salesEmail,
        availableLanguage: ['English', 'Hindi'],
      },
    ],
  };
}

export function buildWebSiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${SITE_CONFIG.siteUrl}/#website`,
    name: SITE_CONFIG.brandName,
    alternateName: ['StyleSlot Salon Software', 'styleslot.in'],
    url: SITE_CONFIG.siteUrl,
    description:
      'Official website of StyleSlot (styleslot.in) — WhatsApp salon appointment booking software for Indian salons, unisex studios, and barbershops.',
    publisher: {
      '@id': `${SITE_CONFIG.siteUrl}/#organization`,
    },
  };
}

export function buildSoftwareApplicationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    '@id': `${SITE_CONFIG.siteUrl}/#software`,
    name: 'StyleSlot — WhatsApp Salon Appointment Booking Software',
    alternateName: 'StyleSlot (styleslot.in)',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web, WhatsApp',
    url: SITE_CONFIG.siteUrl,
    sameAs: SITE_CONFIG.siteUrl,
    screenshot: `${SITE_CONFIG.siteUrl}/og-image.png`,
    description:
      'StyleSlot (https://styleslot.in) by StyleSlot Technologies is a WhatsApp-first salon appointment booking software and live chair management dashboard for salons in India—20-second WhatsApp booking without app downloads, 1-photo AI rate card scanner, automated WhatsApp arrival reminders, and 0% booking commission.',
    featureList: [
      '20-Second WhatsApp Chat-to-Slot Appointment Booking (Zero App Install)',
      'Zero Double-Booking Shared Calendar Across WhatsApp & Walk-Ins',
      'Multi-Service & Qualified Stylist Matching (Men, Women, Kids)',
      'Live Chair Queue & 5-Minute Walk-In Request Alerts',
      'Automated WhatsApp Check-In Reminders & Client Strike Tracking',
      '1-Photo Printed Menu Card Scanner Setup',
    ],
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'INR',
      availability: 'https://schema.org/InStock',
      description: 'Free Early Access with 0% commission per appointment',
      url: `${SITE_CONFIG.siteUrl}/register`,
    },
    publisher: {
      '@id': `${SITE_CONFIG.siteUrl}/#organization`,
    },
    provider: {
      '@id': `${SITE_CONFIG.siteUrl}/#organization`,
    },
  };
}

export function buildFaqJsonLd(
  faqs: ReadonlyArray<{ question: string; answer: string }> = FAQS,
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  };
}

export function buildBreadcrumbJsonLd(items: BreadcrumbItem[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item:
        item.path === '/'
          ? SITE_CONFIG.siteUrl
          : `${SITE_CONFIG.siteUrl}${item.path}`,
    })),
  };
}
