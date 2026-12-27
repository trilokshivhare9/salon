import type {
  ComparisonRow,
  FaqItem,
  FeatureItem,
  WorkflowStep,
} from '@/types/site';

export const SITE_CONFIG = {
  brandName: 'StyleSlot',
  tagline: 'WhatsApp-First Salon Booking & Floor Operations',
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || 'https://styleslot.in',
  appBaseUrl: process.env.NEXT_PUBLIC_APP_BASE_URL || 'https://app.styleslot.in',
  loginUrl: process.env.NEXT_PUBLIC_APP_LOGIN_URL || 'https://app.styleslot.in/login',
  apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL || 'https://api.styleslot.in/api/v1',
  demoWhatsAppNumber: process.env.NEXT_PUBLIC_DEMO_WHATSAPP_NUMBER || '917999817743',
  selfRegistrationEnabled:
    process.env.NEXT_PUBLIC_SELF_REGISTRATION_ENABLED === 'true',
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'support@styleslot.in',
  founderName: 'Trilok Shivhare',
  salesPhoneDisplay: '+91 77470 32315',
  salesPhoneE164: '+917747032315',
  salesWhatsAppDigits: '917747032315',
  salesEmail: 'trilokshivhare9@gmail.com',
  companyName: 'StyleSlot Technologies',
  country: 'India',
  getDemoWhatsAppLink(customMessage?: string): string {
    const clean = String(this.demoWhatsAppNumber).replace(/[^\d]/g, '');
    const msg = encodeURIComponent(
      customMessage || 'Hi StyleSlot team, I want to learn more about free salon setup.',
    );
    return `https://wa.me/${clean}?text=${msg}`;
  },
  getOnboardingWhatsAppLink(): string {
    return this.getDemoWhatsAppLink(
      'Hi StyleSlot team, I want to register my salon on StyleSlot.',
    );
  },
  getProductInfoWhatsAppLink(): string {
    const msg = encodeURIComponent(
      'Hi Trilok, I want more details about StyleSlot for my salon.',
    );
    return `https://wa.me/${this.salesWhatsAppDigits}?text=${msg}`;
  },
  getCentralWhatsAppUrl(): string {
    const clean = String(this.demoWhatsAppNumber).replace(/[^\d]/g, '');
    return `https://wa.me/${clean}`;
  },
};

export const FEATURES: FeatureItem[] = [
  {
    id: 'whatsapp-portal',
    title: 'Clients Book Inside WhatsApp',
    badge: 'No App Download',
    visualTag: '1 tap to open salon booking card',
    accent: 'emerald',
    description:
      'Your customer sends "Hi" or scans your QR code. StyleSlot replies immediately with your clean service list—no app install or password needed.',
    icon: 'MessageSquare',
  },
  {
    id: 'multi-service',
    title: 'Pick Multiple Services & Right Stylist',
    badge: 'Men • Women • Kids',
    visualTag: 'Haircut + Beard + Spa in 1 slot',
    accent: 'sky',
    description:
      'Clients book 1 or multiple services together and only see stylists who do those services and are free at that exact time.',
    icon: 'Scissors',
  },
  {
    id: 'zero-conflict',
    title: 'Zero Double-Booking Promise',
    badge: 'Always Synced',
    visualTag: '1 chair = 1 confirmed booking',
    accent: 'violet',
    description:
      'WhatsApp bookings, your reception desk, and walk-in entries share one live calendar—so two people never get the same chair time.',
    icon: 'ShieldCheck',
  },
  {
    id: 'walkin-queue',
    title: 'Smart Walk-In & Quick Chair Queue',
    badge: 'Next 15 Mins',
    visualTag: '5-min Urgent Accept / Decline card',
    accent: 'amber',
    description:
      'Clients nearby can request an empty chair right away, and your counter desk sees an urgent alert to accept or decline in 1 tap.',
    icon: 'Zap',
  },
  {
    id: 'reminders',
    title: 'Auto WhatsApp Reminders Cut No-Shows',
    badge: 'Client Alerts',
    visualTag: '"On My Way" • "15m Late" • Strikes',
    accent: 'rose',
    description:
      'Automatic WhatsApp reminders ask clients to confirm before arriving—and track habitual no-show numbers so your team stays protected.',
    icon: 'BellRing',
  },
  {
    id: 'ai-menu',
    title: 'Upload Your Printed Menu With 1 Photo',
    badge: '5-Min Setup',
    visualTag: 'Camera photo → Full digital menu',
    accent: 'teal',
    description:
      'Skip typing 50 services by hand. Snap one clear photo of your salon rate card and StyleSlot fills in prices, times, and categories for you.',
    icon: 'Sparkles',
  },
];

export const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    step: '01',
    title: 'Scan QR or Send Your Salon Code',
    description:
      'Customer scans your desk QR or sends #YOURCODE on WhatsApp. Your salon menu opens immediately.',
    highlight: 'No app needed • Instant reply',
  },
  {
    step: '02',
    title: 'Choose Services, Stylist & Time',
    description:
      'Client picks services (Men / Women / Kids), chooses a favorite stylist or "Any Available", and taps a free time.',
    highlight: 'Takes ~20 seconds on mobile',
  },
  {
    step: '03',
    title: 'Slot Locks & Receipt Arrives on WhatsApp',
    description:
      'Your salon dashboard alerts you right away while the client gets directions, time, and reminders on WhatsApp.',
    highlight: '0% Commission • Pay at salon',
  },
];

export const BEFORE_AFTER_ROWS: ComparisonRow[] = [
  {
    topic: 'Replying to Clients',
    before: 'Barbers stop mid-haircut to reply "free at 4?" on personal WhatsApp.',
    after: 'Auto-replies 24/7 with live open slots, prices & instant booking.',
  },
  {
    topic: 'Chair Confusion',
    before: 'Paper diary & verbal promises cause weekend waiting arguments.',
    after: 'One live screen tracks every WhatsApp & walk-in chair safely.',
  },
  {
    topic: 'Empty Chairs & No-Shows',
    before: 'Clients forget appointments and waste 45-minute chair slots.',
    after: 'Auto WhatsApp reminders let clients tap "On My Way" or Reschedule.',
  },
  {
    topic: 'Customer Booking Experience',
    before: 'Customers hate downloading apps, signing up, or reading blurry PDF menus.',
    after: 'Clean mobile card right inside WhatsApp—done in 3 easy taps.',
  },
];

export const FAQS: FaqItem[] = [
  {
    question: 'What is StyleSlot (styleslot.in)?',
    answer:
      'StyleSlot (https://styleslot.in) is a WhatsApp-first salon appointment booking software and live chair management dashboard built by StyleSlot Technologies in India. Salons onboard in 5 minutes using 1-photo menu setup and accept 20-second WhatsApp & walk-in bookings with 0% commission.',
  },
  {
    question: 'How much does StyleSlot cost right now?',
    answer:
      'It is completely free right now during Early Access—including unlimited WhatsApp & walk-in bookings, staff shifts, AI menu upload, and 0% booking commission.',
  },
  {
    question: 'Do my customers need to download an app or create a password?',
    answer:
      'No. Clients tap Book Slot right inside WhatsApp and book immediately without downloading an app, remembering passwords, or entering OTPs.',
  },
  {
    question: 'Does StyleSlot take any commission from my bookings?',
    answer:
      'Zero commission. Clients pay directly at your salon after their service (Cash or UPI), so 100% of every visit stays with you.',
  },
  {
    question: 'Can it handle both advance bookings and counter walk-ins together?',
    answer:
      'Yes. Walk-ins added at your counter and WhatsApp bookings share the exact same live calendar—making accidental double-bookings impossible.',
  },
  {
    question: 'Can a customer book multiple services at once?',
    answer:
      'Yes. Clients can bundle multiple services (e.g. Haircut + Beard + Massage) and StyleSlot matches them only with stylists who do all of them continuously.',
  },
  {
    question: 'How long does it take to set up a new salon?',
    answer:
      'Under 5 minutes. Register your Salon Code, snap one photo of your printed menu card, add your stylists, and your QR standee is ready to use.',
  },
];
