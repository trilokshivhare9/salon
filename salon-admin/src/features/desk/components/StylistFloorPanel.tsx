import { Link, useParams } from 'react-router-dom';
import { ArrowRight, Clock, Plus, Scissors, Users } from 'lucide-react';
import type { FloorMetricsSummary, FloorState } from '@/features/desk/utils/floor-metrics';
import { Card } from '@/components/ui/Card';

const AVATAR_COLORS = [
  'bg-indigo-600 text-white',
  'bg-violet-600 text-white',
  'bg-sky-600 text-white',
  'bg-amber-500 text-white',
  'bg-emerald-600 text-white',
  'bg-rose-600 text-white',
];

const STATE_UI: Record<
  FloorState,
  { dot: string; chip: string; card: string }
> = {
  FREE: {
    dot: 'bg-emerald-500',
    chip: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200',
    card: 'border-emerald-500/30 bg-gradient-to-r from-emerald-500/10 via-surface to-surface',
  },
  IN_CHAIR: {
    dot: 'bg-violet-500',
    chip: 'border-violet-500/40 bg-violet-500/15 text-violet-800 dark:text-violet-200',
    card: 'border-violet-500/30 bg-gradient-to-r from-violet-500/10 via-surface to-surface',
  },
  BREAK: {
    dot: 'bg-amber-500',
    chip: 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200',
    card: 'border-amber-500/30 bg-gradient-to-r from-amber-500/10 via-surface to-surface',
  },
  OFF: {
    dot: 'bg-rose-500',
    chip: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
    card: 'border-hairline bg-gradient-to-r from-slate-500/8 via-surface to-surface',
  },
};

interface StylistFloorPanelProps {
  floor: FloorMetricsSummary;
  onBookStylist?: (stylistId: string) => void;
}

export function StylistFloorPanel({ floor, onBookStylist }: StylistFloorPanelProps) {
  const { salonSlug } = useParams();

  return (
    <Card className="min-w-0 overflow-hidden p-3.5 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
            <Users size={15} />
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-ink">Live Stylist Floor</h2>
            <p className="text-[11px] text-ink-muted">
              Chair status across {floor.total} stylist{floor.total === 1 ? '' : 's'}
            </p>
          </div>
        </div>
        {salonSlug ? (
          <Link
            to={`/admin/${salonSlug}/stylists`}
            className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-canvas px-2.5 py-1 text-[11px] font-bold text-brand-text transition hover:border-brand"
          >
            Team <ArrowRight size={11} />
          </Link>
        ) : null}
      </div>

      {/* Colorful 4-Chip Breakdown Strip */}
      <div className="mb-3 grid grid-cols-4 gap-1.5 text-center">
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 py-1.5">
          <div className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
            {floor.free}
          </div>
          <div className="text-[9.5px] font-bold text-emerald-800/80 dark:text-emerald-200/80">
            Open
          </div>
        </div>
        <div className="rounded-xl border border-violet-500/25 bg-violet-500/10 py-1.5">
          <div className="text-xs font-extrabold text-violet-700 dark:text-violet-300">
            {floor.inChair}
          </div>
          <div className="text-[9.5px] font-bold text-violet-800/80 dark:text-violet-200/80">
            Busy
          </div>
        </div>
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 py-1.5">
          <div className="text-xs font-extrabold text-amber-700 dark:text-amber-300">
            {floor.onBreak}
          </div>
          <div className="text-[9.5px] font-bold text-amber-800/80 dark:text-amber-200/80">
            Break
          </div>
        </div>
        <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 py-1.5">
          <div className="text-xs font-extrabold text-rose-700 dark:text-rose-300">
            {floor.offDuty}
          </div>
          <div className="text-[9.5px] font-bold text-rose-800/80 dark:text-rose-200/80">
            Off
          </div>
        </div>
      </div>

      {floor.roster.length === 0 ? (
        <p className="rounded-xl border border-dashed border-hairline bg-canvas px-4 py-6 text-center text-xs text-ink-muted">
          No active stylists found. Add team members to monitor chair availability.
        </p>
      ) : (
        <div className="space-y-2">
          {floor.roster.map((st, idx) => {
            const ui = STATE_UI[st.floorState];
            const avatarTone = AVATAR_COLORS[idx % AVATAR_COLORS.length];

            return (
              <div
                key={st.id}
                className={`rounded-2xl border p-3 shadow-2xs transition ${ui.card}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[11px] font-extrabold shadow-xs ${avatarTone}`}
                    >
                      {st.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-extrabold text-ink">
                        {st.name}
                      </div>
                      <div className="truncate text-[10.5px] text-ink-muted">
                        {st.specialization}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${ui.chip}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${ui.dot}`} />
                    <span className="max-w-[100px] truncate">{st.statusTitle}</span>
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-hairline/70 pt-1.5 text-[10.5px] text-ink-secondary">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Clock size={10.5} className="text-sky-600 dark:text-sky-400" />
                      {st.statusDetail}
                    </span>
                    {st.servicesCount > 0 ? (
                      <span className="inline-flex items-center gap-1 text-ink-muted">
                        <Scissors size={10.5} />
                        {st.servicesCount}
                      </span>
                    ) : null}
                    <span className="font-semibold text-ink-muted">
                      {st.todayVisitsCount} visits
                    </span>
                  </div>

                  {st.floorState === 'FREE' && onBookStylist ? (
                    <button
                      type="button"
                      onClick={() => onBookStylist(st.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-brand px-2.5 py-0.5 text-[10.5px] font-bold text-white shadow-2xs transition hover:bg-brand-hover"
                    >
                      <Plus size={10.5} /> Book
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
