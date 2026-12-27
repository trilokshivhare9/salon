import { useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { ServiceCategoryRecord } from '@/features/services/types';
import {
  guessCategoryIcon,
  SALON_CATEGORY_ICONS,
} from '@/features/services/utils/category-icons';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { ServiceIconBadge } from '@/features/services/components/ServiceIconBadge';

interface CategoriesManagerModalProps {
  open: boolean;
  categories: ServiceCategoryRecord[];
  busy?: boolean;
  onClose: () => void;
  onCreate: (payload: { name: string; icon: string }) => Promise<unknown>;
  onUpdate: (
    id: string,
    payload: { name?: string; icon?: string },
  ) => Promise<unknown>;
  onDelete: (id: string) => Promise<unknown>;
}

export function CategoriesManagerModal({
  open,
  categories,
  busy = false,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}: CategoriesManagerModalProps) {
  const [newName, setNewName] = useState('');
  const [newIcon, setNewIcon] = useState('✂️');
  const [iconManuallyPicked, setIconManuallyPicked] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<'new' | 'edit' | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editIcon, setEditIcon] = useState('✂️');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleNewNameChange = (val: string) => {
    setNewName(val);
    if (!iconManuallyPicked) {
      setNewIcon(guessCategoryIcon(val));
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newName.trim();
    if (!clean) return;
    await onCreate({ name: clean, icon: newIcon });
    setNewName('');
    setNewIcon('✂️');
    setIconManuallyPicked(false);
    setPickerTarget(null);
  };

  const handleSaveEdit = async (id: string) => {
    const clean = editName.trim();
    if (!clean) return;
    await onUpdate(id, { name: clean, icon: editIcon });
    setEditingId(null);
    setPickerTarget(null);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Manage Service Categories"
      subtitle="Organize your WhatsApp booking menu and rate-card sections"
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        {/* Inline Create Category Row */}
        <form
          onSubmit={handleCreate}
          className="flex items-center gap-2 rounded-2xl border border-hairline bg-canvas p-2"
        >
          <button
            type="button"
            onClick={() =>
              setPickerTarget((prev) => (prev === 'new' ? null : 'new'))
            }
            title="Pick category icon"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-mintborder bg-tint text-lg transition hover:scale-105"
          >
            {newIcon}
          </button>

          <input
            type="text"
            value={newName}
            onChange={(e) => handleNewNameChange(e.target.value)}
            placeholder="e.g. Hair Coloring, Bridal, Spa..."
            maxLength={50}
            className="h-9 min-w-0 flex-1 rounded-xl border border-hairline bg-surface px-3 text-xs font-semibold text-ink outline-none focus:border-brand"
          />

          <Button
            type="submit"
            size="sm"
            loading={busy}
            disabled={!newName.trim()}
            className="h-9 shrink-0 px-3"
          >
            <Plus size={14} /> Add
          </Button>
        </form>

        {/* Emoji Picker Tray (Zero Clipping) */}
        {pickerTarget ? (
          <div className="rounded-2xl border border-mintborder bg-canvas p-3">
            <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-ink-muted">
              <span>Choose an icon</span>
              <button
                type="button"
                onClick={() => setPickerTarget(null)}
                className="text-ink-secondary hover:text-ink"
              >
                Done
              </button>
            </div>
            <div className="grid grid-cols-8 gap-1.5">
              {SALON_CATEGORY_ICONS.map((emoji) => {
                const selected =
                  (pickerTarget === 'new' ? newIcon : editIcon) === emoji;
                return (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      if (pickerTarget === 'new') {
                        setNewIcon(emoji);
                        setIconManuallyPicked(true);
                      } else {
                        setEditIcon(emoji);
                      }
                      setPickerTarget(null);
                    }}
                    className={`flex h-9 items-center justify-center rounded-xl border text-lg transition hover:scale-105 ${
                      selected
                        ? 'border-brand bg-tint shadow-sm'
                        : 'border-hairline bg-surface'
                    }`}
                  >
                    {emoji}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Existing Categories List */}
        {categories.length === 0 ? (
          <p className="rounded-xl border border-dashed border-hairline bg-canvas py-8 text-center text-xs text-ink-muted">
            No custom categories yet. Create your first section above!
          </p>
        ) : (
          <div className="space-y-2">
            {categories.map((cat) => {
              const isEditing = editingId === cat.id;
              const isDeleting = confirmDeleteId === cat.id;

              return (
                <div
                  key={cat.id}
                  className="rounded-xl border border-hairline bg-canvas/80 p-2.5"
                >
                  {isEditing ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setPickerTarget((prev) =>
                            prev === 'edit' ? null : 'edit',
                          )
                        }
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-mintborder bg-surface text-lg"
                      >
                        {editIcon}
                      </button>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        maxLength={50}
                        className="h-9 min-w-0 flex-1 rounded-xl border border-hairline bg-surface px-2.5 text-xs font-bold text-ink outline-none focus:border-brand"
                      />
                      <button
                        type="button"
                        disabled={busy || !editName.trim()}
                        onClick={() => void handleSaveEdit(cat.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white"
                        aria-label="Save category"
                      >
                        <Check size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setPickerTarget(null);
                        }}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-hairline bg-surface text-ink-muted"
                        aria-label="Cancel edit"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ) : isDeleting ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-ink">
                        Delete &ldquo;{cat.name}&rdquo;? Existing services stay safe.
                      </span>
                      <div className="flex gap-1.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Keep
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          loading={busy}
                          onClick={async () => {
                            await onDelete(cat.id);
                            setConfirmDeleteId(null);
                          }}
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ServiceIconBadge
                          size="sm"
                          categoryName={cat.name}
                          explicitIcon={cat.icon}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-extrabold text-ink sm:text-sm">
                            {cat.name}
                          </div>
                          <div className="text-[10.5px] font-medium text-ink-muted">
                            {cat.servicesCount} service
                            {cat.servicesCount === 1 ? '' : 's'}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(cat.id);
                            setEditName(cat.name);
                            setEditIcon(cat.icon);
                            setConfirmDeleteId(null);
                          }}
                          aria-label={`Edit ${cat.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-hairline bg-surface text-ink-secondary hover:border-mintborder hover:text-ink"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(cat.id)}
                          aria-label={`Delete ${cat.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-hairline bg-surface text-red-500 hover:border-red-500/40 hover:bg-red-500/10"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
