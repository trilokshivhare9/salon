import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  MessageSquareHeart,
  Plus,
  Star,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '@/features/auth/hooks';
import { useToast } from '@/components/ui/Toast';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { deskApi } from '@/features/desk/api';
import { deskQueryKeys } from '@/features/desk/hooks/useDeskData';
import { reviewsApi } from '@/features/reviews/api';
import { FeedbackBadge } from '@/features/reviews/components/FeedbackBadge';
import type {
  FeedbackSentiment,
  FeedbackStatus,
  SalonReviewItem,
} from '@/features/reviews/types';

type FilterChipKey =
  | 'ALL'
  | 'NEEDS_ATTENTION'
  | 'POSITIVE'
  | 'NEUTRAL'
  | 'NEGATIVE'
  | 'RESOLVED';

export function ReviewsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const salonSlug = user?.salon?.slug || '';
  const salonId = user?.salon?.id || user?.salonId || '';

  const [filter, setFilter] = useState<FilterChipKey>('ALL');
  const [stylistId, setStylistId] = useState<string>('');
  const [page, setPage] = useState(1);

  const [resolvingItem, setResolvingItem] = useState<SalonReviewItem | null>(null);
  const [ownerNote, setOwnerNote] = useState('');

  const sentimentParam: FeedbackSentiment | undefined =
    filter === 'POSITIVE' || filter === 'NEUTRAL' || filter === 'NEGATIVE'
      ? filter
      : undefined;
  const statusParam: FeedbackStatus | undefined =
    filter === 'NEEDS_ATTENTION' || filter === 'RESOLVED' ? filter : undefined;

  const profileQuery = useQuery({
    queryKey: deskQueryKeys.profile(),
    queryFn: () => deskApi.getSalonProfile(),
    enabled: Boolean(salonId),
    staleTime: 60_000,
  });

  const reviewsQuery = useQuery({
    queryKey: ['reviews', { filter, stylistId, page }],
    queryFn: () =>
      reviewsApi.list({
        sentiment: sentimentParam,
        status: statusParam,
        stylistId: stylistId || undefined,
        page,
        limit: 20,
      }),
    staleTime: 15_000,
  });

  const resolveMutation = useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) =>
      reviewsApi.resolve(id, note),
    onSuccess: async () => {
      showToast('Feedback marked as resolved.', 'success');
      setResolvingItem(null);
      setOwnerNote('');
      await queryClient.invalidateQueries({ queryKey: ['reviews'] });
      await queryClient.invalidateQueries({ queryKey: ['bookings'] });
    },
    onError: (err) => {
      showToast(
        err instanceof Error ? err.message : 'Failed to update feedback.',
        'error',
      );
    },
  });

  const summary = reviewsQuery.data?.summary;
  const stylists = reviewsQuery.data?.stylistBreakdown || [];
  const reviews = reviewsQuery.data?.reviews || [];
  const meta = reviewsQuery.data?.meta;

  const hasGoogleReviewLink = Boolean(
    (profileQuery.data?.googleReviewUrl ?? user?.salon?.googleReviewUrl)?.trim(),
  );

  const filterChips: Array<{ key: FilterChipKey; label: string; count?: number }> = [
    { key: 'ALL', label: 'All', count: summary?.totalReviews },
    {
      key: 'NEEDS_ATTENTION',
      label: 'Open Issues',
      count: summary?.unresolvedCount,
    },
    { key: 'POSITIVE', label: '😍 Loved It', count: summary?.positiveCount },
    { key: 'NEUTRAL', label: '🙂 Better', count: summary?.neutralCount },
    { key: 'NEGATIVE', label: '😕 Unhappy', count: summary?.negativeCount },
    { key: 'RESOLVED', label: 'Resolved' },
  ];

  return (
    <div className="space-y-3 sm:space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-base font-extrabold tracking-tight text-ink sm:text-2xl">
            Reviews &amp; Feedback
          </h1>
          <p className="mt-0.5 text-[11px] text-ink-secondary sm:text-sm">
            WhatsApp visit ratings &amp; follow-ups
          </p>
        </div>

        {salonSlug ? (
          <Link
            to={`/admin/${salonSlug}/settings?tab=profile&focus=googleReviewUrl`}
            className={`inline-flex h-7.5 shrink-0 items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition sm:h-9 sm:gap-1.5 sm:px-3.5 sm:text-xs ${
              hasGoogleReviewLink
                ? 'border-emerald-200 bg-emerald-50/75 text-emerald-800 hover:bg-emerald-100/70'
                : 'border-amber-200 bg-amber-50/90 text-amber-900 hover:bg-amber-100/80'
            }`}
          >
            {hasGoogleReviewLink ? (
              <>
                <Star size={12} className="fill-amber-500 text-amber-500" />
                <span className="sm:hidden">Google Active</span>
                <span className="hidden sm:inline">Google Link Active · Edit</span>
              </>
            ) : (
              <>
                <Plus size={12} className="text-amber-700" />
                <span className="sm:hidden">Google Link</span>
                <span className="hidden sm:inline">Add Google Review Link</span>
              </>
            )}
          </Link>
        ) : null}
      </div>

      {/* Unified 4-Cell Summary Strip on Mobile (< sm) */}
      <div className="grid grid-cols-4 divide-x divide-hairline rounded-xl border border-hairline bg-surface py-2 text-center shadow-2xs sm:hidden">
        <div className="px-1">
          <div className="text-sm font-black tabular-nums text-ink">
            {summary?.totalReviews ? `${summary.averageRating.toFixed(1)}★` : '—'}
          </div>
          <div className="text-[10px] font-semibold text-ink-muted">
            Avg ({summary?.totalReviews ?? 0})
          </div>
        </div>
        <div className="px-1">
          <div
            className={`text-sm font-black tabular-nums ${
              (summary?.unresolvedCount ?? 0) > 0 ? 'text-red-600' : 'text-ink'
            }`}
          >
            {summary?.unresolvedCount ?? 0}
          </div>
          <div className="text-[10px] font-semibold text-ink-muted">Issues</div>
        </div>
        <div className="px-1">
          <div className="text-sm font-black tabular-nums text-emerald-600">
            {summary?.positiveCount ?? 0}
          </div>
          <div className="text-[10px] font-semibold text-ink-muted">Loved It</div>
        </div>
        <div className="px-1">
          <div className="text-sm font-black tabular-nums text-brand-text">
            {summary?.googleReviewSentCount ?? 0}
          </div>
          <div className="text-[10px] font-semibold text-ink-muted">Google Sent</div>
        </div>
      </div>

      {/* 4-Card KPI Grid on Tablet/Desktop (>= sm) */}
      <div className="hidden gap-3 sm:grid sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-hairline bg-surface p-2.5 shadow-2xs sm:rounded-2xl sm:p-4">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted sm:text-[11px]">
              Avg Rating
            </span>
            <span className="text-[10.5px] font-semibold text-ink-muted sm:hidden">
              {summary?.totalReviews ?? 0} total
            </span>
          </div>
          <div className="mt-0.5 flex items-baseline gap-1 sm:mt-1">
            <span className="text-lg font-black tabular-nums text-ink sm:text-2xl">
              {summary?.totalReviews ? summary.averageRating.toFixed(1) : '—'}
            </span>
            <span className="text-[11px] font-bold text-amber-500 sm:text-xs">
              ★ / 5
            </span>
          </div>
          <p className="mt-0.5 hidden text-[11px] text-ink-muted sm:block">
            Based on {summary?.totalReviews ?? 0} client rating
            {summary?.totalReviews === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-xl border border-hairline bg-surface p-2.5 shadow-2xs sm:rounded-2xl sm:p-4">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted sm:text-[11px]">
              Open Issues
            </span>
            <span className="text-[10.5px] font-semibold text-ink-muted sm:hidden">
              To resolve
            </span>
          </div>
          <div className="mt-0.5 text-lg font-black tabular-nums text-red-600 sm:mt-1 sm:text-2xl">
            {summary?.unresolvedCount ?? 0}
          </div>
          <p className="mt-0.5 hidden text-[11px] text-ink-muted sm:block">
            Unhappy visits awaiting follow-up
          </p>
        </div>

        <div className="rounded-xl border border-hairline bg-surface p-2.5 shadow-2xs sm:rounded-2xl sm:p-4">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted sm:text-[11px]">
              5★ Loved It
            </span>
            <span className="text-[10.5px] font-semibold text-ink-muted sm:hidden">
              {summary?.totalReviews
                ? `${Math.round((summary.positiveCount / summary.totalReviews) * 100)}%`
                : '0%'}
            </span>
          </div>
          <div className="mt-0.5 text-lg font-black tabular-nums text-emerald-600 sm:mt-1 sm:text-2xl">
            {summary?.positiveCount ?? 0}
          </div>
          <p className="mt-0.5 hidden text-[11px] text-ink-muted sm:block">
            {summary?.totalReviews
              ? `${Math.round((summary.positiveCount / summary.totalReviews) * 100)}% of rated visits`
              : 'No ratings yet'}
          </p>
        </div>

        <div className="rounded-xl border border-hairline bg-surface p-2.5 shadow-2xs sm:rounded-2xl sm:p-4">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted sm:text-[11px]">
              Google Sent
            </span>
            <span className="text-[10.5px] font-semibold text-ink-muted sm:hidden">
              1-tap CTA
            </span>
          </div>
          <div className="mt-0.5 text-lg font-black tabular-nums text-brand-text sm:mt-1 sm:text-2xl">
            {summary?.googleReviewSentCount ?? 0}
          </div>
          <p className="mt-0.5 hidden text-[11px] text-ink-muted sm:block">
            Prompts sent to happy clients
          </p>
        </div>
      </div>

      {/* Stylist Breakdown */}
      {stylists.length > 0 ? (
        <div className="rounded-xl border border-hairline bg-surface p-3 shadow-2xs sm:rounded-2xl sm:p-4">
          <div className="mb-2 flex items-center justify-between gap-2 sm:mb-3">
            <div className="flex items-center gap-1.5">
              <UserCheck size={14} className="text-brand" />
              <h2 className="text-xs font-extrabold text-ink sm:text-sm">
                Stylist Ratings
              </h2>
            </div>
            {stylistId ? (
              <button
                type="button"
                onClick={() => {
                  setStylistId('');
                  setPage(1);
                }}
                className="text-[11px] font-bold text-brand hover:underline sm:text-xs"
              >
                Show all
              </button>
            ) : null}
          </div>
          <div className="no-scrollbar -mx-1 flex flex-nowrap gap-2 overflow-x-auto px-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3">
            {stylists.map((s) => {
              const selected = Boolean(stylistId && s.stylistId === stylistId);
              return (
                <button
                  key={s.stylistId || s.stylistName}
                  type="button"
                  disabled={!s.stylistId}
                  onClick={() => {
                    if (!s.stylistId) return;
                    setStylistId(selected ? '' : s.stylistId);
                    setPage(1);
                  }}
                  className={`flex min-w-[185px] shrink-0 items-center justify-between rounded-xl border px-2.5 py-1.5 text-left transition sm:min-w-0 sm:px-3 sm:py-2 ${
                    selected
                      ? 'border-brand bg-tint'
                      : 'border-hairline bg-canvas/60 hover:border-mintborder'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-extrabold text-ink">
                      {s.stylistName}
                    </div>
                    <div className="text-[10.5px] text-ink-muted sm:text-[11px]">
                      {s.reviewCount} review{s.reviewCount === 1 ? '' : 's'} ·{' '}
                      {s.positiveCount} positive
                      {s.negativeCount > 0 ? ` · ${s.negativeCount} issue` : ''}
                    </div>
                  </div>
                  <div className="ml-2 shrink-0 rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-black tabular-nums text-amber-700 sm:text-xs">
                    ★ {s.averageRating.toFixed(1)}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Single-Row Scrollable Filter Chips on Mobile */}
      <div className="no-scrollbar -mx-3.5 flex flex-nowrap items-center gap-1.5 overflow-x-auto px-3.5 pb-0.5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
        {filterChips.map((chip) => {
          const active = filter === chip.key;
          return (
            <button
              key={chip.key}
              type="button"
              onClick={() => {
                setFilter(chip.key);
                setPage(1);
              }}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11.5px] font-bold transition sm:px-3 sm:py-1.5 sm:text-xs ${
                active
                  ? 'border-brand bg-brand text-white'
                  : 'border-hairline bg-surface text-ink-secondary hover:border-mintborder hover:text-ink'
              }`}
            >
              <span>{chip.label}</span>
              {chip.count !== undefined ? (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-canvas text-ink-muted'
                  }`}
                >
                  {chip.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Reviews Feed */}
      {reviewsQuery.isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-hairline bg-surface py-12 text-xs font-semibold text-ink-muted">
          <Loader2 size={16} className="animate-spin text-brand" />
          Loading client feedback...
        </div>
      ) : reviewsQuery.isError ? (
        <div className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-red-200 bg-red-50/70 px-4 py-10 text-center">
          <AlertTriangle size={20} className="text-red-600" />
          <p className="text-xs font-bold text-ink">
            Failed to load reviews right now.
          </p>
          <Button size="sm" variant="secondary" onClick={() => void reviewsQuery.refetch()}>
            Retry
          </Button>
        </div>
      ) : reviews.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-2 !p-8 text-center">
          <MessageSquareHeart size={26} className="text-ink-muted" />
          <div className="text-sm font-bold text-ink">No client feedback yet</div>
          <p className="max-w-md text-xs text-ink-muted">
            When visits complete, WhatsApp sends a thank-you receipt with 3 quick
            feedback buttons. Responses appear here automatically.
          </p>
        </Card>
      ) : (
        <div className="space-y-2.5 sm:space-y-3">
          {reviews.map((item) => {
            const needsResolve =
              item.status !== 'RESOLVED' &&
              (item.status === 'NEEDS_ATTENTION' || item.sentiment === 'NEGATIVE');
            const visitDate = item.appointmentStartAt
              ? new Date(item.appointmentStartAt).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                })
              : null;

            return (
              <div
                key={item.id}
                className="rounded-xl border border-hairline bg-surface p-3 shadow-2xs sm:rounded-2xl sm:p-4"
              >
                {/* Top Meta Row: Client + Subtle Visit Link */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-xs font-extrabold text-ink sm:text-sm">
                        {item.customerName}
                      </span>
                      {item.customerPhone ? (
                        <span className="font-mono text-[10.5px] text-ink-muted sm:text-[11px]">
                          {item.customerPhone}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-0.5 text-[11px] text-ink-secondary sm:text-xs">
                      <span className="font-semibold text-ink">{item.serviceName}</span>
                      <span> · {item.stylistName}</span>
                      {visitDate ? <span> · {visitDate}</span> : null}
                    </div>
                  </div>

                  {salonSlug ? (
                    <Link
                      to={`/admin/${salonSlug}/bookings/${item.appointmentId}`}
                      title="Open visit details"
                      className="inline-flex shrink-0 items-center gap-0.5 rounded-lg px-1.5 py-1 font-mono text-[10.5px] font-bold text-ink-muted transition hover:bg-canvas hover:text-brand"
                    >
                      <span>{item.appointmentNumber ? `#${item.appointmentNumber}` : 'Visit'}</span>
                      <ArrowUpRight size={11} />
                    </Link>
                  ) : null}
                </div>

                {/* Rating, Reason & Comment */}
                <div className="mt-2">
                  <FeedbackBadge feedback={item} />
                </div>

                {/* Action Footer (Only when unresolved issue needs action) */}
                {needsResolve ? (
                  <div className="mt-2.5 flex justify-end border-t border-hairline pt-2.5">
                    <Button
                      size="sm"
                      className="w-full sm:w-auto"
                      onClick={() => {
                        setResolvingItem(item);
                        setOwnerNote(item.ownerNote || '');
                      }}
                    >
                      <CheckCircle2 size={13} /> Mark Resolved
                    </Button>
                  </div>
                ) : null}
              </div>
            );
          })}

          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between pt-2 text-xs text-ink-muted">
              <span>
                Page {meta.page} of {meta.totalPages} ({meta.total} total)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Resolve Feedback Modal */}
      <Modal
        open={Boolean(resolvingItem)}
        onClose={() => {
          if (!resolveMutation.isPending) {
            setResolvingItem(null);
            setOwnerNote('');
          }
        }}
        title="Mark Feedback as Resolved"
        subtitle={
          resolvingItem
            ? `Client: ${resolvingItem.customerName} · ${resolvingItem.serviceName}`
            : undefined
        }
      >
        <div className="space-y-3">
          {resolvingItem?.comment ? (
            <div className="rounded-xl border border-hairline bg-canvas p-3 text-xs italic text-ink">
              “{resolvingItem.comment}”
            </div>
          ) : null}
          <div>
            <label
              htmlFor="resolve-owner-note"
              className="mb-1.5 block text-xs font-bold text-ink"
            >
              Follow-up note (optional, internal only)
            </label>
            <textarea
              id="resolve-owner-note"
              rows={3}
              value={ownerNote}
              onChange={(e) => setOwnerNote(e.target.value)}
              placeholder="e.g. Called client and offered 20% off next visit..."
              className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink outline-none focus:border-brand"
            />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button
              variant="secondary"
              size="sm"
              disabled={resolveMutation.isPending}
              onClick={() => {
                setResolvingItem(null);
                setOwnerNote('');
              }}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              loading={resolveMutation.isPending}
              onClick={() => {
                if (!resolvingItem) return;
                resolveMutation.mutate({
                  id: resolvingItem.id,
                  note: ownerNote.trim() || undefined,
                });
              }}
            >
              Confirm Resolved
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
