import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Camera,
  Info,
  Loader2,
  Plus,
  Scissors,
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
} from '@/features/services/utils/service-filters';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { AiScannerModal } from '@/features/services/components/AiScannerModal';
import { ServiceFormModal } from '@/features/services/components/ServiceFormModal';
import { ServiceMenuCard } from '@/features/services/components/ServiceMenuCard';
import { ServicesFilterBar } from '@/features/services/components/ServicesFilterBar';
import { ServicesGuideModal } from '@/features/services/components/ServicesGuideModal';
import {
  ServicesKpiStrip,
  type ServicesMenuSummaryMeta,
} from '@/features/services/components/ServicesKpiStrip';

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

  const bookingStats = useMemo(
    () =>
      summaryQuery.data ?? {
        countsByServiceId: {},
        topServiceIds: new Set<string>(),
      },
    [summaryQuery.data],
  );

  const menuSummary: ServicesMenuSummaryMeta = useMemo(() => {
    let totalBookings = 0;
    let totalRevenue = 0;
    let totalPrice = 0;
    let topService: ServicesMenuSummaryMeta['topService'] = null;

    for (const svc of services) {
      totalPrice += svc.price;
      const stat = bookingStats.countsByServiceId[svc.id];
      const count = stat?.bookings ?? 0;
      totalBookings += count;
      totalRevenue += stat?.completedRevenue ?? 0;
      if (
        count > 0 &&
        (!topService ||
          count > topService.bookings ||
          (count === topService.bookings &&
            bookingStats.topServiceIds.has(svc.id) &&
            !bookingStats.topServiceIds.has(topService.record.id)))
      ) {
        topService = { record: svc, bookings: count };
      }
    }

    return {
      totalBookings,
      totalRevenue,
      avgPrice: services.length > 0 ? Math.round(totalPrice / services.length) : 0,
      topService,
    };
  }, [services, bookingStats]);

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
    <div className="min-w-0 space-y-2 sm:space-y-4">
      {/* Header Toolbar — crisp native single-row layout on mobile, full action bar on desktop */}
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="truncate text-[16.5px] font-extrabold tracking-tight text-ink sm:text-2xl">
                Services &amp; Menu
              </h1>
              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                aria-label="Menu and pricing guide"
                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-sky-500/35 bg-sky-500/12 text-sky-600 transition hover:bg-sky-500/20 dark:text-sky-300 sm:hidden"
              >
                <Info size={11} />
              </button>
            </div>
            <p className="mt-0.5 hidden truncate text-sm text-ink-secondary sm:block">
              Pricing, categories, durations &amp; AI rate-card scanner
            </p>
          </div>
        </div>

        {/* Mobile Primary Header Controls (Scan Menu AI + Add Service CTA) */}
        <div className="flex shrink-0 items-center gap-1.5 sm:hidden">
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            aria-label="Scan menu with AI"
            className="inline-flex h-[34px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-indigo-500/40 bg-gradient-to-r from-indigo-500/15 to-violet-500/10 px-2.5 text-[11.5px] font-bold text-indigo-700 shadow-sm transition hover:border-indigo-500 dark:text-indigo-300"
          >
            <Camera size={13} />
            <span>Scan</span>
          </button>

          <button
            type="button"
            onClick={() => openAddServiceModal()}
            className="inline-flex h-[34px] items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-brand px-3 text-[11.5px] font-bold text-white shadow-sm transition hover:bg-brand-hover"
          >
            <Plus size={13} />
            <span>Add</span>
          </button>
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
        </div>
      </div>

      {/* 4 Clickable Multi-Color KPI Cards */}
      <ServicesKpiStrip
        kpis={kpis}
        menuSummary={menuSummary}
        statusFilter={filters.statusFilter}
        onStatusFilterChange={(statusFilter) =>
          handleFiltersChange({ ...filters, statusFilter })
        }
        onOpenCategories={handleOpenCategoriesPage}
        onOpenTopService={handleOpenDetail}
      />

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
            onChange={handleFiltersChange}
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
