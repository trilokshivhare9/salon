import type {
  AppointmentFeedbackSummary,
  FeedbackReason,
  FeedbackSentiment,
} from '@/features/reviews/types';

const SENTIMENT_META: Record<
  FeedbackSentiment,
  { emoji: string; label: string; badgeClass: string }
> = {
  POSITIVE: {
    emoji: '😍',
    label: 'Loved It',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300',
  },
  NEUTRAL: {
    emoji: '🙂',
    label: 'Could Be Better',
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300',
  },
  NEGATIVE: {
    emoji: '😕',
    label: 'Not Happy',
    badgeClass:
      'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300',
  },
};

export const FEEDBACK_REASON_LABELS: Record<FeedbackReason, string> = {
  WAIT_TIME: '⏳ Wait Time',
  SERVICE_QUALITY: '✂️ Service Quality',
  STAFF_BEHAVIOR: '🗣️ Staff Behavior',
  PRICING: '💰 Pricing',
  CLEANLINESS: '✨ Cleanliness',
  OTHER: '💬 Client Note',
};

interface FeedbackBadgeProps {
  feedback?: AppointmentFeedbackSummary | null;
  compact?: boolean;
}

export function FeedbackBadge({ feedback, compact = false }: FeedbackBadgeProps) {
  if (!feedback) return null;

  const meta = SENTIMENT_META[feedback.sentiment] || SENTIMENT_META.NEUTRAL;
  const reasonLabel = feedback.reasonTag
    ? FEEDBACK_REASON_LABELS[feedback.reasonTag]
    : null;

  if (compact) {
    return (
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${meta.badgeClass}`}
        >
          <span>{meta.emoji}</span>
          <span>
            {feedback.rating}★ {meta.label}
          </span>
        </span>
        {feedback.status === 'NEEDS_ATTENTION' ? (
          <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700">
            Needs Attention
          </span>
        ) : feedback.status === 'RESOLVED' ? (
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
            Resolved
          </span>
        ) : null}
        {feedback.comment ? (
          <span className="line-clamp-1 max-w-[260px] text-[11px] italic text-ink-muted">
            “{feedback.comment}”
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${meta.badgeClass}`}
        >
          <span>{meta.emoji}</span>
          <span>
            {feedback.rating}★ {meta.label}
          </span>
        </span>
        {reasonLabel ? (
          <span className="inline-flex items-center rounded-full border border-hairline bg-canvas px-2 py-0.5 text-[11px] font-semibold text-ink-secondary">
            {reasonLabel}
          </span>
        ) : null}
        {feedback.status === 'NEEDS_ATTENTION' ? (
          <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-700">
            Needs Attention
          </span>
        ) : null}
        {feedback.status === 'RESOLVED' ? (
          <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
            Resolved
          </span>
        ) : null}
        {feedback.googleReviewSent ? (
          <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700">
            ⭐ Google Link Sent
          </span>
        ) : null}
      </div>
      {feedback.comment ? (
        <p className="rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs italic text-ink">
          “{feedback.comment}”
        </p>
      ) : null}
      {feedback.ownerNote ? (
        <p className="text-[11px] text-ink-muted">
          <span className="font-bold text-ink">Owner note:</span> {feedback.ownerNote}
        </p>
      ) : null}
    </div>
  );
}
