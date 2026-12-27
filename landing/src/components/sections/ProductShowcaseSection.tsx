'use client';

import { useState } from 'react';
import {
  CalendarCheck,
  Camera,
  Check,
  Clock3,
  LayoutGrid,
  Phone,
  Plus,
  QrCode,
  RotateCcw,
  Scissors,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { Reveal } from '@/components/ui/Reveal';

type AdminTab = 'desk' | 'bookings' | 'clients' | 'services' | 'qr';

interface TabMeta {
  id: AdminTab;
  shortLabel: string;
  sidebarLabel: string;
  group: 'DAILY DESK' | 'CATALOG' | 'STORE';
  badge?: string;
  icon: typeof LayoutGrid;
  whyTitle: string;
  whyText: string;
}

const ADMIN_TABS: TabMeta[] = [
  {
    id: 'desk',
    shortLabel: 'Live Desk',
    sidebarLabel: 'Live Desk & Queue',
    group: 'DAILY DESK',
    badge: '1',
    icon: LayoutGrid,
    whyTitle: 'Why owners love Live Desk:',
    whyText:
      'See today’s earnings, busy chairs, and urgent 5-minute walk-in alerts on one clean screen.',
  },
  {
    id: 'bookings',
    shortLabel: 'Bookings',
    sidebarLabel: 'Appointments',
    group: 'DAILY DESK',
    badge: '2',
    icon: CalendarCheck,
    whyTitle: 'Track every visit stage:',
    whyText:
      'Follow each client from Booked → Confirmed → On Way → Arrived → In Chair → Done with zero confusion.',
  },
  {
    id: 'clients',
    shortLabel: 'Clients',
    sidebarLabel: 'Clients & Strikes',
    group: 'DAILY DESK',
    icon: Users,
    whyTitle: 'Spot loyal regulars & no-shows:',
    whyText:
      'Automatically saves client visit counts, total spending, and flags repeat no-show phone numbers.',
  },
  {
    id: 'services',
    shortLabel: 'Services',
    sidebarLabel: 'Services & Menu',
    group: 'CATALOG',
    icon: Scissors,
    whyTitle: '1-Photo rate card setup:',
    whyText:
      'Snap a photo of your printed menu to add Men, Women & Kids services in seconds—edit anytime.',
  },
  {
    id: 'qr',
    shortLabel: 'Store QR',
    sidebarLabel: 'Store QR & Link',
    group: 'STORE',
    icon: QrCode,
    whyTitle: 'Turn walk-ins into auto-rebookings:',
    whyText:
      'Print your salon QR standee for the counter or mirror—clients scan and book on WhatsApp in 20 seconds.',
  },
];

const BOOKING_STAGES = ['Booked', 'Confirm', 'On Way', 'Arrived', 'Chair', 'Done'];

export function ProductShowcaseSection() {
  const [activeTab, setActiveTab] = useState<AdminTab>('desk');
  const [urgentAccepted, setUrgentAccepted] = useState<'pending' | 'accepted'>('pending');

  const currentMeta = ADMIN_TABS.find((t) => t.id === activeTab) ?? ADMIN_TABS[0];

  return (
    <section id="salon-command" className="border-b border-hairline bg-surface py-12 sm:py-16 lg:py-20">
      <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-10">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-mintborder bg-tint px-3 py-1 text-xs font-bold text-brand-text">
              <Sparkles size={12} />
              Inside Your Salon Dashboard
            </div>
            <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
              A Real Glimpse of Your Salon Admin
            </h2>
            <p className="mt-2.5 text-sm text-ink-secondary sm:text-base">
              Tap the tabs below to preview the exact screens your salon uses every day—shown with sample data for <strong>Luxe Studio</strong>.
            </p>
          </div>
        </Reveal>

        <Reveal delayMs={60}>
          {/* Mobile App Tabs (< md) — cleanly wrapped so no tab is sliced off */}
          <div className="mt-6 flex flex-wrap justify-center gap-1.5 md:hidden">
            {ADMIN_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'border-brand bg-brand text-white shadow-sm'
                      : 'border-hairline bg-canvas text-ink-secondary'
                  }`}
                >
                  <Icon size={13} />
                  <span>{tab.shortLabel}</span>
                  {tab.badge ? (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                        active ? 'bg-white text-brand-text' : 'bg-surface text-ink'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Authentic Light-Mode Salon Admin Frame */}
          <div className="mt-3 overflow-hidden rounded-2xl border border-hairline bg-canvas shadow-lg sm:mt-8 sm:rounded-3xl">
            {/* Real Top Header Strip — single tidy row on 375px mobile */}
            <div className="flex items-center justify-between gap-2 border-b border-hairline bg-surface px-3.5 py-2.5 sm:px-6 sm:py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-xs font-extrabold text-white">
                  LX
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-extrabold text-ink">Luxe Studio</span>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-mintborder bg-tint px-2 py-0.5 text-[10px] font-bold text-brand-text">
                      <span className="h-1.5 w-1.5 rounded-full bg-brand animate-pulse" />
                      Live
                    </span>
                    <span className="hidden rounded-md border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-ink-secondary sm:inline-block">
                      #LUXE01
                    </span>
                  </div>
                  <div className="truncate text-[10.5px] text-ink-muted">Sample Salon Workspace</div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('qr')}
                  className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-canvas px-2.5 py-1.5 text-[11px] font-bold text-ink transition hover:border-brand"
                >
                  <QrCode size={13} className="text-brand" />
                  <span className="hidden sm:inline">Store QR</span>
                  <span className="sm:hidden">QR</span>
                </button>
                <span className="hidden items-center gap-1 rounded-lg bg-brand px-2.5 py-1.5 text-[11px] font-bold text-white sm:inline-flex">
                  <Plus size={13} /> Walk-In
                </span>
              </div>
            </div>

            <div className="grid min-w-0 md:grid-cols-12">
              {/* Desktop Real Left Sidebar (matches Salon Admin navigation) */}
              <aside className="hidden border-r border-hairline bg-surface p-4 md:col-span-3 md:block">
                {(['DAILY DESK', 'CATALOG', 'STORE'] as const).map((groupName) => (
                  <div key={groupName} className="mb-4 last:mb-0">
                    <div className="mb-1.5 px-2.5 text-[10px] font-extrabold tracking-wider text-ink-muted">
                      {groupName}
                    </div>
                    <div className="space-y-1">
                      {ADMIN_TABS.filter((t) => t.group === groupName).map((tab) => {
                        const Icon = tab.icon;
                        const active = activeTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveTab(tab.id)}
                            className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-bold transition ${
                              active
                                ? 'border border-mintborder bg-tint text-brand-text'
                                : 'text-ink-secondary hover:bg-canvas hover:text-ink'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <Icon size={15} className={active ? 'text-brand' : 'text-ink-muted'} />
                              {tab.sidebarLabel}
                            </span>
                            {tab.badge ? (
                              <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-extrabold text-white">
                                {tab.badge}
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </aside>

              {/* Main Workspace Area */}
              <div className="min-w-0 p-3.5 sm:p-6 md:col-span-9">
                {/* 1-Line Plain-English Feature Context Strip */}
                <div className="mb-4 rounded-xl border border-mintborder bg-tint px-3.5 py-2.5 text-xs leading-relaxed">
                  <span className="font-extrabold text-brand-text">{currentMeta.whyTitle} </span>
                  <span className="text-ink-secondary">{currentMeta.whyText}</span>
                </div>

                {/* VIEW 1: LIVE DESK & URGENT ALERTS */}
                {activeTab === 'desk' ? (
                  <div key="desk" className="animate-tab-in space-y-4">
                    {/* 4 Colored KPI Cards (matching real Salon Admin colors) */}
                    <div className="grid min-w-0 grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
                      <div className="rounded-xl border border-mintborder bg-surface p-3 shadow-sm">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-brand-text">
                          Earned Today
                        </div>
                        <div className="mt-1 text-lg font-extrabold text-ink sm:text-xl">₹4,850</div>
                        <div className="text-[10.5px] text-ink-muted">7 completed visits</div>
                      </div>
                      <div className="rounded-xl border border-sky-200 bg-surface p-3 shadow-sm dark:border-sky-500/30">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                          Active Visits
                        </div>
                        <div className="mt-1 text-lg font-extrabold text-ink sm:text-xl">3</div>
                        <div className="text-[10.5px] text-ink-muted">1 seated &bull; 2 arriving</div>
                      </div>
                      <div className="rounded-xl border border-amber-200 bg-surface p-3 shadow-sm dark:border-amber-500/30">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                          Quick Requests
                        </div>
                        <div className="mt-1 text-lg font-extrabold text-ink sm:text-xl">
                          {urgentAccepted === 'pending' ? '1' : '0'}
                        </div>
                        <div className="text-[10.5px] text-ink-muted">
                          {urgentAccepted === 'pending' ? 'Needs 1-tap reply' : 'All caught up'}
                        </div>
                      </div>
                      <div className="rounded-xl border border-violet-200 bg-surface p-3 shadow-sm dark:border-violet-500/30">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                          Open Stylists
                        </div>
                        <div className="mt-1 text-lg font-extrabold text-ink sm:text-xl">2 / 3</div>
                        <div className="text-[10.5px] text-ink-muted">1 busy &bull; 2 free</div>
                      </div>
                    </div>

                    {/* Queue + Right Stylist Floor Panel */}
                    <div className="grid min-w-0 gap-4 lg:grid-cols-12">
                      <div className="min-w-0 space-y-3 lg:col-span-8">
                        {/* Interactive Urgent Quick Request Card */}
                        {urgentAccepted === 'pending' ? (
                          <div className="rounded-xl border border-rose-300 bg-surface p-3.5 shadow-sm sm:p-4 dark:border-rose-500/40">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-ink-muted">
                                3:55 PM &bull; #BK-109 &bull; Quick Book
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10.5px] font-extrabold text-amber-700 dark:text-amber-300">
                                <Zap size={10} /> Quick Request &bull; 3m 45s left
                              </span>
                            </div>
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="text-sm font-extrabold text-ink">Aarav Patel</div>
                                <div className="text-xs text-ink-muted">
                                  Classic Haircut + Beard &bull; 45m &bull; Vishnu
                                </div>
                              </div>
                              <div className="text-sm font-extrabold text-ink">₹450</div>
                            </div>
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setUrgentAccepted('accepted')}
                                className="inline-flex items-center gap-1 rounded-lg bg-brand px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-brand-hover"
                              >
                                <Check size={13} /> Accept
                              </button>
                              <button
                                type="button"
                                onClick={() => setUrgentAccepted('accepted')}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-600 dark:border-rose-500/30 dark:text-rose-400"
                              >
                                <X size={13} /> Decline
                              </button>
                              <span className="ml-auto text-[10.5px] font-semibold text-ink-muted">
                                Tap Accept to preview
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="animate-tab-in flex flex-wrap items-center justify-between gap-2 rounded-xl border border-mintborder bg-tint p-3.5">
                            <div className="text-xs font-bold text-brand-text">
                              ✓ Aarav Patel confirmed — WhatsApp slot locked with Vishnu!
                            </div>
                            <button
                              type="button"
                              onClick={() => setUrgentAccepted('pending')}
                              className="inline-flex items-center gap-1 text-xs font-bold text-ink-secondary hover:text-ink"
                            >
                              <RotateCcw size={12} /> Reset alert
                            </button>
                          </div>
                        )}

                        {/* Confirmed Next Booking */}
                        <div className="rounded-xl border border-hairline bg-surface p-3.5 shadow-sm sm:p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-brand-text">
                              4:15 PM &bull; #BK-108 &bull; WhatsApp
                            </span>
                            <span className="rounded-full border border-mintborder bg-tint px-2.5 py-0.5 text-[10.5px] font-bold text-brand-text">
                              Confirmed
                            </span>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="text-sm font-extrabold text-ink">Meera Kapoor</div>
                              <div className="text-xs text-ink-muted">
                                Layer Cut &amp; Blowdry &bull; 45m &bull; Rohan
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-extrabold text-ink">₹699</span>
                              <span className="inline-flex items-center gap-1 rounded-lg bg-brand px-3 py-1.5 text-xs font-bold text-white">
                                <UserCheck size={12} /> Check In
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Right Panel: Live Stylist Floor */}
                      <div className="min-w-0 rounded-xl border border-hairline bg-surface p-3.5 shadow-sm lg:col-span-4">
                        <div className="mb-2.5 text-xs font-extrabold text-ink">
                          Live Stylist Floor
                        </div>
                        <div className="space-y-2">
                          {[
                            {
                              init: 'VI',
                              name: 'Vishnu',
                              status: 'Available',
                              sub: '18 services ready',
                              initCls: 'bg-emerald-600 text-white',
                              pillCls: 'bg-tint text-brand-text',
                            },
                            {
                              init: 'RO',
                              name: 'Rohan',
                              status: 'With Arjun',
                              sub: 'Ends ~4:35 PM',
                              initCls: 'bg-sky-600 text-white',
                              pillCls: 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
                            },
                            {
                              init: 'AM',
                              name: 'Aman',
                              status: 'On Leave',
                              sub: 'Casual Leave today',
                              initCls: 'bg-violet-600 text-white',
                              pillCls: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
                            },
                          ].map((st) => (
                            <div
                              key={st.name}
                              className="flex items-center justify-between gap-2 rounded-lg border border-hairline bg-canvas p-2.5"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-extrabold ${st.initCls}`}>
                                  {st.init}
                                </span>
                                <div className="min-w-0">
                                  <div className="truncate text-xs font-extrabold text-ink">{st.name}</div>
                                  <div className="truncate text-[10px] text-ink-muted">{st.sub}</div>
                                </div>
                              </div>
                              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${st.pillCls}`}>
                                {st.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* VIEW 2: BOOKINGS & 6-STAGE PROGRESS STEPPER */}
                {activeTab === 'bookings' ? (
                  <div key="bookings" className="animate-tab-in space-y-3">
                    {[
                      {
                        time: '4:30 PM • 27 Dec • #BK-201',
                        client: 'Kabir Verma',
                        svc: 'Moroccan Argan Hair Spa • Vishnu • 45m',
                        price: '₹1,299',
                        stageIdx: 1,
                        statusText: 'Waiting WhatsApp Reply',
                        actionLabel: 'Confirm Slot',
                      },
                      {
                        time: '5:00 PM • 27 Dec • #BK-202',
                        client: 'Priya Sharma',
                        svc: 'Glow Hydra Facial • Aman • 45m',
                        price: '₹999',
                        stageIdx: 2,
                        statusText: 'Client tapped "On My Way"',
                        actionLabel: 'Check In',
                      },
                    ].map((bk) => (
                      <div key={bk.client} className="rounded-xl border border-hairline bg-surface p-4 shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                            ● {bk.time}
                          </span>
                          <span className="text-sm font-extrabold text-ink">{bk.price}</span>
                        </div>
                        <div className="mt-1 text-sm font-extrabold text-ink">{bk.client}</div>
                        <div className="text-xs text-ink-muted">{bk.svc}</div>

                        {/* 6-Stage Mini Progress Stepper (wraps cleanly on 375px mobile) */}
                        <div className="mt-3 flex flex-wrap items-center gap-1 sm:gap-1.5">
                          {BOOKING_STAGES.map((stage, i) => (
                            <span
                              key={stage}
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                i === bk.stageIdx
                                  ? 'bg-brand text-white'
                                  : i < bk.stageIdx
                                    ? 'bg-tint text-brand-text'
                                    : 'bg-canvas text-ink-muted'
                              }`}
                            >
                              {stage}
                            </span>
                          ))}
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-2.5">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-secondary">
                            <Clock3 size={12} className="text-brand" /> {bk.statusText}
                          </span>
                          <div className="flex gap-2">
                            <span className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-canvas px-2.5 py-1 text-[11px] font-bold text-ink">
                              <Phone size={11} /> Call
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-lg bg-brand px-3 py-1 text-[11px] font-bold text-white">
                              {bk.actionLabel}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}

                {/* VIEW 3: CLIENTS & NO-SHOW STRIKES */}
                {activeTab === 'clients' ? (
                  <div key="clients" className="animate-tab-in grid gap-3 sm:grid-cols-3">
                    {[
                      {
                        name: 'Rahul Sharma',
                        phone: '+91 98260 11223',
                        visits: '12 Visits',
                        spent: '₹5,400',
                        badge: '0 Strikes • Regular',
                        badgeCls: 'bg-tint text-brand-text border-mintborder',
                        good: true,
                      },
                      {
                        name: 'Ananya Verma',
                        phone: '+91 98930 44551',
                        visits: '5 Visits',
                        spent: '₹3,150',
                        badge: '0 Strikes • Verified',
                        badgeCls: 'bg-tint text-brand-text border-mintborder',
                        good: true,
                      },
                      {
                        name: 'Guest Customer',
                        phone: '+91 97520 88910',
                        visits: '1 Visit • 2 Skipped',
                        spent: '₹299',
                        badge: '2 No-Show Strikes',
                        badgeCls: 'bg-rose-500/10 text-rose-600 border-rose-200 dark:text-rose-400 dark:border-rose-500/30',
                        good: false,
                      },
                    ].map((c) => (
                      <div key={c.name} className="rounded-xl border border-hairline bg-surface p-4 shadow-sm">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-extrabold text-ink">{c.name}</div>
                            <div className="text-[11px] text-ink-muted">{c.phone}</div>
                          </div>
                          {c.good ? (
                            <ShieldCheck size={16} className="shrink-0 text-brand" />
                          ) : (
                            <ShieldAlert size={16} className="shrink-0 text-rose-500" />
                          )}
                        </div>
                        <div className="mt-3 flex items-center justify-between text-xs font-bold text-ink">
                          <span>{c.visits}</span>
                          <span>{c.spent}</span>
                        </div>
                        <div className={`mt-3 inline-block rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${c.badgeCls}`}>
                          {c.badge}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}

                {/* VIEW 4: SERVICES & 1-PHOTO MENU SCAN */}
                {activeTab === 'services' ? (
                  <div key="services" className="animate-tab-in space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                        <span className="rounded-full bg-brand px-3 py-1 text-white">All (18)</span>
                        <span className="rounded-full border border-hairline bg-surface px-3 py-1 text-ink-secondary">Men (6)</span>
                        <span className="rounded-full border border-hairline bg-surface px-3 py-1 text-ink-secondary">Women (8)</span>
                        <span className="rounded-full border border-hairline bg-surface px-3 py-1 text-ink-secondary">Kids (4)</span>
                      </div>
                      <span className="inline-flex items-center gap-1.5 rounded-xl border border-mintborder bg-tint px-3 py-1.5 text-xs font-bold text-brand-text">
                        <Camera size={13} /> Scan Menu Card Photo
                      </span>
                    </div>

                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {[
                        { cat: 'Men', name: 'Classic Haircut & Wash', meta: '45 mins • 3 stylists', price: '₹300' },
                        { cat: 'Men', name: 'Beard Trim & Line-Up', meta: '20 mins • 3 stylists', price: '₹150' },
                        { cat: 'Unisex', name: 'Moroccan Keratin Spa', meta: '60 mins • 2 stylists', price: '₹1,200' },
                        { cat: 'Women', name: 'Glow Hydra Cleanup', meta: '45 mins • 2 stylists', price: '₹799' },
                      ].map((svc) => (
                        <div
                          key={svc.name}
                          className="flex items-center justify-between gap-2 rounded-xl border border-hairline bg-surface p-3.5 shadow-sm"
                        >
                          <div>
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-brand">
                              {svc.cat}
                            </span>
                            <div className="text-sm font-extrabold text-ink">{svc.name}</div>
                            <div className="text-[11px] text-ink-muted">{svc.meta}</div>
                          </div>
                          <div className="text-sm font-extrabold text-ink">{svc.price}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {/* VIEW 5: STORE QR STANDEE & WHATSAPP LINK */}
                {activeTab === 'qr' ? (
                  <div key="qr" className="animate-tab-in grid min-w-0 items-center gap-5 sm:grid-cols-12">
                    <div className="min-w-0 sm:col-span-5">
                      <div className="mx-auto max-w-[230px] rounded-2xl border border-mintborder bg-tint p-4 text-center">
                        <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-xl bg-white p-2 text-slate-900 shadow-sm">
                          <QrCode size={88} strokeWidth={1.6} />
                        </div>
                        <div className="mt-2.5 text-xs font-extrabold text-ink">Luxe Studio</div>
                        <div className="mt-1 inline-block rounded-lg border border-mintborder bg-surface px-2.5 py-0.5 font-mono text-[11px] font-extrabold text-brand-text">
                          Code: #LUXE01
                        </div>
                      </div>
                    </div>

                    <div className="min-w-0 space-y-2.5 sm:col-span-7">
                      <div className="text-sm font-extrabold text-ink">
                        Ready to Print &amp; Share Right Away
                      </div>
                      <p className="text-xs leading-relaxed text-ink-secondary sm:text-sm">
                        Download your counter QR from <strong>Store &amp; Settings</strong>. When clients scan it, WhatsApp opens with <strong>#LUXE01</strong> pre-filled.
                      </p>
                      <div className="rounded-xl border border-hairline bg-surface px-3.5 py-2.5 font-mono text-xs font-semibold text-brand">
                        book.styleslot.in/#book/luxe-studio
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
