import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Calendar,
  Clock,
  Copy,
  FileText,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  Scissors,
  ShieldAlert,
  ShieldCheck,
  Star,
  Store,
} from 'lucide-react';
import { FeedbackBadge } from '@/features/reviews/components/FeedbackBadge';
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
  formatClientEtaLabel,
  getStatusMeta,
  hasBookingAction,
  normalizeAppointmentStatus,
} from '@/config/booking-enums';
import {
  canChangeStylist,
  canRescheduleBooking,
  resolveNextActionClock,
} from '@/features/bookings/utils/booking-filters';
import { classifyCustomerStrike } from '@/features/bookings/utils/strike-helpers';
import { formatTime12h, getLocalIsoDate } from '@/lib/utils/date-time';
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
  const statusMeta = getStatusMeta(normalizedStatus);
  const actions = getQueueActionsForStatus(normalizedStatus);
  const cutoffBypass = getCutoffBypassAction(normalizedStatus, clock?.actionType);
  const reschedSpec = canRescheduleBooking(normalizedStatus);
  const allowStylistChange = canChangeStylist(normalizedStatus);
  const canAddMoreServices = hasBookingAction(normalizedStatus, BookingAction.ADD_SERVICE);
  const etaLabel = formatClientEtaLabel(booking.clientEtaStatus);
  const sourceLabel = formatBookingSourceLabel(booking.source);

  const strikeTier = classifyCustomerStrike(
    booking.customerStrikes ?? 0,
    Boolean(booking.customerBlocked),
  );

  const startDt = new Date(booking.startAt);
  const bookingDateIso = !Number.isNaN(startDt.getTime())
    ? getLocalIsoDate(startDt)
    : '';
  const todayIso = getLocalIsoDate();
  const isTodayBooking = Boolean(bookingDateIso && bookingDateIso === todayIso);
  const isUpcomingBooking = Boolean(bookingDateIso && bookingDateIso > todayIso);

  const dateDisplay = startDt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(`#${booking.appointmentNumber}`);
      showToast(`Copied #${booking.appointmentNumber}`, 'success');
    } catch {
      showToast(`#${booking.appointmentNumber}`, 'info');
    }
  };

  const scheduleCardToneClass = isTodayBooking
    ? 'border-emerald-500/45 bg-gradient-to-br from-emerald-500/[0.06] via-surface to-surface ring-1 ring-emerald-500/15 shadow-[0_3px_14px_-4px_rgba(16,150,72,0.2)]'
    : isUpcomingBooking
      ? 'border-amber-400/55 bg-gradient-to-br from-amber-500/[0.07] via-surface to-surface ring-1 ring-amber-400/20 shadow-[0_3px_14px_-4px_rgba(245,158,11,0.22)]'
      : 'border-hairline bg-surface';

  const datePillClass = isTodayBooking
    ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
    : isUpcomingBooking
      ? 'border-amber-500/45 bg-amber-500/14 text-amber-800 dark:text-amber-200'
      : 'border-hairline bg-canvas text-ink-muted';

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      {/* Desktop Back Link */}
      <button
        type="button"
        onClick={() => navigate(`/admin/${salonSlug}/bookings`)}
        className="hidden items-center gap-1.5 text-xs font-bold text-ink-secondary transition hover:text-brand sm:inline-flex"
      >
        <ArrowLeft size={14} /> Back to Appointments
      </button>

      {/* Unified Top Header Card (Clean Mobile & Desktop) */}
      <Card className="p-3.5 sm:px-5 sm:py-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(`/admin/${salonSlug}/bookings`)}
              aria-label="Back to appointments"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-hairline bg-canvas text-ink transition hover:border-brand hover:text-brand sm:hidden"
            >
              <ArrowLeft size={15} />
            </button>
            <h1 className="truncate text-base font-extrabold tracking-tight text-ink sm:text-xl">
              Booking Details
            </h1>
            <StatusBadge status={booking.status} className="hidden shrink-0 sm:inline-flex" />
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <StatusBadge status={booking.status} className="sm:hidden" />
            {user?.salon?.name ? (
              <span className="hidden items-center gap-1.5 text-xs font-medium text-ink-muted sm:inline-flex">
                <Store size={13} />
                {user.salon.name} · Reception Desk
              </span>
            ) : null}
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-hairline/70 pt-2.5 sm:mt-2 sm:border-t-0 sm:pt-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyCode}
              title="Copy booking reference"
              className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-canvas px-2.5 py-1 font-mono text-[11px] font-bold text-ink-secondary transition hover:border-mintborder hover:text-ink"
            >
              <span>#{booking.appointmentNumber}</span>
              <Copy size={11} />
            </button>
            <span className="inline-flex items-center gap-1 rounded-lg border border-mintborder bg-tint px-2.5 py-1 text-[11px] font-bold text-brand-text">
              <MessageCircle size={11} />
              {sourceLabel}
            </span>
          </div>
        </div>
      </Card>

      {/* Main Responsive Split:
          - Desktop: Left (7 cols) = Schedule + Services + History | Right sticky (5 cols) = Actions + Client + Stylist
          - Mobile: 1-col order = Schedule -> Client -> Stylist -> Services -> History -> 2x2 Action Dock */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-start lg:gap-4">
        {/* LEFT COLUMN ON WEB */}
        <div className="contents lg:col-span-7 lg:block lg:space-y-4">
          {/* 1. Schedule, Theme Progress Bar & Countdown */}
          <Card className={`order-1 min-w-0 space-y-3.5 p-3.5 sm:p-5 ${scheduleCardToneClass}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 text-[11px] font-extrabold ${datePillClass}`}
                >
                  <Calendar size={11} />
                  {isTodayBooking ? `Today, ${dateDisplay}` : dateDisplay}
                </span>
                <span className="text-base font-extrabold tabular-nums text-ink sm:text-lg">
                  {formatTime12h(booking.startAt)}
                  {booking.endAt ? ` – ${formatTime12h(booking.endAt)}` : ''}
                </span>
              </div>

              <span className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-surface/90 px-2.5 py-1 text-[11px] font-bold tabular-nums text-ink-secondary">
                <Clock size={11} className="text-ink-muted" />
                {booking.totalDurationMinutes} mins
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-ink-secondary">Visit Progress</span>
                <span className="font-semibold text-ink-muted">
                  {statusMeta.happyStepIndex >= 0
                    ? `Stage ${statusMeta.happyStepIndex + 1} of 6`
                    : statusMeta.label}
                </span>
              </div>
              <BookingProgressBar status={booking.status} size="compact" />
            </div>

            {clock || etaLabel ? (
              <div className="space-y-1.5">
                {clock ? <NextActionBanner clock={clock} compact /> : null}
                {etaLabel ? (
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                    <Clock size={11} />
                    Client ETA: {etaLabel}
                  </div>
                ) : null}
              </div>
            ) : null}
          </Card>

          {/* 4. Services, Notes & Billing */}
          <Card className="order-4 min-w-0 overflow-hidden p-0">
            <div className="flex items-center justify-between gap-2 border-b border-hairline px-3.5 py-3 sm:px-5 sm:py-3.5">
              <div className="flex min-w-0 items-center gap-2">
                <Scissors size={14} className="shrink-0 text-brand" />
                <h2 className="truncate text-sm font-extrabold text-ink">
                  Services ({booking.services.length})
                </h2>
              </div>

              {canAddMoreServices ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setAddonOpen(true)}
                  className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-mintborder bg-tint px-2.5 text-xs font-bold text-brand-text transition hover:bg-brand hover:text-white disabled:opacity-55"
                >
                  <Plus size={13} />
                  <span>Add Service</span>
                </button>
              ) : null}
            </div>

            <div className="divide-y divide-hairline">
              {booking.services.map((svc, idx) => (
                <div
                  key={svc.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs sm:px-5 sm:py-3"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-canvas text-[11px] font-extrabold text-ink-muted">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate font-bold text-ink">{svc.name}</div>
                      <div className="text-[11px] text-ink-muted">
                        {svc.category ? `${svc.category} · ` : ''}
                        {svc.durationMinutes} mins
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-sm font-extrabold tabular-nums text-ink">
                    ₹{Number(svc.price || 0).toLocaleString('en-IN')}
                  </div>
                </div>
              ))}
            </div>

            {booking.notes || booking.customerNotes ? (
              <div className="border-t border-hairline px-3.5 py-3 sm:px-5">
                <div className="rounded-xl border border-hairline bg-canvas px-3 py-2.5 text-xs text-ink-secondary">
                  <div className="mb-1 flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-ink-muted">
                    <FileText size={11} className="text-amber-500" />
                    Booking Notes
                  </div>
                  {booking.notes ? <p className="leading-relaxed">{booking.notes}</p> : null}
                  {booking.customerNotes ? (
                    <p className="mt-1 text-sky-800 dark:text-sky-300">
                      <strong>Client Note:</strong> {booking.customerNotes}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}

            <div className="flex items-center justify-between border-t border-hairline bg-canvas/60 px-3.5 py-3 sm:px-5">
              <div>
                <div className="text-xs font-extrabold text-ink">
                  Total Payable at Salon
                </div>
                <div className="text-[10.5px] text-ink-muted">
                  Includes {booking.services.length} service{booking.services.length === 1 ? '' : 's'}
                </div>
              </div>
              <span className="text-lg font-extrabold tabular-nums text-brand-text sm:text-xl">
                ₹{Number(booking.totalPrice || 0).toLocaleString('en-IN')}
              </span>
            </div>
          </Card>

          {/* 5. Client Visit Feedback */}
          {booking.feedback ? (
            <Card className="order-4 min-w-0 space-y-2 p-3.5 sm:p-5">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                <Star size={14} className="text-amber-500" />
                <span>Client Visit Feedback</span>
              </div>
              <FeedbackBadge feedback={booking.feedback} />
            </Card>
          ) : null}

          {/* 5. Activity & WhatsApp History */}
          <div className="order-5">
            <BookingAuditTimeline booking={booking} />
          </div>
        </div>

        {/* RIGHT STICKY SIDEBAR ON WEB */}
        <div className="contents lg:sticky lg:top-6 lg:col-span-5 lg:block lg:space-y-4">
          {/* Desktop Actions Dock */}
          <div className="hidden lg:block">
            <BookingDetailActionsCard
              status={booking.status}
              actionType={clock?.actionType}
              actions={actions}
              cutoffBypass={cutoffBypass}
              canProposeReschedule={reschedSpec.canProposeWhatsApp}
              busy={busy}
              variant="sidebar"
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
              onOpenCancel={() => setCancelOpen(true)}
            />
          </div>

          {/* 2. Client Info & Quick Contact */}
          <Card className="order-2 min-w-0 space-y-3 p-3.5 sm:p-4">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-mintborder bg-tint text-xs font-extrabold text-brand-text">
                  {(booking.customer?.name || 'C').slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-extrabold text-ink sm:text-base">
                    {booking.customer?.name || 'Customer'}
                  </h2>
                  <div className="flex items-center gap-1 font-mono text-[11px] font-medium text-ink-muted">
                    <Phone size={10} className="shrink-0" />
                    <span className="truncate">{booking.customer?.phone || 'No phone'}</span>
                  </div>
                  {booking.customer?.email ? (
                    <div className="flex items-center gap-1 text-[11px] text-ink-muted">
                      <Mail size={10} className="shrink-0" />
                      <span className="truncate">{booking.customer.email}</span>
                    </div>
                  ) : null}
                </div>
              </div>

              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${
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

            {booking.customer?.phone ? (
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={`tel:${booking.customer.phone}`}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-hairline bg-surface px-3 text-xs font-bold text-ink transition hover:border-mintborder hover:bg-tint"
                >
                  <Phone size={12} /> Call
                </a>
                <a
                  href={formatWhatsAppLink(booking.customer.phone)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-mintborder bg-tint px-3 text-xs font-bold text-brand-text transition hover:bg-brand hover:text-white"
                >
                  <MessageCircle size={12} /> WhatsApp
                </a>
              </div>
            ) : null}

            {booking.customer?.id ? (
              <button
                type="button"
                onClick={() => setHistoryCustomerId(booking.customer.id)}
                className="flex w-full items-center justify-center gap-1 border-t border-hairline/70 pt-2.5 text-xs font-bold text-ink-secondary transition hover:text-brand"
              >
                <span>View Client History &amp; Strikes</span>
                <ArrowRight size={12} />
              </button>
            ) : null}
          </Card>

          {/* 3. Assigned Stylist */}
          <Card className="order-3 min-w-0 space-y-2.5 p-3.5 sm:p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Assigned Stylist
            </div>

            <div className="flex items-center justify-between gap-2.5">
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
                  title="Call stylist"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-hairline bg-canvas text-ink-secondary transition hover:border-brand hover:text-brand"
                >
                  <Phone size={12} />
                </a>
              ) : null}
            </div>

            {allowStylistChange ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => setStylistModalOpen(true)}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-hairline bg-surface px-3 text-xs font-bold text-ink transition hover:border-mintborder hover:bg-tint disabled:opacity-55"
              >
                <ArrowLeftRight size={12} />
                Change Stylist
              </button>
            ) : null}
          </Card>
        </div>

        {/* Mobile Bottom Action Dock */}
        <div className="order-6 lg:hidden">
          <BookingDetailActionsCard
            status={booking.status}
            actionType={clock?.actionType}
            actions={actions}
            cutoffBypass={cutoffBypass}
            canProposeReschedule={reschedSpec.canProposeWhatsApp}
            busy={busy}
            variant="mobile"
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
            onOpenCancel={() => setCancelOpen(true)}
          />
        </div>
      </div>

      {/* Modals */}
      <RescheduleModal
        booking={rescheduleOpen ? booking : null}
        salonSlug={salonSlug}
        staff={staff}
        submitting={mutations.proposeRescheduleMutation.isPending}
        onClose={() => setRescheduleOpen(false)}
        onReschedule={async (payload) => {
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
