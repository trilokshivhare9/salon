import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Star, X } from 'lucide-react';
import { useAuth } from '@/features/auth/hooks';
import { deskApi } from '@/features/desk/api';
import { deskQueryKeys } from '@/features/desk/hooks/useDeskData';
import { reviewsApi } from '@/features/reviews/api';
import {
  evaluateGoogleReviewNudge,
  loadReviewNudgeDismissState,
  recordReviewNudgeDismissal,
  type ReviewNudgeDismissState,
} from '@/features/reviews/utils/review-nudge';

interface GoogleReviewSetupPromptProps {
  variant: 'desktop' | 'mobile';
}

export function GoogleReviewSetupPrompt({ variant }: GoogleReviewSetupPromptProps) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const salonId = user?.salon?.id || user?.salonId || null;
  const salonSlug = user?.salon?.slug || '';
  const initialReviewUrl = user?.salon?.googleReviewUrl ?? null;

  const [dismissState, setDismissState] = useState<ReviewNudgeDismissState | null>(() =>
    loadReviewNudgeDismissState(salonId),
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    setDismissState(loadReviewNudgeDismissState(salonId));
  }, [salonId]);

  useEffect(() => {
    const revealTimer = window.setTimeout(() => setSettled(true), 900);
    const clockTimer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => {
      window.clearTimeout(revealTimer);
      window.clearInterval(clockTimer);
    };
  }, []);

  const profileQuery = useQuery({
    queryKey: deskQueryKeys.profile(),
    queryFn: () => deskApi.getSalonProfile(),
    enabled: Boolean(salonId),
    staleTime: 60_000,
  });

  const resolvedReviewUrl =
    profileQuery.data?.googleReviewUrl !== undefined
      ? profileQuery.data.googleReviewUrl
      : initialReviewUrl;

  const reviewsQuery = useQuery({
    queryKey: ['reviews', 'nudge-summary'],
    queryFn: () => reviewsApi.list({ limit: 1 }),
    enabled: Boolean(salonId && !resolvedReviewUrl),
    staleTime: 60_000,
  });

  const forcePreviewWindow =
    new URLSearchParams(location.search).get('previewReviewNudge') === '1';

  const decision = evaluateGoogleReviewNudge({
    salonId,
    googleReviewUrl: resolvedReviewUrl,
    pathname: location.pathname,
    nowMs,
    timezone: profileQuery.data?.timezone || user?.salon?.timezone || 'Asia/Kolkata',
    salonCreatedAt: profileQuery.data?.createdAt || null,
    workingHours: profileQuery.data?.workingHours,
    servicesCount: profileQuery.data?._count?.services,
    stylistsCount: profileQuery.data?._count?.stylists,
    completedVisitsCount: reviewsQuery.data?.summary?.totalReviews ?? 0,
    positiveReviewsCount: reviewsQuery.data?.summary?.positiveCount ?? 0,
    dismissState,
    ignoreTimeWindow: forcePreviewWindow,
  });

  if (!settled || !salonId || !salonSlug || !decision.visible) {
    return null;
  }

  const handleDismiss = () => {
    const updated = recordReviewNudgeDismissal(
      salonId,
      Date.now(),
      profileQuery.data?.workingHours,
      profileQuery.data?.timezone || user?.salon?.timezone || 'Asia/Kolkata',
    );
    setDismissState(updated);
  };

  const handleOpenSettings = () => {
    navigate(`/admin/${salonSlug}/settings?tab=profile&focus=googleReviewUrl`);
  };

  if (variant === 'mobile') {
    const mobileTitle =
      decision.variant === 'URGENT_OPPORTUNITY'
        ? decision.title
        : 'Add Google Review link';
    const mobileSubtitle =
      decision.variant === 'URGENT_OPPORTUNITY'
        ? 'Get 5★ reviews from 😍 replies'
        : '1-tap link on 😍 Loved It! replies';

    return (
      <div
        role="region"
        aria-label="Google Review setup reminder"
        className="mb-2.5 flex items-center gap-2 rounded-xl border border-amber-200/90 bg-gradient-to-r from-amber-50/90 to-surface px-2.5 py-2 shadow-2xs md:hidden"
      >
        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-100/80 text-amber-600">
          <Star size={13} className="fill-amber-500 text-amber-500" />
        </span>

        <div className="min-w-0 flex-1">
          <p className="truncate text-[11.5px] font-extrabold leading-tight text-ink">
            {mobileTitle}
          </p>
          <p className="truncate text-[10.5px] leading-tight text-ink-secondary">
            {mobileSubtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenSettings}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-brand px-2.5 text-[11px] font-bold text-white shadow-2xs transition hover:bg-brand-hover"
        >
          <span>Add</span>
          <ArrowRight size={11} />
        </button>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss Google review reminder"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-muted transition hover:bg-amber-100/70 hover:text-ink"
        >
          <X size={13} />
        </button>
      </div>
    );
  }

  return (
    <aside
      role="complementary"
      aria-label="Google Review setup reminder"
      className="fixed bottom-5 right-5 z-40 hidden w-[356px] max-w-[calc(100vw-2.5rem)] animate-fadeIn md:block"
    >
      <div className="overflow-hidden rounded-2xl border border-amber-200/90 bg-surface shadow-[0_14px_38px_-10px_rgba(15,23,42,0.2)]">
        <div className="h-1 w-full bg-gradient-to-r from-amber-400 via-amber-500 to-brand" />
        <div className="p-4">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-600">
              <Star size={17} className="fill-amber-500 text-amber-500" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-[13px] font-extrabold leading-snug text-ink">
                {decision.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                {decision.description}
              </p>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Close Google review reminder"
              className="-mr-1 -mt-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-muted transition hover:bg-canvas hover:text-ink"
            >
              <X size={15} />
            </button>
          </div>

          <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-hairline pt-3">
            <button
              type="button"
              onClick={handleDismiss}
              className="rounded-lg px-2 py-1 text-[11.5px] font-semibold text-ink-muted transition hover:bg-canvas hover:text-ink"
            >
              Later
            </button>
            <button
              type="button"
              onClick={handleOpenSettings}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand px-4 text-xs font-bold text-white shadow-xs transition hover:bg-brand-hover"
            >
              <span>Add Review Link</span>
              <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
