import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Calendar,
  Copy,
  FileText,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  PlusCircle,
  Scissors,
  ShieldAlert,
  ShieldCheck,
  User,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '@/features/auth/hooks';
import { deskApi } from '@/features/desk/api';
import { deskQueryKeys } from '@/features/desk/hooks/useDeskData';
import { useDeskRealtime } from '@/features/desk/hooks/useDeskRealtime';
import {
  getCutoffBypassAction,
  getQueueActionsForStatus,
  type DeskNextStatus,
} from '@/features/desk/utils/appointment-actions';
import type { BookingRecord } from '@/features/bookings/types';
import { useBookingDetail } from '@/features/bookings/hooks/useBookingsData';
import { useBookingsMutations } from '@/features/bookings/hooks/useBookingsMutations';
import {
  BookingAction,
  formatBookingSourceLabel,
  hasBookingAction,
  normalizeAppointmentStatus,
} from '@/config/booking-enums';
import {
  canChangeStylist,
  canRescheduleBooking,
  resolveNextActionClock,
} from '@/features/bookings/utils/booking-filters';
import { classifyCustomerStrike } from '@/features/bookings/utils/strike-helpers';
import { formatTime12h } from '@/lib/utils/date-time';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/Toast';
import { AddonServicesModal } from '@/features/desk/components/AddonServicesModal';
import { CancelBookingModal } from '@/features/desk/components/CancelBookingModal';
import { BookingAuditTimeline } from '@/features/bookings/components/BookingAuditTimeline';
import { BookingDetailActionsCard } from '@/features/bookings/components/BookingDetailActionsCard';
import { BookingProgressBar } from '@/features/bookings/components/BookingProgressBar';
import { ChangeStylistModal } from '@/features/bookings/components/ChangeStylistModal';
import { CustomerProfileModal } from '@/features/bookings/components/CustomerProfileModal';
import { NextActionBanner } from '@/features/bookings/components/NextActionBanner';
import { RescheduleModal } from '@/features/bookings/components/RescheduleModal';

function formatWhatsAppLink(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}`;
}

export function BookingDetailPage() {
  const { appointmentId, salonSlug: paramSlug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { showToast } = useToast();
  useDeskRealtime(user?.salonId);

  const salonSlug = paramSlug || user?.salon?.slug || '';
  const routeStateBooking = (location.state as { booking?: BookingRecord } | null)?.booking;

  const detailQuery = useBookingDetail(appointmentId, true);
  const staffQuery = useQuery({
    queryKey: deskQueryKeys.staff(),
    queryFn: () => deskApi.getStaffList(),
    staleTime: 60_000,
  });
  const mutations = useBookingsMutations();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [stylistModalOpen, setStylistModalOpen] = useState(false);
  const [addonOpen, setAddonOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [historyCustomerId, setHistoryCustomerId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const booking: BookingRecord | null = detailQuery.data || routeStateBooking || null;
  const staff = useMemo(() => staffQuery.data ?? [], [staffQuery.data]);

  const clock = useMemo(
    () => (booking ? resolveNextActionClock(booking, nowMs) : null),
    [booking, nowMs],
  );

  useEffect(() => {
    if (!clock?.targetMs) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [clock?.targetMs]);

  const handleAdvanceStatus = async (
    nextStatus: DeskNextStatus,
    reason?: string,
  ) => {
    if (!booking) return;
    setBusy(true);
    try {
      await mutations.statusMutation.mutateAsync({
        id: booking.id,
        nextStatus,
        reason,
      });
      await detailQuery.refetch();
    } finally {
      setBusy(false);
    }
  };

  if (detailQuery.isLoading && !booking) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-hairline bg-surface py-16 text-xs font-semibold text-ink-muted">
        <Loader2 size={18} className="animate-spin text-brand" />
        Loading full booking details...
      </div>
    );
  }

  if (!booking) {
    return (
      <Card className="space-y-4 p-6 text-center">
        <p className="text-sm font-bold text-ink">Booking not found</p>
        <p className="text-xs text-ink-muted">
          {detailQuery.error instanceof Error
            ? detailQuery.error.message
            : 'This booking may have been deleted or belongs to another salon.'}
        </p>
        <div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => navigate(`/admin/${salonSlug}/bookings`)}
          >
            <ArrowLeft size={14} /> Back to Appointments
          </Button>
        </div>
      </Card>
    );
  }

  const normalizedStatus = normalizeAppointmentStatus(booking.status);
  const actions = getQueueActionsForStatus(normalizedStatus);
  const cutoffBypass = getCutoffBypassAction(normalizedStatus, clock?.actionType);
  const reschedSpec = canRescheduleBooking(normalizedStatus);
  const allowStylistChange = canChangeStylist(normalizedStatus);
  const canAddMoreServices = hasBookingAction(normalizedStatus, BookingAction.ADD_SERVICE);

  const strikeTier = classifyCustomerStrike(
    booking.customerStrikes ?? 0,
    Boolean(booking.customerBlocked),
  );

  const dateDisplay = new Date(booking.startAt).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const sourceLabel = formatBookingSourceLabel(booking.source);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(`#${booking.appointmentNumber}`);
      showToast(`Copied #${booking.appointmentNumber}`, 'success');
    } catch {
      showToast(`#${booking.appointmentNumber}`, 'info');
    }
  };

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      {/* Slim Native Top Sub-Header Bar (No Back button cramping inside hero card) */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(`/admin/${salonSlug}/bookings`)}
            aria-label="Back to appointments"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-hairline bg-surface text-ink transition hover:border-brand hover:text-brand"
          >
            <ArrowLeft size={16} />
          </button>
          <h1 className="truncate text-base font-extrabold tracking-tight text-ink sm:text-xl">
            #{booking.appointmentNumber}
          </h1>
          <button
            type="button"
            onClick={handleCopyCode}
            title="Copy booking number"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-surface hover:text-ink"
          >
            <Copy size={12} />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className="rounded-full border border-hairline bg-surface px-2 py-0.5 text-[10.5px] font-bold text-ink-secondary">
            {sourceLabel}
          </span>
          <StatusBadge status={booking.status} className="shrink-0" />
        </div>
      </div>

      {/* Unified Compact Hero Card: Client + Price + Slot + Inline Timer + Multi-Color Progress */}
      <Card className="min-w-0 overflow-hidden border-hairline bg-surface p-3.5 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-base font-extrabold text-ink sm:text-xl">
              {booking.customer?.name || 'Customer'}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-ink-secondary sm:text-sm">
              <span className="inline-flex items-center gap-1 font-bold text-brand-text">
                <Calendar size={12} />
                {dateDisplay}
              </span>
              <span className="tabular-nums">
                {formatTime12h(booking.startAt)}
                {booking.endAt ? ` – ${formatTime12h(booking.endAt)}` : ''}
              </span>
              <span className="tabular-nums text-ink-muted">
                • {booking.totalDurationMinutes}m
              </span>
            </div>
          </div>

          <div className="shrink-0 text-right">
            <div className="text-lg font-extrabold tabular-nums text-brand-text sm:text-2xl">
              ₹{Number(booking.totalPrice || 0).toLocaleString('en-IN')}
            </div>
            <div className="text-[10.5px] font-semibold text-ink-muted">
              {booking.services.length} service{booking.services.length === 1 ? '' : 's'}
            </div>
          </div>
        </div>

        {/* Full-Width Compact Live Next-Action Countdown Strip */}
        {clock ? (
          <NextActionBanner
            clock={clock}
            customerPhone={booking.customer?.phone}
            cutoffBypass={cutoffBypass}
            busy={busy}
            onSkipCutoff={(spec) =>
              void handleAdvanceStatus(spec.nextStatus, spec.reason)
            }
            className="mt-3"
          />
        ) : null}

        <div className="mt-3 pt-1">
          <BookingProgressBar status={booking.status} size="md" />
        </div>
      </Card>

      {/* Mobile-First Priority Actions (compact 2-row controls above Services) */}
      <div className="lg:hidden">
        <BookingDetailActionsCard
          status={booking.status}
          actions={actions}
          cutoffBypass={cutoffBypass}
          canProposeReschedule={reschedSpec.canProposeWhatsApp}
          canReassignStylist={allowStylistChange}
          busy={busy}
          onAdvanceStatus={handleAdvanceStatus}
          onAcceptQuick={async () => {
            await mutations.acceptQuickMutation.mutateAsync(booking.id);
            await detailQuery.refetch();
          }}
          onDeclineQuick={async () => {
            await mutations.declineQuickMutation.mutateAsync({ id: booking.id });
            await detailQuery.refetch();
          }}
          onOpenReschedule={() => setRescheduleOpen(true)}
          onOpenChangeStylist={() => setStylistModalOpen(true)}
          onOpenCancel={() => setCancelOpen(true)}
        />
      </div>

      {/* Main Responsive Split */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12 lg:items-start lg:gap-4">
        <div className="min-w-0 space-y-3.5 lg:col-span-7 lg:space-y-4">
          {/* Services & Billing Receipt */}
          <Card className="min-w-0 overflow-hidden p-0">
            <div className="flex items-center justify-between gap-2 border-b border-hairline px-3.5 py-3 sm:px-5 sm:py-3.5">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-tint text-brand-text">
                  <Scissors size={14} />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-extrabold text-ink">
                    Services &amp; Billing
                  </h2>
                  <p className="text-[11px] text-ink-muted">
                    {booking.services.length} item
                    {booking.services.length === 1 ? '' : 's'} •{' '}
                    {booking.totalDurationMinutes}m
                  </p>
                </div>
              </div>

              {canAddMoreServices ? (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setAddonOpen(true)}
                  className="shrink-0 whitespace-nowrap border-mintborder bg-tint text-brand-text hover:bg-brand hover:text-white"
                >
                  <PlusCircle size={14} />
                  <span className="sm:hidden">Add Service</span>
                  <span className="hidden sm:inline">Add More Service</span>
                </Button>
              ) : null}
            </div>

            <div className="divide-y divide-hairline">
              {booking.services.map((svc, idx) => (
                <div
                  key={svc.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs sm:px-5 sm:py-3 sm:text-sm"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-canvas text-[11px] font-extrabold text-ink-muted">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate font-bold text-ink">{svc.name}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                        <span>{svc.durationMinutes} mins</span>
                        {svc.category ? (
                          <span className="rounded bg-canvas px-1.5 py-0.2 text-[10px] font-semibold">
                            {svc.category}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 font-extrabold tabular-nums text-ink">
                    ₹{Number(svc.price || 0).toLocaleString('en-IN')}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between border-t border-hairline bg-canvas/70 px-3.5 py-3 sm:px-5 sm:py-3.5">
              <span className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                Payable at Salon
              </span>
              <span className="text-base font-extrabold tabular-nums text-brand-text sm:text-lg">
                ₹{Number(booking.totalPrice || 0).toLocaleString('en-IN')}
              </span>
            </div>
          </Card>

          {/* Reception & Client Notes */}
          <Card className="min-w-0 p-3.5 sm:p-5">
            <div className="mb-2 flex items-center gap-2">
              <FileText size={15} className="text-amber-500" />
              <h2 className="text-sm font-extrabold text-ink">Notes &amp; Preferences</h2>
            </div>
            <p className="rounded-xl border border-hairline bg-canvas px-3 py-2.5 text-xs leading-relaxed text-ink-secondary">
              {booking.notes || 'No booking notes recorded for this visit.'}
            </p>
            {booking.customerNotes ? (
              <p className="mt-2 rounded-xl border border-sky-500/25 bg-sky-500/8 px-3 py-2 text-xs text-sky-800 dark:text-sky-300">
                <strong>Client Note:</strong> {booking.customerNotes}
              </p>
            ) : null}
          </Card>

          <BookingAuditTimeline booking={booking} />
        </div>

        {/* Right Column */}
        <div className="min-w-0 space-y-3.5 lg:col-span-5 lg:space-y-4">
          <div className="hidden lg:block">
            <BookingDetailActionsCard
              status={booking.status}
              actions={actions}
              cutoffBypass={cutoffBypass}
              canProposeReschedule={reschedSpec.canProposeWhatsApp}
              canReassignStylist={allowStylistChange}
              busy={busy}
              onAdvanceStatus={handleAdvanceStatus}
              onAcceptQuick={async () => {
                await mutations.acceptQuickMutation.mutateAsync(booking.id);
                await detailQuery.refetch();
              }}
              onDeclineQuick={async () => {
                await mutations.declineQuickMutation.mutateAsync({ id: booking.id });
                await detailQuery.refetch();
              }}
              onOpenReschedule={() => setRescheduleOpen(true)}
              onOpenChangeStylist={() => setStylistModalOpen(true)}
              onOpenCancel={() => setCancelOpen(true)}
            />
          </div>

          {/* Client Identity & Comms */}
          <Card className="min-w-0 p-3.5 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <User size={15} className="text-brand" />
                <h2 className="text-sm font-extrabold text-ink">Client &amp; Safety</h2>
              </div>

              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${
                  strikeTier === 'BLOCKED'
                    ? 'border-red-500/35 bg-red-500/12 text-red-600 dark:text-red-400'
                    : strikeTier === 'WARNING'
                      ? 'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                      : 'border-mintborder bg-tint text-brand-text'
                }`}
              >
                {strikeTier === 'CLEAN' ? (
                  <ShieldCheck size={11} />
                ) : (
                  <ShieldAlert size={11} />
                )}
                {strikeTier === 'BLOCKED'
                  ? `Blocked (${booking.customerStrikes ?? 3}/3)`
                  : `${booking.customerStrikes ?? 0}/3 Strikes`}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-mintborder bg-tint text-xs font-extrabold text-brand-text sm:h-11 sm:w-11 sm:text-sm">
                {(booking.customer?.name || 'C').slice(0, 2).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-extrabold text-ink">
                  {booking.customer?.name || 'Customer'}
                </div>
                <div className="truncate font-mono text-xs text-ink-muted">
                  {booking.customer?.phone || 'No phone'}
                </div>
                {booking.customer?.email ? (
                  <div className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-ink-muted">
                    <Mail size={10} /> {booking.customer.email}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              {booking.customer?.phone ? (
                <a
                  href={`tel:${booking.customer.phone}`}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-mintborder bg-tint px-3 text-xs font-bold text-brand-text transition hover:bg-brand hover:text-white"
                >
                  <Phone size={13} /> Call
                </a>
              ) : null}

              {booking.customer?.phone ? (
                <a
                  href={formatWhatsAppLink(booking.customer.phone)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 text-xs font-bold text-emerald-700 transition hover:bg-emerald-600 hover:text-white dark:text-emerald-300"
                >
                  <MessageCircle size={13} /> WhatsApp
                </a>
              ) : null}
            </div>

            {booking.customer?.id ? (
              <Button
                size="sm"
                variant="secondary"
                className="mt-2 w-full"
                onClick={() => setHistoryCustomerId(booking.customer.id)}
              >
                Client History &amp; Strikes
              </Button>
            ) : null}
          </Card>

          {/* Assigned Stylist */}
          <Card className="min-w-0 p-3.5 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserCheck size={15} className="text-sky-600 dark:text-sky-400" />
                <h2 className="text-sm font-extrabold text-ink">Assigned Stylist</h2>
              </div>

              {allowStylistChange ? (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setStylistModalOpen(true)}
                  className="whitespace-nowrap"
                >
                  Change Stylist
                </Button>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-hairline bg-canvas p-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-sky-500/30 bg-sky-500/12 text-xs font-extrabold text-sky-700 dark:text-sky-300">
                  {(booking.stylist?.name || 'ST').slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-ink">
                    {booking.stylist?.name || 'Any Available Stylist'}
                  </div>
                  <div className="truncate text-[11px] text-ink-muted">
                    {booking.stylistSpecialization || 'Salon Specialist'}
                  </div>
                </div>
              </div>

              {booking.stylistPhone ? (
                <a
                  href={`tel:${booking.stylistPhone}`}
                  aria-label="Call stylist"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-hairline bg-surface text-ink-secondary hover:border-brand hover:text-brand"
                >
                  <Phone size={13} />
                </a>
              ) : null}
            </div>
          </Card>
        </div>
      </div>

      {/* Modals */}
      <RescheduleModal
        booking={rescheduleOpen ? booking : null}
        salonSlug={salonSlug}
        staff={staff}
        submitting={
          mutations.instantRescheduleMutation.isPending ||
          mutations.proposeRescheduleMutation.isPending
        }
        onClose={() => setRescheduleOpen(false)}
        onInstantReschedule={async (payload) => {
          await mutations.instantRescheduleMutation.mutateAsync(payload);
          await detailQuery.refetch();
        }}
        onProposeWhatsApp={async (payload) => {
          await mutations.proposeRescheduleMutation.mutateAsync(payload);
          await detailQuery.refetch();
        }}
      />

      <AddonServicesModal
        appointment={addonOpen ? booking : null}
        onClose={() => setAddonOpen(false)}
        adding={mutations.addAddonMutation.isPending}
        onAddService={async (apptId, serviceId) => {
          await mutations.addAddonMutation.mutateAsync({
            appointmentId: apptId,
            serviceId,
          });
          await detailQuery.refetch();
        }}
      />

      <CancelBookingModal
        appointment={cancelOpen ? booking : null}
        onClose={() => setCancelOpen(false)}
        submitting={mutations.cancelMutation.isPending}
        onConfirmCancel={async (payload) => {
          await mutations.cancelMutation.mutateAsync(payload);
          await detailQuery.refetch();
        }}
      />

      <CustomerProfileModal
        customerId={historyCustomerId}
        onClose={() => setHistoryCustomerId(null)}
      />

      <ChangeStylistModal
        booking={stylistModalOpen ? booking : null}
        staff={staff}
        submitting={mutations.reassignStylistMutation.isPending}
        onClose={() => setStylistModalOpen(false)}
        onConfirm={async (payload) => {
          await mutations.reassignStylistMutation.mutateAsync(payload);
          await detailQuery.refetch();
        }}
      />
    </div>
  );
}
