import { useEffect, useState } from 'react';
import { Sparkles, Users } from 'lucide-react';
import type { StaffMember } from '@/features/desk/types';
import type {
  ServiceCategoryRecord,
  ServiceRecord,
  ServiceTargetGender,
} from '@/features/services/types';
import {
  serviceFormSchema,
  type ServiceFormInput,
} from '@/features/services/schemas';
import {
  buildDefaultServiceDescription,
  formatDurationLabel,
  SERVICE_DURATION_OPTIONS,
} from '@/features/services/utils/service-filters';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

interface ServiceFormModalProps {
  open: boolean;
  editingService: ServiceRecord | null;
  existingServices?: Array<{ id: string; name: string }>;
  categories: ServiceCategoryRecord[];
  staff: StaffMember[];
  defaultCategoryId?: string;
  defaultCategoryName?: string;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (
    payload: ServiceFormInput,
    editingId?: string,
  ) => Promise<unknown>;
}

const QUICK_DURATIONS = [30, 45, 60, 75, 90, 120] as const;

const AUDIENCE_OPTIONS: Array<{
  value: ServiceTargetGender;
  label: string;
  activeClass: string;
}> = [
  {
    value: 'UNISEX',
    label: 'Unisex',
    activeClass: 'border-indigo-500 bg-indigo-600 text-white',
  },
  {
    value: 'MALE',
    label: 'Men',
    activeClass: 'border-sky-500 bg-sky-600 text-white',
  },
  {
    value: 'FEMALE',
    label: 'Women',
    activeClass: 'border-rose-500 bg-rose-600 text-white',
  },
  {
    value: 'KIDS',
    label: 'Kids',
    activeClass: 'border-amber-500 bg-amber-600 text-white',
  },
];

export function ServiceFormModal({
  open,
  editingService,
  existingServices = [],
  categories,
  staff,
  defaultCategoryId,
  defaultCategoryName,
  submitting = false,
  onClose,
  onSubmit,
}: ServiceFormModalProps) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [categoryName, setCategoryName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [customCategoryMode, setCustomCategoryMode] = useState(false);
  const [targetGender, setTargetGender] =
    useState<ServiceTargetGender>('UNISEX');
  const [description, setDescription] = useState('');
  const [selectedStylistIds, setSelectedStylistIds] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  const activeStaff = staff.filter(
    (s) => !s.status || String(s.status).toUpperCase() === 'ACTIVE',
  );

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');

    if (editingService) {
      setName(editingService.name);
      setPrice(String(editingService.price || ''));
      setDurationMinutes(editingService.durationMinutes || 30);
      setCategoryName(editingService.category || 'General');
      setCategoryId(editingService.categoryId || '');
      const existsInCats = categories.some(
        (c) =>
          c.id === editingService.categoryId ||
          c.name.toLowerCase() === editingService.category.toLowerCase(),
      );
      setCustomCategoryMode(!existsInCats && categories.length > 0);
      setTargetGender(editingService.targetGender || 'UNISEX');
      setDescription(editingService.description || '');
      setSelectedStylistIds(editingService.stylists.map((s) => s.id));
    } else {
      setName('');
      setPrice('');
      setDurationMinutes(30);
      const preferredCat =
        categories.find(
          (c) =>
            (defaultCategoryId && c.id === defaultCategoryId) ||
            (defaultCategoryName &&
              c.name.toLowerCase() === defaultCategoryName.toLowerCase()),
        ) || categories[0];
      setCategoryName(
        preferredCat?.name || defaultCategoryName || 'Haircut & Styling',
      );
      setCategoryId(preferredCat?.id || '');
      setCustomCategoryMode(
        categories.length === 0 ||
          (Boolean(defaultCategoryName) && !preferredCat),
      );
      setTargetGender('UNISEX');
      setDescription('');
      setSelectedStylistIds(activeStaff.map((s) => s.id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingService, defaultCategoryId, defaultCategoryName]);

  const toggleStylist = (id: string) => {
    setSelectedStylistIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedName = name.trim().toLowerCase();
    const duplicate = existingServices.find(
      (svc) =>
        svc.id !== editingService?.id &&
        svc.name.trim().toLowerCase() === trimmedName,
    );
    if (duplicate) {
      setErrorMsg(
        `A service named "${duplicate.name}" already exists in your menu.`,
      );
      return;
    }

    const parsed = serviceFormSchema.safeParse({
      name,
      price,
      durationMinutes,
      category: categoryName,
      categoryId: customCategoryMode ? '' : categoryId,
      targetGender,
      description: editingService ? description.trim() : description.trim() || undefined,
      stylistIds: selectedStylistIds,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Check your inputs.');
      return;
    }

    try {
      await onSubmit(parsed.data, editingService?.id);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save service.',
      );
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingService ? `Edit ${editingService.name}` : 'Add Salon Service'}
      subtitle="Configure pricing, 15-minute slot duration, audience & assigned stylists"
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Service Name & Price */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-8">
            <label className="mb-1 block text-xs font-bold text-ink">
              Service Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Men's Haircut, Root Touch-Up"
              maxLength={100}
              className="h-10 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold text-ink outline-none focus:border-brand"
            />
          </div>

          <div className="sm:col-span-4">
            <label className="mb-1 block text-xs font-bold text-ink">
              Price (₹) *
            </label>
            <input
              type="number"
              min={1}
              max={500000}
              step={1}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="350"
              className="h-10 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-extrabold tabular-nums text-ink outline-none focus:border-brand"
            />
          </div>
        </div>

        {/* Category Picker */}
        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-ink">Category *</label>
            {categories.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setCustomCategoryMode((prev) => {
                    const next = !prev;
                    if (!next && categories[0]) {
                      setCategoryId(categories[0].id);
                      setCategoryName(categories[0].name);
                    } else {
                      setCategoryId('');
                    }
                    return next;
                  });
                }}
                className="text-[11px] font-bold text-brand-text hover:underline"
              >
                {customCategoryMode
                  ? 'Pick existing category'
                  : '+ Type new category'}
              </button>
            ) : null}
          </div>

          {!customCategoryMode && categories.length > 0 ? (
            <select
              value={categoryId}
              onChange={(e) => {
                const chosen = categories.find((c) => c.id === e.target.value);
                setCategoryId(e.target.value);
                if (chosen) setCategoryName(chosen.name);
              }}
              className="h-10 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold text-ink outline-none focus:border-brand"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {c.name}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
              placeholder="e.g. Hair Styling, Facial & Skin"
              maxLength={50}
              className="h-10 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold text-ink outline-none focus:border-brand"
            />
          )}
        </div>

        {/* Duration Chips + Full 15-min Step Selector */}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-ink">
              Duration (15m steps, min 30m) *
            </label>
            <select
              aria-label="Exact service duration"
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="h-8 rounded-lg border border-hairline bg-canvas px-2 text-xs font-bold text-ink outline-none focus:border-brand"
            >
              {SERVICE_DURATION_OPTIONS.map((mins) => (
                <option key={mins} value={mins}>
                  {formatDurationLabel(mins)} ({mins}m)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-6 gap-1.5">
            {QUICK_DURATIONS.map((mins) => {
              const active = durationMinutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setDurationMinutes(mins)}
                  className={`rounded-xl border py-1.5 text-[11px] font-bold tabular-nums transition ${
                    active
                      ? 'border-brand bg-brand text-white shadow-sm'
                      : 'border-hairline bg-canvas text-ink-secondary hover:text-ink'
                  }`}
                >
                  {formatDurationLabel(mins)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Target Audience */}
        <div>
          <label className="mb-1.5 block text-xs font-bold text-ink">
            Target Audience
          </label>
          <div className="grid grid-cols-4 gap-1.5">
            {AUDIENCE_OPTIONS.map((opt) => {
              const active = targetGender === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setTargetGender(opt.value)}
                  className={`rounded-xl border py-2 text-xs font-bold transition ${
                    active
                      ? opt.activeClass
                      : 'border-hairline bg-canvas text-ink-secondary hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Description */}
        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-ink">
              Short Description
            </label>
            <button
              type="button"
              onClick={() =>
                setDescription(
                  buildDefaultServiceDescription(name, categoryName, targetGender),
                )
              }
              className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-text hover:underline"
            >
              <Sparkles size={11} /> Auto-fill
            </button>
          </div>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={500}
            placeholder="Brief customer-facing description shown on WhatsApp menu..."
            className="w-full rounded-xl border border-hairline bg-canvas p-2.5 text-xs text-ink outline-none focus:border-brand"
          />
        </div>

        {/* Assigned Stylists Checkboxes */}
        <div className="rounded-2xl border border-hairline bg-canvas p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
              <Users size={13} className="text-brand" />
              Stylists Performing This Service ({selectedStylistIds.length}/
              {activeStaff.length})
            </span>
            {activeStaff.length > 0 ? (
              <button
                type="button"
                onClick={() =>
                  setSelectedStylistIds(
                    selectedStylistIds.length === activeStaff.length
                      ? []
                      : activeStaff.map((s) => s.id),
                  )
                }
                className="text-[11px] font-bold text-brand-text hover:underline"
              >
                {selectedStylistIds.length === activeStaff.length
                  ? 'Clear all'
                  : 'Select all'}
              </button>
            ) : null}
          </div>

          {activeStaff.length === 0 ? (
            <p className="text-[11px] text-ink-muted">
              No active stylists added yet. You can assign stylists later.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {activeStaff.map((st) => {
                const checked = selectedStylistIds.includes(st.id);
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => toggleStylist(st.id)}
                    className={`rounded-xl border px-2.5 py-1 text-xs font-bold transition ${
                      checked
                        ? 'border-mintborder bg-tint text-brand-text'
                        : 'border-hairline bg-surface text-ink-muted hover:text-ink'
                    }`}
                  >
                    {checked ? '✓ ' : ''}
                    {st.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {errorMsg ? (
          <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400">
            {errorMsg}
          </p>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-hairline pt-3">
          <Button
            type="button"
            variant="secondary"
            disabled={submitting}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            {editingService ? 'Save Changes' : 'Add Service'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
