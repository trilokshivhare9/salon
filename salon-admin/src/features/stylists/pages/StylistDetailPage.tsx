import { useMemo, useState } from 'react';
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
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { StylistAvatar } from '@/features/stylists/components/StylistAvatar';
import { StylistBreaksTab } from '@/features/stylists/components/StylistBreaksTab';
import { StylistFormModal } from '@/features/stylists/components/StylistFormModal';
import { StylistLeavesTab } from '@/features/stylists/components/StylistLeavesTab';
import { StylistServicesTab } from '@/features/stylists/components/StylistServicesTab';
import { StylistWorkingHoursTab } from '@/features/stylists/components/StylistWorkingHoursTab';

type HubTab = 'overview' | 'services' | 'hours' | 'breaks' | 'leaves';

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

  const stylist = detailQuery.data;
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
      label: `Services (${stylist.assignedServiceIds.length})`,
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
      {/* Compact Profile Header + Clean Underline Tabs */}
      <div className="overflow-hidden rounded-2xl border border-hairline bg-surface shadow-sm">
        <div className="bg-gradient-to-r from-indigo-500/[0.08] via-emerald-500/[0.05] to-sky-500/[0.08] px-3 py-2.5 sm:px-5 sm:py-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3.5">
              <button
                type="button"
                onClick={() => navigate(`/admin/${salonSlug}/stylists`)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-hairline bg-surface text-ink transition hover:border-mintborder sm:h-9 sm:w-9"
                aria-label="Back to stylists"
              >
                <ArrowLeft size={15} />
              </button>

              <StylistAvatar
                name={stylist.name}
                imageUrl={stylist.profileImageUrl}
                size="md"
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
                  <h1 className="truncate text-base font-extrabold tracking-tight text-ink sm:text-xl">
                    {stylist.name}
                  </h1>
                  {overview.isOnLeaveToday ? (
                    <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-800 dark:text-rose-200">
                      On Leave Today
                    </span>
                  ) : null}
                </div>

                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[11px] font-medium text-ink-secondary">
                  {stylist.phone ? (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Phone size={10} /> {stylist.phone}
                    </span>
                  ) : null}
                  {stylist.email ? (
                    <span className="hidden items-center gap-1 truncate sm:inline-flex">
                      <Mail size={10} /> {stylist.email}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Compact Desktop & Mobile Actions */}
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                aria-label="Edit profile"
                title="Edit name, photo & bio"
                className="inline-flex h-8 items-center gap-1 rounded-xl border border-hairline bg-surface px-2.5 text-xs font-bold text-ink transition hover:border-mintborder sm:h-9 sm:px-3"
              >
                <Pencil size={13} />
                <span className="hidden sm:inline">Edit</span>
              </button>

              <StatusToggleSwitch
                size="md"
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

          {stylist.bio ? (
            <p className="mt-2 line-clamp-2 pl-10 text-xs text-ink-secondary sm:pl-[86px]">
              {stylist.bio}
            </p>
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
          {/* 1 Unified Summary Strip (clean divider card instead of 4 noisy boxed tiles) */}
          <Card className="overflow-hidden p-0">
            <div className="grid grid-cols-2 divide-x divide-y divide-hairline sm:grid-cols-4 sm:divide-y-0">
              <div className="bg-gradient-to-br from-sky-500/[0.06] to-transparent p-3 sm:p-4">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  <Clock size={12} className="text-sky-600 dark:text-sky-400" />
                  <span>Today</span>
                </div>
                <div className="mt-1 text-sm font-extrabold text-ink sm:text-base">
                  {overview.todayShiftLabel}
                </div>
                <div className="text-[10.5px] text-ink-muted">
                  {overview.todaySubLabel}
                </div>
              </div>

              <div className="bg-gradient-to-br from-emerald-500/[0.06] to-transparent p-3 sm:p-4">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  <IndianRupee
                    size={12}
                    className="text-emerald-600 dark:text-emerald-400"
                  />
                  <span>Revenue</span>
                </div>
                <div className="mt-1 text-base font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300 sm:text-lg">
                  ₹{stylistInsights.revenue.toLocaleString('en-IN')}
                </div>
                <div className="text-[10.5px] text-ink-muted">
                  {stylistInsights.completedBookings} completed visits
                </div>
              </div>

              <div className="bg-gradient-to-br from-violet-500/[0.06] to-transparent p-3 sm:p-4">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  <CalendarDays
                    size={12}
                    className="text-violet-600 dark:text-violet-400"
                  />
                  <span>Upcoming</span>
                </div>
                <div className="mt-1 text-base font-extrabold tabular-nums text-violet-700 dark:text-violet-300 sm:text-lg">
                  {stylistInsights.upcomingBookings}
                </div>
                <div className="text-[10.5px] text-ink-muted">
                  Queued appointments
                </div>
              </div>

              <div className="bg-gradient-to-br from-amber-500/[0.06] to-transparent p-3 sm:p-4">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  <Scissors
                    size={12}
                    className="text-amber-600 dark:text-amber-400"
                  />
                  <span>Services</span>
                </div>
                <div className="mt-1 text-base font-extrabold tabular-nums text-ink sm:text-lg">
                  {stylist.assignedServiceIds.length}
                  <span className="ml-0.5 text-xs font-semibold text-ink-muted">
                    /{services.filter((s) => s.status === 'ACTIVE').length}
                  </span>
                </div>
                <div className="text-[10.5px] text-ink-muted">
                  {routineBreaks.length} daily break
                  {routineBreaks.length === 1 ? '' : 's'}
                </div>
              </div>
            </div>
          </Card>

          {/* Clean Horizontal Weekly Roster Strip + Single Breaks Summary Line */}
          <Card className="p-3.5 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-ink">
                  Weekly Schedule
                </h2>
                <p className="text-[11px] text-ink-muted">
                  {followsSalon
                    ? 'Following main salon hours'
                    : 'Using custom stylist hours'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('hours')}
                className="text-xs font-bold text-brand-text hover:underline"
              >
                Edit Hours ›
              </button>
            </div>

            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5 sm:grid sm:grid-cols-4 sm:gap-2 sm:overflow-visible lg:grid-cols-7">
              {overview.dayPills.map((d) => (
                <button
                  key={d.dayOfWeek}
                  type="button"
                  onClick={() => setTab('hours')}
                  className={`min-w-[82px] shrink-0 rounded-xl border px-2.5 py-2 text-center transition hover:border-mintborder sm:min-w-0 ${
                    d.isToday
                      ? 'border-emerald-500/60 bg-emerald-500/10'
                      : d.salonIsClosed || !d.isWorking
                        ? 'border-hairline/60 bg-canvas/55 opacity-70'
                        : 'border-hairline bg-canvas/80'
                  }`}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span className="text-[10.5px] font-extrabold uppercase text-ink-muted">
                      {d.shortLabel}
                    </span>
                    {d.isToday ? (
                      <span className="h-1.5 w-1.5 rounded-full bg-brand" />
                    ) : null}
                  </div>
                  <div className="mt-0.5 whitespace-nowrap text-[11.5px] font-extrabold tabular-nums text-ink sm:text-xs">
                    {d.salonIsClosed
                      ? 'Closed'
                      : d.isWorking
                        ? `${formatTimeCompact12h(d.startTime)}–${formatTimeCompact12h(
                            d.endTime,
                          )}`
                        : 'Off'}
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2 text-xs">
              <div className="flex min-w-0 items-center gap-2 font-semibold text-ink-secondary">
                <Coffee
                  size={13}
                  className="shrink-0 text-amber-600 dark:text-amber-400"
                />
                {routineBreaks.length === 0 ? (
                  <span>No daily breaks set</span>
                ) : (
                  <span className="truncate">
                    {routineBreaks
                      .map(
                        (b) =>
                          `${b.title}: ${formatTimeCompact12h(
                            b.startTime,
                          )}–${formatTimeCompact12h(b.endTime)} (${formatDaysSummary(
                            b.days,
                          )})`,
                      )
                      .join(' · ')}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setTab('breaks')}
                className="shrink-0 text-[11px] font-bold text-amber-800 hover:underline dark:text-amber-300"
              >
                Manage Breaks ›
              </button>
            </div>
          </Card>

          {/* Compact 2-Column Insights: Top Services + Upcoming Bookings */}
          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
            <Card className="p-3.5 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles
                    size={14}
                    className="text-amber-600 dark:text-amber-400"
                  />
                  <h2 className="text-sm font-extrabold text-ink">
                    Most Booked Services
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('services')}
                  className="text-[11px] font-bold text-brand-text hover:underline"
                >
                  All Skills ›
                </button>
              </div>

              {stylistInsights.topServices.length === 0 ? (
                <p className="rounded-xl border border-dashed border-hairline bg-canvas px-3 py-5 text-center text-xs text-ink-muted">
                  No service bookings recorded yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {stylistInsights.topServices.map((s) => {
                    const pct = Math.max(
                      12,
                      Math.round((s.bookings / maxSvcBookings) * 100),
                    );
                    return (
                      <div key={s.name} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-bold text-ink">
                            {s.name}
                          </span>
                          <span className="shrink-0 font-extrabold tabular-nums text-indigo-700 dark:text-indigo-300">
                            {s.bookings} visit{s.bookings === 1 ? '' : 's'}
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-canvas">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            <Card className="p-3.5 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarDays
                    size={14}
                    className="text-violet-600 dark:text-violet-400"
                  />
                  <h2 className="text-sm font-extrabold text-ink">
                    Next Appointments ({stylistInsights.upcomingBookings})
                  </h2>
                </div>
                <Link
                  to={`/admin/${salonSlug}/bookings`}
                  className="inline-flex items-center gap-0.5 text-[11px] font-bold text-brand-text hover:underline"
                >
                  Bookings <ArrowUpRight size={12} />
                </Link>
              </div>

              {stylistInsights.nextBookings.length === 0 ? (
                <p className="rounded-xl border border-dashed border-hairline bg-canvas px-3 py-5 text-center text-xs text-ink-muted">
                  Zero upcoming bookings queued right now.
                </p>
              ) : (
                <div className="divide-y divide-hairline/70">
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
                        className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0 hover:text-brand-text"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-extrabold text-ink">
                            {b.clientName}
                          </div>
                          <div className="truncate text-[10.5px] font-medium text-ink-muted">
                            {b.serviceName}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-xs font-extrabold tabular-nums text-brand-text">
                            {formatTimeCompact12h(hhmm)}
                          </div>
                          <div className="text-[10px] font-semibold text-ink-muted">
                            {dateText}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

          {/* Mobile Account Actions Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-hairline bg-surface px-3.5 py-2.5 sm:hidden">
            <button
              type="button"
              onClick={() => setTab('leaves')}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-text"
            >
              <CalendarOff size={13} /> Open Leave Calendar
            </button>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="inline-flex items-center gap-1 text-xs font-bold text-rose-600"
            >
              <Trash2 size={13} /> Remove Stylist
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
