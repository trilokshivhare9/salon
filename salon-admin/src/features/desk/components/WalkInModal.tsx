import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  CloudSun,
  Loader2,
  Moon,
  Phone,
  Plus,
  Scissors,
  Search,
  Sun,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import { deskApi } from '@/features/desk/api';
import type { CatalogService, StaffMember } from '@/features/desk/types';
import { walkInSchema } from '@/features/desk/schemas';
import { formatCategoryIcon } from '@/features/services/utils/category-icons';
import { formatCategoryDisplayName } from '@/features/services/utils/service-filters';
import { phoneSchema, sanitizePhoneInput } from '@/lib/validation/common';
import { formatTime12h, getLocalIsoDate } from '@/lib/utils/date-time';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

interface WalkInModalProps {
  open: boolean;
  onClose: () => void;
  defaultStylistId?: string;
  defaultDate?: string;
  title?: string;
  services: CatalogService[];
  staff: StaffMember[];
  submitting: boolean;
  onCreateWalkIn: (payload: {
    customerPhone: string;
    customerName?: string;
    serviceIds: string[];
    stylistId?: string;
    date?: string;
    startTime: string;
    notes?: string;
  }) => Promise<unknown>;
}

type GenderFilter = 'ALL' | 'MALE' | 'FEMALE' | 'KIDS' | 'UNISEX';

const GENDER_TABS: Array<{ value: GenderFilter; label: string; emoji: string }> = [
  { value: 'ALL', label: 'All', emoji: '✨' },
  { value: 'MALE', label: 'Men', emoji: '👨' },
  { value: 'FEMALE', label: 'Women', emoji: '👩' },
  { value: 'KIDS', label: 'Kids', emoji: '🧒' },
  { value: 'UNISEX', label: 'Unisex', emoji: '💈' },
];

const NON_BOOKABLE_STATUSES = new Set([
  'WEEKLY_OFF',
  'SALON_OFF',
  'ON_LEAVE',
  'INACTIVE',
  'OFF_TODAY',
  'SALON_CLOSED',
]);

function resolveStylistStatusStyle(opStatus?: string, label?: string | null) {
  const status = String(opStatus || 'AVAILABLE').toUpperCase();
  if (status === 'AVAILABLE') {
    return {
      dotClass: 'bg-emerald-500',
      badgeClass: 'text-emerald-700 dark:text-emerald-300',
      shortLabel: label || 'Free Now',
      disabled: false,
    };
  }
  if (status === 'WORKING' || status === 'BUSY') {
    return {
      dotClass: 'bg-amber-500',
      badgeClass: 'text-amber-700 dark:text-amber-300',
      shortLabel: label || 'In Chair',
      disabled: false,
    };
  }
  if (status === 'ON_BREAK') {
    return {
      dotClass: 'bg-amber-400',
      badgeClass: 'text-amber-700 dark:text-amber-300',
      shortLabel: label || 'On Break',
      disabled: false,
    };
  }
  if (status === 'SALON_OFF' || status === 'SALON_CLOSED') {
    return {
      dotClass: 'bg-rose-500',
      badgeClass: 'text-rose-600 dark:text-rose-400',
      shortLabel: label || 'Salon Off',
      disabled: true,
    };
  }
  if (status === 'ON_LEAVE') {
    return {
      dotClass: 'bg-rose-500',
      badgeClass: 'text-rose-600 dark:text-rose-400',
      shortLabel: label || 'On Leave',
      disabled: true,
    };
  }
  return {
    dotClass: 'bg-zinc-400',
    badgeClass: 'text-ink-muted',
    shortLabel: label || 'Weekly Off',
    disabled: NON_BOOKABLE_STATUSES.has(status) || true,
  };
}

function getSlotPeriodMeta(hhmm: string): {
  label: 'Morning' | 'Afternoon' | 'Evening';
  badgeClass: string;
  period: 'morning' | 'afternoon' | 'evening';
} {
  const hour = Number(hhmm.split(':')[0] || 0);
  if (hour < 12) {
    return {
      label: 'Morning',
      period: 'morning',
      badgeClass:
        'border-amber-300/70 bg-amber-50 text-amber-800 dark:border-amber-400/35 dark:bg-amber-500/12 dark:text-amber-300',
    };
  }
  if (hour < 17) {
    return {
      label: 'Afternoon',
      period: 'afternoon',
      badgeClass:
        'border-sky-300/70 bg-sky-50 text-sky-700 dark:border-sky-400/35 dark:bg-sky-500/12 dark:text-sky-300',
    };
  }
  return {
    label: 'Evening',
    period: 'evening',
    badgeClass:
      'border-violet-300/70 bg-violet-50 text-violet-700 dark:border-violet-400/35 dark:bg-violet-500/12 dark:text-violet-300',
  };
}

function getStylistFirstName(name: string): string {
  const clean = String(name || '').trim();
  return clean.split(/\s+/)[0] || clean || 'Stylist';
}

function formatCompactDuration(minutes: number): string {
  const mins = Math.max(0, Number(minutes || 0));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m === 0) return `${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${mins}m`;
}

function resolveSlotOutcomeMeta(isoStartTime?: string): {
  tier: 'ARRIVED' | 'CONFIRMED' | 'BOOKED';
  pillLabel: string;
  pillClass: string;
  ctaPrefix: string;
} {
  if (!isoStartTime) {
    return {
      tier: 'ARRIVED',
      pillLabel: 'Select a time slot',
      pillClass: 'border-hairline bg-canvas text-ink-muted',
      ctaPrefix: 'Confirm Slot',
    };
  }
  const diffMins = (new Date(isoStartTime).getTime() - Date.now()) / 60_000;
  if (diffMins <= 15) {
    return {
      tier: 'ARRIVED',
      pillLabel: 'Arrived • Ready for Chair',
      pillClass:
        'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
      ctaPrefix: 'Check In Now',
    };
  }
  if (diffMins <= 120) {
    return {
      tier: 'CONFIRMED',
      pillLabel: 'Confirmed • 15m Reminder',
      pillClass:
        'border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300',
      ctaPrefix: 'Confirm Slot',
    };
  }
  return {
    tier: 'BOOKED',
    pillLabel: 'Booked • 2h & 15m Reminders',
    pillClass:
      'border-violet-500/35 bg-violet-500/12 text-violet-700 dark:text-violet-300',
    ctaPrefix: 'Book Slot',
  };
}

export function WalkInModal({
  open,
  onClose,
  defaultStylistId = '',
  defaultDate,
  title = 'New Counter Booking',
  services,
  staff,
  submitting,
  onCreateWalkIn,
}: WalkInModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [stylistId, setStylistId] = useState(defaultStylistId);
  const [selectedDate, setSelectedDate] = useState(
    () => defaultDate || getLocalIsoDate(),
  );
  const [startTime, setStartTime] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [genderFilter, setGenderFilter] = useState<GenderFilter>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [noticeText, setNoticeText] = useState('');

  const categoryMenuRef = useRef<HTMLDivElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const errorBannerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!errorText) return;
    errorBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [errorText]);

  useEffect(() => {
    if (open) {
      setStep(1);
      setStylistId(defaultStylistId);
      setSelectedDate(defaultDate || getLocalIsoDate());
      setStartTime('');
      setErrorText('');
      setNoticeText('');
    }
  }, [open, defaultStylistId, defaultDate]);

  useEffect(() => {
    if (!categoryMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        categoryMenuRef.current &&
        !categoryMenuRef.current.contains(event.target as Node)
      ) {
        setCategoryMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setCategoryMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [categoryMenuOpen]);

  const activeServices = useMemo(
    () =>
      services.filter((s) =>
        s.status ? s.status === 'ACTIVE' : s.isActive !== false,
      ),
    [services],
  );

  const categoryOptions = useMemo(() => {
    const map = new Map<
      string,
      { value: string; label: string; icon: string; count: number }
    >();
    for (const svc of activeServices) {
      const rawCat =
        String(svc.serviceCategory?.name || svc.category || 'General').trim() ||
        'General';
      const key = rawCat.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, {
          value: rawCat,
          label: formatCategoryDisplayName(rawCat),
          icon: formatCategoryIcon(svc.serviceCategory?.icon, rawCat),
          count: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [activeServices]);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeServices.filter((svc) => {
      const svcGender = String(
        svc.targetGender || svc.gender || 'UNISEX',
      ).toUpperCase();
      if (genderFilter !== 'ALL' && svcGender !== genderFilter) {
        return false;
      }
      if (categoryFilter !== 'ALL') {
        const svcCat = String(svc.serviceCategory?.name || svc.category || 'General')
          .trim()
          .toLowerCase();
        if (svcCat !== categoryFilter.toLowerCase()) {
          return false;
        }
      }
      if (q) {
        const catStr = String(
          svc.serviceCategory?.name || svc.category || '',
        ).toLowerCase();
        if (!svc.name.toLowerCase().includes(q) && !catStr.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [activeServices, genderFilter, categoryFilter, searchQuery]);

  const selectedCategoryOption = useMemo(
    () =>
      categoryOptions.find(
        (c) => c.value.toLowerCase() === categoryFilter.toLowerCase(),
      ) || null,
    [categoryOptions, categoryFilter],
  );

  const selectedServicesList = useMemo(
    () => activeServices.filter((s) => selectedServiceIds.includes(s.id)),
    [activeServices, selectedServiceIds],
  );

  const selectedSummary = useMemo(
    () => ({
      count: selectedServicesList.length,
      totalMins: selectedServicesList.reduce(
        (sum, s) => sum + Number(s.durationMinutes || 0),
        0,
      ),
      totalPrice: selectedServicesList.reduce(
        (sum, s) => sum + Number(s.price || 0),
        0,
      ),
    }),
    [selectedServicesList],
  );

  const sortedServiceKey = useMemo(
    () => [...selectedServiceIds].sort().join(','),
    [selectedServiceIds],
  );

  const availabilityQuery = useQuery({
    queryKey: [
      'desk',
      'walk-in-availability',
      sortedServiceKey,
      stylistId || 'any',
      selectedDate,
    ],
    queryFn: () =>
      deskApi.getWalkInAvailability(
        selectedServiceIds,
        stylistId || undefined,
        selectedDate,
      ),
    enabled: open && step === 2 && selectedServiceIds.length > 0,
    staleTime: 0,
    gcTime: 60_000,
    retry: 1,
  });

  const qualifiedStylists = useMemo(
    () => availabilityQuery.data?.qualifiedStylists ?? [],
    [availabilityQuery.data?.qualifiedStylists],
  );
  const availableSlots = useMemo(
    () => availabilityQuery.data?.availableSlots ?? [],
    [availabilityQuery.data?.availableSlots],
  );
  const serverDate = availabilityQuery.data?.date || selectedDate;

  const dateOptions = useMemo(() => {
    if (
      availabilityQuery.data?.availableDates &&
      availabilityQuery.data.availableDates.length > 0
    ) {
      return availabilityQuery.data.availableDates;
    }
    const base = new Date(`${getLocalIsoDate()}T00:00:00`);
    return [0, 1, 2].map((offset) => {
      const d = new Date(base.getTime());
      d.setDate(d.getDate() + offset);
      return {
        date: getLocalIsoDate(d),
        label:
          offset === 0
            ? 'Today'
            : offset === 1
              ? 'Tmrw'
              : d.toLocaleDateString('en-IN', { weekday: 'short' }),
        subLabel: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
      };
    });
  }, [availabilityQuery.data?.availableDates]);

  const earliestSlotByStylist = useMemo(() => {
    const map = new Map<string, string>();
    for (const q of qualifiedStylists) {
      if (q.earliestSlotTime) {
        map.set(q.id, q.earliestSlotTime);
      }
    }
    for (const slot of availableSlots) {
      for (const id of slot.eligibleStaffIds || []) {
        if (!map.has(id)) {
          map.set(id, slot.startTime);
        }
      }
    }
    return map;
  }, [qualifiedStylists, availableSlots]);

  useEffect(() => {
    if (!open || step !== 2 || !stylistId || !availabilityQuery.data) return;
    const match = qualifiedStylists.find((q) => q.id === stylistId);
    const hasSlots = earliestSlotByStylist.has(stylistId);
    if (!match || (availableSlots.length > 0 && !hasSlots)) {
      const prevName =
        staff.find((s) => s.id === stylistId)?.name || 'Selected stylist';
      setStylistId('');
      if (!match) {
        setNoticeText(
          `${prevName} isn’t assigned to these service(s) — showing Any Free.`,
        );
      }
    }
  }, [
    open,
    step,
    stylistId,
    availabilityQuery.data,
    qualifiedStylists,
    earliestSlotByStylist,
    availableSlots.length,
    staff,
  ]);

  useEffect(() => {
    if (selectedServiceIds.length === 0 || step !== 2) {
      setStartTime('');
      return;
    }
    if (!availabilityQuery.data) return;
    if (availableSlots.length === 0) {
      setStartTime('');
      return;
    }
    const stillValid = availableSlots.some((slot) => slot.startTime === startTime);
    if (!stillValid) {
      setStartTime(availableSlots[0].startTime);
    }
  }, [
    selectedServiceIds.length,
    step,
    availabilityQuery.data,
    availableSlots,
    startTime,
  ]);

  const groupedSlots = useMemo(() => {
    const groups: Array<{
      label: 'Morning' | 'Afternoon' | 'Evening';
      period: 'morning' | 'afternoon' | 'evening';
      badgeClass: string;
      slots: typeof availableSlots;
    }> = [];
    for (const slot of availableSlots) {
      const meta = getSlotPeriodMeta(slot.startTime);
      let existing = groups.find((g) => g.label === meta.label);
      if (!existing) {
        existing = {
          label: meta.label,
          period: meta.period,
          badgeClass: meta.badgeClass,
          slots: [],
        };
        groups.push(existing);
      }
      existing.slots.push(slot);
    }
    return groups;
  }, [availableSlots]);

  const bookableStylistCount = useMemo(
    () =>
      qualifiedStylists.filter((st) => {
        if (earliestSlotByStylist.has(st.id)) return true;
        if (!availabilityQuery.data) {
          return !resolveStylistStatusStyle(st.operationalStatus, st.statusLabel)
            .disabled;
        }
        return false;
      }).length,
    [qualifiedStylists, earliestSlotByStylist, availabilityQuery.data],
  );

  const selectedSlotObj = useMemo(
    () => availableSlots.find((s) => s.startTime === startTime) || null,
    [availableSlots, startTime],
  );

  const outcomeMeta = useMemo(
    () => resolveSlotOutcomeMeta(selectedSlotObj?.isoStartTime),
    [selectedSlotObj?.isoStartTime],
  );

  const selectedDateOption = useMemo(
    () => dateOptions.find((d) => d.date === serverDate) || null,
    [dateOptions, serverDate],
  );

  const selectedStylistLabel = useMemo(() => {
    if (!stylistId) return 'Any Free (Fastest)';
    const found =
      qualifiedStylists.find((s) => s.id === stylistId) ||
      staff.find((s) => s.id === stylistId);
    return found ? getStylistFirstName(found.name) : 'Any Free (Fastest)';
  }, [stylistId, qualifiedStylists, staff]);

  const toggleService = (id: string) => {
    setErrorText('');
    setNoticeText('');
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const resetAndClose = () => {
    setStep(1);
    setErrorText('');
    setNoticeText('');
    setCustomerPhone('');
    setCustomerName('');
    setSelectedServiceIds([]);
    setStylistId('');
    setSelectedDate(getLocalIsoDate());
    setStartTime('');
    setSearchQuery('');
    setGenderFilter('ALL');
    setCategoryFilter('ALL');
    setCategoryMenuOpen(false);
    onClose();
  };

  const handleGoToStep2 = () => {
    if (selectedServiceIds.length === 0) {
      setErrorText('Select at least 1 service to continue.');
      return;
    }
    setErrorText('');
    setStep(2);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorText('');

    const phoneRes = phoneSchema.safeParse(customerPhone);
    if (!phoneRes.success) {
      setErrorText(
        phoneRes.error.issues[0]?.message || 'Enter valid 10-digit mobile number.',
      );
      phoneInputRef.current?.focus();
      return;
    }

    const parsed = walkInSchema.safeParse({
      customerPhone,
      customerName: customerName.trim() || undefined,
      serviceIds: selectedServiceIds,
      stylistId: stylistId || undefined,
      date: serverDate,
      startTime,
    });

    if (!parsed.success) {
      setErrorText(parsed.error.issues[0]?.message || 'Check booking details.');
      return;
    }

    try {
      await onCreateWalkIn(parsed.data);
      resetAndClose();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Unable to book slot right now.';
      setErrorText(msg);
      void availabilityQuery.refetch();
    }
  };

  const step1Footer = (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        {selectedSummary.count > 0 ? (
          <>
            <div className="text-xs font-extrabold tabular-nums text-ink">
              {selectedSummary.count} Selected • ₹
              {selectedSummary.totalPrice.toLocaleString('en-IN')}
            </div>
            <div className="text-[10.5px] font-medium text-ink-muted">
              {formatCompactDuration(selectedSummary.totalMins)} total • Pay at salon
            </div>
          </>
        ) : (
          <>
            <div className="text-xs font-bold text-ink-secondary">
              Select services above
            </div>
            <div className="text-[10.5px] text-ink-muted">
              Tap services to add to visit
            </div>
          </>
        )}
      </div>

      <Button
        type="button"
        size="md"
        disabled={selectedServiceIds.length === 0}
        onClick={handleGoToStep2}
        className="shrink-0 gap-1.5 px-4 text-xs"
      >
        <span>Pick Slot</span>
        <ArrowRight size={14} />
      </Button>
    </div>
  );

  const step2Footer = (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-xs font-extrabold tabular-nums text-ink">
          ₹{selectedSummary.totalPrice.toLocaleString('en-IN')} •{' '}
          {formatCompactDuration(selectedSummary.totalMins)}
        </div>
        <div className="truncate text-[10.5px] font-medium text-ink-muted">
          {startTime
            ? `Slot: ${formatTime12h(startTime)} • Pay at salon`
            : 'Tap a time slot above'}
        </div>
      </div>

      <Button
        type="button"
        size="md"
        loading={submitting}
        disabled={
          submitting ||
          availabilityQuery.isFetching ||
          selectedServiceIds.length === 0 ||
          !startTime ||
          availableSlots.length === 0
        }
        onClick={() => void handleSubmit()}
        className="shrink-0 gap-1.5 px-4 text-xs"
      >
        <span>
          {startTime
            ? `${outcomeMeta.ctaPrefix}`
            : 'Select Time'}
        </span>
        <ArrowRight size={14} />
      </Button>
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={resetAndClose}
      title={title}
      hideSubtitleOnMobile
      maxWidthClass="max-w-xl"
      footer={step === 1 ? step1Footer : step2Footer}
    >
      <div className="space-y-2.5">
        {/* Compact Booking-Page Top Step Bar */}
        <div className="flex items-center justify-between gap-2">
          {step === 2 ? (
            <button
              type="button"
              onClick={() => {
                setErrorText('');
                setStep(1);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-canvas px-2 py-1 text-[11px] font-bold text-ink transition hover:border-brand/50"
            >
              <ArrowLeft size={12} />
              <span>Services</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              <Scissors size={12} />
              Pick Services
            </span>
          )}

          <div className="flex items-center gap-2">
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
              Step {step} of 2
            </span>
            <div className="flex items-center gap-1">
              <span
                className={`h-1.5 rounded-full transition-all ${
                  step === 1 ? 'w-5 bg-emerald-600' : 'w-2.5 bg-emerald-500/40'
                }`}
              />
              <span
                className={`h-1.5 rounded-full transition-all ${
                  step === 2 ? 'w-5 bg-emerald-600' : 'w-2.5 bg-hairline'
                }`}
              />
            </div>
          </div>
        </div>

        {errorText ? (
          <div
            ref={errorBannerRef}
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-[11px] font-semibold text-rose-700 dark:text-rose-300"
          >
            <AlertCircle size={14} className="mt-0.5 shrink-0" />
            <span>{errorText}</span>
          </div>
        ) : null}

        {/* ==================== PAGE 1: SERVICES ONLY ==================== */}
        {step === 1 ? (
          <div className="rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-emerald-500/[0.05] via-surface to-surface p-2.5 sm:p-3">
            {/* Search + Category Dropdown */}
            <div className="mb-2 flex items-center gap-1.5">
              <div className="relative flex h-8 min-w-0 flex-1 items-center rounded-xl border border-hairline bg-surface focus-within:border-brand">
                <Search
                  size={12}
                  className="pointer-events-none absolute left-2.5 text-ink-muted"
                />
                <input
                  type="text"
                  placeholder="Search services..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-full w-full min-w-0 bg-transparent pl-7 pr-6 text-[11.5px] text-ink outline-none placeholder:text-ink-muted"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 text-ink-muted hover:text-ink"
                  >
                    <X size={11} />
                  </button>
                ) : null}
              </div>

              <div ref={categoryMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={categoryMenuOpen}
                  onClick={() => setCategoryMenuOpen((v) => !v)}
                  className={`inline-flex h-8 max-w-[142px] items-center gap-1 rounded-xl border px-2 text-[11px] font-bold transition focus:outline-none sm:max-w-[190px] sm:px-2.5 ${
                    categoryFilter !== 'ALL'
                      ? 'border-mintborder bg-tint text-brand-text shadow-xs'
                      : 'border-hairline bg-surface text-ink hover:border-mintborder'
                  }`}
                >
                  <span className="shrink-0 text-xs leading-none">
                    {selectedCategoryOption ? selectedCategoryOption.icon : '✨'}
                  </span>
                  <span className="truncate">
                    {selectedCategoryOption
                      ? selectedCategoryOption.label
                      : 'All Categories'}
                  </span>
                  <ChevronDown
                    size={11}
                    className={`shrink-0 text-ink-muted transition-transform ${
                      categoryMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {categoryMenuOpen ? (
                  <div
                    role="listbox"
                    className="no-scrollbar absolute right-0 top-full z-40 mt-1.5 max-h-56 w-52 overflow-y-auto rounded-2xl border border-hairline bg-surface p-1.5 shadow-xl sm:w-56"
                  >
                    <button
                      type="button"
                      role="option"
                      aria-selected={categoryFilter === 'ALL'}
                      onClick={() => {
                        setCategoryFilter('ALL');
                        setCategoryMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-[11.5px] transition ${
                        categoryFilter === 'ALL'
                          ? 'bg-tint font-extrabold text-brand-text'
                          : 'font-semibold text-ink hover:bg-canvas'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span>✨</span>
                        <span className="truncate">All Categories</span>
                      </span>
                      <span className="text-[10.5px] font-bold text-ink-muted">
                        {activeServices.length}
                      </span>
                    </button>

                    {categoryOptions.map((cat) => {
                      const active =
                        categoryFilter.toLowerCase() === cat.value.toLowerCase();
                      return (
                        <button
                          key={cat.value}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => {
                            setCategoryFilter(cat.value);
                            setCategoryMenuOpen(false);
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-[11.5px] transition ${
                            active
                              ? 'bg-tint font-extrabold text-brand-text'
                              : 'font-semibold text-ink hover:bg-canvas'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span>{cat.icon}</span>
                            <span className="truncate">{cat.label}</span>
                          </span>
                          <span className="text-[10.5px] font-bold text-ink-muted">
                            {cat.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </div>

            {/* Gender Pills Below Search */}
            <div className="no-scrollbar mb-2 flex items-center justify-between gap-1 overflow-x-auto pb-0.5 sm:justify-start">
              {GENDER_TABS.map((tab) => {
                const active = genderFilter === tab.value;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setGenderFilter(tab.value)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold transition focus:outline-none sm:px-2.5 sm:text-[10.5px] ${
                      active
                        ? 'border-brand bg-brand text-white shadow-xs'
                        : 'border-hairline bg-surface text-ink-secondary hover:border-mintborder hover:text-ink'
                    }`}
                  >
                    <span className="text-[10.5px] leading-none">{tab.emoji}</span>
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Selected Pills */}
            {selectedServicesList.length > 0 ? (
              <div className="mb-2 flex flex-wrap items-center gap-1 rounded-xl border border-emerald-500/25 bg-surface/85 px-2 py-1">
                <span className="text-[9.5px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                  Picked:
                </span>
                {selectedServicesList.map((svc) => (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => toggleService(svc.id)}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white transition hover:bg-emerald-700 focus:outline-none"
                  >
                    <span className="max-w-[130px] truncate">{svc.name}</span>
                    <X size={9} />
                  </button>
                ))}
              </div>
            ) : null}

            {/* Symmetrical Equal-Width 2-Column Cards (Full Row on Mobile) */}
            <div className="max-h-[52dvh] overflow-y-auto p-0.5">
              {filteredServices.length === 0 ? (
                <p className="rounded-xl border border-dashed border-hairline bg-surface/60 py-6 text-center text-[11px] text-ink-muted">
                  No matching services found. Try clearing filters.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {filteredServices.map((svc) => {
                    const active = selectedServiceIds.includes(svc.id);
                    return (
                      <button
                        key={svc.id}
                        type="button"
                        onClick={() => toggleService(svc.id)}
                        className={`group flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/45 ${
                          active
                            ? 'border-emerald-600 bg-gradient-to-br from-emerald-500/[0.16] via-emerald-500/[0.06] to-surface ring-1 ring-emerald-500/40 shadow-[0_3px_12px_-3px_rgba(16,150,72,0.34)]'
                            : 'border-emerald-500/40 bg-gradient-to-br from-emerald-500/[0.07] via-surface to-surface ring-1 ring-emerald-500/15 shadow-[0_2px_10px_-4px_rgba(16,150,72,0.2)] hover:border-emerald-500/75 hover:shadow-[0_4px_14px_-3px_rgba(16,150,72,0.28)]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[11px] font-bold text-ink">
                            {svc.name}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[9.5px] font-semibold text-ink-muted">
                            <span className="rounded bg-sky-500/12 px-1 py-0 font-bold tabular-nums text-sky-800 dark:text-sky-300">
                              {svc.durationMinutes}m
                            </span>
                            {svc.category ? (
                              <span className="truncate">
                                {formatCategoryDisplayName(svc.category)}
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="text-[11px] font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
                            ₹{Number(svc.price).toLocaleString('en-IN')}
                          </span>
                          <span
                            className={`inline-flex h-5 w-5 items-center justify-center rounded-full transition-colors ${
                              active
                                ? 'bg-emerald-600 text-white'
                                : 'border border-emerald-500/35 bg-surface text-emerald-700 dark:text-emerald-300 group-hover:bg-emerald-500/15'
                            }`}
                          >
                            {active ? <Check size={10} /> : <Plus size={10} />}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* ==================== PAGE 2: BOOKING PAGE REPLICA ==================== */
          <form onSubmit={handleSubmit} noValidate className="space-y-2.5">
            {/* Compact Top Selected Services Strip */}
            <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-gradient-to-r from-emerald-500/[0.1] via-emerald-500/[0.04] to-surface px-3 py-1.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11.5px] font-extrabold text-ink">
                  <Scissors size={11} className="shrink-0 text-emerald-600" />
                  <span>
                    {selectedSummary.count}{' '}
                    {selectedSummary.count === 1 ? 'Service' : 'Services'} •{' '}
                    {formatCompactDuration(selectedSummary.totalMins)} • ₹
                    {selectedSummary.totalPrice.toLocaleString('en-IN')}
                  </span>
                </div>
                <p className="truncate text-[10.5px] text-ink-secondary">
                  {selectedServicesList.map((s) => s.name).join(', ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="shrink-0 rounded-lg border border-emerald-500/35 bg-surface px-2 py-0.5 text-[10.5px] font-bold text-emerald-700 transition hover:bg-emerald-500/10 dark:text-emerald-300"
              >
                Change
              </button>
            </div>

            {noticeText ? (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[10.5px] font-semibold text-amber-700 dark:text-amber-300">
                {noticeText}
              </div>
            ) : null}

            {/* 1. Choose Stylist (Single Horizontal Row) */}
            <div className="rounded-2xl border border-violet-500/25 bg-gradient-to-br from-violet-500/[0.05] via-surface to-surface p-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-700 dark:text-violet-300">
                  <UserCheck size={11} />
                  <span>1. Choose Stylist</span>
                </span>
                <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[9.5px] font-bold text-violet-700 dark:text-violet-300">
                  {availabilityQuery.isFetching && !availabilityQuery.data
                    ? 'Checking...'
                    : `${bookableStylistCount} available`}
                </span>
              </div>

              {qualifiedStylists.length === 0 && availabilityQuery.isFetched ? (
                <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[10.5px] font-semibold text-amber-700 dark:text-amber-300">
                  No active stylists are assigned to these services.
                </p>
              ) : (
                <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setNoticeText('');
                      setStylistId('');
                    }}
                    className="flex w-13 shrink-0 flex-col items-center gap-0.5 text-center focus:outline-none sm:w-14"
                  >
                    <div
                      className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 transition sm:h-11 sm:w-11 ${
                        stylistId === ''
                          ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-500/25'
                          : 'border-hairline bg-surface text-emerald-600 hover:border-emerald-500/60'
                      }`}
                    >
                      <Zap size={15} />
                      {stylistId === '' ? (
                        <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-white bg-emerald-600 text-white">
                          <Check size={8} />
                        </span>
                      ) : null}
                    </div>
                    <span className="w-full truncate text-[10px] font-bold text-ink">
                      Any Free
                    </span>
                    <span className="text-[9px] font-semibold text-emerald-600 dark:text-emerald-400">
                      Fastest
                    </span>
                  </button>

                  {qualifiedStylists.map((st) => {
                    const selected = stylistId === st.id;
                    const earliestTime = earliestSlotByStylist.get(st.id);
                    const hasSlotOnDate = Boolean(earliestTime);
                    const baseStyle = resolveStylistStatusStyle(
                      st.operationalStatus,
                      st.statusLabel,
                    );
                    const isCurrentlyAvailable =
                      String(st.operationalStatus || '').toUpperCase() ===
                      'AVAILABLE';
                    const isBusyNow =
                      String(st.operationalStatus || '').toUpperCase() ===
                        'WORKING' ||
                      String(st.operationalStatus || '').toUpperCase() === 'BUSY' ||
                      String(st.operationalStatus || '').toUpperCase() ===
                        'ON_BREAK';

                    const effectiveDisabled = availabilityQuery.data
                      ? !hasSlotOnDate
                      : baseStyle.disabled;

                    const effectiveDotClass = !effectiveDisabled
                      ? isCurrentlyAvailable
                        ? 'bg-emerald-500'
                        : isBusyNow
                          ? 'bg-amber-500'
                          : 'bg-sky-500'
                      : baseStyle.dotClass;

                    const effectiveBadgeClass = !effectiveDisabled
                      ? isCurrentlyAvailable
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : isBusyNow
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-sky-700 dark:text-sky-300'
                      : baseStyle.badgeClass;

                    const effectiveLabel = !effectiveDisabled
                      ? isCurrentlyAvailable
                        ? 'Free Now'
                        : earliestTime
                          ? formatTime12h(earliestTime)
                          : baseStyle.shortLabel
                      : availabilityQuery.data &&
                          baseStyle.shortLabel === 'Free Now'
                        ? 'Booked'
                        : baseStyle.shortLabel;

                    const firstName = getStylistFirstName(st.name);
                    const initial = firstName.charAt(0).toUpperCase();

                    return (
                      <button
                        key={st.id}
                        type="button"
                        disabled={effectiveDisabled}
                        title={
                          earliestTime
                            ? `${st.name} • Next free ${formatTime12h(earliestTime)}`
                            : st.statusReason || `${st.name} (${effectiveLabel})`
                        }
                        onClick={() => {
                          setNoticeText('');
                          setStylistId(st.id);
                        }}
                        className="flex w-13 shrink-0 flex-col items-center gap-0.5 text-center focus:outline-none disabled:cursor-not-allowed disabled:opacity-45 sm:w-14"
                      >
                        <div
                          className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 text-xs font-extrabold transition sm:h-11 sm:w-11 ${
                            selected
                              ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-500/25'
                              : 'border-hairline bg-surface text-ink hover:border-emerald-500/60'
                          }`}
                        >
                          {initial}
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-surface ${effectiveDotClass}`}
                          />
                        </div>
                        <span className="w-full truncate text-[10px] font-bold text-ink">
                          {firstName}
                        </span>
                        <span
                          className={`w-full truncate text-[9px] font-semibold ${effectiveBadgeClass}`}
                        >
                          {effectiveLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 2. Pick Date */}
            <div className="rounded-2xl border border-hairline bg-surface p-2.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-extrabold text-ink">
                  <CalendarDays size={13} className="text-emerald-600" />
                  <span>2. Pick Date</span>
                </span>
                <span className="text-[10.5px] font-semibold text-ink-muted">
                  {formatCompactDuration(selectedSummary.totalMins)} visit
                </span>
              </div>
              <div
                className={
                  dateOptions.length <= 3
                    ? 'grid grid-cols-3 gap-1.5'
                    : 'no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5'
                }
              >
                {dateOptions.map((opt) => {
                  const active = serverDate === opt.date;
                  return (
                    <button
                      key={opt.date}
                      type="button"
                      onClick={() => {
                        setSelectedDate(opt.date);
                        setStartTime('');
                      }}
                      className={`rounded-[10px] border px-2 py-1.5 text-center transition focus:outline-none ${
                        dateOptions.length > 3 ? 'min-w-[82px] flex-1' : ''
                      } ${
                        active
                          ? 'border-emerald-600 bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-xs'
                          : 'border-hairline bg-canvas text-ink hover:border-emerald-500/50'
                      }`}
                    >
                      <div
                        className={`text-[10px] font-semibold ${
                          active ? 'text-white/90' : 'text-ink-muted'
                        }`}
                      >
                        {opt.label}
                      </div>
                      <div className="text-[11.5px] font-extrabold">
                        {opt.subLabel}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Pick Time */}
            <div className="rounded-2xl border border-hairline bg-surface p-2.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-extrabold text-ink">
                  <CalendarCheck size={13} className="text-emerald-600" />
                  <span>3. Pick Time</span>
                </span>
                {availableSlots.length > 0 ? (
                  <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                    {availableSlots.length}{' '}
                    {availableSlots.length === 1 ? 'slot' : 'slots'}
                  </span>
                ) : null}
              </div>

              {availabilityQuery.isFetching ? (
                <div className="flex items-center justify-center gap-2 py-3 text-[11px] font-medium text-ink-muted">
                  <Loader2 size={14} className="animate-spin text-brand" />
                  Checking free slots...
                </div>
              ) : availableSlots.length === 0 ? (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 py-2 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                  {availabilityQuery.data?.statusReason ||
                    'No free slots remaining for this stylist and date.'}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {groupedSlots.map((group) => {
                    const PeriodIcon =
                      group.period === 'morning'
                        ? Sun
                        : group.period === 'afternoon'
                          ? CloudSun
                          : Moon;
                    return (
                      <div key={group.label} className="space-y-1.5">
                        <div className="flex items-center">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${group.badgeClass}`}
                          >
                            <PeriodIcon size={10.5} />
                            <span>{group.label}</span>
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                          {group.slots.map((slot) => {
                            const active = startTime === slot.startTime;
                            return (
                              <button
                                key={slot.startTime}
                                type="button"
                                onClick={() => setStartTime(slot.startTime)}
                                className={`inline-flex h-[34px] items-center justify-center rounded-[9px] border px-2 text-[11.5px] font-bold tabular-nums transition focus:outline-none ${
                                  active
                                    ? 'border-emerald-600 bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-xs'
                                    : 'border-hairline bg-canvas text-ink hover:border-emerald-500/50'
                                }`}
                              >
                                {formatTime12h(slot.startTime)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 4. Client Details (Booking Page Approach — Right Before Summary) */}
            <div className="rounded-2xl border border-sky-500/25 bg-gradient-to-br from-sky-500/[0.06] via-surface to-surface p-2.5">
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-sky-700 dark:text-sky-300">
                <Phone size={11} />
                <span>4. Client Details</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="walkin-phone"
                    className="mb-1 block text-[10.5px] font-semibold text-ink-secondary"
                  >
                    Mobile Number *
                  </label>
                  <input
                    ref={phoneInputRef}
                    id="walkin-phone"
                    type="tel"
                    inputMode="tel"
                    placeholder="98*** *****"
                    value={customerPhone}
                    onChange={(e) => {
                      setErrorText('');
                      setCustomerPhone(sanitizePhoneInput(e.target.value));
                    }}
                    className="h-9 w-full rounded-xl border border-hairline bg-surface px-2.5 text-xs font-medium text-ink outline-none placeholder:text-ink-muted focus:border-brand"
                  />
                </div>
                <div>
                  <label
                    htmlFor="walkin-name"
                    className="mb-1 block text-[10.5px] font-semibold text-ink-secondary"
                  >
                    Client Name (Opt.)
                  </label>
                  <input
                    id="walkin-name"
                    type="text"
                    placeholder="e.g. Rahul"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="h-9 w-full rounded-xl border border-hairline bg-surface px-2.5 text-xs font-medium text-ink outline-none placeholder:text-ink-muted focus:border-brand"
                  />
                </div>
              </div>
            </div>

            {/* 5. Order / Bill-Style Booking Summary Card (Replica of Booking Page) */}
            <section
              aria-label="Booking summary"
              className="rounded-2xl border border-emerald-500/35 bg-gradient-to-br from-emerald-500/[0.06] via-surface to-surface p-2.5 shadow-xs"
            >
              <div className="mb-2 flex items-center justify-between gap-2 border-b border-hairline pb-1.5">
                <span className="text-xs font-extrabold text-ink">
                  Booking Summary
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-bold ${outcomeMeta.pillClass}`}
                >
                  <CheckCircle2 size={10} />
                  {outcomeMeta.pillLabel}
                </span>
              </div>

              {/* Line Items */}
              <div className="space-y-1 border-b border-dashed border-hairline pb-2">
                {selectedServicesList.map((svc, idx) => (
                  <div
                    key={svc.id}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="min-w-0 truncate font-semibold text-ink">
                      {idx + 1}. {svc.name}{' '}
                      <span className="font-medium text-ink-muted">
                        • {svc.durationMinutes}m
                      </span>
                    </span>
                    <span className="shrink-0 font-bold tabular-nums text-ink">
                      ₹{Number(svc.price).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>

              {/* Meta Details */}
              <div className="mt-2 space-y-1 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-muted">Client</span>
                  <span className="truncate font-bold text-ink">
                    {customerName.trim() ? `${customerName.trim()} • ` : ''}
                    {customerPhone || 'Enter mobile above'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-muted">Stylist</span>
                  <span className="font-bold text-ink">
                    {selectedStylistLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-muted">Slot</span>
                  <span className="font-bold text-ink">
                    {selectedDateOption
                      ? `${selectedDateOption.label}, ${selectedDateOption.subLabel}`
                      : serverDate}
                    {selectedSlotObj
                      ? ` • ${formatTime12h(selectedSlotObj.startTime)}${
                          selectedSlotObj.endTime
                            ? ` – ${formatTime12h(selectedSlotObj.endTime)}`
                            : ''
                        }`
                      : ' • Pick a time above'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-muted">Total Duration</span>
                  <span className="font-bold text-ink">
                    {formatCompactDuration(selectedSummary.totalMins)}
                  </span>
                </div>
              </div>

              {/* Total Payable Highlight */}
              <div className="mt-2 flex items-center justify-between rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1.5">
                <div>
                  <p className="text-[11px] font-extrabold text-ink">
                    Total Payable
                  </p>
                  <p className="text-[9.5px] font-medium text-ink-muted">
                    Pay at salon after visit
                  </p>
                </div>
                <span className="text-sm font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
                  ₹{selectedSummary.totalPrice.toLocaleString('en-IN')}
                </span>
              </div>
            </section>
          </form>
        )}
      </div>
    </Modal>
  );
}
