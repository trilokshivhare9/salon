export interface SeoPillarFeature {
  title: string;
  description: string;
}

export interface SeoPillarStep {
  title: string;
  description: string;
}

export interface SeoComparisonItem {
  criterion: string;
  styleslot: string;
  legacyAlternative: string;
}

export interface SeoPillarFaq {
  question: string;
  answer: string;
}

export interface SeoPillarPageConfig {
  slug: string;
  navLabel: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  badge: string;
  h1: string;
  lead: string;
  highlights: string[];
  featuresHeading: string;
  featuresSubheading: string;
  features: SeoPillarFeature[];
  comparisonHeading?: string;
  comparisonAltHeader?: string;
  comparisonRows?: SeoComparisonItem[];
  stepsHeading: string;
  steps: SeoPillarStep[];
  faqs: SeoPillarFaq[];
  relatedSlugs: string[];
}

export const SEO_PILLAR_PAGES: Record<string, SeoPillarPageConfig> = {
  'salon-appointment-booking-software': {
    slug: 'salon-appointment-booking-software',
    navLabel: 'Salon Appointment Booking Software',
    metaTitle: 'Salon Appointment Booking Software — WhatsApp & Walk-In Queue',
    metaDescription:
      'All-in-one salon appointment booking software for Indian salons & studios. Accept WhatsApp bookings in 20 seconds, prevent chair double-bookings, manage stylist shifts & zero commission.',
    keywords: [
      'salon appointment booking software',
      'best salon booking software India',
      'hair salon appointment system',
      'unisex salon scheduling software',
    ],
    badge: 'Complete Salon Scheduling System',
    h1: 'Salon Appointment Booking Software Built Around WhatsApp & Your Floor',
    lead:
      'Manage advance appointments, multi-service combos, stylist schedules, breaks, and sudden walk-ins on one synchronized salon calendar — with automated WhatsApp booking links for every client.',
    highlights: [
      'Zero client app downloads or OTP friction',
      '0% commission on every booking',
      'Temporal database lock prevents chair clashes',
      'Free Early Access • Go live in 5 minutes',
    ],
    featuresHeading: 'Everything a Modern Salon Desk Needs to Stop Double-Bookings',
    featuresSubheading:
      'Whether a client scans your QR standee, messages WhatsApp from home, or walks up to the reception desk, every booking updates the exact same stylist timeline.',
    features: [
      {
        title: 'Multi-Service Combos & Qualified Stylist Matching',
        description:
          'Clients can bundle Men, Women, or Kids services (e.g., Haircut + Beard Trim + Facial) in one visit. StyleSlot only shows stylists trained to complete all selected services continuously.',
      },
      {
        title: 'Unified Walk-In Queue + Online Calendar',
        description:
          'Reception walk-ins immediately block open slots across WhatsApp. Urgent 15-minute walk-in requests alert your front desk for one-tap acceptance.',
      },
      {
        title: 'AI Rate-Card Menu Scanner',
        description:
          'Snap a photo of your printed salon price list to auto-import categories, durations, and pricing in minutes instead of typing 80 services manually.',
      },
      {
        title: 'Custom Stylist Shifts, Breaks & Salon Holidays',
        description:
          'Set weekly salon opening timings, tea/lunch breaks, individual stylist overrides, and planned festival closures so customers never book an empty chair.',
      },
      {
        title: 'Automated Reminders & Running-Late Cutoff Guard',
        description:
          'Clients confirm arrival, report delays, or reschedule right inside WhatsApp—helping your team refill cancelled chairs before losing revenue.',
      },
      {
        title: 'Repeat Visit History & Client Loyalty Tags',
        description:
          'Track client visit frequency, VIP regulars, and habitual no-show strikes scoped privately to your salon workspace.',
      },
    ],
    stepsHeading: 'How Top Salons Switch From Paper Registers to StyleSlot',
    steps: [
      {
        title: 'Import Services in Minutes With AI Scanner',
        description:
          'Scan your existing salon rate card or pick default unisex hair & skin categories to build a clean digital service menu.',
      },
      {
        title: 'Assign Stylists, Skills & Weekly Hours',
        description:
          'Map which stylists perform each treatment, configure lunch breaks, and connect your live desk schedule.',
      },
      {
        title: 'Share Your WhatsApp Booking Code or QR Standee',
        description:
          'Put your booking link on Instagram bio, Google Business Profile, and reception desk so customers book themselves 24/7.',
      },
    ],
    faqs: [
      {
        question: 'Why is StyleSlot better than generic calendar or spreadsheet booking tools?',
        answer:
          'Generic calendars do not match multi-service combos to qualified stylists, track lunch breaks, handle 15-minute walk-ins, or send pre-verified WhatsApp booking links without passwords.',
      },
      {
        question: 'Can both unisex salons and single-chair studios use StyleSlot?',
        answer:
          'Yes. StyleSlot supports single-stylist studios as easily as busy multi-branch salons with custom shifts, leave calendars, and gender/service filters.',
      },
      {
        question: 'Do customers need to pay online before visiting the salon?',
        answer:
          'No. Clients pay at your salon counter after service completion (Pay at Salon), so StyleSlot takes 0% marketplace commission.',
      },
    ],
    relatedSlugs: [
      'whatsapp-salon-booking-software',
      'free-salon-booking-software',
      'compare/styleslot-vs-commission-apps',
    ],
  },

  'whatsapp-salon-booking-software': {
    slug: 'whatsapp-salon-booking-software',
    navLabel: 'WhatsApp Salon Booking Software',
    metaTitle: 'WhatsApp Salon Booking Software — Confirm Slots in 20 Seconds',
    metaDescription:
      'Let salon customers book appointments directly from WhatsApp with zero app installs or OTPs. Pre-verified booking cards, live stylist slots & automated WhatsApp reminders.',
    keywords: [
      'WhatsApp salon booking software',
      'WhatsApp appointment booking for salon',
      'salon WhatsApp bot India',
      'WhatsApp salon scheduling',
    ],
    badge: 'WhatsApp-First Client Flow',
    h1: 'WhatsApp Salon Booking Software That Confirms Appointments in 20 Seconds',
    lead:
      'Customers already message your salon on WhatsApp. Instead of stylists pausing haircuts to reply manually, StyleSlot sends a clean 1-tap booking card tied to their WhatsApp number.',
    highlights: [
      'No mobile app download required for clients',
      'Phone number verified automatically via WhatsApp',
      'Automated arrival, delay & reschedule buttons',
      'QR standee & deep link for Instagram & Google Maps',
    ],
    featuresHeading: 'Designed Around How Indian Clients Actually Book Salons',
    featuresSubheading:
      'Over 90% of walk-in & repeat salon inquiries start on WhatsApp. StyleSlot converts chats into locked chair appointments without pushing clients to another app.',
    features: [
      {
        title: '1-Tap Verified WhatsApp Sessions',
        description:
          'When a client messages "Hi" or scans your salon QR code, they receive an encrypted 24-hour booking link pre-authenticated with their WhatsApp number—zero OTP waiting.',
      },
      {
        title: 'Instant Slot Lock + Receipt Inside Chat',
        description:
          'As soon as the customer picks services, stylist, and slot time, the appointment locks in PostgreSQL and their receipt + Google Maps directions arrive inside WhatsApp.',
      },
      {
        title: 'Interactive Reminder & Late Arrival Alerts',
        description:
          'Before their slot, automated reminders let clients tap "On the Way", "Arrived", or "Reschedule", notifying your front desk live in real time.',
      },
      {
        title: 'Smart Urgent Cutoff Visibility for Desk Staff',
        description:
          'If a client does not respond before your confirmation cutoff timer runs out, your desk sees a clear countdown alert to call and save the slot.',
      },
    ],
    stepsHeading: 'How a Client Books Through Your Centralized WhatsApp Flow',
    steps: [
      {
        title: 'Client Scans QR or Taps Your WhatsApp Link',
        description:
          'Your salon code opens directly in WhatsApp with zero manual search needed.',
      },
      {
        title: 'Taps "Book Slot" on a Clean Mobile Menu',
        description:
          'Selects up to 5 services, picks any available or preferred stylist, and views real open times.',
      },
      {
        title: 'Chair Locks Instantly for Your Team',
        description:
          'Your Salon Command desk receives a live alert with arrival timer and service breakdown.',
      },
    ],
    faqs: [
      {
        question: 'Does the customer need to remember a username or password?',
        answer:
          'Never. Their WhatsApp message generates a secure encrypted booking session automatically tied to their verified WhatsApp number.',
      },
      {
        question: 'What happens if two customers click the same 4:00 PM slot at the exact same second?',
        answer:
          'Our temporal exclusion database lock lets only one booking succeed for that stylist chair and instantly prompts the other client with the next free slot.',
      },
      {
        question: 'Can we share the WhatsApp booking link on Instagram and Google Maps?',
        answer:
          'Yes. Every salon receives a dedicated short booking link and printable QR code standee pre-selecting your salon in WhatsApp.',
      },
    ],
    relatedSlugs: [
      'salon-appointment-booking-software',
      'barbershop-and-mens-grooming-software',
      'compare/styleslot-vs-commission-apps',
    ],
  },

  'free-salon-booking-software': {
    slug: 'free-salon-booking-software',
    navLabel: 'Free Salon Booking Software (0% Commission)',
    metaTitle: 'Free Salon Booking Software — 0% Commission Early Access',
    metaDescription:
      'Start using free salon booking software during StyleSlot Early Access. Keep 100% of every haircut, facial & bridal appointment with 0% marketplace commission.',
    keywords: [
      'free salon booking software',
      'free salon appointment software India',
      'zero commission salon booking app',
      'free parlor management software',
    ],
    badge: '0% Commission • Free For Now',
    h1: 'Free Salon Booking Software With 0% Commission on Your Bookings',
    lead:
      'Many marketplaces charge 15–30% commission on new clients or push competitors next to your salon name. StyleSlot is built for direct salon-to-client bookings at ₹0 per appointment during Early Access.',
    highlights: [
      '₹0 setup fee & no credit card required',
      '0% commission — Pay at Salon directly to you',
      'Unlimited stylists, services & client bookings',
      'Your customers stay yours, never sold to rivals',
    ],
    featuresHeading: 'Why Direct Booking Beats Commission Marketplaces',
    featuresSubheading:
      'Keep your hard-earned margins and full client relationship while automating reception scheduling.',
    features: [
      {
        title: '100% Revenue Stays at Your Counter',
        description:
          'Clients settle bills directly with your salon via cash, UPI, or card after their visit. StyleSlot does not take cuts from your haircuts, color jobs, or bridal packages.',
      },
      {
        title: 'Your Brand, Your Client List',
        description:
          'Your QR standees and booking links send clients straight into your salon menu—never into a public marketplace showing rival salons nearby.',
      },
      {
        title: 'Full Early Access Included Free',
        description:
          'Get AI rate-card scanning, stylist scheduling, live floor desk alerts, strike tracking, and analytics at zero cost during Early Access.',
      },
    ],
    comparisonHeading: 'StyleSlot Early Access vs Marketplace Commission Apps',
    comparisonAltHeader: 'Typical Marketplace App',
    comparisonRows: [
      {
        criterion: 'Per-Booking Commission',
        styleslot: '0% Commission (Keep 100%)',
        legacyAlternative: '15% – 30% cut on marketplace bookings',
      },
      {
        criterion: 'Client Login Friction',
        styleslot: 'Zero downloads • Opens via WhatsApp',
        legacyAlternative: 'Requires app install or account signup',
      },
      {
        criterion: 'Competitor Ads Next to Your Menu',
        styleslot: 'Never — private to your salon code',
        legacyAlternative: 'Shows nearby competing salons',
      },
      {
        criterion: 'Early Access Cost',
        styleslot: 'Free for now (no card required)',
        legacyAlternative: 'Monthly seat fees + per-SMS charges',
      },
    ],
    stepsHeading: 'Start Free in 3 Simple Steps',
    steps: [
      {
        title: 'Request Your Salon Workspace',
        description:
          'Submit your salon details or connect with our onboarding team to activate your salon code.',
      },
      {
        title: 'Upload Your Service Menu in Seconds',
        description:
          'Use AI rate-card scanning or pick starter categories so clients see accurate timings and prices.',
      },
      {
        title: 'Accept Commission-Free Bookings on Day 1',
        description:
          'Share your WhatsApp link and QR standee with walk-ins and Instagram followers.',
      },
    ],
    faqs: [
      {
        question: 'Is there any hidden fee during Early Access?',
        answer:
          'No. Early Access includes core booking, stylist scheduling, live desk alerts, and WhatsApp flows completely free with 0% commission.',
      },
      {
        question: 'Will pricing ever change without warning?',
        answer:
          'Never. Active Early Access salons will always receive clear advance notice before any future commercial plans launch.',
      },
    ],
    relatedSlugs: [
      'salon-appointment-booking-software',
      'compare/styleslot-vs-commission-apps',
      'whatsapp-salon-booking-software',
    ],
  },

  'barbershop-and-mens-grooming-software': {
    slug: 'barbershop-and-mens-grooming-software',
    navLabel: 'Barbershop & Men’s Grooming Software',
    metaTitle: 'Barbershop Appointment & Walk-In Queue Software',
    metaDescription:
      'Built for fast-moving barbershops and men’s grooming studios. Fill open chairs with 15-min walk-in alerts, fair barber rotation, and 20-second WhatsApp booking.',
    keywords: [
      'barbershop appointment software',
      'barber shop queue management app',
      'mens salon booking software India',
      'walk in barber queue system',
    ],
    badge: 'Barbershops & Grooming Studios',
    h1: 'Barbershop Appointment & Walk-In Chair Software Built for Speed',
    lead:
      'Barbershops run on 20–45 minute haircuts, last-minute walk-ins, and loyal repeat clients who hate waiting on crowded benches. Keep every barber chair moving smoothly without phone interruptions.',
    highlights: [
      '20-second WhatsApp slot booking between cuts',
      '15-minute urgent walk-in chair matching',
      'Automatic haircut + beard combo duration calc',
      'Fair round-robin assignment across barbers',
    ],
    featuresHeading: 'Why Barbers & Grooming Studios Love StyleSlot',
    featuresSubheading:
      'Built so barbers focus on fades and shaves—not answering "bhai khali hai kya?" messages all day.',
    features: [
      {
        title: 'Any-Barber Fair Queue Balancing',
        description:
          'When a client chooses "Any Available Stylist", StyleSlot automatically routes the cut to keep chair utilization balanced across your team.',
      },
      {
        title: 'Combo Timings Calculated Automatically',
        description:
          'Haircut (30m) + Beard Trim (15m) + Head Massage (20m) seamlessly blocks 65 consecutive minutes for one qualified barber.',
      },
      {
        title: 'No-Show Strike Protection on Peak Weekends',
        description:
          'Spot repeat no-show numbers early and send automated arrival confirmations 60 minutes before weekend rushes.',
      },
    ],
    stepsHeading: 'Turn Walk-In Chaos Into Smooth Weekend Flow',
    steps: [
      {
        title: 'Place Your QR Standee at the Reception & Mirror',
        description:
          'Clients waiting for a busy chair scan once to book the next open slot automatically.',
      },
      {
        title: 'Log Counter Walk-Ins in 2 Taps',
        description:
          'Seated walk-ins block your online WhatsApp schedule instantly so double-bookings never happen.',
      },
      {
        title: 'Track Client Visit Frequency',
        description:
          'See regular 2-week haircut clients and VIP regulars right inside Clients & Strikes.',
      },
    ],
    faqs: [
      {
        question: 'Can a barbershop still take quick walk-ins alongside online bookings?',
        answer:
          'Yes. Counter walk-ins write directly to the same chair schedule, and slots within 15 minutes require quick salon acceptance so your floor stays in full control.',
      },
      {
        question: 'Can clients pick their favorite barber by name?',
        answer:
          'Yes. Clients can pick a specific barber to view only their live timings, or choose any available specialist for the earliest chair.',
      },
    ],
    relatedSlugs: [
      'salon-appointment-booking-software',
      'whatsapp-salon-booking-software',
      'free-salon-booking-software',
    ],
  },

  'compare/styleslot-vs-commission-apps': {
    slug: 'compare/styleslot-vs-commission-apps',
    navLabel: 'StyleSlot vs Commission Booking Apps',
    metaTitle: 'StyleSlot vs Commission Salon Booking Apps — Full Comparison',
    metaDescription:
      'Compare StyleSlot WhatsApp salon appointment software against marketplace commission booking apps. 0% commission, zero app installs, and unified walk-in queue locks.',
    keywords: [
      'fresha alternative India',
      'salon booking software without commission',
      'whatsapp booking vs salon app',
      'best salon software comparison',
    ],
    badge: 'Honest Platform Comparison',
    h1: 'StyleSlot vs Marketplace & Legacy Salon Booking Apps',
    lead:
      'Choosing salon appointment booking software comes down to one question: do customers actually download another app, and should you pay marketplace commission on repeat regulars?',
    highlights: [
      '0% commission vs marketplace discovery fees',
      'WhatsApp native vs mandatory consumer app download',
      'Direct salon QR & links vs shared competitor listings',
      'Live counter + WhatsApp unified slot locks',
    ],
    featuresHeading: 'Key Architectural Differences That Impact Salon Revenue',
    featuresSubheading:
      'Built specifically for high-repeat neighborhood salons, unisex studios, and barbershops.',
    features: [
      {
        title: 'WhatsApp Conversion vs App-Store Drop-Off',
        description:
          'Over half of first-time salon visitors abandon booking when asked to download an app or enter email/OTP verification. StyleSlot runs directly from WhatsApp.',
      },
      {
        title: 'Direct Client Ownership',
        description:
          'Marketplace apps often cross-promote competing salons near your area. With StyleSlot, clients only browse your salon menu, stylists, and offers.',
      },
      {
        title: 'Real-Time Counter & Online Concurrency',
        description:
          'Because database exclusion locks protect every stylist timeline, counter walk-ins and WhatsApp bookings never overwrite each other.',
      },
    ],
    comparisonHeading: 'Side-by-Side Comparison',
    comparisonAltHeader: 'Commission / Legacy Apps',
    comparisonRows: [
      {
        criterion: 'Booking Channel',
        styleslot: 'WhatsApp Chat + Instant Mobile Card',
        legacyAlternative: 'Separate consumer app download / portal',
      },
      {
        criterion: 'Client Login & OTP',
        styleslot: 'Zero OTPs — Verified automatically by WhatsApp',
        legacyAlternative: 'Account creation, email or SMS OTP required',
      },
      {
        criterion: 'Commission Fee',
        styleslot: '0% Commission (Pay at Salon)',
        legacyAlternative: 'Marketplace commission / payment processing markups',
      },
      {
        criterion: 'Walk-In + Online Sync',
        styleslot: 'Single unified engine with temporal slot lock',
        legacyAlternative: 'Often requires manual reception sync',
      },
      {
        criterion: 'Onboarding Menu Setup',
        styleslot: 'AI Rate-Card Scanner (~5 minutes)',
        legacyAlternative: 'Manual spreadsheet or ticket upload',
      },
    ],
    stepsHeading: 'Switching Without Disrupting Existing Regulars',
    steps: [
      {
        title: 'Keep Taking Appointments As Normal',
        description:
          'Set up your StyleSlot service list and stylist timings in under 5 minutes.',
      },
      {
        title: 'Replace Manual WhatsApp Replies With Your Salon Link',
        description:
          'Clients who message you immediately experience fast 20-second slot booking.',
      },
      {
        title: 'Save Commission on Every Single Visit',
        description:
          'Keep 100% of repeat client visits and direct Instagram/Google referrals.',
      },
    ],
    faqs: [
      {
        question: 'Do I lose control of my salon pricing or customer phone numbers?',
        answer:
          'Never. Your services, pricing, schedules, and salon client history stay inside your dedicated salon workspace.',
      },
      {
        question: 'Can StyleSlot replace paper appointment diaries completely?',
        answer:
          'Yes. Every WhatsApp booking, walk-in chair check-in, break, and holiday updates one shared real-time floor board.',
      },
    ],
    relatedSlugs: [
      'salon-appointment-booking-software',
      'free-salon-booking-software',
      'whatsapp-salon-booking-software',
    ],
  },
  'salon-booking-software-indore': {
    slug: 'salon-booking-software-indore',
    navLabel: 'Salon Booking Software in Indore',
    metaTitle: 'Salon Appointment Booking Software in Indore — WhatsApp & Walk-In',
    metaDescription:
      'Built in Indore, India: StyleSlot helps salons, unisex parlours & barbershops in Vijay Nagar, Palasia, Sapna Sangeeta, Bhawarkuan & across India take 20-second WhatsApp bookings with 0% commission.',
    keywords: [
      'salon booking software in Indore',
      'salon appointment booking software Indore',
      'salon management software Indore',
      'beauty parlour booking software Indore',
      'salon software Madhya Pradesh',
    ],
    badge: 'Built in Indore • Used Across India',
    h1: 'Salon Appointment Booking Software in Indore — Powered by WhatsApp',
    lead:
      'Made for salons, unisex studios, and barbershops across Vijay Nagar, Palasia, Bhawarkuan, Sapna Sangeeta, and all of India. Stop replying manually to "chair free?" on WhatsApp—let clients book slots in 20 seconds with 0% commission.',
    highlights: [
      'Local Indore onboarding & direct WhatsApp support (+91 77470 32315)',
      'Live Desk + Walk-In Queue + Client No-Show Strikes',
      '1-Photo AI Menu Scanner builds your digital rate card in 5 mins',
      'Free Early Access • 0% booking commission',
    ],
    featuresHeading: 'Built for Fast-Growing Salons in Indore & Across India',
    featuresSubheading:
      'From busy weekend walk-ins in Vijay Nagar to bridal & hair spa appointments in Palasia, every booking locks the exact stylist chair.',
    features: [
      {
        title: 'WhatsApp Salon Code & Counter QR Standee',
        description:
          'Put your custom #CODE (like #MP0901) or QR code on your salon mirror and Google Maps listing so local customers book in 3 taps.',
      },
      {
        title: 'Instant 5-Minute Walk-In Request Alerts',
        description:
          'Walk-in clients nearby request open chairs within 15 minutes, while your reception desk approves or declines in 1 tap.',
      },
      {
        title: 'Client Visit Ledger & Strike Guard',
        description:
          'Keep every client’s visit count and spend organized privately inside your salon workspace while spotting repeat no-shows.',
      },
      {
        title: 'Zero Commission — Clients Pay You Directly',
        description:
          'Unlike consumer directories, StyleSlot never takes a cut of your haircut or facial bill. Clients pay you via Cash or UPI at the shop.',
      },
    ],
    stepsHeading: 'Start Using StyleSlot in Your Indore Salon Today',
    steps: [
      {
        title: 'Claim Your Salon Code & Pin Location',
        description:
          'Register free in 30 seconds and pin your Indore or city shop location for automatic WhatsApp Google Maps directions.',
      },
      {
        title: 'Snap 1 Photo of Your Printed Rate Card',
        description:
          'Upload a photo of your menu and add your stylists—your digital WhatsApp booking link goes live immediately.',
      },
      {
        title: 'Need Personal Setup Help in Indore?',
        description:
          'Message Trilok Shivhare on WhatsApp (+91 77470 32315) or support@styleslot.in for a free 5-minute onboarding walkthrough.',
      },
    ],
    faqs: [
      {
        question: 'Is StyleSlot free for salons in Indore right now?',
        answer:
          'Yes. StyleSlot is free for now during Early Access with unlimited WhatsApp & walk-in bookings and 0% commission.',
      },
      {
        question: 'Can my Indore salon get direct onboarding support?',
        answer:
          'Yes. Call or WhatsApp +91 77470 32315 or email support@styleslot.in for direct assistance setting up your menu and staff shifts.',
      },
    ],
    relatedSlugs: [
      'salon-appointment-booking-software',
      'whatsapp-salon-booking-software',
      'free-salon-booking-software',
    ],
  },
};

export const SEO_PILLAR_LIST: SeoPillarPageConfig[] = Object.values(SEO_PILLAR_PAGES);
