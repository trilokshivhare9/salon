'use client';

import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Send,
  Signal,
  Wifi,
  Zap,
} from 'lucide-react';

type SimStage = 'chat' | 'services' | 'schedule' | 'confirmed';
type ServiceCategory = 'Men' | 'Women' | 'Kids';

interface SimService {
  id: string;
  category: ServiceCategory;
  name: string;
  durationMins: number;
  price: number;
  description: string;
}

const SIM_SERVICES: SimService[] = [
  {
    id: 'beard',
    category: 'Men',
    name: 'Beard Trim & Line-Up',
    durationMins: 20,
    price: 150,
    description:
      'Precision razor sculpting, cheek line clean-up, soothing beard oil & cold towel finish.',
  },
  {
    id: 'haircut',
    category: 'Men',
    name: 'Classic Haircut & Styling',
    durationMins: 45,
    price: 300,
    description:
      'Tailored scissor & clipper cut suited to your face shape, wash & matte blow-dry.',
  },
  {
    id: 'head',
    category: 'Men',
    name: 'Head Massage & Wash',
    durationMins: 20,
    price: 200,
    description:
      'Relaxing acupressure scalp massage with warm herbal oil and invigorating shampoo rinse.',
  },
  {
    id: 'hairspa',
    category: 'Women',
    name: 'Keratin Smooth Hair Spa',
    durationMins: 60,
    price: 750,
    description:
      'Deep protein mask, ozone steam infusion & frizz-control serum for glossy hair.',
  },
  {
    id: 'cleanup',
    category: 'Women',
    name: 'Glow Vitamin-C Cleanup',
    durationMins: 40,
    price: 550,
    description:
      'Gentle pore exfoliation, steam extraction, chilled brightening mask & SPF finish.',
  },
  {
    id: 'kidscut',
    category: 'Kids',
    name: 'Junior Gentle Haircut',
    durationMins: 30,
    price: 200,
    description:
      'Comfortable, patient scissor cut for kids under 12 with quick styling included.',
  },
];

const SPECIALISTS = [
  { id: 'any', name: 'Any', slots: ['9:30 AM', '10:00 AM', '11:30 AM', '5:00 PM', '6:30 PM', '7:30 PM'] },
  { id: 'kishan', name: 'Kishan', slots: ['10:00 AM', '11:30 AM', '5:00 PM', '7:00 PM'] },
  { id: 'vishnu', name: 'Vishnu', slots: ['9:30 AM', '12:00 PM', '5:30 PM', '7:30 PM'] },
  { id: 'aman', name: 'Aman', slots: ['9:00 AM', '10:30 AM', '6:00 PM', '8:00 PM'] },
];

const DATES = [
  { key: 'today', label: 'Today', sub: '25 Dec' },
  { key: 'tmrw', label: 'Tmrw', sub: '26 Dec' },
  { key: 'sun', label: 'Sun', sub: '27 Dec' },
];

export function HeroBookingSimulator() {
  const [stage, setStage] = useState<SimStage>('chat');
  const [hiSent, setHiSent] = useState(true);
  const [chatSheet, setChatSheet] = useState<'welcome' | 'quick' | 'info'>('welcome');

  const [category, setCategory] = useState<ServiceCategory>('Men');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedDescId, setExpandedDescId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>(['beard', 'haircut']);

  const [specialistId, setSpecialistId] = useState<string>('any');
  const [dateKey, setDateKey] = useState<string>('today');
  const [selectedSlot, setSelectedSlot] = useState<string>('10:00 AM');

  const chosenSpecialist =
    SPECIALISTS.find((s) => s.id === specialistId) || SPECIALISTS[0];
  const chosenDate = DATES.find((d) => d.key === dateKey) || DATES[0];

  const visibleServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return SIM_SERVICES.filter((svc) => {
      if (q) {
        return (
          svc.name.toLowerCase().includes(q) ||
          svc.description.toLowerCase().includes(q)
        );
      }
      return svc.category === category;
    });
  }, [category, searchQuery]);

  const selectedServices = useMemo(
    () => SIM_SERVICES.filter((s) => selectedIds.includes(s.id)),
    [selectedIds],
  );
  const totalPrice = selectedServices.reduce((sum, s) => sum + s.price, 0);
  const totalMins = selectedServices.reduce((sum, s) => sum + s.durationMins, 0);

  const toggleService = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSelectSpecialist = (id: string) => {
    setSpecialistId(id);
    const sp = SPECIALISTS.find((s) => s.id === id);
    if (sp && !sp.slots.includes(selectedSlot)) {
      setSelectedSlot(sp.slots[0]);
    }
  };

  const handleReplayFromStart = () => {
    setStage('chat');
    setHiSent(false);
    setChatSheet('welcome');
  };

  const steps: Array<{ id: SimStage; label: string }> = [
    { id: 'chat', label: '1. Chat' },
    { id: 'services', label: '2. Menu' },
    { id: 'schedule', label: '3. Slot' },
    { id: 'confirmed', label: '4. Receipt' },
  ];

  return (
    <div className="mx-auto w-full max-w-[330px] sm:max-w-[300px]">
      {/* Mobile Step Switcher above card so all 4 customer steps are immediately accessible */}
      <div className="mb-2.5 grid grid-cols-4 gap-1 rounded-xl border border-hairline bg-canvas p-1 text-[11px] font-semibold sm:hidden">
        {steps.map((step) => (
          <button
            key={step.id}
            type="button"
            onClick={() => {
              if (step.id === 'chat') {
                setHiSent(true);
                setChatSheet('welcome');
              }
              setStage(step.id);
            }}
            className={`flex items-center justify-center whitespace-nowrap rounded-lg px-1.5 py-1.5 transition ${
              stage === step.id
                ? 'bg-brand text-white shadow-sm'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            {step.label}
          </button>
        ))}
      </div>

      {/* Clean card on mobile (< sm); slim realistic smartphone bezel on desktop (sm+) */}
      <div className="rounded-2xl border border-hairline bg-surface shadow-md sm:rounded-[44px] sm:border-0 sm:bg-slate-900 sm:p-[7px] sm:shadow-[0_24px_55px_-16px_rgba(15,23,42,0.35)] sm:ring-1 sm:ring-white/10 dark:sm:bg-[#182229] dark:sm:ring-white/15">
        <div className="flex h-[375px] flex-col overflow-hidden rounded-2xl bg-surface sm:h-[548px] sm:rounded-[37px]">
          {/* Top Status Bar + Slim Dynamic Island (Desktop chassis only) */}
          <div
            className={`hidden items-center justify-between px-5 pb-1.5 pt-2.5 text-[10px] font-bold sm:flex ${
              stage === 'chat' || stage === 'confirmed'
                ? 'bg-[#075E54] text-white dark:bg-[#202C33]'
                : 'bg-surface text-ink'
            }`}
          >
            <span>9:41</span>
            <span
              aria-hidden="true"
              className="h-[14px] w-[62px] rounded-full bg-black/90 ring-1 ring-white/10"
            />
            <span className="flex items-center gap-1">
              <Signal size={10} />
              <Wifi size={10} />
            </span>
          </div>

          {/* STAGE 1 & STAGE 4: WHATSAPP MOBILE SCREEN */}
          {stage === 'chat' || stage === 'confirmed' ? (
            <>
              {/* WhatsApp Contact Bar */}
              <div className="flex items-center justify-between bg-[#075E54] px-4 py-2.5 text-white sm:pb-2.5 sm:pt-1 dark:bg-[#202C33]">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-xs font-extrabold text-white ring-2 ring-white/15">
                    S
                  </span>
                  <div>
                    <div className="flex items-center gap-1 text-[12.5px] font-bold leading-tight">
                      StyleSlot Official <BadgeCheck size={13} className="text-[#25D366]" />
                    </div>
                    <div className="text-[10px] text-white/75">Business Account</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleReplayFromStart}
                  title="Replay demo from start"
                  className="rounded-full bg-white/10 p-1.5 text-white/90 transition hover:bg-white/20"
                >
                  <RotateCcw size={13} />
                </button>
              </div>

              {/* Clean Uncluttered Chat Body */}
              <div className="flex flex-1 flex-col justify-between overflow-y-auto bg-[#EFEAE2] p-3.5 text-xs dark:bg-[#0B141A]">
                {stage === 'chat' ? (
                  <div className="space-y-2.5">
                    <div className="mx-auto w-fit rounded-lg bg-white/85 px-2.5 py-1 text-[10px] font-medium text-slate-600 shadow-sm dark:bg-[#182229] dark:text-slate-300">
                      Sample Customer Flow • QR Salon Code
                    </div>

                    {hiSent ? (
                      <>
                        {/* Customer outgoing QR prefilled salon code */}
                        <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-tr-sm bg-[#D9FDD3] px-3 py-2 text-slate-900 shadow-sm dark:bg-[#005C4B] dark:text-white">
                          <div className="flex items-end gap-2">
                            <span className="font-semibold">Hi LUXE01</span>
                            <span className="inline-flex items-center gap-0.5 text-[9.5px] opacity-65">
                              2:30 PM <CheckCheck size={11} className="text-sky-500" />
                            </span>
                          </div>
                        </div>

                        {chatSheet === 'welcome' ? (
                          <div className="w-[93%] overflow-hidden rounded-2xl rounded-tl-sm bg-white text-slate-900 shadow-sm dark:bg-[#202C33] dark:text-slate-100">
                            <div className="p-3.5">
                              <div className="text-[10.5px] font-bold uppercase tracking-wide text-[#00A884]">
                                Luxe Cuts Studio • Verified
                              </div>
                              <p className="mt-1 text-[13px] font-bold">
                                Welcome! Book your visit in 20 sec
                              </p>
                              <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                                Tap <strong>Book Slot</strong> to choose services &amp; stylist, or check instant walk-in chair availability.
                              </p>
                            </div>
                            <div className="divide-y divide-slate-100 border-t border-slate-100 text-center text-[12px] font-bold dark:divide-white/10 dark:border-white/10">
                              <button
                                type="button"
                                onClick={() => setStage('services')}
                                className="flex w-full items-center justify-center gap-1.5 bg-[#E7F8EF] py-2.5 text-[#008069] transition hover:bg-[#00A884] hover:text-white dark:bg-[#00A884]/20 dark:text-[#25D366]"
                              >
                                Book Slot →
                              </button>
                              <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-white/10">
                                <button
                                  type="button"
                                  onClick={() => setChatSheet('quick')}
                                  className="py-2 text-[11.5px] text-[#008069] transition hover:bg-slate-50 dark:text-[#25D366] dark:hover:bg-white/5"
                                >
                                  ⚡ Quick Book
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setChatSheet('info')}
                                  className="py-2 text-[11.5px] text-[#008069] transition hover:bg-slate-50 dark:text-[#25D366] dark:hover:bg-white/5"
                                >
                                  📍 Salon Info
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : null}

                        {chatSheet === 'quick' ? (
                          <div className="w-[93%] rounded-2xl rounded-tl-sm bg-white p-3.5 text-slate-900 shadow-sm dark:bg-[#202C33] dark:text-slate-100">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-[#008069] dark:text-[#25D366]">
                                ⚡ Next Walk-In Chair
                              </span>
                              <button
                                type="button"
                                onClick={() => setChatSheet('welcome')}
                                className="text-[10.5px] font-bold text-slate-500 hover:underline"
                              >
                                ← Back
                              </button>
                            </div>
                            <p className="mt-1.5 text-[12px] font-bold">
                              Free in 10 mins with Kishan
                            </p>
                            <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                              Select services to lock priority chair check-in right away.
                            </p>
                            <button
                              type="button"
                              onClick={() => setStage('services')}
                              className="mt-3 w-full rounded-xl bg-[#00A884] py-2 text-[11.5px] font-bold text-white"
                            >
                              Pick Services Now →
                            </button>
                          </div>
                        ) : null}

                        {chatSheet === 'info' ? (
                          <div className="w-[93%] rounded-2xl rounded-tl-sm bg-white p-3.5 text-slate-900 shadow-sm dark:bg-[#202C33] dark:text-slate-100">
                            <div className="flex items-center justify-between">
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#008069] dark:text-[#25D366]">
                                <MapPin size={12} /> Luxe Cuts Studio
                              </span>
                              <button
                                type="button"
                                onClick={() => setChatSheet('welcome')}
                                className="text-[10.5px] font-bold text-slate-500 hover:underline"
                              >
                                ← Back
                              </button>
                            </div>
                            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                              Vijay Nagar Main Road, Indore
                              <br />
                              Hours: 9:00 AM – 9:00 PM (Break 1:30–2:30 PM)
                            </p>
                            <button
                              type="button"
                              onClick={() => setStage('services')}
                              className="mt-3 w-full rounded-xl bg-[#00A884] py-2 text-[11.5px] font-bold text-white"
                            >
                              Book Slot →
                            </button>
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <div className="mt-12 rounded-2xl border border-dashed border-[#00A884]/50 bg-white/95 p-4 text-center text-slate-800 shadow-sm dark:bg-[#202C33] dark:text-slate-100">
                        <p className="text-xs font-bold">Customer scans your salon QR</p>
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-300">
                          WhatsApp pre-fills your unique Salon Code so the booking stays linked to your salon only.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setHiSent(true);
                            setChatSheet('welcome');
                          }}
                          className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#00A884] px-4 py-2 text-xs font-bold text-white shadow-sm"
                        >
                          <Send size={13} /> Send Sample Code &ldquo;Hi LUXE01&rdquo;
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  /* STAGE 4: FOCUSED CONFIRMED RECEIPT — ZERO CUTOFF */
                  <div className="space-y-2.5">
                    <div className="mx-auto w-fit rounded-lg bg-white/85 px-2.5 py-1 text-[10px] font-medium text-slate-600 shadow-sm dark:bg-[#182229] dark:text-slate-300">
                      Instant WhatsApp Confirmation
                    </div>

                    <div className="ml-auto w-fit rounded-2xl rounded-tr-sm bg-[#D9FDD3] px-3 py-1.5 text-[11px] text-slate-900 shadow-sm dark:bg-[#005C4B] dark:text-white">
                      Confirmed slot for {selectedSlot} ✓
                    </div>

                    <div className="w-[95%] rounded-2xl rounded-tl-sm border-l-4 border-[#00A884] bg-white p-3.5 text-slate-900 shadow-sm dark:bg-[#202C33] dark:text-slate-100">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-white/10">
                        <span className="text-xs font-extrabold text-[#008069] dark:text-[#25D366]">
                          ✅ Booking Confirmed
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                          #SS-4821
                        </span>
                      </div>

                      <div className="mt-2.5 space-y-1.5 text-[11px] text-slate-700 dark:text-slate-200">
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500">Salon</span>
                          <span className="font-bold text-right">Luxe Cuts Studio</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500">Services</span>
                          <span className="font-semibold text-right">
                            {selectedServices.map((s) => s.name).join(', ') || 'Classic Haircut'}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500">Time</span>
                          <span className="font-bold text-right">
                            {chosenDate.label} ({chosenDate.sub}), {selectedSlot}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500">Specialist</span>
                          <span className="font-semibold text-right">{chosenSpecialist.name}</span>
                        </div>
                        <div className="flex justify-between gap-2 border-t border-slate-100 pt-1.5 dark:border-white/10">
                          <span className="text-slate-500">Pay at Salon</span>
                          <span className="text-xs font-extrabold text-[#008069] dark:text-[#25D366]">
                            ₹{totalPrice || 300}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleReplayFromStart}
                        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#00A884] py-2 text-[11.5px] font-bold text-white transition hover:bg-[#008f70]"
                      >
                        <RotateCcw size={12} /> Replay Full Demo
                      </button>
                    </div>
                  </div>
                )}

                <div className="pt-2 text-center text-[10px] text-slate-500 dark:text-slate-400">
                  Interactive UI preview • Live salon bookings run inside WhatsApp
                </div>
              </div>

              {/* Authentic Bottom WhatsApp Input + Home Indicator */}
              <div className="bg-[#F0F2F5] px-3 pb-2.5 pt-2 dark:bg-[#202C33]">
                <div className="flex items-center gap-2">
                  <div className="flex-1 rounded-full bg-white px-3.5 py-1.5 text-[11px] text-slate-500 dark:bg-[#2A3942] dark:text-slate-300">
                    {stage === 'confirmed'
                      ? 'Reminder set before visit...'
                      : hiSent
                        ? 'Tap Book Slot above...'
                        : 'Hi LUXE01'}
                  </div>
                  <button
                    type="button"
                    aria-label="Continue demo"
                    onClick={() => {
                      if (!hiSent) setHiSent(true);
                      else if (stage === 'chat') setStage('services');
                      else handleReplayFromStart();
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-[#00A884] text-white"
                  >
                    <Send size={13} />
                  </button>
                </div>
                <div className="mx-auto mt-2 h-1 w-24 rounded-full bg-slate-400/50" />
              </div>
            </>
          ) : null}

          {/* STAGE 2: IN-APP BOOKING CARD — PICK SERVICES */}
          {stage === 'services' ? (
            <>
              <div className="flex items-center justify-between border-b border-hairline bg-surface px-3 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    aria-label="Back to WhatsApp chat"
                    onClick={() => setStage('chat')}
                    className="rounded-lg p-1 text-ink-muted hover:bg-canvas hover:text-ink"
                  >
                    <ArrowLeft size={14} />
                  </button>
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-mintborder bg-tint text-[11px] font-bold text-brand-text">
                    L
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 text-[11.5px] font-bold text-ink">
                      <span className="truncate">Luxe Cuts Studio</span>
                      <BadgeCheck size={11} className="shrink-0 text-brand" />
                    </div>
                    <div className="text-[9.5px] text-ink-muted">Indore • Open until 9 PM</div>
                  </div>
                </div>
                <span className="shrink-0 rounded-full border border-hairline bg-canvas px-2 py-0.5 text-[9.5px] font-semibold text-ink-secondary">
                  1 / 2
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-3">
                <div className="mb-2 grid grid-cols-3 rounded-lg border border-hairline bg-surface p-0.5 text-center text-[10.5px] font-semibold">
                  {(['Men', 'Women', 'Kids'] as ServiceCategory[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setCategory(cat);
                        setSearchQuery('');
                      }}
                      className={`rounded-md py-1 transition ${
                        category === cat && !searchQuery
                          ? 'bg-brand text-white'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="relative mb-2.5">
                  <Search size={12} className="absolute left-2.5 top-2 text-ink-muted" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search haircut, beard..."
                    className="h-7 w-full rounded-lg border border-hairline bg-surface pl-7 pr-2.5 text-[11px] text-ink outline-none focus:border-brand"
                  />
                </div>

                <div className="space-y-2">
                  {visibleServices.map((svc) => {
                    const active = selectedIds.includes(svc.id);
                    const isExpanded = expandedDescId === svc.id;
                    return (
                      <div
                        key={svc.id}
                        className={`rounded-xl border px-2.5 py-2 transition ${
                          active
                            ? 'border-brand bg-tint/40'
                            : 'border-hairline bg-surface'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-[11.5px] font-bold text-ink">
                              {svc.name}
                            </div>
                            <div className="text-[10px] text-ink-muted">
                              {svc.durationMins} mins
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <span className="text-[11px] font-bold text-ink">₹{svc.price}</span>
                            <button
                              type="button"
                              onClick={() => toggleService(svc.id)}
                              className={`inline-flex items-center gap-0.5 rounded-md px-2 py-1 text-[10px] font-bold transition ${
                                active
                                  ? 'bg-brand text-white'
                                  : 'border border-hairline bg-canvas text-ink hover:border-brand'
                              }`}
                            >
                              {active ? <Check size={10} /> : <Plus size={10} />}
                              {active ? 'Added' : 'Add'}
                            </button>
                          </div>
                        </div>
                        <div className="mt-1 flex items-baseline justify-between gap-1.5">
                          <p
                            className={`text-[10px] leading-snug text-ink-secondary ${
                              isExpanded ? '' : 'line-clamp-1'
                            }`}
                          >
                            {svc.description}
                          </p>
                          <button
                            type="button"
                            onClick={() => setExpandedDescId(isExpanded ? null : svc.id)}
                            className="inline-flex shrink-0 items-center gap-0.5 text-[9.5px] font-bold text-brand hover:underline"
                          >
                            {isExpanded ? (
                              <>
                                Less <ChevronUp size={10} />
                              </>
                            ) : (
                              <>
                                More <ChevronDown size={10} />
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-hairline bg-surface px-3 pb-2 pt-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[11.5px] font-bold text-ink">
                      {selectedIds.length} Service{selectedIds.length === 1 ? '' : 's'} • ₹
                      {totalPrice}
                    </div>
                    <div className="text-[9.5px] text-ink-muted">
                      {totalMins} mins • Pay at salon
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={selectedIds.length === 0}
                    onClick={() => setStage('schedule')}
                    className="rounded-lg bg-brand px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-brand-hover disabled:opacity-40"
                  >
                    Pick Slot →
                  </button>
                </div>
                <div className="mx-auto mt-1.5 h-1 w-20 rounded-full bg-hairline" />
              </div>
            </>
          ) : null}

          {/* STAGE 3: IN-APP BOOKING CARD — SPECIALIST & SLOT */}
          {stage === 'schedule' ? (
            <>
              <div className="flex items-center justify-between border-b border-hairline bg-surface px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Back to services"
                    onClick={() => setStage('services')}
                    className="rounded-lg p-1 text-ink-muted hover:bg-canvas hover:text-ink"
                  >
                    <ArrowLeft size={15} />
                  </button>
                  <div>
                    <div className="text-xs font-bold text-ink">Luxe Cuts Studio</div>
                    <div className="text-[10px] text-ink-muted">Choose Specialist &amp; Slot</div>
                  </div>
                </div>
                <span className="rounded-full border border-mintborder bg-tint px-2 py-0.5 text-[10px] font-bold text-brand-text">
                  Step 2 of 2
                </span>
              </div>

              <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
                <div className="flex items-center justify-between rounded-xl border border-hairline bg-surface px-3 py-2 text-[11px]">
                  <span className="truncate font-semibold text-ink">
                    {selectedServices.length} Service{selectedServices.length === 1 ? '' : 's'} • {totalMins}m • ₹{totalPrice}
                  </span>
                  <button
                    type="button"
                    onClick={() => setStage('services')}
                    className="shrink-0 font-bold text-brand hover:underline"
                  >
                    Edit
                  </button>
                </div>

                <div className="rounded-xl border border-hairline bg-surface p-3">
                  <div className="mb-2 text-[11px] font-bold text-ink">Choose Specialist</div>
                  <div className="grid grid-cols-4 gap-2 text-center text-[10.5px]">
                    {SPECIALISTS.map((sp) => {
                      const active = specialistId === sp.id;
                      return (
                        <button
                          key={sp.id}
                          type="button"
                          onClick={() => handleSelectSpecialist(sp.id)}
                          className="group"
                        >
                          <span
                            className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full border font-bold transition ${
                              active
                                ? 'border-brand bg-brand text-white'
                                : 'border-hairline bg-canvas text-ink group-hover:border-brand'
                            }`}
                          >
                            {sp.id === 'any' ? <Zap size={14} fill="currentColor" /> : sp.name[0]}
                          </span>
                          <span
                            className={`mt-1 block truncate ${
                              active ? 'font-bold text-brand-text' : 'text-ink-secondary'
                            }`}
                          >
                            {sp.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-hairline bg-surface p-3">
                  <div className="mb-2 text-[11px] font-bold text-ink">Pick Date</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {DATES.map((d) => (
                      <button
                        key={d.key}
                        type="button"
                        onClick={() => setDateKey(d.key)}
                        className={`rounded-lg border py-1.5 text-center text-[11px] transition ${
                          dateKey === d.key
                            ? 'border-brand bg-brand font-bold text-white'
                            : 'border-hairline bg-canvas text-ink'
                        }`}
                      >
                        <div>{d.label}</div>
                        <div className="text-[9.5px] opacity-80">{d.sub}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-hairline bg-surface p-3">
                  <div className="mb-2 text-[11px] font-bold text-ink">
                    Available Slots ({chosenSpecialist.name})
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {chosenSpecialist.slots.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setSelectedSlot(slot)}
                        className={`rounded-lg border py-1.5 text-[11px] font-semibold transition ${
                          selectedSlot === slot
                            ? 'border-brand bg-brand text-white'
                            : 'border-hairline bg-canvas text-ink hover:border-brand'
                        }`}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="border-t border-hairline bg-surface px-4 pb-2.5 pt-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-ink">
                      ₹{totalPrice || 300} • {selectedSlot}
                    </div>
                    <div className="text-[10px] text-ink-muted">Instant WhatsApp receipt</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setHiSent(true);
                      setChatSheet('welcome');
                      setStage('confirmed');
                    }}
                    className="rounded-xl bg-brand px-3.5 py-2 text-xs font-bold text-white transition hover:bg-brand-hover"
                  >
                    Confirm Booking →
                  </button>
                </div>
                <div className="mx-auto mt-2 h-1 w-24 rounded-full bg-hairline" />
              </div>
            </>
          ) : null}
        </div>
      </div>

      {/* Slim Compact Step Switcher Below Frame (Desktop) */}
      <div className="mt-3 hidden grid-cols-4 gap-1 rounded-xl border border-hairline bg-canvas p-1 text-[11px] font-semibold sm:grid">
        {steps.map((step) => (
          <button
            key={step.id}
            type="button"
            onClick={() => {
              if (step.id === 'chat') {
                setHiSent(true);
                setChatSheet('welcome');
              }
              setStage(step.id);
            }}
            className={`flex items-center justify-center whitespace-nowrap rounded-lg px-2 py-1.5 transition ${
              stage === step.id
                ? 'bg-brand text-white shadow-sm'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            {step.label}
          </button>
        ))}
      </div>
    </div>
  );
}
