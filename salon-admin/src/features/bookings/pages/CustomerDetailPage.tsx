import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  FileText,
  IndianRupee,
  Loader2,
  MessageCircle,
  Phone,
  Repeat,
  Save,
  Scissors,
  ShieldAlert,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { useAuth } from '@/features/auth/hooks';
import type { CustomerRecord } from '@/features/bookings/types';
import {
  useCustomerDetail,
  useCustomerMutations,
} from '@/features/bookings/hooks/useCustomersData';
import { prepareSalonCustomerDetail } from '@/features/bookings/data/client-crm-showcase';
import {
  computeRetentionHealth,
  computeTopServiceBreakdown,
  formatRelativeDaysAgo,
  formatVisitCadence,
  getLoyaltyTierMeta,
  getNextLoyaltyMilestone,
} from '@/features/bookings/utils/client-loyalty';
import { classifyCustomerStrike } from '@/features/bookings/utils/strike-helpers';
import {
  formatBookingSourceLabel,
  formatCancellationReason,
} from '@/config/booking-enums';
import { formatTime12h } from '@/lib/utils/date-time';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LoyaltyTierBadge } from '@/features/bookings/components/LoyaltyTierBadge';
import { FeedbackBadge } from '@/features/reviews/components/FeedbackBadge';

type VisitFilterTab = 'ALL' | 'COMPLETED' | 'CANCELLED';

function formatWhatsAppChatUrl(phone: string, clientName: string, salonName: string): string {
  const digits = phone.replace(/\D/g, '');
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  const text = encodeURIComponent(
    `Hi ${clientName || 'there'}, greetings from ${salonName}! Checking in to help book your next salon slot.`,
  );
  return `https://wa.me/${normalized}?text=${text}`;
}

export function CustomerDetailPage() {
  const { customerId } = useParams<{ customerId: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const detailQuery = useCustomerDetail(customerId ?? null);
  const mutations = useCustomerMutations();

  const [visitTab, setVisitTab] = useState<VisitFilterTab>('ALL');
  const [strikes, setStrikes] = useState(0);
  const [blocked, setBlocked] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [savedNoteBaseline, setSavedNoteBaseline] = useState('');

  const passedPreview = (location.state as { customer?: CustomerRecord } | null)
    ?.customer;

  const customer = useMemo(() => {
    if (detailQuery.data) {
      return prepareSalonCustomerDetail(detailQuery.data);
    }
    if (passedPreview) {
      return prepareSalonCustomerDetail({
        ...passedPreview,
        appointments: [],
      });
    }
    return null;
  }, [detailQuery.data, passedPreview]);

  useEffect(() => {
    if (!customer) return;
    setStrikes(Number(customer.yearlyNoShowCount || 0));
    setBlocked(Boolean(customer.isBookingBlocked));
    const initialNote = customer.notes || '';
    setNoteDraft(initialNote);
    setSavedNoteBaseline(initialNote);
  }, [customer]);

  if (!user?.salon) return null;
  const salonSlug = user.salon.slug;
  const salonName = user.salon.name;

  if (detailQuery.isLoading && !customer) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-hairline bg-surface py-16 text-xs font-semibold text-ink-muted">
        <Loader2 size={18} className="animate-spin text-brand" />
        Loading salon client profile...
      </div>
    );
  }

  if (detailQuery.isError && !customer) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="Client record not found"
        description={
          detailQuery.error instanceof Error
            ? detailQuery.error.message
            : 'Unable to load this salon client profile.'
        }
        action={
          <Button
            size="sm"
            variant="secondary"
            onClick={() => navigate(`/admin/${salonSlug}/clients`)}
          >
            <ArrowLeft size={14} /> Back to Clients
          </Button>
        }
      />
    );
  }

  if (!customer) return null;

  const stats = customer.stats!;
  const strikeTier = classifyCustomerStrike(strikes, blocked);
  const milestone = getNextLoyaltyMilestone(stats.completedVisits);
  const loyaltyMeta = getLoyaltyTierMeta(milestone.currentTier);
  const retention = computeRetentionHealth(stats, strikeTier === 'BLOCKED');
  const topServices =
    customer.topServices && customer.topServices.length > 0
      ? customer.topServices
      : computeTopServiceBreakdown(customer.appointments);
  const maxServiceCount = Math.max(1, topServices[0]?.count ?? 1);

  const visibleAppointments = customer.appointments.filter((appt) => {
    const s = String(appt.status).toUpperCase();
    if (visitTab === 'COMPLETED') return s === 'COMPLETED';
    if (visitTab === 'CANCELLED') return s === 'CANCELLED' || s === 'REJECTED';
    return true;
  });

  const strikesDirty =
    strikes !== Number(customer.yearlyNoShowCount || 0) ||
    blocked !== Boolean(customer.isBookingBlocked);
  const noteDirty = noteDraft.trim() !== savedNoteBaseline.trim();

  const handleSaveStrikes = async () => {
    await mutations.strikesMutation.mutateAsync({
      id: customer.id,
      yearlyNoShowCount: strikes,
      isBookingBlocked: blocked,
    });
  };

  const handleUnblock = async () => {
    await mutations.unblockMutation.mutateAsync(customer.id);
    setStrikes(0);
    setBlocked(false);
  };

  const handleSaveNote = async () => {
    const clean = noteDraft.trim();
    await mutations.notesMutation.mutateAsync({
      id: customer.id,
      notes: clean,
    });
    setNoteDraft(clean);
    setSavedNoteBaseline(clean);
  };

  return (
    <div className="min-w-0 space-y-4">
      {/* Top Bar + Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate(`/admin/${salonSlug}/clients`)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-hairline bg-surface text-ink shadow-sm transition hover:border-mintborder hover:bg-tint"
            aria-label="Back to clients"
          >
            <ArrowLeft size={16} />
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-lg font-extrabold tracking-tight text-ink sm:text-2xl">
                {customer.name}
              </h1>
              <LoyaltyTierBadge tier={milestone.currentTier} verbose />
            </div>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-muted">
              <span className="font-mono">{customer.phone || 'No phone'}</span>
              {customer.createdAt ? (
                <span>
                  • Client at {salonName} since{' '}
                  {new Date(customer.createdAt).toLocaleDateString('en-IN', {
                    month: 'short',
                    year: 'numeric',
                  })}
                </span>
              ) : null}
            </p>
          </div>
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto">
          {customer.phone ? (
            <>
              <a
                href={`tel:${customer.phone}`}
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-hairline bg-surface px-3 text-xs font-bold text-ink shadow-sm transition hover:border-mintborder hover:bg-tint sm:flex-none"
              >
                <Phone size={13} className="text-brand" />
                Call Client
              </a>
              <a
                href={formatWhatsAppChatUrl(customer.phone, customer.name, salonName)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand px-3.5 text-xs font-bold text-white shadow-sm transition hover:bg-brand-hover sm:flex-none"
              >
                <MessageCircle size={13} />
                WhatsApp
              </a>
            </>
          ) : null}
        </div>
      </div>

      {/* 4-Card Salon-Scoped Client Intelligence Strip */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
        <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/12 via-surface to-surface p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
            <span>Salon Spend</span>
            <IndianRupee size={13} className="text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-1.5 text-xl font-extrabold tabular-nums text-ink sm:text-2xl">
            ₹{stats.totalSpend.toLocaleString('en-IN')}
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-ink-secondary">
            Avg bill: ₹{stats.avgTicket.toLocaleString('en-IN')}
          </div>
        </div>

        <div className="rounded-2xl border border-sky-500/30 bg-gradient-to-br from-sky-500/10 via-surface to-surface p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
            <span>Visit Frequency</span>
            <Repeat size={13} className="text-sky-600 dark:text-sky-400" />
          </div>
          <div className="mt-1.5 text-xl font-extrabold tabular-nums text-ink sm:text-2xl">
            {formatVisitCadence(stats)}
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-ink-secondary">
            {stats.completedVisits} completed
            {stats.upcomingVisits > 0 ? ` • ${stats.upcomingVisits} active` : ''} •{' '}
            {stats.cancelledCount} cancelled
          </div>
        </div>

        <div className="rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-surface to-surface p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
            <span>Last Visited</span>
            <CalendarClock size={13} className="text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-1.5 text-xl font-extrabold tabular-nums text-ink sm:text-2xl">
            {formatRelativeDaysAgo(stats.lastVisitAt)}
          </div>
          <div className={`mt-0.5 flex items-center gap-1 text-[11px] font-bold ${retention.textClass}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${retention.dotClass}`} />
            {retention.label}
          </div>
        </div>

        <div className="rounded-2xl border border-hairline bg-surface p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
            <span>Salon Favorite</span>
            <Scissors size={13} className="text-brand" />
          </div>
          <div className="mt-1.5 truncate text-base font-extrabold text-ink sm:text-lg">
            {stats.topService || 'No visits yet'}
          </div>
          <div className="mt-0.5 truncate text-[11px] font-medium text-ink-secondary">
            Stylist: {stats.topStylist || 'Any Stylist'}
          </div>
        </div>
      </div>

      {/* Main Responsive Split: Loyalty & History (Left) + Notes & Strikes (Right) */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="min-w-0 space-y-4 lg:col-span-8">
          {/* Loyalty Progress & Preferred Services */}
          <Card className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-ink sm:text-base">
                  Salon Loyalty &amp; Service Preferences
                </h2>
                <p className="text-xs text-ink-muted">
                  Tracked exclusively across visits at {salonName}
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${loyaltyMeta.badgeClass}`}
              >
                <Sparkles size={11} />
                {milestone.nextTierLabel
                  ? `${milestone.remainingVisits} more visit${milestone.remainingVisits === 1 ? '' : 's'} to ${milestone.nextTierLabel}`
                  : 'Top VIP Tier Unlocked'}
              </span>
            </div>

            {/* 4-Stage Loyalty Progress Bar */}
            <div className="mt-3.5 rounded-xl border border-hairline bg-canvas p-3">
              <div className="flex items-center justify-between text-[10.5px] font-bold text-ink-muted">
                <span>First-Time (1)</span>
                <span>Returning (2–3)</span>
                <span>Gold (4–6)</span>
                <span className="text-brand-text">VIP (7+)</span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-surface">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-500 via-amber-500 to-emerald-500 transition-all"
                  style={{ width: `${Math.max(8, milestone.progressPct)}%` }}
                />
              </div>
            </div>

            {topServices.length > 0 ? (
              <div className="mt-4 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  Most Booked Services Here
                </div>
                {topServices.map((svc) => (
                  <div key={svc.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-ink">{svc.name}</span>
                      <span className="font-semibold tabular-nums text-ink-secondary">
                        {svc.count}× • ₹{svc.spend.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-canvas">
                      <div
                        className="h-full rounded-full bg-brand/80"
                        style={{
                          width: `${Math.max(12, Math.round((svc.count / maxServiceCount) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </Card>

          {/* Past Bookings Timeline */}
          <Card className="p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-ink sm:text-base">
                Booking History ({customer.appointmentsMeta?.total ?? customer.appointments.length})
              </h2>

              <div className="flex gap-1.5">
                {(['ALL', 'COMPLETED', 'CANCELLED'] as const).map((tab) => {
                  const active = visitTab === tab;
                  const label =
                    tab === 'ALL'
                      ? 'All'
                      : tab === 'COMPLETED'
                        ? 'Completed'
                        : 'Cancelled';
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setVisitTab(tab)}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
                        active
                          ? 'border-mintborder bg-tint text-brand-text'
                          : 'border-hairline bg-canvas text-ink-muted hover:text-ink'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {visibleAppointments.length === 0 ? (
              <p className="rounded-xl border border-dashed border-hairline bg-canvas py-8 text-center text-xs text-ink-muted">
                No appointments match this filter yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {visibleAppointments.map((appt) => {
                  const isRealBooking = !appt.isShowcaseSample;
                  return (
                    <div
                      key={appt.id}
                      className="rounded-xl border border-hairline bg-canvas/70 p-3 transition hover:border-mintborder"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-extrabold text-ink sm:text-sm">
                              {Array.isArray(appt.services) && appt.services.length > 0
                                ? appt.services
                                    .map((s) => s.serviceNameSnapshot || s.service?.name)
                                    .filter(Boolean)
                                    .join(', ')
                                : appt.serviceNameSnapshot ||
                                  appt.service?.name ||
                                  'Salon Service'}
                            </span>
                            {appt.isShowcaseSample ? (
                              <span className="rounded bg-surface px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-ink-muted">
                                Demo History
                              </span>
                            ) : null}
                          </div>

                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-muted">
                            <span>
                              {new Date(appt.startAt).toLocaleDateString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}{' '}
                              • {formatTime12h(appt.startAt)}
                            </span>
                            {appt.stylist?.name ? (
                              <span>• Stylist: {appt.stylist.name}</span>
                            ) : null}
                            {appt.source ? (
                              <span>• {formatBookingSourceLabel(appt.source)}</span>
                            ) : null}
                          </div>

                          {formatCancellationReason(appt.cancellationReason) ? (
                            <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                              {formatCancellationReason(appt.cancellationReason)}
                            </p>
                          ) : null}
                          <FeedbackBadge feedback={appt.feedback} compact />
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <span className="text-xs font-extrabold tabular-nums text-ink sm:text-sm">
                            ₹{Number(appt.price || 0).toLocaleString('en-IN')}
                          </span>
                          <StatusBadge status={appt.status} />
                          {isRealBooking ? (
                            <Link
                              to={`/admin/${salonSlug}/bookings/${appt.id}`}
                              className="inline-flex h-7 items-center gap-0.5 rounded-lg border border-hairline bg-surface px-2 text-[11px] font-bold text-brand-text hover:bg-tint"
                            >
                              Open <ArrowUpRight size={11} />
                            </Link>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Right Column: Salon Reception Notes & Strike Safety */}
        <div className="min-w-0 space-y-4 lg:col-span-4">
          <Card className="p-4 sm:p-5">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-extrabold text-ink">
                <FileText size={14} className="text-brand" />
                Salon Reception Notes
              </h2>
              <span className="rounded bg-canvas px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted">
                This salon only
              </span>
            </div>

            <textarea
              rows={4}
              maxLength={500}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Add color formulas, stylist preferences, or confirmation notes for your reception desk..."
              className="w-full rounded-xl border border-hairline bg-canvas p-2.5 text-xs text-ink outline-none focus:border-brand"
            />

            <div className="mt-2.5 flex items-center justify-between gap-2">
              <span className="text-[10.5px] text-ink-muted">
                Synced to salon profile · {noteDraft.length}/500
              </span>
              <Button
                size="sm"
                loading={mutations.notesMutation.isPending}
                disabled={!noteDirty}
                onClick={handleSaveNote}
              >
                <Save size={12} /> Save Note
              </Button>
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-brand-text">
                <ShieldAlert size={14} /> No-Show Strike Safety
              </span>
              <span className="text-xs font-extrabold tabular-nums text-ink">
                {strikes} / 3 Strikes
              </span>
            </div>
            <p className="mt-1 text-[11px] text-ink-muted">
              Applies only to booking eligibility at {salonName}.
            </p>

            <div className="mt-3 grid grid-cols-4 gap-1.5">
              {[0, 1, 2, 3].map((val) => {
                const active = strikes === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      setStrikes(val);
                      setBlocked(val >= 3);
                    }}
                    className={`rounded-xl border py-2 text-[11px] font-bold transition ${
                      active
                        ? val >= 3
                          ? 'border-red-500 bg-red-600 text-white'
                          : val > 0
                            ? 'border-amber-500 bg-amber-600 text-white'
                            : 'border-brand bg-brand text-white'
                        : 'border-hairline bg-canvas text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {val === 3 ? '3 (Block)' : `${val} Strike${val === 1 ? '' : 's'}`}
                  </button>
                );
              })}
            </div>

            <label className="mt-3 flex cursor-pointer items-center justify-between rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs">
              <span className="font-semibold text-ink">
                Block WhatsApp Self-Booking
              </span>
              <input
                type="checkbox"
                checked={blocked}
                onChange={(e) => setBlocked(e.target.checked)}
                className="h-4 w-4 accent-red-600"
              />
            </label>

            <div className="mt-3 flex flex-col gap-2">
              <Button
                size="sm"
                loading={mutations.strikesMutation.isPending}
                disabled={!strikesDirty}
                onClick={handleSaveStrikes}
                className="w-full"
              >
                <CheckCircle2 size={13} /> Save Strike Policy
              </Button>

              {customer.isBookingBlocked || blocked ? (
                <Button
                  size="sm"
                  variant="secondary"
                  loading={mutations.unblockMutation.isPending}
                  onClick={handleUnblock}
                  className="w-full border-emerald-500/35 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                >
                  <Unlock size={13} /> Unblock &amp; Notify Client
                </Button>
              ) : null}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
