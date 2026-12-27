import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  Loader2,
  Search,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  CustomerDirectoryFilter,
  CustomerDirectorySort,
  CustomerRecord,
} from '@/features/bookings/types';
import {
  useCustomerMutations,
  useCustomersList,
} from '@/features/bookings/hooks/useCustomersData';
import { prepareSalonCustomer } from '@/features/bookings/data/client-crm-showcase';
import {
  computeDirectorySegmentCounts,
  filterAndSortClientDirectory,
} from '@/features/bookings/utils/client-loyalty';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ClientDirectoryCard } from '@/features/bookings/components/ClientDirectoryCard';

interface CustomersDirectoryTabProps {
  onSelectCustomer: (client: CustomerRecord) => void;
}

export function CustomersDirectoryTab({
  onSelectCustomer,
}: CustomersDirectoryTabProps) {
  const [searchInput, setSearchInput] = useState('');
  const [segmentFilter, setSegmentFilter] =
    useState<CustomerDirectoryFilter>('ALL');
  const [sortBy, setSortBy] = useState<CustomerDirectorySort>('HIGHLIGHTED');
  const [page, setPage] = useState(1);

  const customersQuery = useCustomersList({
    search: searchInput.trim(),
    segment: segmentFilter,
    sort: sortBy,
    page,
    limit: 50,
  });
  const mutations = useCustomerMutations();

  const enrichedCustomers = useMemo(
    () => (customersQuery.data?.data ?? []).map(prepareSalonCustomer),
    [customersQuery.data?.data],
  );

  const counts = useMemo(
    () => computeDirectorySegmentCounts(enrichedCustomers),
    [enrichedCustomers],
  );

  const visibleCustomers = useMemo(
    () =>
      filterAndSortClientDirectory(enrichedCustomers, {
        segment: segmentFilter,
        sortBy,
        searchQuery: searchInput,
      }),
    [enrichedCustomers, segmentFilter, sortBy, searchInput],
  );

  const meta = customersQuery.data?.meta;
  const serverSummary = meta?.summary;

  const SEGMENT_TILES: Array<{
    key: CustomerDirectoryFilter;
    label: string;
    subtitle: string;
    count: number;
    icon: typeof Users;
    iconBgClass: string;
    baseClass: string;
    activeClass: string;
    valueClass: string;
  }> = [
    {
      key: 'ALL',
      label: 'All Clients',
      subtitle: 'Total salon guests',
      count: serverSummary?.allCount ?? meta?.total ?? counts.ALL,
      icon: Users,
      iconBgClass: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
      baseClass:
        'border-sky-500/25 bg-gradient-to-br from-sky-500/10 via-surface to-surface hover:border-sky-500/55',
      activeClass:
        'border-sky-500 bg-gradient-to-br from-sky-500/20 via-surface to-surface ring-1 ring-sky-500/25',
      valueClass: 'text-ink',
    },
    {
      key: 'REPEAT',
      label: 'Repeat & VIP',
      subtitle: '2+ visits here',
      count: serverSummary?.repeatCount ?? counts.REPEAT,
      icon: Sparkles,
      iconBgClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
      baseClass:
        'border-emerald-500/25 bg-gradient-to-br from-emerald-500/10 via-surface to-surface hover:border-emerald-500/55',
      activeClass:
        'border-emerald-500 bg-gradient-to-br from-emerald-500/20 via-surface to-surface ring-1 ring-emerald-500/25',
      valueClass: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      key: 'ATTENTION',
      label: 'Needs Follow-Up',
      subtitle: 'Overdue or 1–2 strikes',
      count: serverSummary?.attentionCount ?? counts.ATTENTION,
      icon: AlertTriangle,
      iconBgClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
      baseClass:
        'border-amber-500/25 bg-gradient-to-br from-amber-500/10 via-surface to-surface hover:border-amber-500/55',
      activeClass:
        'border-amber-500 bg-gradient-to-br from-amber-500/20 via-surface to-surface ring-1 ring-amber-500/25',
      valueClass: 'text-amber-600 dark:text-amber-400',
    },
    {
      key: 'BLOCKED',
      label: 'Blocked (3+)',
      subtitle: 'Self-booking paused',
      count: serverSummary?.blockedCount ?? counts.BLOCKED,
      icon: ShieldAlert,
      iconBgClass: 'bg-red-500/15 text-red-600 dark:text-red-400',
      baseClass:
        'border-red-500/25 bg-gradient-to-br from-red-500/10 via-surface to-surface hover:border-red-500/55',
      activeClass:
        'border-red-500 bg-gradient-to-br from-red-500/20 via-surface to-surface ring-1 ring-red-500/25',
      valueClass: 'text-red-600 dark:text-red-400',
    },
  ];

  return (
    <div className="min-w-0 space-y-3.5 sm:space-y-4">
      {/* 4 Clean Multi-Color Gradient Filter Tiles */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        {SEGMENT_TILES.map((tile) => {
          const active = segmentFilter === tile.key;
          const Icon = tile.icon;
          return (
            <button
              key={tile.key}
              type="button"
              onClick={() => {
                setSegmentFilter(tile.key);
                setPage(1);
              }}
              className={`min-w-0 rounded-2xl border p-3 text-left shadow-sm transition sm:p-3.5 ${
                active ? tile.activeClass : tile.baseClass
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted sm:text-[10.5px]">
                <span className="truncate">{tile.label}</span>
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${tile.iconBgClass}`}
                >
                  <Icon size={13} />
                </span>
              </div>
              <div
                className={`mt-1 text-xl font-extrabold tabular-nums sm:text-2xl ${tile.valueClass}`}
              >
                {tile.count}
              </div>
              <div className="mt-0.5 truncate text-[10.5px] font-medium text-ink-muted">
                {tile.subtitle}
              </div>
            </button>
          );
        })}
      </div>

      {/* Search + Sort Controls */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search
            size={15}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted"
          />
          <input
            type="search"
            aria-label="Search salon customers"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name, phone, service or stylist..."
            className="h-10 w-full rounded-2xl border border-hairline bg-surface pl-9 pr-4 text-xs font-medium text-ink shadow-sm outline-none focus:border-brand sm:text-sm"
          />
        </div>

        <div className="relative shrink-0 sm:w-[205px]">
          <select
            aria-label="Sort salon clients"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as CustomerDirectorySort);
              setPage(1);
            }}
            className="h-10 w-full appearance-none rounded-2xl border border-hairline bg-surface pl-3.5 pr-8 text-xs font-bold text-ink shadow-sm outline-none focus:border-brand"
          >
            <option value="HIGHLIGHTED">Sort: Highlighted First</option>
            <option value="FREQUENT">Sort: Most Visits</option>
            <option value="SPEND">Sort: Highest Spend</option>
            <option value="RECENT">Sort: Last Visited</option>
            <option value="STRIKES">Sort: Strikes &amp; Blocked</option>
          </select>
          <ChevronDown
            size={14}
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted"
          />
        </div>
      </div>

      {customersQuery.isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-hairline bg-surface py-12 text-xs font-semibold text-ink-muted">
          <Loader2 size={18} className="animate-spin text-brand" />
          Loading salon client directory...
        </div>
      ) : customersQuery.isError ? (
        <EmptyState
          icon={ShieldAlert}
          title="Unable to load clients"
          description={
            customersQuery.error instanceof Error
              ? customersQuery.error.message
              : 'Please try refreshing the client directory.'
          }
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void customersQuery.refetch()}
            >
              Retry
            </Button>
          }
        />
      ) : visibleCustomers.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No clients match this filter"
          description="Try clearing your search or switching back to All Clients."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {visibleCustomers.map((client) => (
              <ClientDirectoryCard
                key={client.id}
                client={client}
                unblocking={mutations.unblockMutation.isPending}
                onOpenDetail={onSelectCustomer}
                onUnblock={(id) => mutations.unblockMutation.mutate(id)}
              />
            ))}
          </div>

          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between pt-2 text-xs text-ink-muted">
              <span>
                Page {meta.page} of {meta.totalPages}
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
        </>
      )}
    </div>
  );
}
