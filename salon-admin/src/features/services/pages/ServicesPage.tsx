import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  Info,
  Loader2,
  Plus,
  RefreshCw,
  Scissors,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '@/features/auth/hooks';
import { useDeskRealtime } from '@/features/desk/hooks/useDeskRealtime';
import type {
  ServiceRecord,
  ServicesFilterState,
} from '@/features/services/types';
import {
  useServicesBookingSummary,
  useServicesCatalog,
} from '@/features/services/hooks/useServicesData';
import { useServicesMutations } from '@/features/services/hooks/useServicesMutations';
import {
  computeServicesKpis,
  filterServices,
  formatCategoryDisplayName,
  groupServicesByCategory,
} from '@/features/services/utils/service-filters';
import { resolveServiceVisual } from '@/features/services/utils/service-visuals';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { AiScannerModal } from '@/features/services/components/AiScannerModal';
import { ServiceFormModal } from '@/features/services/components/ServiceFormModal';
import { ServiceIconBadge } from '@/features/services/components/ServiceIconBadge';
import { ServiceMenuCard } from '@/features/services/components/ServiceMenuCard';
import {
  ServicesFilterBar,
  type ServicesViewMode,
} from '@/features/services/components/ServicesFilterBar';
import { ServicesGuideModal } from '@/features/services/components/ServicesGuideModal';
import { ServicesKpiStrip } from '@/features/services/components/ServicesKpiStrip';

export function ServicesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  useDeskRealtime(user?.salonId);

  const { servicesQuery, categoriesQuery, staffQuery } = useServicesCatalog();
  const summaryQuery = useServicesBookingSummary();
  const mutations = useServicesMutations();

  const initialCategory = searchParams.get('category') || 'ALL';
  const [filters, setFilters] = useState<ServicesFilterState>({
    searchQuery: '',
    category: initialCategory,
    gender: 'ALL',
    statusFilter: 'ALL',
  });
  const [viewMode, setViewMode] = useState<ServicesViewMode>('grid');
  const [defaultCatForAdd, setDefaultCatForAdd] = useState<string | undefined>(
    undefined,
  );

  useEffect(() => {
    const paramCat = searchParams.get('category');
    if (paramCat && paramCat !== filters.category) {
      setFilters((prev) => ({ ...prev, category: paramCat }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const [formOpen, setFormOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceRecord | null>(
    null,
  );
  const [scannerOpen, setScannerOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const services = useMemo(
    () => servicesQuery.data ?? [],
    [servicesQuery.data],
  );
  const categories = useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data],
  );
  const staff = useMemo(() => staffQuery.data ?? [], [staffQuery.data]);

  const kpis = useMemo(
    () => computeServicesKpis(services, categories.length),
    [services, categories.length],
  );

  const filteredServices = useMemo(
    () => filterServices(services, filters),
    [services, filters],
  );

  const groupedSections = useMemo(
    () => groupServicesByCategory(filteredServices, categories),
    [filteredServices, categories],
  );

  const bookingStats = useMemo(
    () =>
      summaryQuery.data ?? {
        countsByServiceId: {},
        topServiceIds: new Set<string>(),
      },
    [summaryQuery.data],
  );

  const openAddServiceModal = (presetCategory?: string) => {
    setEditingService(null);
    setDefaultCatForAdd(
      presetCategory ??
        (filters.category !== 'ALL' ? filters.category : undefined),
    );
    setFormOpen(true);
  };

  const openQuickEditModal = (svc: ServiceRecord) => {
    setEditingService(svc);
    setFormOpen(true);
  };

  if (!user?.salon) return null;
  const salonSlug = user.salon.slug;

  const handleOpenDetail = (svc: ServiceRecord) => {
    navigate(`/admin/${salonSlug}/services/${svc.id}`);
  };

  const handleOpenCategoriesPage = () => {
    navigate(`/admin/${salonSlug}/services/categories`);
  };

  const handleFiltersChange = (next: ServicesFilterState) => {
    setFilters(next);
    if (searchParams.has('category') && next.category === 'ALL') {
      const copy = new URLSearchParams(searchParams);
      copy.delete('category');
      setSearchParams(copy, { replace: true });
    }
  };

  return (
    <div className="min-w-0 space-y-3.5 sm:space-y-4">
      {/* Header Toolbar — crisp native single-row layout on mobile, full action bar on desktop */}
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="truncate text-lg font-extrabold tracking-tight text-ink sm:text-2xl">
                Services &amp; Menu
              </h1>
              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                aria-label="Menu and pricing guide"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-sky-500/35 bg-sky-500/12 text-sky-600 transition hover:bg-sky-500/20 dark:text-sky-300 sm:hidden"
              >
                <Info size={13} />
              </button>
            </div>
            <p className="mt-0.5 hidden truncate text-sm text-ink-secondary sm:block">
              Pricing, categories, durations &amp; AI rate-card scanner
            </p>
          </div>
        </div>

        {/* Mobile Primary Header Controls (Refresh icon + Add Service CTA) */}
        <div className="flex shrink-0 items-center gap-1.5 sm:hidden">
          <button
            type="button"
            disabled={servicesQuery.isFetching}
            onClick={() => {
              void servicesQuery.refetch();
              void categoriesQuery.refetch();
              void summaryQuery.refetch();
            }}
            aria-label="Refresh services"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-hairline bg-surface text-ink-secondary shadow-sm transition hover:border-brand hover:text-brand disabled:opacity-55"
          >
            <RefreshCw
              size={15}
              className={
                servicesQuery.isFetching ? 'animate-spin text-brand' : ''
              }
            />
          </button>

          <Button
            size="sm"
            onClick={() => openAddServiceModal()}
            className="h-9 whitespace-nowrap rounded-xl px-3"
          >
            <Plus size={15} />
            <span>Add</span>
          </Button>
        </div>

        {/* Desktop Full Action Toolbar */}
        <div className="hidden shrink-0 items-center gap-2 sm:flex">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setScannerOpen(true)}
            className="whitespace-nowrap border-indigo-500/40 bg-gradient-to-r from-indigo-500/15 to-violet-500/10 text-indigo-700 hover:border-indigo-500 dark:text-indigo-300"
          >
            <Camera size={14} />
            <span>Scan Menu AI</span>
          </Button>

          <Button
            size="sm"
            onClick={() => openAddServiceModal()}
            className="whitespace-nowrap"
          >
            <Plus size={15} />
            <span>Add Service</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setGuideOpen(true)}
            aria-label="Menu and pricing guide"
            title="Understand categories, audiences & AI scanning"
            className="border-sky-500/35 bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
          >
            <Info size={14} />
            <span className="hidden md:inline">Guide</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            loading={servicesQuery.isFetching}
            onClick={() => {
              void servicesQuery.refetch();
              void categoriesQuery.refetch();
              void summaryQuery.refetch();
            }}
            aria-label="Refresh services"
          >
            <RefreshCw size={14} />
          </Button>
        </div>
      </div>

      {/* 4 Clickable Multi-Color KPI Cards */}
      <ServicesKpiStrip
        kpis={kpis}
        statusFilter={filters.statusFilter}
        onStatusFilterChange={(statusFilter) =>
          handleFiltersChange({ ...filters, statusFilter })
        }
        onOpenCategories={handleOpenCategoriesPage}
      />

      {/* Mobile Slim AI Scanner Quick-Action Card (replaces chunky side-by-side button clutter) */}
      {!servicesQuery.isLoading && !servicesQuery.isError && services.length > 0 ? (
        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="flex w-full items-center justify-between gap-2.5 rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-indigo-500/[0.11] via-surface to-violet-500/[0.08] px-3 py-2 text-left shadow-sm transition hover:border-indigo-500/50 active:scale-[0.99] sm:hidden"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
              <Camera size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-xs font-extrabold text-ink">
                  Scan Menu Card
                </span>
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-indigo-500/15 px-1.5 py-0 text-[9.5px] font-extrabold text-indigo-700 dark:text-indigo-300">
                  <Sparkles size={9} />
                  AI
                </span>
              </div>
              <p className="truncate text-[10.5px] font-medium text-ink-secondary">
                Snap a printed rate card to import items fast
              </p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-sm">
            Scan <ArrowRight size={11} />
          </span>
        </button>
      ) : null}

      {servicesQuery.isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-hairline bg-surface py-14 text-xs font-semibold text-ink-muted">
          <Loader2 size={18} className="animate-spin text-brand" />
          Loading salon menu &amp; categories...
        </div>
      ) : servicesQuery.isError ? (
        <EmptyState
          icon={Scissors}
          title="Unable to load services"
          description={
            servicesQuery.error instanceof Error
              ? servicesQuery.error.message
              : 'Please try refreshing.'
          }
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void servicesQuery.refetch()}
            >
              Retry
            </Button>
          }
        />
      ) : services.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-hairline bg-surface px-5 py-12 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-mintborder bg-tint text-2xl">
            ✂️
          </div>
          <h2 className="mt-3 text-base font-extrabold text-ink">
            No Services Added Yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-ink-secondary">
            Upload a photo of your physical rate card to let Gemini AI import your full menu in seconds, or add your first service manually.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <Button
              variant="secondary"
              onClick={() => setScannerOpen(true)}
              className="border-indigo-500/45 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300"
            >
              <Camera size={15} /> Scan Menu Card with AI
            </Button>
            <Button onClick={() => openAddServiceModal()}>
              <Plus size={15} /> Add Manually
            </Button>
          </div>
        </div>
      ) : (
        <>
          <ServicesFilterBar
            services={services}
            categories={categories}
            filters={filters}
            viewMode={viewMode}
            onChange={handleFiltersChange}
            onViewModeChange={setViewMode}
            onOpenCategories={handleOpenCategoriesPage}
          />

          {filteredServices.length === 0 ? (
            <EmptyState
              icon={Scissors}
              title="No services match these filters"
              description="Try clearing your search, category, or audience filter."
              action={
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    handleFiltersChange({
                      searchQuery: '',
                      category: 'ALL',
                      gender: 'ALL',
                      statusFilter: 'ALL',
                    })
                  }
                >
                  Reset Filters
                </Button>
              }
            />
          ) : viewMode === 'grouped' ? (
            <div className="space-y-4">
              {groupedSections.map((section) => {
                const visual = resolveServiceVisual(
                  section.name,
                  '',
                  section.icon,
                );
                return (
                  <section key={section.key} className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 rounded-2xl border border-hairline bg-surface/90 px-3 py-2 shadow-sm">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ServiceIconBadge
                          categoryName={section.name}
                          explicitIcon={section.icon}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h2 className="truncate text-xs font-extrabold uppercase tracking-wider text-ink sm:text-sm">
                              {formatCategoryDisplayName(section.name)}
                            </h2>
                            <span
                              className={`shrink-0 rounded-full border px-2 py-0 text-[10px] font-bold leading-4 ${visual.pillClass}`}
                            >
                              {section.services.length}{' '}
                              {section.services.length === 1 ? 'item' : 'items'}
                            </span>
                          </div>
                          {section.minPrice !== null ? (
                            <p className="text-[10.5px] font-semibold tabular-nums text-ink-muted">
                              {section.minPrice === section.maxPrice
                                ? `₹${section.minPrice.toLocaleString('en-IN')}`
                                : `₹${section.minPrice.toLocaleString('en-IN')} – ₹${section.maxPrice?.toLocaleString('en-IN')}`}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => openAddServiceModal(section.name)}
                        className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-mintborder bg-tint px-2 text-[11px] font-bold text-brand-text transition hover:bg-brand hover:text-white"
                      >
                        <Plus size={12} /> Add
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
                      {section.services.map((svc) => {
                        const stat = bookingStats.countsByServiceId[svc.id];
                        return (
                          <ServiceMenuCard
                            key={svc.id}
                            service={svc}
                            bookingCount={stat?.bookings ?? 0}
                            isTopBooked={bookingStats.topServiceIds.has(svc.id)}
                            busy={mutations.toggleStatusMutation.isPending}
                            onOpenDetail={handleOpenDetail}
                            onQuickEdit={openQuickEditModal}
                            onToggleStatus={(s) =>
                              void mutations.toggleStatusMutation.mutateAsync(
                                s.id,
                              )
                            }
                          />
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
              {filteredServices.map((svc) => {
                const stat = bookingStats.countsByServiceId[svc.id];
                return (
                  <ServiceMenuCard
                    key={svc.id}
                    service={svc}
                    bookingCount={stat?.bookings ?? 0}
                    isTopBooked={bookingStats.topServiceIds.has(svc.id)}
                    busy={mutations.toggleStatusMutation.isPending}
                    onOpenDetail={handleOpenDetail}
                    onQuickEdit={openQuickEditModal}
                    onToggleStatus={(s) =>
                      void mutations.toggleStatusMutation.mutateAsync(s.id)
                    }
                  />
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Modals */}
      <ServiceFormModal
        open={formOpen}
        editingService={editingService}
        existingServices={services}
        categories={categories}
        staff={staff}
        defaultCategoryName={defaultCatForAdd}
        submitting={
          mutations.createServiceMutation.isPending ||
          mutations.updateServiceMutation.isPending
        }
        onClose={() => {
          setFormOpen(false);
          setEditingService(null);
        }}
        onSubmit={(payload, editingId) =>
          editingId
            ? mutations.updateServiceMutation.mutateAsync({
                id: editingId,
                payload,
              })
            : mutations.createServiceMutation.mutateAsync(payload)
        }
      />

      <AiScannerModal
        open={scannerOpen}
        existingCategories={categories}
        scanning={mutations.scanAiMutation.isPending}
        importing={mutations.bulkImportMutation.isPending}
        onClose={() => setScannerOpen(false)}
        onScanImage={(imageBase64, mimeType) =>
          mutations.scanAiMutation.mutateAsync({ imageBase64, mimeType })
        }
        onBulkImport={(items) =>
          mutations.bulkImportMutation.mutateAsync(items)
        }
      />

      <ServicesGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
      />
    </div>
  );
}
