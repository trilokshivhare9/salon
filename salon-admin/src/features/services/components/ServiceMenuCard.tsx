import {
  AlertTriangle,
  ChevronRight,
  Clock,
  Flame,
  Pencil,
  TrendingUp,
  Users,
} from 'lucide-react';
import { StatusToggleSwitch } from '@/components/ui/StatusToggleSwitch';
import type { ServiceRecord } from '@/features/services/types';
import { getAudienceBadgeMeta } from '@/features/services/utils/category-icons';
import {
  formatCategoryDisplayName,
  formatDurationLabel,
} from '@/features/services/utils/service-filters';
import { resolveServiceVisual } from '@/features/services/utils/service-visuals';
import { ServiceIconBadge } from '@/features/services/components/ServiceIconBadge';

interface ServiceMenuCardProps {
  service: ServiceRecord;
  busy?: boolean;
  bookingCount?: number;
  isTopBooked?: boolean;
  onOpenDetail: (service: ServiceRecord) => void;
  onToggleStatus: (service: ServiceRecord) => void;
  onQuickEdit?: (service: ServiceRecord) => void;
}

export function ServiceMenuCard({
  service,
  busy = false,
  bookingCount = 0,
  isTopBooked = false,
  onOpenDetail,
  onToggleStatus,
  onQuickEdit,
}: ServiceMenuCardProps) {
  const isActive = service.status === 'ACTIVE';
  const audience = getAudienceBadgeMeta(service.targetGender);
  const unassigned = service.stylistsCount === 0;
  const visual = resolveServiceVisual(
    service.category,
    service.name,
    service.categoryIcon,
  );

  const cardSurfaceClass = !isActive
    ? 'border-rose-400/55 bg-gradient-to-br from-rose-500/[0.07] via-surface to-surface ring-1 ring-rose-400/20 shadow-[0_3px_14px_-4px_rgba(244,63,94,0.22)] hover:border-rose-500/75 hover:shadow-[0_4px_16px_-3px_rgba(244,63,94,0.28)]'
    : unassigned
      ? 'border-amber-500/55 bg-gradient-to-br from-amber-500/[0.08] via-surface to-surface ring-1 ring-amber-500/20 shadow-[0_3px_14px_-4px_rgba(245,158,11,0.20)] hover:border-amber-500 hover:shadow-md'
      : isTopBooked
        ? 'border-amber-400/60 bg-gradient-to-br from-amber-500/[0.07] via-surface to-emerald-500/[0.03] ring-1 ring-amber-400/20 shadow-[0_3px_14px_-4px_rgba(245,158,11,0.22)] hover:border-amber-500 hover:shadow-md'
        : 'border-emerald-500/50 bg-gradient-to-br from-emerald-500/[0.07] via-surface to-surface ring-1 ring-emerald-500/20 shadow-[0_3px_14px_-4px_rgba(16,150,72,0.24)] hover:border-emerald-500/80 hover:shadow-[0_4px_16px_-3px_rgba(16,150,72,0.32)]';

  return (
    <article
      className={`group flex min-w-0 flex-col justify-between overflow-hidden rounded-[20px] border p-2.5 transition-all sm:rounded-2xl sm:p-4 ${cardSurfaceClass}`}
    >
      {/* Main Clickable Area → Service Details & Insights */}
      <button
        type="button"
        onClick={() => onOpenDetail(service)}
        className="block w-full min-w-0 text-left focus:outline-none"
      >
        {/* Row 1: Emoji Badge + Title/Category/Hero Badge + Bold Price */}
        <div className="flex items-start justify-between gap-2 sm:gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-2 sm:gap-3">
            <ServiceIconBadge
              categoryName={service.category}
              serviceName={service.name}
              explicitIcon={service.categoryIcon}
              className="h-8 w-8 rounded-xl sm:h-10 sm:w-10"
            />

            <div className="min-w-0 flex-1">
              <h3 className="line-clamp-1 text-[13.5px] font-extrabold leading-tight tracking-tight text-ink transition-colors group-hover:text-brand-text sm:line-clamp-2 sm:text-[15px] sm:leading-snug">
                {service.name}
              </h3>

              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 sm:mt-1">
                <span className="inline-flex items-center gap-1 truncate text-[10.5px] font-medium text-ink-secondary sm:gap-1.5 sm:text-[11.5px] sm:font-semibold">
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full sm:h-2 sm:w-2 ${visual.dotClass}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    {formatCategoryDisplayName(service.category)}
                  </span>
                </span>

                {isTopBooked && isActive ? (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-amber-500/40 bg-gradient-to-r from-amber-500/20 to-orange-500/15 px-1.5 py-0 text-[9px] font-extrabold tracking-wide text-amber-900 shadow-2xs dark:text-amber-200 sm:gap-1 sm:px-2 sm:py-0.5 sm:text-[10px]">
                    <Flame
                      size={8}
                      className="fill-amber-500 text-amber-600 dark:text-amber-400"
                    />
                    Popular
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-0.5 pt-0.5 sm:block sm:pt-0 sm:text-right">
            <div className="text-[14px] font-extrabold tabular-nums tracking-tight text-emerald-700 dark:text-emerald-300 sm:rounded-xl sm:border sm:border-emerald-500/25 sm:bg-emerald-500/10 sm:px-2.5 sm:py-1 sm:text-[17px]">
              ₹{service.price.toLocaleString('en-IN')}
            </div>
            <ChevronRight size={14} className="text-ink-muted sm:hidden" />
          </div>
        </div>

        {/* Row 2: Compact Editorial Meta Line on Mobile, Framed Summary Strip on Desktop */}
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10.5px] font-semibold sm:mt-3 sm:gap-1.5 sm:rounded-xl sm:border sm:border-hairline/70 sm:bg-canvas/75 sm:px-2.5 sm:py-2 sm:text-[11.5px] sm:font-bold">
          <span className="inline-flex items-center gap-1 tabular-nums text-sky-800 dark:text-sky-300 sm:rounded-lg sm:bg-sky-500/12 sm:px-2 sm:py-0.5">
            <Clock size={10} />
            {formatDurationLabel(service.durationMinutes)}
          </span>

          <span
            className={`inline-flex items-center rounded-md border px-1.5 py-0 sm:rounded-lg sm:px-2 sm:py-0.5 ${audience.pillClass}`}
          >
            {audience.label}
          </span>

          {unassigned ? (
            <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300 sm:rounded-lg sm:bg-amber-500/15 sm:px-2 sm:py-0.5 sm:text-amber-900">
              <AlertTriangle size={10} />
              No Stylist
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 tabular-nums text-emerald-800 dark:text-emerald-300 sm:rounded-lg sm:bg-emerald-500/10 sm:px-2 sm:py-0.5">
              <Users size={10} />
              {service.stylistsCount} stylist
              {service.stylistsCount === 1 ? '' : 's'}
            </span>
          )}
        </div>
      </button>

      {/* Row 3: Actions Footer */}
      <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-hairline/45 pt-1.5 sm:mt-2.5 sm:border-t-0 sm:pt-0.5">
        <div className="flex items-center gap-2">
          <StatusToggleSwitch
            size="sm"
            active={isActive}
            loading={busy}
            onToggle={() => onToggleStatus(service)}
            ariaLabel={`${service.name} status: ${isActive ? 'Active' : 'Inactive'}`}
            title={
              isActive
                ? 'Active on WhatsApp — click to set Inactive'
                : 'Inactive — click to set Active'
            }
          />

          {bookingCount > 0 ? (
            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold tabular-nums text-ink-muted sm:text-[11px]">
              <TrendingUp size={10} className="text-rose-500" />
              {bookingCount} booked
            </span>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {onQuickEdit ? (
            <button
              type="button"
              onClick={() => onQuickEdit(service)}
              className="inline-flex h-[26px] items-center gap-1 rounded-full border border-hairline bg-canvas px-2.5 text-[10.5px] font-bold text-ink-secondary transition hover:border-mintborder hover:text-ink sm:h-7 sm:rounded-lg sm:px-2 sm:text-[11px]"
            >
              <Pencil size={10} />
              <span>Edit</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => onOpenDetail(service)}
            className="hidden h-7 items-center gap-0.5 rounded-lg bg-tint px-2.5 text-[11px] font-bold text-brand-text transition hover:bg-brand hover:text-white sm:inline-flex"
          >
            <span>Details</span>
            <ChevronRight size={13} />
          </button>
        </div>
      </div>
    </article>
  );
}
