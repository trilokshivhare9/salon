import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { EnrichedCategoryOverview } from '@/features/services/utils/service-filters';
import { formatCategoryDisplayName } from '@/features/services/utils/service-filters';
import { SALON_CATEGORY_ICONS } from '@/features/services/utils/category-icons';
import { Button } from '@/components/ui/Button';
import { ServiceIconBadge } from '@/features/services/components/ServiceIconBadge';

interface CategoryOverviewCardProps {
  category: EnrichedCategoryOverview;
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
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen]);

  const serviceCount = category.services.length;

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
      className={`relative min-w-0 rounded-[22px] border border-hairline bg-surface px-3 py-2.5 shadow-sm transition hover:border-mintborder sm:px-3.5 sm:py-3 ${
        menuOpen ? 'z-20' : ''
      }`}
    >
      {editing ? (
        <form onSubmit={handleSaveEdit} className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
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
              <X size={14} />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIconTrayOpen((v) => !v)}
              title="Pick category icon"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-mintborder bg-tint text-lg"
            >
              {editIcon}
            </button>
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              maxLength={50}
              className="h-9 min-w-0 flex-1 rounded-2xl border border-hairline bg-canvas px-3 text-xs font-bold text-ink outline-none focus:border-brand"
            />
          </div>

          {iconTrayOpen ? (
            <div className="grid grid-cols-8 gap-1 rounded-2xl border border-hairline bg-canvas p-2">
              {SALON_CATEGORY_ICONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    setEditIcon(emoji);
                    setIconTrayOpen(false);
                  }}
                  className={`flex h-8 items-center justify-center rounded-xl border text-base ${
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
              className="rounded-full"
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
              className="rounded-full"
            >
              <Check size={13} /> Save
            </Button>
          </div>
        </form>
      ) : confirmDelete ? (
        <div className="space-y-2 py-0.5">
          <div className="text-xs font-extrabold text-ink sm:text-sm">
            Delete &ldquo;{formatCategoryDisplayName(category.name)}&rdquo;?
          </div>
          <p className="text-[11.5px] leading-snug text-ink-secondary">
            {serviceCount > 0
              ? `Its ${serviceCount} service(s) stay safe on your menu.`
              : 'This empty category will be removed.'}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              variant="secondary"
              className="rounded-full"
              onClick={() => setConfirmDelete(false)}
            >
              Keep
            </Button>
            <Button
              size="sm"
              variant="danger"
              loading={busy}
              className="rounded-full"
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
        <div className="flex items-center justify-between gap-2">
          {/* Clickable Left: Emoji + Category Name + Total Services */}
          <button
            type="button"
            onClick={() => onViewServices(category.name)}
            className="group flex min-w-0 flex-1 items-center gap-2.5 text-left focus:outline-none"
          >
            <ServiceIconBadge
              categoryName={category.name}
              explicitIcon={category.icon}
              className="h-9 w-9 rounded-2xl sm:h-10 sm:w-10"
            />
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-[13.5px] font-extrabold text-ink transition-colors group-hover:text-brand-text sm:text-[14.5px]">
                {formatCategoryDisplayName(category.name)}
              </h3>
              <div className="mt-0.5 inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums text-ink-muted">
                <span
                  className={
                    serviceCount > 0 ? 'font-bold text-brand-text' : ''
                  }
                >
                  {serviceCount} {serviceCount === 1 ? 'service' : 'services'}
                </span>
                <ChevronRight
                  size={12}
                  className="text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand-text"
                />
              </div>
            </div>
          </button>

          {/* Clean Pill Action + Overflow Menu */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onAddServiceInCategory(category)}
              aria-label={`Add service to ${category.name}`}
              title={`Add service to ${category.name}`}
              className="inline-flex h-8 items-center gap-1 rounded-full border border-mintborder bg-tint px-2.5 text-[11px] font-bold text-brand-text transition hover:bg-brand hover:text-white active:scale-95"
            >
              <Plus size={12} />
              <span>Add</span>
            </button>

            {category.isConfiguredRecord ? (
              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-label={`More actions for ${category.name}`}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition ${
                    menuOpen
                      ? 'border-mintborder bg-tint text-brand-text'
                      : 'border-hairline bg-canvas text-ink-secondary hover:border-mintborder hover:text-ink'
                  }`}
                >
                  <MoreVertical size={14} />
                </button>

                {menuOpen ? (
                  <div
                    role="menu"
                    className="absolute right-0 top-full z-30 mt-1.5 w-36 overflow-hidden rounded-2xl border border-hairline bg-surface p-1 shadow-xl"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        setEditName(category.name);
                        setEditIcon(category.icon);
                        setEditing(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold text-ink transition hover:bg-canvas"
                    >
                      <Pencil size={12} className="text-ink-secondary" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        setConfirmDelete(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-400"
                    >
                      <Trash2 size={12} />
                      <span>Delete</span>
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
