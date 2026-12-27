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
    ? 'border-hairline bg-surface/75 opacity-75'
    : unassigned
      ? 'border-amber-500/55 bg-gradient-to-br from-amber-500/[0.08] via-surface to-surface shadow-[0_2px_10px_-3px_rgba(245,158,11,0.18)] hover:border-amber-500 hover:shadow-md'
      : isTopBooked
        ? 'border-amber-400/60 bg-gradient-to-br from-amber-500/[0.07] via-surface to-emerald-500/[0.03] ring-1 ring-amber-400/20 shadow-[0_3px_14px_-4px_rgba(245,158,11,0.2)] hover:border-amber-500 hover:shadow-md'
        : 'border-hairline bg-gradient-to-b from-surface to-canvas/35 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] hover:border-mintborder hover:shadow-md';

  return (
    <article
      className={`group flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border p-3.5 transition-all sm:p-4 ${cardSurfaceClass}`}
    >
      {/* Main Clickable Area → Service Details & Insights */}
      <button
        type="button"
        onClick={() => onOpenDetail(service)}
        className="block w-full min-w-0 text-left focus:outline-none"
      >
        {/* Row 1: Vector Icon + Title/Category/Hero Badge + Bold Price */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:gap-3">
            <ServiceIconBadge
              categoryName={service.category}
              serviceName={service.name}
              explicitIcon={service.categoryIcon}
            />

            <div className="min-w-0 flex-1">
              <h3 className="line-clamp-2 text-[14.5px] font-extrabold leading-snug tracking-tight text-ink transition-colors group-hover:text-brand-text sm:text-[15px]">
                {service.name}
              </h3>

              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 truncate text-[11.5px] font-semibold text-ink-secondary">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${visual.dotClass}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    {formatCategoryDisplayName(service.category)}
                  </span>
                </span>

                {isTopBooked && isActive ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-500/40 bg-gradient-to-r from-amber-500/20 to-orange-500/15 px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-amber-900 shadow-2xs dark:text-amber-200">
                    <Flame
                      size={10}
                      className="fill-amber-500 text-amber-600 dark:text-amber-400"
                    />
                    Popular
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="shrink-0 text-right">
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-base font-extrabold tabular-nums tracking-tight text-emerald-700 dark:text-emerald-300 sm:text-[17px]">
              ₹{service.price.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        {/* Row 2: High-Visibility Time, Gender & Stylists Strip */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-hairline/70 bg-canvas/75 px-2.5 py-2 text-[11.5px] font-bold">
          <span className="inline-flex items-center gap-1 rounded-lg bg-sky-500/12 px-2 py-0.5 tabular-nums text-sky-800 dark:text-sky-300">
            <Clock size={12} />
            {formatDurationLabel(service.durationMinutes)}
          </span>

          <span
            className={`inline-flex items-center rounded-lg border px-2 py-0.5 ${audience.pillClass}`}
          >
            {audience.label}
          </span>

          {unassigned ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-0.5 text-amber-900 dark:text-amber-300">
              <AlertTriangle size={11} />
              No Stylist
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/10 px-2 py-0.5 tabular-nums text-emerald-800 dark:text-emerald-300">
              <Users size={11} />
              {service.stylistsCount} stylist
              {service.stylistsCount === 1 ? '' : 's'}
            </span>
          )}
        </div>
      </button>

      {/* Row 3: Non-Tech Friendly Actions Footer */}
      <div className="mt-2.5 flex items-center justify-between gap-2 pt-0.5">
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
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums text-ink-muted">
              <TrendingUp size={11} className="text-rose-500" />
              {bookingCount} booked
            </span>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {onQuickEdit ? (
            <button
              type="button"
              onClick={() => onQuickEdit(service)}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-hairline bg-canvas px-2 text-[11px] font-bold text-ink-secondary transition hover:border-mintborder hover:text-ink"
            >
              <Pencil size={11} />
              <span>Edit</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => onOpenDetail(service)}
            className="inline-flex h-7 items-center gap-0.5 rounded-lg bg-tint px-2.5 text-[11px] font-bold text-brand-text transition hover:bg-brand hover:text-white"
          >
            <span>Details</span>
            <ChevronRight size={13} />
          </button>
        </div>
      </div>
    </article>
  );
}
