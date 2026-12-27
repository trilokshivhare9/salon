'use client';

import { useEffect, useState } from 'react';
import { ArrowRight, MapPin } from 'lucide-react';
import { fetchLivePlatformStats } from '@/lib/platform-stats';
import { RegisterCtaLink } from '@/components/ui/RegisterCtaLink';
import type { PlatformStatsSnapshot } from '@/types/site';

interface MetricDisplayItem {
  key: keyof Pick<
    PlatformStatsSnapshot,
    'registeredSalons' | 'totalCustomers' | 'totalAppointments' | 'activeServices'
  >;
  label: string;
}

const METRIC_ITEMS: MetricDisplayItem[] = [
  { key: 'registeredSalons', label: 'Salons Active' },
  { key: 'totalCustomers', label: 'Salon Clients' },
  { key: 'totalAppointments', label: 'Bookings Handled' },
  { key: 'activeServices', label: 'Live Services' },
];

export function LiveStatsStrip() {
  const [stats, setStats] = useState<PlatformStatsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    fetchLivePlatformStats(controller.signal).then((snapshot) => {
      if (!controller.signal.aborted) {
        setStats(snapshot);
        setLoading(false);
      }
    });
    return () => controller.abort();
  }, []);

  const featuredSalons = stats?.featuredSalons ?? [];

  return (
    <section className="border-b border-hairline bg-canvas py-5 sm:py-6">
      <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-10">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          {/* Clean Hairline Numbers Strip — crisp 2x2 on mobile */}
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:flex sm:flex-wrap sm:items-center sm:gap-8">
            {METRIC_ITEMS.map((item, idx) => {
              const rawValue = stats ? stats[item.key] : null;
              return (
                <div
                  key={item.key}
                  className={`rounded-xl border border-hairline bg-surface p-3 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 ${
                    idx > 0 ? 'sm:border-l sm:border-hairline sm:pl-8' : ''
                  }`}
                >
                  <div className="text-xl font-extrabold tracking-tight text-ink sm:text-3xl">
                    {loading ? (
                      <span className="inline-block h-6 w-12 animate-pulse rounded bg-canvas sm:bg-surface" />
                    ) : rawValue !== null ? (
                      <span className="text-brand">{rawValue.toLocaleString('en-IN')}</span>
                    ) : (
                      <span className="text-brand">Live</span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11.5px] font-semibold text-ink-muted sm:text-xs">
                    {item.label}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Registered Salons Pill Strip */}
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-secondary">
              <span className="h-2 w-2 rounded-full bg-brand animate-pulse" />
              Live on StyleSlot:
            </span>

            {loading ? (
              <span className="inline-block h-7 w-32 animate-pulse rounded-full bg-surface" />
            ) : featuredSalons.length > 0 ? (
              featuredSalons.map((salon) => (
                <span
                  key={salon.salonCode}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-hairline bg-surface px-2.5 py-1 text-[11.5px] font-bold text-ink shadow-sm sm:px-3 sm:text-xs"
                >
                  <span className="truncate">{salon.name}</span>
                  {salon.city ? (
                    <span className="hidden items-center gap-0.5 text-[11px] font-medium text-ink-muted sm:inline-flex">
                      <MapPin size={10} className="text-brand" />
                      {salon.city}
                    </span>
                  ) : null}
                  <span className="shrink-0 rounded bg-tint px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-brand-text">
                    #{salon.salonCode}
                  </span>
                </span>
              ))
            ) : null}

            <RegisterCtaLink className="inline-flex items-center gap-1 rounded-full border border-mintborder bg-tint px-3 py-1 text-[11.5px] font-bold text-brand-text transition hover:bg-brand hover:text-white sm:text-xs">
              Add your salon <ArrowRight size={12} />
            </RegisterCtaLink>
          </div>
        </div>
      </div>
    </section>
  );
}
