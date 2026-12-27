import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock,
  IndianRupee,
  Loader2,
  Pencil,
  Trash2,
  Users,
} from 'lucide-react';
import { StatusToggleSwitch } from '@/components/ui/StatusToggleSwitch';
import { useAuth } from '@/features/auth/hooks';
import {
  useServiceDetail,
  useServiceInsights,
  useServicesCatalog,
} from '@/features/services/hooks/useServicesData';
import { useServicesMutations } from '@/features/services/hooks/useServicesMutations';
import { useDeskRealtime } from '@/features/desk/hooks/useDeskRealtime';
import { formatBookingSourceLabel } from '@/config/booking-enums';
import { getAudienceBadgeMeta } from '@/features/services/utils/category-icons';
import type { ServiceTrendPoint } from '@/features/services/types';
import {
  formatCategoryDisplayName,
  formatDurationLabel,
} from '@/features/services/utils/service-filters';
import { formatTime12h } from '@/lib/utils/date-time';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ServiceDeleteDialog } from '@/features/services/components/ServiceDeleteDialog';
import { ServiceFormModal } from '@/features/services/components/ServiceFormModal';
import { ServiceIconBadge } from '@/features/services/components/ServiceIconBadge';

function ServiceTrendTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: ServiceTrendPoint }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;
  return (
    <div className="rounded-xl border border-hairline bg-surface/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      <div className="font-bold text-ink">{pt.fullLabel}</div>
      <div className="mt-1 space-y-0.5">
        <div className="font-extrabold text-emerald-600 dark:text-emerald-400">
          {pt.completedBookings} completed • ₹{pt.revenue.toLocaleString('en-IN')}
        </div>
        {pt.activeBookings > 0 ? (
          <div className="font-bold text-indigo-600 dark:text-indigo-400">
            {pt.activeBookings} active upcoming
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function ServiceDetailPage() {
  const { serviceId } = useParams<{ serviceId: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  useDeskRealtime(user?.salonId);

  const detailQuery = useServiceDetail(serviceId);
  const insightsQuery = useServiceInsights(serviceId, 6);
  const { servicesQuery, categoriesQuery, staffQuery } = useServicesCatalog();
  const mutations = useServicesMutations();

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [selectedStylistIds, setSelectedStylistIds] = useState<string[]>([]);

  const service = detailQuery.data;
  const insights = insightsQuery.data;
  const staff = useMemo(() => staffQuery.data ?? [], [staffQuery.data]);
  const activeStaff = useMemo(
    () =>
      staff.filter(
        (s) => !s.status || String(s.status).toUpperCase() === 'ACTIVE',
      ),
    [staff],
  );
  const categories = categoriesQuery.data ?? [];

  useEffect(() => {
    if (!service) return;
    setSelectedStylistIds(service.stylists.map((s) => s.id));
  }, [service]);

  if (!user?.salon) return null;
  const salonSlug = user.salon.slug;

  if (detailQuery.isLoading || insightsQuery.isLoading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-hairline bg-surface py-16 text-xs font-semibold text-ink-muted">
        <Loader2 size={18} className="animate-spin text-brand" />
        Loading service insights &amp; details...
      </div>
    );
  }

  if (detailQuery.isError || insightsQuery.isError || !service || !insights) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="Service not found"
        description={
          detailQuery.error instanceof Error
            ? detailQuery.error.message
            : 'This service may have been removed.'
        }
        action={
          <Button
            size="sm"
            variant="secondary"
            onClick={() => navigate(`/admin/${salonSlug}/services`)}
          >
            <ArrowLeft size={14} /> Back to Services
          </Button>
        }
      />
    );
  }

  const isActive = service.status === 'ACTIVE';
  const audience = getAudienceBadgeMeta(service.targetGender);
  const originalIds = new Set(service.stylists.map((s) => s.id));
  const stylistsDirty =
    selectedStylistIds.length !== originalIds.size ||
    selectedStylistIds.some((id) => !originalIds.has(id));

  const maxStylistBookings = Math.max(
    1,
    insights.stylistPerformance[0]?.bookings ?? 1,
  );

  const toggleStylist = (id: string) => {
    setSelectedStylistIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSaveStylists = async () => {
    await mutations.updateServiceMutation.mutateAsync({
      id: service.id,
      payload: { stylistIds: selectedStylistIds },
    });
  };

  return (
    <div className="min-w-0 space-y-4">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(`/admin/${salonSlug}/services`)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-hairline bg-surface text-ink shadow-sm transition hover:border-mintborder hover:bg-tint"
            aria-label="Back to services"
          >
            <ArrowLeft size={16} />
          </button>

          <ServiceIconBadge
            categoryName={service.category}
            serviceName={service.name}
            explicitIcon={service.categoryIcon}
            size="lg"
          />

          <div className="min-w-0">
            <h1 className="truncate text-lg font-extrabold tracking-tight text-ink sm:text-2xl">
              {service.name}
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
              <span>{formatCategoryDisplayName(service.category)}</span>
              <span>•</span>
              <span
                className={`rounded-md border px-1.5 py-0 text-[10px] font-bold ${audience.pillClass}`}
              >
                {audience.label}
              </span>
            </div>
          </div>
        </div>

        <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
          <StatusToggleSwitch
            size="md"
            active={isActive}
            loading={mutations.toggleStatusMutation.isPending}
            onToggle={() =>
              void mutations.toggleStatusMutation.mutateAsync(service.id)
            }
            ariaLabel={`${service.name} status: ${isActive ? 'Active' : 'Inactive'}`}
            title={
              isActive
                ? 'Active on WhatsApp — click to set Inactive'
                : 'Inactive — click to set Active'
            }
          />
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setEditOpen(true)}
            className="flex-1 sm:flex-none"
          >
            <Pencil size={14} /> Edit
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 size={14} />
          </Button>
        </div>
      </div>

      {/* 4 Multi-Color KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
        <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/12 via-surface to-surface p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
            <span>Menu Price</span>
            <IndianRupee
              size={13}
              className="text-emerald-600 dark:text-emerald-400"
            />
          </div>
          <div className="mt-1.5 text-xl font-extrabold tabular-nums text-ink sm:text-2xl">
            ₹{service.price.toLocaleString('en-IN')}
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-ink-secondary">
            Per session rate
          </div>
        </div>

        <div className="rounded-2xl border border-sky-500/30 bg-gradient-to-br from-sky-500/10 via-surface to-surface p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
            <span>Slot Duration</span>
            <Clock size={13} className="text-sky-600 dark:text-sky-400" />
          </div>
          <div className="mt-1.5 text-xl font-extrabold tabular-nums text-ink sm:text-2xl">
            {formatDurationLabel(service.durationMinutes)}
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-ink-secondary">
            {service.durationMinutes} mins chair time
          </div>
        </div>

        <div className="rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-indigo-500/10 via-surface to-surface p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
            <span>Total Bookings</span>
            <CalendarDays
              size={13}
              className="text-indigo-600 dark:text-indigo-400"
            />
          </div>
          <div className="mt-1.5 text-xl font-extrabold tabular-nums text-ink sm:text-2xl">
            {insights.totalBookings}
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-ink-secondary">
            ₹{insights.totalRevenue.toLocaleString('en-IN')} completed revenue •{' '}
            {insights.completedBookings} done, {insights.activeBookings} active
          </div>
        </div>

        <div className="rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-surface to-surface p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
            <span>Stylist Coverage</span>
            <Users size={13} className="text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-1.5 text-xl font-extrabold tabular-nums text-ink sm:text-2xl">
            {insights.assignedStylistsCount}/{insights.totalActiveStylists}
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-ink-secondary">
            {insights.floorCoveragePct}% of team ready
          </div>
        </div>
      </div>

      {/* Analytics Row: Bookings Graph + Stylist/Channel Breakdown */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="min-w-0 p-4 sm:p-5 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                <BarChart3 size={14} />
              </span>
              <div>
                <h2 className="text-sm font-extrabold text-ink sm:text-base">
                  Bookings Activity (6 Months)
                </h2>
                <p className="text-[11px] text-ink-muted">
                  Monthly demand &amp; revenue trend for {service.name}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 text-[10.5px] font-bold">
              <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
                {insights.completedBookings} Completed
              </span>
              <span className="rounded-full bg-sky-500/12 px-2 py-0.5 text-sky-700 dark:text-sky-300">
                {insights.activeBookings} Active
              </span>
              <span className="rounded-full bg-red-500/10 px-2 py-0.5 text-red-600 dark:text-red-400">
                {insights.cancelledBookings} Cancelled
              </span>
            </div>
          </div>

          <div className="h-48 w-full sm:h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={insights.trendSeries}
                margin={{ top: 6, right: 6, left: -24, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="rgba(148, 163, 184, 0.22)"
                />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                  tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                />
                <Tooltip
                  content={<ServiceTrendTooltip />}
                  cursor={{ fill: 'rgba(99, 102, 241, 0.08)' }}
                />
                <Bar
                  dataKey="completedBookings"
                  stackId="demand"
                  fill="#10b981"
                  radius={[0, 0, 0, 0]}
                  maxBarSize={36}
                />
                <Bar
                  dataKey="activeBookings"
                  stackId="demand"
                  fill="#6366f1"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={36}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Stylist Demand Share & Booking Channels */}
        <Card className="min-w-0 p-4 sm:p-5 lg:col-span-5">
          <h2 className="text-sm font-extrabold text-ink sm:text-base">
            Bookings by Stylist &amp; Channel
          </h2>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            Which stylists perform this service most
          </p>

          {insights.stylistPerformance.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-hairline bg-canvas p-4 text-center text-xs text-ink-muted">
              No active stylists found for this salon.
            </p>
          ) : (
            <div className="mt-3.5 space-y-2.5">
              {insights.stylistPerformance.map((st) => (
                <div key={st.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-bold text-ink">
                      <span>{st.name}</span>
                      {st.isAssigned ? (
                        <span className="rounded bg-emerald-500/12 px-1.5 py-0 text-[9.5px] font-bold text-emerald-700 dark:text-emerald-300">
                          Assigned
                        </span>
                      ) : (
                        <span className="rounded bg-canvas px-1.5 py-0 text-[9.5px] font-semibold text-ink-muted">
                          Unassigned
                        </span>
                      )}
                    </span>
                    <span className="font-extrabold tabular-nums text-ink-secondary">
                      {st.bookings} booking{st.bookings === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-canvas">
                    <div
                      className={`h-full rounded-full transition-all ${
                        st.bookings > 0 ? 'bg-emerald-500' : 'bg-hairline'
                      }`}
                      style={{
                        width: `${
                          st.bookings > 0
                            ? Math.max(
                                10,
                                Math.round(
                                  (st.bookings / maxStylistBookings) * 100,
                                ),
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Channel Breakdown */}
          <div className="mt-4 border-t border-hairline pt-3">
            <div className="mb-2 text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
              Booking Sources
            </div>
            <div className="grid grid-cols-3 gap-2">
              {insights.channelSplit.map((ch) => (
                <div
                  key={ch.channel}
                  className="rounded-xl border border-hairline bg-canvas p-2 text-center"
                >
                  <div className="text-[10px] font-bold text-ink-muted">
                    {ch.channel}
                  </div>
                  <div className="mt-0.5 text-sm font-extrabold tabular-nums text-ink">
                    {ch.bookings}
                  </div>
                  <div className="text-[10px] font-semibold text-ink-muted">
                    {ch.sharePct}%
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>

      {/* Bottom Workspace: Recent Bookings & Description (Left) + Stylist Assignment (Right) */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="min-w-0 space-y-4 lg:col-span-7">
          <Card className="p-4 sm:p-5">
            <h2 className="text-sm font-extrabold text-ink">
              Service Description &amp; Details
            </h2>
            {service.description ? (
              <p className="mt-2.5 rounded-xl border border-hairline bg-canvas p-3 text-xs leading-relaxed text-ink-secondary sm:text-sm">
                {service.description}
              </p>
            ) : (
              <div className="mt-2.5 flex items-center justify-between gap-3 rounded-xl border border-dashed border-hairline bg-canvas p-3 text-xs text-ink-muted">
                <span>No description set yet for WhatsApp clients.</span>
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="shrink-0 font-bold text-brand-text hover:underline"
                >
                  + Add now
                </button>
              </div>
            )}
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-ink">
                Recent Bookings Using This Service ({insights.recentBookings.length})
              </h2>
              <Link
                to={`/admin/${salonSlug}/bookings`}
                className="text-xs font-bold text-brand-text hover:underline"
              >
                All Bookings →
              </Link>
            </div>

            {insights.recentBookings.length === 0 ? (
              <p className="rounded-xl border border-dashed border-hairline bg-canvas py-6 text-center text-xs text-ink-muted">
                No bookings recorded for {service.name} yet.
              </p>
            ) : (
              <div className="space-y-2">
                {insights.recentBookings.map((bk) => (
                  <div
                    key={bk.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline bg-canvas/80 p-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-extrabold text-ink">
                        {bk.clientName}
                      </div>
                      <div className="text-[11px] text-ink-muted">
                        {new Date(bk.startAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                        })}{' '}
                        • {formatTime12h(bk.startAt)} • {bk.stylistName} •{' '}
                        {formatBookingSourceLabel(bk.source)}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <div className="text-right">
                        <div className="font-extrabold tabular-nums text-ink">
                          ₹{bk.linePrice.toLocaleString('en-IN')}
                        </div>
                        {bk.lineCount > 1 || bk.visitTotalPrice > bk.linePrice ? (
                          <div className="text-[10px] font-semibold text-ink-muted">
                            {bk.lineCount > 1
                              ? `${bk.lineCount}× in visit`
                              : `Visit: ₹${bk.visitTotalPrice.toLocaleString('en-IN')}`}
                          </div>
                        ) : null}
                      </div>
                      <StatusBadge status={bk.status} />
                      <Link
                        to={`/admin/${salonSlug}/bookings/${bk.id}`}
                        className="inline-flex h-7 items-center gap-0.5 rounded-lg border border-hairline bg-surface px-2 text-[11px] font-bold text-brand-text hover:bg-tint"
                      >
                        Open <ArrowUpRight size={11} />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right 5 Cols: Assigned Stylists Toggle Card */}
        <div className="min-w-0 lg:col-span-5">
          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users size={16} className="text-brand" />
                <h2 className="text-sm font-extrabold text-ink">
                  Manage Assigned Stylists ({selectedStylistIds.length}/
                  {activeStaff.length})
                </h2>
              </div>
              {activeStaff.length > 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedStylistIds(
                      selectedStylistIds.length === activeStaff.length
                        ? []
                        : activeStaff.map((s) => s.id),
                    )
                  }
                  className="text-xs font-bold text-brand-text hover:underline"
                >
                  {selectedStylistIds.length === activeStaff.length
                    ? 'Clear all'
                    : 'Select all'}
                </button>
              ) : null}
            </div>

            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-canvas">
              <div
                className={`h-full rounded-full transition-all ${
                  selectedStylistIds.length === 0
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                }`}
                style={{
                  width: `${
                    activeStaff.length > 0
                      ? Math.round(
                          (selectedStylistIds.length / activeStaff.length) *
                            100,
                        )
                      : 0
                  }%`,
                }}
              />
            </div>

            <p className="mt-2 text-[11.5px] text-ink-muted">
              Only checked stylists appear as available options when clients book{' '}
              {service.name}.
            </p>

            {selectedStylistIds.length === 0 ? (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/45 bg-amber-500/10 p-2.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                <span>
                  No stylist assigned — clients won&apos;t see booking slots for this service until at least one stylist is checked.
                </span>
              </div>
            ) : null}

            <div className="mt-3 space-y-2">
              {activeStaff.map((st) => {
                const checked = selectedStylistIds.includes(st.id);
                return (
                  <label
                    key={st.id}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-2.5 transition ${
                      checked
                        ? 'border-mintborder bg-tint/60'
                        : 'border-hairline bg-canvas hover:border-mintborder/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-ink sm:text-sm">
                        {st.name}
                      </div>
                      {st.specialization ? (
                        <div className="truncate text-[11px] text-ink-muted">
                          {st.specialization}
                        </div>
                      ) : null}
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleStylist(st.id)}
                      className="h-4 w-4 shrink-0 accent-emerald-600"
                    />
                  </label>
                );
              })}
            </div>

            {stylistsDirty ? (
              <div className="mt-3 border-t border-hairline pt-3">
                <Button
                  size="sm"
                  loading={mutations.updateServiceMutation.isPending}
                  onClick={() => void handleSaveStylists()}
                  className="w-full"
                >
                  <CheckCircle2 size={14} /> Save Stylist Assignment
                </Button>
              </div>
            ) : null}
          </Card>
        </div>
      </div>

      <ServiceFormModal
        open={editOpen}
        editingService={service}
        existingServices={servicesQuery.data ?? []}
        categories={categories}
        staff={staff}
        submitting={mutations.updateServiceMutation.isPending}
        onClose={() => setEditOpen(false)}
        onSubmit={(payload) =>
          mutations.updateServiceMutation.mutateAsync({
            id: service.id,
            payload,
          })
        }
      />

      <ServiceDeleteDialog
        open={deleteOpen}
        serviceName={service.name}
        submitting={mutations.deleteServiceMutation.isPending}
        onClose={() => setDeleteOpen(false)}
        onConfirm={async () => {
          await mutations.deleteServiceMutation.mutateAsync(service.id);
          setDeleteOpen(false);
          navigate(`/admin/${salonSlug}/services`);
        }}
      />
    </div>
  );
}
