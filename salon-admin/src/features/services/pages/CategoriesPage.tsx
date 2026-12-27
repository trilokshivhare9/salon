import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  FolderKanban,
  Loader2,
  Plus,
  RefreshCw,
  Scissors,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '@/features/auth/hooks';
import { useDeskRealtime } from '@/features/desk/hooks/useDeskRealtime';
import { useServicesCatalog } from '@/features/services/hooks/useServicesData';
import { useServicesMutations } from '@/features/services/hooks/useServicesMutations';
import {
  guessCategoryIcon,
  SALON_CATEGORY_ICONS,
} from '@/features/services/utils/category-icons';
import {
  buildCategoryOverviews,
  getMissingDefaultCategories,
  POPULAR_CATEGORY_PRESETS,
  type EnrichedCategoryOverview,
} from '@/features/services/utils/service-filters';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { CategoryOverviewCard } from '@/features/services/components/CategoryOverviewCard';
import { ServiceFormModal } from '@/features/services/components/ServiceFormModal';
import { ServiceIconBadge } from '@/features/services/components/ServiceIconBadge';

export function CategoriesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  useDeskRealtime(user?.salonId);

  const { servicesQuery, categoriesQuery, staffQuery } = useServicesCatalog();
  const mutations = useServicesMutations();

  const [mobileCreateOpen, setMobileCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newIcon, setNewIcon] = useState('✂️');
  const [iconManuallyPicked, setIconManuallyPicked] = useState(false);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);

  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [targetCatForService, setTargetCatForService] =
    useState<EnrichedCategoryOverview | null>(null);

  const services = useMemo(
    () => servicesQuery.data ?? [],
    [servicesQuery.data],
  );
  const categories = useMemo(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data],
  );
  const staff = useMemo(() => staffQuery.data ?? [], [staffQuery.data]);

  const overviews = useMemo(
    () => buildCategoryOverviews(categories, services),
    [categories, services],
  );

  const existingNameSet = useMemo(
    () => new Set(overviews.map((c) => c.name.trim().toLowerCase())),
    [overviews],
  );

  const availablePresets = useMemo(
    () =>
      POPULAR_CATEGORY_PRESETS.filter(
        (p) => !existingNameSet.has(p.name.toLowerCase()),
      ),
    [existingNameSet],
  );

  const missingDefaults = useMemo(
    () => getMissingDefaultCategories(overviews.map((c) => c.name)),
    [overviews],
  );

  const emptyCategoriesCount = overviews.filter(
    (c) => c.services.length === 0,
  ).length;

  if (!user?.salon) return null;
  const salonSlug = user.salon.slug;
  const showCreateCard = mobileCreateOpen || overviews.length === 0;

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newName.trim();
    if (!clean) return;
    await mutations.createCategoryMutation.mutateAsync({
      name: clean,
      icon: newIcon,
    });
    setNewName('');
    setNewIcon('✂️');
    setIconManuallyPicked(false);
    setIconPickerOpen(false);
    setMobileCreateOpen(false);
  };

  const handleQuickPreset = async (preset: { name: string; icon: string }) => {
    await mutations.createCategoryMutation.mutateAsync({
      name: preset.name,
      icon: preset.icon,
    });
  };

  const handleSeedDefaults = async () => {
    if (missingDefaults.length === 0) return;
    await mutations.seedDefaultCategoriesMutation.mutateAsync(
      missingDefaults.map((d) => ({ name: d.name, icon: d.icon })),
    );
  };

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      {/* Top Bar — Single non-wrapping row on mobile & desktop */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(`/admin/${salonSlug}/services`)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-hairline bg-surface text-ink shadow-sm transition hover:border-mintborder hover:bg-tint"
            aria-label="Back to services menu"
          >
            <ArrowLeft size={16} />
          </button>

          <div className="min-w-0">
            <h1 className="truncate text-lg font-extrabold tracking-tight text-ink sm:text-2xl">
              Menu Categories
            </h1>
            <p className="mt-0.5 hidden truncate text-sm text-ink-secondary sm:block">
              Organize service sections shown on your WhatsApp booking menu
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {overviews.length > 0 ? (
            <Button
              size="sm"
              variant={mobileCreateOpen ? 'secondary' : 'primary'}
              onClick={() => setMobileCreateOpen((v) => !v)}
              className="h-9 px-2.5 sm:hidden"
            >
              {mobileCreateOpen ? <X size={14} /> : <Plus size={14} />}
              <span>{mobileCreateOpen ? 'Close' : 'Add'}</span>
            </Button>
          ) : null}

          <button
            type="button"
            disabled={categoriesQuery.isFetching || servicesQuery.isFetching}
            onClick={() => {
              void categoriesQuery.refetch();
              void servicesQuery.refetch();
            }}
            aria-label="Refresh categories"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-hairline bg-surface text-xs font-bold text-ink shadow-sm transition hover:border-brand hover:text-brand disabled:opacity-55 sm:w-auto sm:px-3"
          >
            <RefreshCw
              size={14}
              className={
                categoriesQuery.isFetching || servicesQuery.isFetching
                  ? 'animate-spin text-brand'
                  : ''
              }
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* Compact 3-Metric Strip (short crisp labels on mobile, no "..." truncation) */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="min-w-0 rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/10 via-surface to-surface px-2.5 py-2 shadow-sm sm:p-3.5">
          <div className="flex items-center justify-between text-[9.5px] font-bold uppercase tracking-wider text-ink-muted sm:text-[10.5px]">
            <span className="truncate">Categories</span>
            <FolderKanban
              size={13}
              className="hidden text-indigo-500 sm:block"
            />
          </div>
          <div className="mt-0.5 text-lg font-extrabold tabular-nums leading-tight text-indigo-600 dark:text-indigo-400 sm:mt-1 sm:text-2xl">
            {overviews.length}
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-emerald-500/10 via-surface to-surface px-2.5 py-2 shadow-sm sm:p-3.5">
          <div className="flex items-center justify-between text-[9.5px] font-bold uppercase tracking-wider text-ink-muted sm:text-[10.5px]">
            <span className="sm:hidden">Services</span>
            <span className="hidden truncate sm:inline">Assigned Services</span>
            <Scissors size={13} className="hidden text-emerald-500 sm:block" />
          </div>
          <div className="mt-0.5 text-lg font-extrabold tabular-nums leading-tight text-emerald-600 dark:text-emerald-400 sm:mt-1 sm:text-2xl">
            {services.length}
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/10 via-surface to-surface px-2.5 py-2 shadow-sm sm:p-3.5">
          <div className="flex items-center justify-between text-[9.5px] font-bold uppercase tracking-wider text-ink-muted sm:text-[10.5px]">
            <span className="sm:hidden">Empty</span>
            <span className="hidden truncate sm:inline">Empty Sections</span>
            <AlertCircle size={13} className="hidden text-amber-500 sm:block" />
          </div>
          <div
            className={`mt-0.5 text-lg font-extrabold tabular-nums leading-tight sm:mt-1 sm:text-2xl ${
              emptyCategoriesCount > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-ink'
            }`}
          >
            {emptyCategoriesCount}
          </div>
        </div>
      </div>

      {/* Category Creation Card — Always open on tablet/desktop; toggleable on mobile via "+ Add" so category cards stay visible */}
      <Card
        className={`p-3 sm:p-4 ${
          showCreateCard ? 'block' : 'hidden sm:block'
        }`}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-ink sm:text-sm">
              Create New Category
            </h2>
            <p className="hidden text-[11px] text-ink-muted sm:block">
              Type a name below, or tap any quick preset chip to add in one click
            </p>
          </div>
        </div>

        <form
          onSubmit={handleCreateCategory}
          className="flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              onClick={() => setIconPickerOpen((v) => !v)}
              title="Tap to customize icon"
              className="shrink-0 transition hover:scale-105"
            >
              <ServiceIconBadge
                categoryName={newName}
                explicitIcon={iconManuallyPicked ? newIcon : undefined}
                size="md"
              />
            </button>

            <input
              type="text"
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                if (!iconManuallyPicked) {
                  setNewIcon(guessCategoryIcon(e.target.value));
                }
              }}
              placeholder="e.g. Beard & Shave, Facial, Bridal..."
              maxLength={50}
              className="h-9 min-w-0 flex-1 rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold text-ink outline-none focus:border-brand sm:h-10 sm:text-sm"
            />
          </div>

          <Button
            type="submit"
            size="sm"
            loading={mutations.createCategoryMutation.isPending}
            disabled={!newName.trim()}
            className="h-9 shrink-0 sm:h-10"
          >
            <Plus size={14} /> Create Category
          </Button>
        </form>

        {iconPickerOpen ? (
          <div className="mt-2.5 rounded-xl border border-mintborder bg-canvas p-2.5">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-ink-muted">
              <span>Pick a custom emoji icon (optional)</span>
              <button
                type="button"
                onClick={() => setIconPickerOpen(false)}
                className="text-brand-text hover:underline"
              >
                Done
              </button>
            </div>
            <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-12">
              {SALON_CATEGORY_ICONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    setNewIcon(emoji);
                    setIconManuallyPicked(true);
                    setIconPickerOpen(false);
                  }}
                  className={`flex h-8 items-center justify-center rounded-lg border text-base transition hover:scale-105 ${
                    newIcon === emoji
                      ? 'border-brand bg-tint'
                      : 'border-hairline bg-surface'
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {availablePresets.length > 0 ? (
          <div className="mt-2.5 border-t border-hairline/70 pt-2">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 text-[10.5px] font-bold text-ink-muted">
                <Sparkles size={11} className="text-brand" />
                <span>One-Tap Quick Add:</span>
              </div>

              {missingDefaults.length > 0 ? (
                <button
                  type="button"
                  disabled={mutations.seedDefaultCategoriesMutation.isPending}
                  onClick={() => void handleSeedDefaults()}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700 transition hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-300"
                >
                  {mutations.seedDefaultCategoriesMutation.isPending ? (
                    <Loader2 size={10} className="animate-spin" />
                  ) : (
                    <Plus size={10} />
                  )}
                  Add {missingDefaults.length} Default Categor
                  {missingDefaults.length === 1 ? 'y' : 'ies'}
                </button>
              ) : null}
            </div>
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap">
              {availablePresets.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  disabled={
                    mutations.createCategoryMutation.isPending ||
                    mutations.seedDefaultCategoriesMutation.isPending
                  }
                  onClick={() => void handleQuickPreset(preset)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-hairline bg-canvas px-2.5 py-1 text-[11px] font-bold text-ink transition hover:border-mintborder hover:bg-tint hover:text-brand-text disabled:opacity-50"
                >
                  <span>{preset.icon}</span>
                  <span>+ {preset.name}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </Card>

      {/* Categories Overview Grid */}
      {categoriesQuery.isLoading || servicesQuery.isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-hairline bg-surface py-14 text-xs font-semibold text-ink-muted">
          <Loader2 size={18} className="animate-spin text-brand" />
          Loading salon categories &amp; services...
        </div>
      ) : overviews.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No categories created yet"
          description="Tap any quick preset above or type a category name to start organizing your menu."
        />
      ) : (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-3 xl:grid-cols-3">
          {overviews.map((cat) => (
            <CategoryOverviewCard
              key={cat.id}
              category={cat}
              salonSlug={salonSlug}
              busy={
                mutations.updateCategoryMutation.isPending ||
                mutations.deleteCategoryMutation.isPending
              }
              onViewServices={(categoryName) =>
                navigate(
                  `/admin/${salonSlug}/services?category=${encodeURIComponent(
                    categoryName,
                  )}`,
                )
              }
              onAddServiceInCategory={(chosen) => {
                setTargetCatForService(chosen);
                setServiceModalOpen(true);
              }}
              onUpdateCategory={(id, payload) =>
                mutations.updateCategoryMutation.mutateAsync({ id, payload })
              }
              onDeleteCategory={(id) =>
                mutations.deleteCategoryMutation.mutateAsync(id)
              }
            />
          ))}
        </div>
      )}

      <ServiceFormModal
        open={serviceModalOpen}
        editingService={null}
        categories={categories}
        staff={staff}
        defaultCategoryId={
          targetCatForService?.isConfiguredRecord
            ? targetCatForService.id
            : undefined
        }
        defaultCategoryName={targetCatForService?.name}
        submitting={mutations.createServiceMutation.isPending}
        onClose={() => {
          setServiceModalOpen(false);
          setTargetCatForService(null);
        }}
        onSubmit={(payload) =>
          mutations.createServiceMutation.mutateAsync(payload)
        }
      />
    </div>
  );
}
