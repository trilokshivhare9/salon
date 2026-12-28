import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  CalendarOff,
  Clock,
  Coffee,
  IndianRupee,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Scissors,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { StatusToggleSwitch } from '@/components/ui/StatusToggleSwitch';
import { useAuth } from '@/features/auth/hooks';
import { useDeskRealtime } from '@/features/desk/hooks/useDeskRealtime';
import { useStylistHubData } from '@/features/stylists/hooks/useStylistsData';
import { useStylistsMutations } from '@/features/stylists/hooks/useStylistsMutations';
import {
  computeStylistScheduleOverview,
  formatTimeCompact12h,
} from '@/features/stylists/utils/schedule-summary';
import { formatDaysSummary } from '@/features/stylists/utils/break-and-leave-helpers';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { StylistAvatar } from '@/features/stylists/components/StylistAvatar';
import { StylistBreaksTab } from '@/features/stylists/components/StylistBreaksTab';
import { StylistFormModal } from '@/features/stylists/components/StylistFormModal';
import { StylistLeavesTab } from '@/features/stylists/components/StylistLeavesTab';
import { StylistServicesTab } from '@/features/stylists/components/StylistServicesTab';
import { StylistWorkingHoursTab } from '@/features/stylists/components/StylistWorkingHoursTab';

type HubTab = 'overview' | 'services' | 'hours' | 'breaks' | 'leaves';

type OverviewDayPill = ReturnType<
  typeof computeStylistScheduleOverview
>['dayPills'][number];

interface GroupedScheduleRange {
  key: string;
  dayLabel: string;
  shiftLabel: string;
  tone: 'work' | 'off' | 'closed';
  includesToday: boolean;
}

function toTitleDay(shortLabel: string): string {
  const lower = shortLabel.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function groupScheduleRanges(
  dayPills: OverviewDayPill[],
): GroupedScheduleRange[] {
  const groups: Array<{
    signature: string;
    shiftLabel: string;
    tone: 'work' | 'off' | 'closed';
    days: OverviewDayPill[];
  }> = [];

  for (const d of dayPills) {
    const tone: 'work' | 'off' | 'closed' = d.salonIsClosed
      ? 'closed'
      : d.isWorking
        ? 'work'
        : 'off';
    const shiftLabel =
      tone === 'closed'
        ? 'Salon Closed'
        : tone === 'off'
          ? 'Weekly Off'
          : `${formatTimeCompact12h(d.startTime)} – ${formatTimeCompact12h(
              d.endTime,
            )}`;
    const signature = `${tone}:${shiftLabel}`;
    const last = groups[groups.length - 1];
    if (last && last.signature === signature) {
      last.days.push(d);
    } else {
      groups.push({ signature, shiftLabel, tone, days: [d] });
    }
  }

  return groups.map((g, idx) => {
    const first = toTitleDay(g.days[0].shortLabel);
    const last = toTitleDay(g.days[g.days.length - 1].shortLabel);
    const dayLabel =
      g.days.length === 1
        ? first
        : g.days.length === 2
          ? `${first}, ${last}`
          : `${first} – ${last}`;
    return {
      key: `${g.signature}-${idx}`,
      dayLabel,
      shiftLabel: g.shiftLabel,
      tone: g.tone,
      includesToday: g.days.some((d) => d.isToday),
    };
  });
}

export function StylistDetailPage() {
  const { staffId } = useParams<{ staffId: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  useDeskRealtime(user?.salonId);

  const {
    detailQuery,
    insightsQuery,
    workingHoursQuery,
    breaksQuery,
    leavesQuery,
    salonHoursQuery,
    closuresQuery,
    servicesQuery,
    categoriesQuery,
    rosterQuery,
  } = useStylistHubData(staffId);

  const mutations = useStylistsMutations();

  const [tab, setTab] = useState<HubTab>('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [bioExpanded, setBioExpanded] = useState(false);
  const [clampedBioPrefix, setClampedBioPrefix] = useState<string | null>(null);
  const bioMeasureRef = useRef<HTMLParagraphElement | null>(null);

  const stylist = detailQuery.data;
  const stylistBio = stylist?.bio || '';

  useEffect(() => {
    setBioExpanded(false);
  }, [stylist?.id]);

  useEffect(() => {
    const mirror = bioMeasureRef.current;
    if (!mirror || !stylistBio) {
      setClampedBioPrefix(null);
      return;
    }

    const computeClamp = () => {
      const text = stylistBio.trim();
      if (!text) {
        setClampedBioPrefix(null);
        return;
      }

      const lineHeight = parseFloat(window.getComputedStyle(mirror).lineHeight) || 18;
      const maxTwoLineHeight = Math.ceil(lineHeight * 2) + 2;

      mirror.textContent = text;
      if (mirror.scrollHeight <= maxTwoLineHeight) {
        setClampedBioPrefix(null);
        return;
      }

      let low = 0;
      let high = text.length;
      let best = 0;

      while (low <= high) {
        const mid = (low + high) >> 1;
        mirror.textContent = `${text.slice(0, mid).trimEnd()}... Show more`;
        if (mirror.scrollHeight <= maxTwoLineHeight) {
          best = mid;
          low = mid + 1;
        } else {
          high = mid - 1;
        }
      }

      let sliced = text.slice(0, best).trimEnd();
      const lastSpace = sliced.lastIndexOf(' ');
      if (lastSpace > Math.floor(sliced.length * 0.6)) {
        sliced = sliced.slice(0, lastSpace).trimEnd();
      }
      setClampedBioPrefix(sliced);
    };

    computeClamp();

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(computeClamp);
    ro.observe(mirror);
    return () => ro.disconnect();
  }, [stylistBio]);
  const salonHours = useMemo(
    () => salonHoursQuery.data?.hours ?? [],
    [salonHoursQuery.data],
  );
  const closures = useMemo(
    () => closuresQuery.data ?? [],
    [closuresQuery.data],
  );
  const services = useMemo(
    () => servicesQuery.data ?? [],
    [servicesQuery.data],
  );
  const categories = useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data],
  );
  const allStylists = useMemo(
    () => rosterQuery.data ?? [],
    [rosterQuery.data],
  );
  const serviceNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of services) map.set(s.id, s.name);
    return map;
  }, [services]);

  const overview = useMemo(
    () =>
      stylist ? computeStylistScheduleOverview(stylist, salonHours) : null,
    [stylist, salonHours],
  );

  const nextUpcomingLeave = useMemo(() => {
    if (!stylist) return null;
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return (
      (leavesQuery.data ?? stylist.absences)
        .filter((l) => l.status !== 'CANCELLED')
        .filter(
          (l) => String(l.endDate || l.startDate).slice(0, 10) >= todayIso,
        )
        .sort((a, b) =>
          String(a.startDate).localeCompare(String(b.startDate)),
        )[0] ?? null
    );
  }, [leavesQuery.data, stylist]);

  const stylistInsights = useMemo(
    () =>
      insightsQuery.data ?? {
        completedBookings: 0,
        upcomingBookings: 0,
        revenue: 0,
        topServices: [],
        nextBookings: [],
      },
    [insightsQuery.data],
  );

  if (!user?.salon) return null;
  const salonSlug = user.salon.slug;

  if (detailQuery.isLoading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-hairline bg-surface py-16 text-xs font-semibold text-ink-muted">
        <Loader2 size={18} className="animate-spin text-brand" />
        Loading stylist profile...
      </div>
    );
  }

  if (detailQuery.isError || !stylist || !overview) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="Stylist not found"
        description={
          detailQuery.error instanceof Error
            ? detailQuery.error.message
            : 'This stylist may have been removed.'
        }
        action={
          <Button
            size="sm"
            variant="secondary"
            onClick={() => navigate(`/admin/${salonSlug}/stylists`)}
          >
            <ArrowLeft size={14} /> Back to Stylists
          </Button>
        }
      />
    );
  }

  const isActive = stylist.status === 'ACTIVE';
  const activeServicesList = services.filter((s) => s.status === 'ACTIVE');
  const activeServiceIdSet = new Set(activeServicesList.map((s) => s.id));
  const activeAssignedServicesCount = stylist.assignedServiceIds.filter((id) =>
    activeServiceIdSet.has(id),
  ).length;
  const hoursList =
    workingHoursQuery.data?.hours && workingHoursQuery.data.hours.length > 0
      ? workingHoursQuery.data.hours
      : stylist.workingHours;
  const followsSalon =
    workingHoursQuery.data?.followsSalonSchedule ??
    stylist.followsSalonSchedule;
  const routineBreaks = breaksQuery.data?.routineBreaks ?? stylist.breaks;
  const activeLeavesCount = (leavesQuery.data ?? stylist.absences).filter(
    (l) => l.status !== 'CANCELLED',
  ).length;

  const handleDelete = async () => {
    await mutations.deleteStylistMutation.mutateAsync(stylist.id);
    setDeleteOpen(false);
    navigate(`/admin/${salonSlug}/stylists`, { replace: true });
  };

  const TABS: Array<{ id: HubTab; label: string; mobileLabel: string }> = [
    { id: 'overview', label: 'Overview', mobileLabel: 'Overview' },
    {
      id: 'services',
      label: `Services (${activeAssignedServicesCount})`,
      mobileLabel: 'Skills',
    },
    { id: 'hours', label: 'Working Hours', mobileLabel: 'Hours' },
    {
      id: 'breaks',
      label: `Breaks (${routineBreaks.length})`,
      mobileLabel: 'Breaks',
    },
    {
      id: 'leaves',
      label: `Leaves (${activeLeavesCount})`,
      mobileLabel: 'Leaves',
    },
  ];

  const maxSvcBookings = Math.max(
    1,
    stylistInsights.topServices[0]?.bookings ?? 1,
  );

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      {/* Clean Profile Header Card + Underline Tabs */}
      <div className="overflow-hidden rounded-2xl border border-hairline bg-surface shadow-sm">
        <div className="bg-gradient-to-br from-emerald-500/[0.06] via-surface to-sky-500/[0.06] px-3.5 pb-3.5 pt-3 sm:px-5 sm:pb-4 sm:pt-3.5">
          {/* Top Bar: Back on Left · Edit & Active Switch on Right */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => navigate(`/admin/${salonSlug}/stylists`)}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-hairline bg-surface text-ink shadow-2xs transition hover:border-mintborder sm:h-9 sm:w-9"
              aria-label="Back to stylists"
            >
              <ArrowLeft size={15} />
            </button>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                aria-label="Edit profile"
                title="Edit name, photo & bio"
                className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-hairline bg-surface px-2.5 text-xs font-bold text-ink shadow-2xs transition hover:border-mintborder sm:h-9 sm:px-3"
              >
                <Pencil size={13} />
                <span>Edit</span>
              </button>

              <StatusToggleSwitch
                size="sm"
                active={isActive}
                loading={mutations.toggleStatusMutation.isPending}
                onToggle={() =>
                  void mutations.toggleStatusMutation.mutateAsync(stylist.id)
                }
                ariaLabel={`${stylist.name} status: ${isActive ? 'Active' : 'Inactive'}`}
                title={
                  isActive
                    ? 'Active on WhatsApp — click to set Inactive'
                    : 'Inactive — click to set Active'
                }
                className="!h-8 sm:!h-9"
              />

              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                aria-label="Remove stylist"
                title="Remove stylist"
                className="hidden h-9 w-9 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 transition hover:bg-rose-600 hover:text-white sm:inline-flex"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>

          {/* Profile Body: Circular Avatar + Full Name + Contact Info + Bio + Leave State */}
          <div className="mt-3 flex items-start gap-3 sm:gap-4">
            <StylistAvatar
              name={stylist.name}
              imageUrl={stylist.profileImageUrl}
              size="lg"
              circular
              editable
              onUploadPhoto={(dataUrl) =>
                mutations.updateStylistMutation.mutateAsync({
                  id: stylist.id,
                  payload: { profileImageUrl: dataUrl },
                })
              }
              onUploadError={(msg) => showToast(msg, 'error')}
            />

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h1 className="text-base font-extrabold leading-tight tracking-tight text-ink sm:text-xl">
                  {stylist.name}
                </h1>

                {overview.isOnLeaveToday ? (
                  <button
                    type="button"
                    onClick={() => setTab('leaves')}
                    className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-2xs"
                  >
                    <CalendarOff size={10} />
                    <span>On Leave Today</span>
                  </button>
                ) : !isActive ? (
                  <span className="inline-flex items-center rounded-full border border-rose-400/45 bg-rose-500/12 px-2 py-0.5 text-[10px] font-extrabold text-rose-700 dark:text-rose-300">
                    Inactive
                  </span>
                ) : nextUpcomingLeave ? (
                  <button
                    type="button"
                    onClick={() => setTab('leaves')}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/12 px-2 py-0.5 text-[10px] font-bold text-amber-800 transition hover:bg-amber-500/20 dark:text-amber-200"
                  >
                    <CalendarOff size={10} />
                    <span>Leave scheduled</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-200">
                    {overview.isSalonClosedToday ? 'Salon Closed' : 'Available'}
                  </span>
                )}
              </div>

              {(stylist.phone || stylist.email) ? (
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] font-medium text-ink-secondary">
                  {stylist.phone ? (
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Phone size={10} className="shrink-0 text-brand" />
                      <span>{stylist.phone}</span>
                    </span>
                  ) : null}
                  {stylist.email ? (
                    <span className="inline-flex min-w-0 items-center gap-1 truncate">
                      <Mail size={10} className="shrink-0 text-indigo-500" />
                      <span className="truncate">{stylist.email}</span>
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          {stylist.bio ? (
            <div className="relative mt-2.5">
              {/* Hidden exact-width probe to fit '... Show more' inline on line 2 */}
              <p
                ref={bioMeasureRef}
                aria-hidden="true"
                className="pointer-events-none invisible absolute inset-x-0 top-0 -z-10 text-[11.5px] leading-relaxed sm:text-xs"
              />
              <p className="text-[11.5px] leading-relaxed text-ink-secondary sm:text-xs">
                {bioExpanded || clampedBioPrefix === null
                  ? stylist.bio
                  : `${clampedBioPrefix}... `}
                {clampedBioPrefix !== null ? (
                  <button
                    type="button"
                    onClick={() => setBioExpanded((v) => !v)}
                    className="inline font-bold text-brand-text hover:underline focus:outline-none focus-visible:underline"
                  >
                    {bioExpanded ? ' Show less' : 'Show more'}
                  </button>
                ) : null}
              </p>
            </div>
          ) : null}
        </div>

        {/* Clean Underline Tabs (fits cleanly on 375px mobile & desktop) */}
        <div className="grid grid-cols-5 border-t border-hairline/70 bg-surface px-1 sm:flex sm:gap-1 sm:px-4">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`relative py-2.5 text-center text-[11px] font-extrabold transition sm:px-3.5 sm:text-xs ${
                  active
                    ? 'text-brand-text'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <span className="sm:hidden">{t.mobileLabel}</span>
                <span className="hidden sm:inline">{t.label}</span>
                {active ? (
                  <span className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full bg-brand" />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'overview' ? (
        <div className="space-y-3 sm:space-y-4">
          {/* Flush Divided Metrics Card (Zero Card Outer Padding Bug, Meaningful Info Only) */}
          <div className="overflow-hidden rounded-2xl border border-hairline bg-surface shadow-sm">
            <div className="grid grid-cols-2 divide-x divide-y divide-hairline sm:grid-cols-4 sm:divide-y-0">
              <div className="bg-gradient-to-br from-emerald-500/[0.06] to-transparent px-3 py-2.5 sm:p-4">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  <IndianRupee
                    size={11}
                    className="text-emerald-600 dark:text-emerald-400"
                  />
                  <span>Earnings</span>
                </div>
                <div className="mt-0.5 text-base font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300 sm:mt-1 sm:text-lg">
                  ₹{stylistInsights.revenue.toLocaleString('en-IN')}
                </div>
                <div className="truncate text-[10.5px] font-medium text-ink-muted">
                  {stylistInsights.completedBookings} completed{' '}
                  {stylistInsights.completedBookings === 1 ? 'visit' : 'visits'}
                </div>
              </div>

              <div className="bg-gradient-to-br from-violet-500/[0.06] to-transparent px-3 py-2.5 sm:p-4">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  <CalendarDays
                    size={11}
                    className="text-violet-600 dark:text-violet-400"
                  />
                  <span>Upcoming</span>
                </div>
                <div className="mt-0.5 text-base font-extrabold tabular-nums text-violet-700 dark:text-violet-300 sm:mt-1 sm:text-lg">
                  {stylistInsights.upcomingBookings}{' '}
                  <span className="text-[11px] font-bold text-ink-muted">
                    {stylistInsights.upcomingBookings === 1
                      ? 'booking'
                      : 'bookings'}
                  </span>
                </div>
                <div className="truncate text-[10.5px] font-medium text-ink-muted">
                  Today: {overview.todayShiftLabel}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setTab('services')}
                className="bg-gradient-to-br from-amber-500/[0.06] to-transparent px-3 py-2.5 text-left transition hover:bg-amber-500/[0.1] sm:p-4"
              >
                <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Scissors
                      size={11}
                      className="text-amber-600 dark:text-amber-400"
                    />
                    <span>Skills</span>
                  </span>
                  <ArrowUpRight size={11} className="text-ink-muted" />
                </div>
                <div className="mt-0.5 text-base font-extrabold tabular-nums text-ink sm:mt-1 sm:text-lg">
                  {activeAssignedServicesCount}
                  <span className="ml-0.5 text-xs font-semibold text-ink-muted">
                    /{activeServicesList.length}
                  </span>
                </div>
                <div className="truncate text-[10.5px] font-medium text-ink-muted">
                  {activeAssignedServicesCount === 0
                    ? 'Tap to assign skills'
                    : 'Active menu services'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTab('hours')}
                className="bg-gradient-to-br from-sky-500/[0.06] to-transparent px-3 py-2.5 text-left transition hover:bg-sky-500/[0.1] sm:p-4"
              >
                <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock size={11} className="text-sky-600 dark:text-sky-400" />
                    <span>Schedule</span>
                  </span>
                  <ArrowUpRight size={11} className="text-ink-muted" />
                </div>
                <div className="mt-0.5 text-base font-extrabold tabular-nums text-sky-700 dark:text-sky-300 sm:mt-1 sm:text-lg">
                  {overview.workingDaysCount}d
                  <span className="ml-0.5 text-xs font-semibold text-ink-muted">
                    / wk · {Math.round(overview.totalWeeklyHours)}h
                  </span>
                </div>
                <div className="truncate text-[10.5px] font-medium text-ink-muted">
                  {routineBreaks.length} daily{' '}
                  {routineBreaks.length === 1 ? 'break' : 'breaks'}
                </div>
              </button>
            </div>
          </div>

          {/* Weekly Schedule & Daily Breaks — Clean Mobile Summary + Full Desktop Matrix */}
          <div className="overflow-hidden rounded-2xl border border-emerald-500/25 bg-surface shadow-[0_6px_22px_-8px_rgba(16,185,129,0.16)]">
            <div className="flex items-center justify-between gap-2 border-b border-hairline/70 bg-gradient-to-r from-emerald-500/[0.08] via-sky-500/[0.04] to-transparent px-3.5 py-2.5 sm:px-5 sm:py-3">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  <Clock size={14} />
                </span>
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <h2 className="truncate text-xs font-extrabold text-ink sm:text-sm">
                    Weekly Schedule
                  </h2>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                      followsSalon
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300'
                    }`}
                  >
                    {followsSalon ? 'Salon Hours' : 'Custom'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setTab('hours')}
                className="inline-flex shrink-0 items-center whitespace-nowrap rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-800 transition hover:bg-emerald-500/15 dark:text-emerald-300"
              >
                <span className="sm:hidden">Edit ›</span>
                <span className="hidden sm:inline">Edit Hours ›</span>
              </button>
            </div>

            <div className="space-y-2.5 p-3 sm:space-y-3 sm:p-4">
              {/* Mobile (< sm): Compact 7-Letter Strip + Clean Grouped Shift Rows */}
              <div className="space-y-2 sm:hidden">
                <div className="grid grid-cols-7 gap-1.5">
                  {overview.dayPills.map((d) => {
                    const isWorkingDay = !d.salonIsClosed && d.isWorking;
                    const isPersonalOff = !d.salonIsClosed && !d.isWorking;
                    const pillTone = isWorkingDay
                      ? 'border-emerald-500/35 bg-emerald-500/[0.10] text-emerald-800 dark:text-emerald-200'
                      : isPersonalOff
                        ? 'border-rose-500/30 bg-rose-500/[0.08] text-rose-700 line-through dark:text-rose-300'
                        : 'border-hairline bg-canvas/80 text-ink-muted';
                    const todayRing = d.isToday
                      ? isWorkingDay
                        ? 'ring-2 ring-emerald-500/50'
                        : 'ring-2 ring-rose-500/40'
                      : '';
                    return (
                      <button
                        key={d.dayOfWeek}
                        type="button"
                        onClick={() => setTab('hours')}
                        className={`relative flex h-8 items-center justify-center rounded-lg border text-[11px] font-extrabold transition ${pillTone} ${todayRing}`}
                      >
                        {d.shortLabel.slice(0, 1)}
                        {d.isToday ? (
                          <span
                            className={`absolute right-1 top-1 h-1.5 w-1.5 rounded-full ${
                              isWorkingDay ? 'bg-emerald-500' : 'bg-rose-500'
                            }`}
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                <div className="divide-y divide-hairline/70 overflow-hidden rounded-xl border border-hairline/80 bg-canvas/55">
                  {groupScheduleRanges(overview.dayPills).map((group) => (
                    <button
                      key={group.key}
                      type="button"
                      onClick={() => setTab('hours')}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition hover:bg-surface/60"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            group.tone === 'work'
                              ? 'bg-emerald-500'
                              : group.tone === 'off'
                                ? 'bg-rose-500'
                                : 'bg-ink-muted/50'
                          }`}
                        />
                        <span className="text-xs font-extrabold text-ink">
                          {group.dayLabel}
                        </span>
                        {group.includesToday ? (
                          <span className="rounded-md bg-brand/12 px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase text-brand-text">
                            Today
                          </span>
                        ) : null}
                      </div>
                      <span
                        className={`shrink-0 text-xs font-extrabold tabular-nums ${
                          group.tone === 'work'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : group.tone === 'off'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-ink-muted'
                        }`}
                      >
                        {group.shiftLabel}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Desktop (sm+): Full 7-Column Shift Matrix */}
              <div className="hidden sm:grid sm:grid-cols-7 sm:gap-2">
                {overview.dayPills.map((d) => {
                  const isWorkingDay = !d.salonIsClosed && d.isWorking;
                  const isPersonalOff = !d.salonIsClosed && !d.isWorking;

                  const toneClass = isWorkingDay
                    ? 'border-emerald-500/35 bg-gradient-to-b from-emerald-500/[0.11] to-emerald-500/[0.03] hover:border-emerald-500/60'
                    : isPersonalOff
                      ? 'border-rose-500/30 bg-gradient-to-b from-rose-500/[0.08] to-rose-500/[0.02] hover:border-rose-500/50'
                      : 'border-hairline/80 bg-canvas/70 hover:border-hairline';

                  const todayRingClass = d.isToday
                    ? isWorkingDay
                      ? 'ring-2 ring-emerald-500/50'
                      : 'ring-2 ring-rose-500/40'
                    : '';

                  return (
                    <button
                      key={d.dayOfWeek}
                      type="button"
                      onClick={() => setTab('hours')}
                      className={`flex min-w-0 flex-col items-center justify-between rounded-xl border px-2 py-2.5 text-center transition ${toneClass} ${todayRingClass}`}
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span
                          className={`text-[11px] font-extrabold uppercase tracking-tight ${
                            isPersonalOff
                              ? 'text-rose-700 line-through dark:text-rose-300'
                              : isWorkingDay
                                ? 'text-emerald-800 dark:text-emerald-200'
                                : 'text-ink-muted'
                          }`}
                        >
                          {d.shortLabel}
                        </span>
                        {d.isToday ? (
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              isWorkingDay ? 'bg-emerald-500' : 'bg-rose-500'
                            }`}
                          />
                        ) : null}
                      </div>

                      {d.salonIsClosed ? (
                        <div className="mt-2 text-[11px] font-bold text-ink-muted">
                          Closed
                        </div>
                      ) : d.isWorking ? (
                        <div className="mt-1.5 flex flex-col items-center text-[11px] font-extrabold leading-snug tabular-nums text-emerald-900 dark:text-emerald-100">
                          <span>{formatTimeCompact12h(d.startTime)}</span>
                          <span className="text-[10px] font-semibold text-emerald-700/75 dark:text-emerald-300/75">
                            to {formatTimeCompact12h(d.endTime)}
                          </span>
                        </div>
                      ) : (
                        <div className="mt-2 text-[11px] font-extrabold text-rose-600 dark:text-rose-400">
                          Off
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Compact Daily Breaks Bar */}
              {routineBreaks.length === 0 ? (
                <button
                  type="button"
                  onClick={() => setTab('breaks')}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-gradient-to-r from-amber-500/[0.08] to-transparent px-3 py-2 text-left transition hover:border-amber-500/50"
                >
                  <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-amber-900/85 dark:text-amber-200">
                    <Coffee
                      size={13}
                      className="shrink-0 text-amber-600 dark:text-amber-400"
                    />
                    <span className="truncate">No daily breaks set</span>
                  </div>
                  <span className="shrink-0 whitespace-nowrap text-[11px] font-extrabold text-amber-800 dark:text-amber-300">
                    + Add Break ›
                  </span>
                </button>
              ) : (
                <div className="rounded-xl border border-amber-500/30 bg-gradient-to-r from-amber-500/[0.10] via-amber-500/[0.04] to-transparent px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                      <Coffee size={13} className="shrink-0" />
                      <span>Daily Breaks ({routineBreaks.length})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('breaks')}
                      className="shrink-0 text-[11px] font-extrabold text-amber-800 hover:underline dark:text-amber-300"
                    >
                      Manage ›
                    </button>
                  </div>

                  <div className="mt-1.5 space-y-1.5">
                    {routineBreaks.map((b) => (
                      <div
                        key={b.id}
                        className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-amber-500/20 bg-surface/85 px-2.5 py-1.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-extrabold text-ink">
                            {b.title}
                          </span>
                          <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums text-amber-900 dark:text-amber-200">
                            {formatTimeCompact12h(b.startTime)}–
                            {formatTimeCompact12h(b.endTime)}
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold text-ink-secondary">
                          {formatDaysSummary(b.days)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Rich Depth 2-Column Insights: Top Services + Upcoming Bookings */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-3.5">
            <div className="overflow-hidden rounded-2xl border border-indigo-500/25 bg-surface shadow-[0_6px_22px_-8px_rgba(99,102,241,0.16)]">
              <div className="flex items-center justify-between gap-2 border-b border-hairline/70 bg-gradient-to-r from-indigo-500/[0.08] via-amber-500/[0.04] to-transparent px-3.5 py-2.5 sm:px-5 sm:py-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                    <Sparkles size={14} />
                  </span>
                  <h2 className="truncate text-xs font-extrabold text-ink sm:text-sm">
                    Most Booked Services
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('services')}
                  className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-lg border border-indigo-500/25 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-bold text-indigo-700 transition hover:bg-indigo-500/15 dark:text-indigo-300"
                >
                  All Skills ›
                </button>
              </div>

              <div className="p-3 sm:p-4">
                {stylistInsights.topServices.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => setTab('services')}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-indigo-500/15 bg-indigo-500/[0.05] px-3 py-2.5 text-left transition hover:border-indigo-500/30"
                  >
                    <span className="text-xs font-medium text-ink-muted">
                      No service bookings yet
                    </span>
                    <span className="shrink-0 rounded-full bg-indigo-500/12 px-2 py-0.5 text-[10.5px] font-extrabold text-indigo-700 dark:text-indigo-300">
                      {activeAssignedServicesCount} skills ready
                    </span>
                  </button>
                ) : (
                  <div className="space-y-2">
                    {stylistInsights.topServices.map((s, idx) => {
                      const pct = Math.max(
                        12,
                        Math.round((s.bookings / maxSvcBookings) * 100),
                      );
                      return (
                        <div
                          key={s.name}
                          className="space-y-1.5 rounded-xl border border-hairline/70 bg-canvas/55 px-2.5 py-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-extrabold ${
                                  idx === 0
                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                    : 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300'
                                }`}
                              >
                                #{idx + 1}
                              </span>
                              <span className="truncate font-extrabold text-ink">
                                {s.name}
                              </span>
                            </div>
                            <span className="shrink-0 rounded-full bg-indigo-500/12 px-2 py-0.5 text-[10.5px] font-extrabold tabular-nums text-indigo-700 dark:text-indigo-300">
                              {s.bookings} visit{s.bookings === 1 ? '' : 's'}
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-surface">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-emerald-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-violet-500/25 bg-surface shadow-[0_6px_22px_-8px_rgba(139,92,246,0.16)]">
              <div className="flex items-center justify-between gap-2 border-b border-hairline/70 bg-gradient-to-r from-violet-500/[0.08] via-sky-500/[0.04] to-transparent px-3.5 py-2.5 sm:px-5 sm:py-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-700 dark:text-violet-300">
                    <CalendarDays size={14} />
                  </span>
                  <h2 className="truncate text-xs font-extrabold text-ink sm:text-sm">
                    Next Appointments ({stylistInsights.upcomingBookings})
                  </h2>
                </div>
                <Link
                  to={`/admin/${salonSlug}/bookings`}
                  className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-lg border border-violet-500/25 bg-violet-500/10 px-2.5 py-1 text-[11px] font-bold text-violet-700 transition hover:bg-violet-500/15 dark:text-violet-300"
                >
                  Bookings <ArrowUpRight size={12} />
                </Link>
              </div>

              <div className="p-3 sm:p-4">
                {stylistInsights.nextBookings.length === 0 ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-violet-500/15 bg-violet-500/[0.05] px-3 py-2.5">
                    <span className="text-xs font-medium text-ink-muted">
                      No upcoming bookings queued
                    </span>
                    <span className="shrink-0 rounded-full bg-violet-500/12 px-2 py-0.5 text-[10.5px] font-extrabold text-violet-700 dark:text-violet-300">
                      Queue clear
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {stylistInsights.nextBookings.map((b) => {
                      const dt = new Date(b.startAt);
                      const dateText = Number.isNaN(dt.getTime())
                        ? ''
                        : dt.toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          });
                      const hhmm = Number.isNaN(dt.getTime())
                        ? ''
                        : `${String(dt.getHours()).padStart(2, '0')}:${String(
                            dt.getMinutes(),
                          ).padStart(2, '0')}`;
                      return (
                        <Link
                          key={b.id}
                          to={`/admin/${salonSlug}/bookings/${b.id}`}
                          className="flex items-center justify-between gap-2 rounded-xl border border-hairline/70 bg-canvas/55 px-2.5 py-2 transition hover:border-violet-500/40 hover:bg-violet-500/[0.05]"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-extrabold text-ink">
                              {b.clientName}
                            </div>
                            <div className="truncate text-[10.5px] font-medium text-ink-muted">
                              {b.serviceName}
                            </div>
                          </div>
                          <div className="shrink-0 rounded-lg bg-violet-500/10 px-2 py-1 text-right">
                            <div className="text-[11px] font-extrabold tabular-nums text-violet-700 dark:text-violet-300">
                              {formatTimeCompact12h(hhmm)}
                            </div>
                            <div className="text-[9.5px] font-semibold text-ink-muted">
                              {dateText}
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Mobile Quick Actions Strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:hidden">
            <button
              type="button"
              onClick={() => setTab('leaves')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-teal-500/30 bg-teal-500/[0.08] px-3 py-2.5 text-xs font-extrabold text-teal-800 shadow-2xs transition active:scale-[0.99] dark:text-teal-300"
            >
              <CalendarOff size={13} />
              <span>Leaves ({activeLeavesCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/[0.08] px-3 py-2.5 text-xs font-extrabold text-rose-700 shadow-2xs transition active:scale-[0.99] dark:text-rose-300"
            >
              <Trash2 size={13} />
              <span>Remove Stylist</span>
            </button>
          </div>
        </div>
      ) : null}

      {tab === 'services' ? (
        <StylistServicesTab
          stylistName={stylist.name}
          assignedServiceIds={stylist.assignedServiceIds}
          services={services}
          categories={categories}
          saving={mutations.assignServicesMutation.isPending}
          onSave={(serviceIds) =>
            mutations.assignServicesMutation.mutateAsync({
              id: stylist.id,
              serviceIds,
            })
          }
        />
      ) : null}

      {tab === 'hours' ? (
        <StylistWorkingHoursTab
          stylistName={stylist.name}
          followsSalonSchedule={followsSalon}
          hours={hoursList}
          salonHours={salonHours}
          saving={
            mutations.updateWorkingHoursMutation.isPending ||
            mutations.resetWorkingHoursMutation.isPending
          }
          onOpenSalonHours={() =>
            navigate(`/admin/${salonSlug}/salon-hours`)
          }
          onSaveHours={(payload) =>
            mutations.updateWorkingHoursMutation.mutateAsync({
              id: stylist.id,
              ...payload,
            })
          }
          onResetHours={() =>
            mutations.resetWorkingHoursMutation.mutateAsync(stylist.id)
          }
        />
      ) : null}

      {tab === 'breaks' ? (
        <StylistBreaksTab
          stylistName={stylist.name}
          routineBreaks={routineBreaks}
          inheritableBreaks={breaksQuery.data?.inheritableSalonBreaks ?? []}
          busy={
            mutations.createBreakMutation.isPending ||
            mutations.updateBreakMutation.isPending ||
            mutations.inheritBreakMutation.isPending ||
            mutations.resetBreakMutation.isPending ||
            mutations.deleteBreakMutation.isPending
          }
          onAddBreak={(payload) =>
            mutations.createBreakMutation.mutateAsync({
              id: stylist.id,
              payload,
            })
          }
          onUpdateBreak={(payload) =>
            mutations.updateBreakMutation.mutateAsync({
              id: stylist.id,
              payload,
            })
          }
          onInheritBreak={(salonBreakId) =>
            mutations.inheritBreakMutation.mutateAsync({
              id: stylist.id,
              salonBreakId,
            })
          }
          onResetBreak={(breakId) =>
            mutations.resetBreakMutation.mutateAsync({
              id: stylist.id,
              breakId,
            })
          }
          onDeleteBreak={(breakId) =>
            mutations.deleteBreakMutation.mutateAsync({
              id: stylist.id,
              breakId,
            })
          }
        />
      ) : null}

      {tab === 'leaves' ? (
        <StylistLeavesTab
          stylist={stylist}
          stylistHours={hoursList}
          salonHours={salonHours}
          closures={closures}
          leaves={leavesQuery.data ?? stylist.absences}
          allStylists={allStylists}
          serviceNameMap={serviceNameMap}
          busy={
            mutations.applyLeaveMutation.isPending ||
            mutations.extendLeaveMutation.isPending ||
            mutations.cancelLeaveMutation.isPending
          }
          onOpenSalonHours={() =>
            navigate(`/admin/${salonSlug}/salon-closures`)
          }
          onApplyLeave={(id, payload) =>
            mutations.applyLeaveMutation.mutateAsync({ id, payload })
          }
          onExtendLeave={(id, leaveId, newEndDate) =>
            mutations.extendLeaveMutation.mutateAsync({
              id,
              leaveId,
              newEndDate,
            })
          }
          onCancelLeave={(id, leaveId) =>
            mutations.cancelLeaveMutation.mutateAsync({ id, leaveId })
          }
        />
      ) : null}

      <StylistFormModal
        open={editOpen}
        editingStylist={stylist}
        services={services}
        submitting={mutations.updateStylistMutation.isPending}
        onClose={() => setEditOpen(false)}
        onSubmit={(payload, editingId) =>
          mutations.updateStylistMutation.mutateAsync({
            id: editingId || stylist.id,
            payload,
          })
        }
      />

      {/* Delete Stylist Confirmation Modal */}
      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={`Remove ${stylist.name}?`}
        subtitle="Any upcoming active bookings must be reassigned first"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          {stylistInsights.upcomingBookings > 0 ? (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs font-semibold text-rose-800 dark:text-rose-200">
              {stylist.name} currently has {stylistInsights.upcomingBookings} active booking(s). Please reassign or complete them in Appointments before deleting.
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-ink-secondary">
              This will permanently remove <strong>{stylist.name}</strong> from your salon team. If you only want a temporary break, switch them to <strong>Inactive</strong> instead.
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDeleteOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={mutations.deleteStylistMutation.isPending}
              onClick={() => void handleDelete()}
            >
              Yes, Remove Stylist
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
