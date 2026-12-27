import { Clock, Users } from 'lucide-react';
import type { BookingRecord } from '@/features/bookings/types';
import type { StaffMember } from '@/features/desk/types';
import { formatTime12h } from '@/lib/utils/date-time';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface StylistScheduleGridProps {
  dateLabel: string;
  staff: StaffMember[];
  bookings: BookingRecord[];
  onSelectBooking: (booking: BookingRecord) => void;
}

const COLUMN_ACCENTS = [
  'border-t-emerald-500',
  'border-t-sky-500',
  'border-t-amber-500',
  'border-t-teal-500',
];

export function StylistScheduleGrid({
  dateLabel,
  staff,
  bookings,
  onSelectBooking,
}: StylistScheduleGridProps) {
  const activeStaff = staff.filter((st) => !st.status || st.status === 'ACTIVE');

  if (activeStaff.length === 0) {
    return (
      <Card className="p-6 text-center text-xs text-ink-muted">
        Add active stylists in your Team roster to use the side-by-side day schedule grid.
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-ink-muted">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <Users size={14} className="text-brand" />
          Stylist columns for <strong className="text-ink">{dateLabel}</strong>
        </span>
        <span>Tap any card to manage or reschedule</span>
      </div>

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {activeStaff.map((st, idx) => {
          const items = bookings
            .filter((b) => b.stylist?.id === st.id)
            .sort(
              (a, b) =>
                new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
            );

          return (
            <Card
              key={st.id}
              className={`flex flex-col border-t-4 p-3.5 ${
                COLUMN_ACCENTS[idx % COLUMN_ACCENTS.length]
              }`}
            >
              <div className="mb-3 flex items-center justify-between gap-2 border-b border-hairline pb-2.5">
                <div className="min-w-0">
                  <div className="truncate text-sm font-extrabold text-ink">
                    {st.name}
                  </div>
                  <div className="text-[11px] text-ink-muted">
                    {items.length} booking{items.length === 1 ? '' : 's'}
                  </div>
                </div>
              </div>

              {items.length === 0 ? (
                <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-hairline bg-canvas px-3 py-8 text-center text-xs text-ink-muted">
                  No bookings for this stylist
                </div>
              ) : (
                <div className="space-y-2">
                  {items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectBooking(item)}
                      className="w-full rounded-xl border border-hairline bg-canvas p-2.5 text-left transition hover:border-mintborder"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold tabular-nums text-brand-text">
                          <Clock size={11} />
                          {formatTime12h(item.startAt)}
                        </span>
                        <StatusBadge status={item.status} />
                      </div>
                      <div className="mt-1 truncate text-xs font-bold text-ink">
                        {item.customer?.name || 'Customer'}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[11px] text-ink-muted">
                        <span className="truncate">
                          {item.services.map((s) => s.name).join(' + ')}
                        </span>
                        <span className="shrink-0 font-bold tabular-nums text-ink-secondary">
                          ₹{Number(item.totalPrice || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
