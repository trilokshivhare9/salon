import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { EnrichedCategoryOverview } from '@/features/services/utils/service-filters';
import { formatCategoryDisplayName } from '@/features/services/utils/service-filters';
import { SALON_CATEGORY_ICONS } from '@/features/services/utils/category-icons';
import { resolveServiceVisual } from '@/features/services/utils/service-visuals';
import { Button } from '@/components/ui/Button';
import { ServiceIconBadge } from '@/features/services/components/ServiceIconBadge';

interface CategoryOverviewCardProps {
  category: EnrichedCategoryOverview;
  salonSlug: string;
  busy?: boolean;
  onViewServices: (categoryName: string) => void;
  onAddServiceInCategory: (category: EnrichedCategoryOverview) => void;
  onUpdateCategory: (
    id: string,
    payload: { name?: string; icon?: string },
  ) => Promise<unknown>;
  onDeleteCategory: (id: string) => Promise<unknown>;
}

export function CategoryOverviewCard({
  category,
  salonSlug,
  busy = false,
  onViewServices,
  onAddServiceInCategory,
  onUpdateCategory,
  onDeleteCategory,
}: CategoryOverviewCardProps) {
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(category.name);
  const [editIcon, setEditIcon] = useState(category.icon);
  const [iconTrayOpen, setIconTrayOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const visual = resolveServiceVisual(category.name, '', category.icon);
  const hasServices = category.services.length > 0;
  const previewServices = category.services.slice(0, 3);
  const extraCount = category.services.length - previewServices.length;

  const priceRangeText =
    category.minPrice === null
      ? 'No pricing yet'
      : category.minPrice === category.maxPrice
        ? `₹${category.minPrice.toLocaleString('en-IN')}`
        : `₹${category.minPrice.toLocaleString('en-IN')} – ₹${(category.maxPrice ?? 0).toLocaleString('en-IN')}`;

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = editName.trim();
    if (!clean) return;
    await onUpdateCategory(category.id, { name: clean, icon: editIcon });
    setEditing(false);
    setIconTrayOpen(false);
  };

  return (
    <div
      className={`flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border p-3.5 shadow-sm transition hover:border-mintborder hover:shadow-md sm:p-4 ${
        hasServices
          ? `border-hairline bg-surface ${visual.cardBorderAccent}`
          : 'border-amber-500/45 border-l-4 border-l-amber-500 bg-gradient-to-br from-amber-500/[0.06] via-surface to-surface'
      }`}
    >
      {editing ? (
        <form onSubmit={handleSaveEdit} className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
              Edit Category
            </span>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setIconTrayOpen(false);
              }}
              className="text-ink-muted hover:text-ink"
              aria-label="Cancel edit"
            >
              <X size={15} />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIconTrayOpen((v) => !v)}
              title="Pick category icon"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-mintborder bg-tint text-lg"
            >
              {editIcon}
            </button>
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              maxLength={50}
              className="h-10 min-w-0 flex-1 rounded-xl border border-hairline bg-canvas px-3 text-xs font-bold text-ink outline-none focus:border-brand"
            />
          </div>

          {iconTrayOpen ? (
            <div className="grid grid-cols-8 gap-1 rounded-xl border border-hairline bg-canvas p-2">
              {SALON_CATEGORY_ICONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    setEditIcon(emoji);
                    setIconTrayOpen(false);
                  }}
                  className={`flex h-8 items-center justify-center rounded-lg border text-base ${
                    editIcon === emoji
                      ? 'border-brand bg-tint'
                      : 'border-transparent bg-surface hover:border-hairline'
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          ) : null}

          <div className="flex justify-end gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                setEditing(false);
                setIconTrayOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              loading={busy}
              disabled={!editName.trim()}
            >
              <Check size={13} /> Save
            </Button>
          </div>
        </form>
      ) : confirmDelete ? (
        <div className="space-y-3 py-2">
          <div className="text-sm font-extrabold text-ink">
            Delete &ldquo;{formatCategoryDisplayName(category.name)}&rdquo;?
          </div>
          <p className="text-xs leading-snug text-ink-secondary">
            {category.services.length > 0
              ? `Its ${category.services.length} service(s) will stay safe on your menu cleanly without losing history.`
              : 'This empty category section will be removed.'}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setConfirmDelete(false)}
            >
              Keep
            </Button>
            <Button
              size="sm"
              variant="danger"
              loading={busy}
              onClick={async () => {
                await onDeleteCategory(category.id);
                setConfirmDelete(false);
              }}
            >
              Delete
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="min-w-0">
            {/* Header Row */}
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <ServiceIconBadge
                  categoryName={category.name}
                  explicitIcon={category.icon}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-extrabold text-ink sm:text-[15px]">
                    {formatCategoryDisplayName(category.name)}
                  </h3>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                    <span className="font-bold tabular-nums text-ink-secondary">
                      {category.services.length} service
                      {category.services.length === 1 ? '' : 's'}
                    </span>
                    <span>•</span>
                    <span className="tabular-nums">{priceRangeText}</span>
                    {category.menuSharePct > 0 ? (
                      <>
                        <span>•</span>
                        <span>{category.menuSharePct}% of menu</span>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>

              {category.isConfiguredRecord ? (
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditName(category.name);
                      setEditIcon(category.icon);
                      setEditing(true);
                    }}
                    aria-label={`Edit ${category.name}`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-hairline bg-canvas text-ink-secondary transition hover:border-mintborder hover:text-ink"
                  >
                    <Pencil size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    aria-label={`Delete ${category.name}`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-hairline bg-canvas text-red-500 transition hover:border-red-500/40 hover:bg-red-500/10"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ) : null}
            </div>

            {/* Assigned Services Preview */}
            <div className="mt-3">
              {hasServices ? (
                <div className="flex flex-wrap gap-1.5">
                  {previewServices.map((svc) => (
                    <Link
                      key={svc.id}
                      to={`/admin/${salonSlug}/services/${svc.id}`}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-hairline bg-canvas px-2 py-1 text-[11px] font-semibold text-ink transition hover:border-mintborder hover:bg-tint/40"
                    >
                      <span className="max-w-[140px] truncate">{svc.name}</span>
                      <span className="shrink-0 font-extrabold tabular-nums text-brand-text">
                        ₹{svc.price}
                      </span>
                    </Link>
                  ))}
                  {extraCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => onViewServices(category.name)}
                      className="inline-flex items-center rounded-lg border border-dashed border-mintborder bg-tint/50 px-2 py-1 text-[11px] font-bold text-brand-text hover:bg-tint"
                    >
                      +{extraCount} more
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-amber-500/40 bg-surface/80 px-3 py-2 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                  No services added in this section yet. Tap <strong>+ Add Service</strong> below.
                </div>
              )}
            </div>
          </div>

          {/* Simple Footer Actions */}
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-hairline/70 pt-2.5">
            <button
              type="button"
              onClick={() => onAddServiceInCategory(category)}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-mintborder bg-tint px-2.5 text-[11.5px] font-bold text-brand-text transition hover:bg-brand hover:text-white"
            >
              <Plus size={12} /> Add Service
            </button>

            <button
              type="button"
              onClick={() => onViewServices(category.name)}
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11.5px] font-bold text-ink-secondary transition hover:bg-canvas hover:text-ink"
            >
              View Menu <ArrowRight size={12} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
