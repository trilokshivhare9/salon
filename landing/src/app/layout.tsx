import type { Metadata } from 'next';
import Script from 'next/script';
import { JsonLd } from '@/components/seo/JsonLd';
import { SITE_CONFIG } from '@/config/site';
import {
  DEFAULT_SEO_KEYWORDS,
  buildOrganizationJsonLd,
  buildWebSiteJsonLd,
} from '@/lib/seo';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_CONFIG.siteUrl),
  applicationName: SITE_CONFIG.brandName,
  title: {
    default:
      'StyleSlot — WhatsApp Salon Appointment Booking Software (0% Commission)',
    template: '%s | StyleSlot',
  },
  description:
    'StyleSlot is WhatsApp-first salon appointment booking software for Indian salons & barbershops. Turn chats into confirmed slots in 20 seconds with zero app downloads, live chair queue & 0% commission.',
  keywords: DEFAULT_SEO_KEYWORDS,
  authors: [{ name: SITE_CONFIG.companyName, url: SITE_CONFIG.siteUrl }],
  creator: SITE_CONFIG.companyName,
  publisher: SITE_CONFIG.companyName,
  alternates: {
    canonical: '/',
  },
  robots: {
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
    title:
      'StyleSlot — WhatsApp Salon Appointment Booking Software (0% Commission)',
    description:
      'Turn every WhatsApp chat into a confirmed salon appointment in 20 seconds. Live walk-in queue, multi-service specialist match & automated reminders built for Indian salons.',
    type: 'website',
    locale: 'en_IN',
    siteName: SITE_CONFIG.brandName,
    url: SITE_CONFIG.siteUrl,
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'StyleSlot — WhatsApp-First Salon Appointment Booking Software',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'StyleSlot — WhatsApp Salon Appointment Booking Software',
    description:
      '24/7 WhatsApp booking links, zero double-bookings, live chair queue & automated reminders with 0% commission.',
    images: ['/og-image.png'],
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '32x32 48x48', type: 'image/x-icon' },
      { url: '/icon-48.png', sizes: '48x48', type: 'image/png' },
      { url: '/icon-96.png', sizes: '96x96', type: 'image/png' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/favicon.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: '/favicon.ico',
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <body className="font-sans antialiased bg-canvas text-ink">
        <Script id="styleslot-theme-init" strategy="beforeInteractive">
          {`try{var t=localStorage.getItem('styleslot_landing_theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark');}}catch(e){}`}
        </Script>
        <JsonLd data={[buildOrganizationJsonLd(), buildWebSiteJsonLd()]} />
        {children}
      </body>
    </html>
  );
}
