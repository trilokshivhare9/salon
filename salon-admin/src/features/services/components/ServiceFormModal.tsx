import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Loader2, Plus, Sparkles, Users } from 'lucide-react';
import { servicesApi } from '@/features/services/api';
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
  guessCategoryIcon,
  SALON_CATEGORY_ICONS,
} from '@/features/services/utils/category-icons';
import {
  buildDefaultServiceDescription,
  formatDurationLabel,
  SERVICE_DURATION_OPTIONS,
  suggestCategoryForServiceName,
} from '@/features/services/utils/service-filters';
import { ServiceIconBadge } from '@/features/services/components/ServiceIconBadge';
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

const QUICK_DURATIONS = [30, 45, 60, 90, 120] as const;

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
  const formId = useId();
  const suggestAbortRef = useRef<AbortController | null>(null);
  const suggestSeqRef = useRef(0);
  const categoryBoxRef = useRef<HTMLDivElement | null>(null);
  const customCategoryInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [categoryName, setCategoryName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [customCategoryMode, setCustomCategoryMode] = useState(false);
  const [customCategoryIcon, setCustomCategoryIcon] = useState('💇');
  const [customIconManuallyPicked, setCustomIconManuallyPicked] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [manualCategoryPicked, setManualCategoryPicked] = useState(false);
  const [targetGender, setTargetGender] =
    useState<ServiceTargetGender>('UNISEX');
  const [description, setDescription] = useState('');
  const [manualDescEdited, setManualDescEdited] = useState(false);
  const [aiSuggesting, setAiSuggesting] = useState(false);
  const [descSource, setDescSource] = useState<'ai' | 'template' | null>(null);
  const [selectedStylistIds, setSelectedStylistIds] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  const activeStaff = useMemo(
    () =>
      staff.filter(
        (s) => !s.status || String(s.status).toUpperCase() === 'ACTIVE',
      ),
    [staff],
  );

  const allSelected =
    activeStaff.length > 0 && selectedStylistIds.length === activeStaff.length;

  const matchedExistingCategory = useMemo(() => {
    const clean = categoryName.trim().toLowerCase();
    if (!clean) return undefined;
    return (
      categories.find((c) => c.id === categoryId) ||
      categories.find((c) => c.name.trim().toLowerCase() === clean)
    );
  }, [categories, categoryId, categoryName]);

  const runDescriptionSuggestion = useCallback(
    async (params: {
      svcName: string;
      catName: string;
      gender: ServiceTargetGender;
      mins: number;
    }) => {
      const cleanName = params.svcName.trim();
      if (cleanName.length < 2) return;

      suggestAbortRef.current?.abort();
      const controller = new AbortController();
      suggestAbortRef.current = controller;
      const seq = ++suggestSeqRef.current;

      setAiSuggesting(true);
      try {
        const res = await servicesApi.suggestDescription(
          {
            name: cleanName,
            category: params.catName,
            targetGender: params.gender,
            durationMinutes: params.mins,
          },
          controller.signal,
        );
        if (seq !== suggestSeqRef.current) return;
        setDescription(res.description);
        setDescSource(res.source);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        if (seq !== suggestSeqRef.current) return;
        setDescription(
          buildDefaultServiceDescription(cleanName, params.catName, params.gender),
        );
        setDescSource('template');
      } finally {
        if (seq === suggestSeqRef.current) {
          setAiSuggesting(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (!open) {
      suggestAbortRef.current?.abort();
      setAiSuggesting(false);
      setCategoryDropdownOpen(false);
      setEmojiPickerOpen(false);
      return;
    }
    setErrorMsg('');
    setDescSource(null);
    setAiSuggesting(false);
    setCategoryDropdownOpen(false);
    setEmojiPickerOpen(false);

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
      setCustomCategoryIcon(
        editingService.categoryIcon || guessCategoryIcon(editingService.category),
      );
      setCustomIconManuallyPicked(false);
      setManualCategoryPicked(true);
      setTargetGender(editingService.targetGender || 'UNISEX');
      const existingDesc = editingService.description || '';
      setDescription(existingDesc);
      setManualDescEdited(existingDesc.trim().length > 0);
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
      setCustomCategoryIcon(
        preferredCat?.icon || guessCategoryIcon(defaultCategoryName || ''),
      );
      setCustomIconManuallyPicked(false);
      setManualCategoryPicked(Boolean(defaultCategoryId || defaultCategoryName));
      setTargetGender('UNISEX');
      setDescription('');
      setManualDescEdited(false);
      setSelectedStylistIds(activeStaff.map((s) => s.id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingService, defaultCategoryId, defaultCategoryName]);

  // Close category dropdown or emoji picker cleanly when clicking outside
  useEffect(() => {
    if (!categoryDropdownOpen && !emojiPickerOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        categoryBoxRef.current &&
        !categoryBoxRef.current.contains(e.target as Node)
      ) {
        setCategoryDropdownOpen(false);
        setEmojiPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [categoryDropdownOpen, emojiPickerOpen]);

  // Smart category suggestion while typing Service Name (unless user manually picked category)
  useEffect(() => {
    if (!open || editingService || manualCategoryPicked || customCategoryMode) return;
    const matched = suggestCategoryForServiceName(name, categories);
    if (matched && matched.id !== categoryId) {
      setCategoryId(matched.id);
      setCategoryName(matched.name);
    }
  }, [open, editingService, manualCategoryPicked, customCategoryMode, name, categories, categoryId]);

  // Auto-suggest description smoothly as user fills service name / category / audience / duration
  useEffect(() => {
    if (!open || editingService || manualDescEdited) return;
    const trimmed = name.trim();
    if (trimmed.length < 3) {
      if (!trimmed) {
        setDescription('');
        setDescSource(null);
      }
      return;
    }

    const timer = window.setTimeout(() => {
      void runDescriptionSuggestion({
        svcName: trimmed,
        catName: categoryName,
        gender: targetGender,
        mins: durationMinutes,
      });
    }, 650);

    return () => window.clearTimeout(timer);
  }, [
    open,
    editingService,
    manualDescEdited,
    name,
    categoryName,
    targetGender,
    durationMinutes,
    runDescriptionSuggestion,
  ]);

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

    const exactCat = categories.find(
      (c) =>
        (categoryId && c.id === categoryId) ||
        c.name.trim().toLowerCase() === categoryName.trim().toLowerCase(),
    );

    const parsed = serviceFormSchema.safeParse({
      name,
      price,
      durationMinutes,
      category: exactCat?.name || categoryName,
      categoryId: exactCat?.id || '',
      categoryIcon: exactCat ? undefined : customCategoryIcon,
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
      hideSubtitleOnMobile
      maxWidthClass="max-w-xl"
      footer={
        <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            disabled={submitting}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={submitting}>
            {editingService ? 'Save Changes' : 'Add Service'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-3">
        {/* Service Name & Price (Crisp h-10 inputs side-by-side) */}
        <div className="grid grid-cols-12 gap-2.5">
          <div className="col-span-7 sm:col-span-8">
            <label className="mb-1 block text-xs font-bold text-ink">
              Service Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Men's Haircut"
              maxLength={100}
              className="h-10 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold text-ink outline-none focus:border-brand"
            />
          </div>

          <div className="col-span-5 sm:col-span-4">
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

        {/* Simple Category Picker + Optional "+ New category" with Emoji Picker */}
        <div ref={categoryBoxRef} className="relative">
          <div className="mb-1 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-ink">Category *</label>
              {!customCategoryMode &&
              !editingService &&
              !manualCategoryPicked &&
              name.trim().length >= 3 ? (
                <span className="text-[10px] font-semibold text-ink-muted">
                  Auto-matched
                </span>
              ) : null}
            </div>

            {categories.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setCategoryDropdownOpen(false);
                  setEmojiPickerOpen(false);
                  setCustomCategoryMode((prev) => {
                    const next = !prev;
                    if (next) {
                      setCategoryId('');
                      setCategoryName('');
                      setCustomCategoryIcon('✨');
                      setCustomIconManuallyPicked(false);
                      setManualCategoryPicked(true);
                      window.setTimeout(() => {
                        customCategoryInputRef.current?.focus();
                      }, 30);
                    } else if (categories[0]) {
                      setCategoryId(categories[0].id);
                      setCategoryName(categories[0].name);
                    }
                    return next;
                  });
                }}
                className="text-[11px] font-bold text-brand-text hover:underline"
              >
                {customCategoryMode ? '← Choose existing' : '+ New category'}
              </button>
            ) : null}
          </div>

          {!customCategoryMode && categories.length > 0 ? (
            <>
              <button
                type="button"
                onClick={() => setCategoryDropdownOpen((prev) => !prev)}
                className="flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-hairline bg-canvas px-2.5 text-left text-xs font-semibold text-ink transition hover:border-brand/50 focus:border-brand focus:outline-none"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <ServiceIconBadge
                    size="sm"
                    categoryName={categoryName || 'Haircut & Styling'}
                    explicitIcon={matchedExistingCategory?.icon}
                  />
                  <span className="truncate">{categoryName || 'Select category'}</span>
                </span>
                <ChevronDown
                  size={15}
                  className={`shrink-0 text-ink-muted transition-transform ${
                    categoryDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {categoryDropdownOpen ? (
                <div className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-60 overflow-y-auto rounded-2xl border border-hairline bg-surface p-1.5 shadow-xl">
                  <div className="space-y-0.5">
                    {categories.map((cat) => {
                      const selected =
                        cat.id === categoryId ||
                        cat.name.trim().toLowerCase() ===
                          categoryName.trim().toLowerCase();
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            setCategoryId(cat.id);
                            setCategoryName(cat.name);
                            setManualCategoryPicked(true);
                            setCategoryDropdownOpen(false);
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-xs font-semibold transition ${
                            selected
                              ? 'bg-tint text-brand-text'
                              : 'text-ink hover:bg-canvas'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <ServiceIconBadge
                              size="sm"
                              categoryName={cat.name}
                              explicitIcon={cat.icon}
                            />
                            <span className="truncate">{cat.name}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1.5">
                            <span className="text-[10px] font-bold text-ink-muted">
                              {cat.servicesCount}
                            </span>
                            {selected ? <Check size={13} /> : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setCategoryDropdownOpen(false);
                      setCustomCategoryMode(true);
                      setCategoryId('');
                      setCategoryName('');
                      setCustomCategoryIcon('✨');
                      setCustomIconManuallyPicked(false);
                      setManualCategoryPicked(true);
                      window.setTimeout(() => {
                        customCategoryInputRef.current?.focus();
                      }, 30);
                    }}
                    className="mt-1.5 flex w-full items-center gap-2 rounded-xl border border-dashed border-mintborder bg-tint/60 px-2.5 py-2 text-left text-xs font-bold text-brand-text transition hover:bg-tint"
                  >
                    <Plus size={14} className="shrink-0" />
                    <span>Create New Category</span>
                  </button>
                </div>
              ) : null}
            </>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Choose category emoji"
                  onClick={() => setEmojiPickerOpen((prev) => !prev)}
                  className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-hairline bg-canvas px-2.5 text-base transition hover:border-brand/50"
                >
                  <span>{customCategoryIcon}</span>
                  <ChevronDown size={13} className="text-ink-muted" />
                </button>

                <input
                  ref={customCategoryInputRef}
                  type="text"
                  value={categoryName}
                  maxLength={50}
                  placeholder="New category name (e.g. Mehendi)"
                  onChange={(e) => {
                    const next = e.target.value;
                    setCategoryName(next);
                    if (!customIconManuallyPicked) {
                      setCustomCategoryIcon(guessCategoryIcon(next));
                    }
                  }}
                  className="h-10 min-w-0 flex-1 rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold text-ink outline-none focus:border-brand"
                />
              </div>

              {emojiPickerOpen ? (
                <div className="rounded-2xl border border-hairline bg-surface p-2 shadow-lg">
                  <p className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                    Pick Emoji for Category
                  </p>
                  <div className="grid grid-cols-8 gap-1">
                    {SALON_CATEGORY_ICONS.map((emoji) => {
                      const active = customCategoryIcon === emoji;
                      return (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            setCustomCategoryIcon(emoji);
                            setCustomIconManuallyPicked(true);
                            setEmojiPickerOpen(false);
                          }}
                          className={`flex h-9 items-center justify-center rounded-xl border text-base transition ${
                            active
                              ? 'border-brand bg-tint shadow-xs'
                              : 'border-transparent bg-canvas hover:border-hairline'
                          }`}
                        >
                          {emoji}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {matchedExistingCategory ? (
                <p className="text-[11px] font-semibold text-brand-text">
                  Matches existing "{matchedExistingCategory.name}" — will link automatically.
                </p>
              ) : null}
            </div>
          )}
        </div>

        {/* Duration Chips + Full 15-min Step Selector */}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label className="whitespace-nowrap text-xs font-bold text-ink">
              Duration *
            </label>
            <select
              aria-label="Exact service duration"
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="h-8 rounded-lg border border-hairline bg-canvas px-2 text-[11px] font-bold text-ink outline-none focus:border-brand"
            >
              {SERVICE_DURATION_OPTIONS.map((mins) => (
                <option key={mins} value={mins}>
                  {formatDurationLabel(mins)} ({mins}m)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {QUICK_DURATIONS.map((mins) => {
              const active = durationMinutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setDurationMinutes(mins)}
                  className={`whitespace-nowrap rounded-xl border py-1.5 text-[11px] font-bold tabular-nums transition ${active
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
          <label className="mb-1 block text-xs font-bold text-ink">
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
                  className={`rounded-xl border py-1.5 text-xs font-bold transition ${active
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

        {/* Description (Auto-AI matched + user-editable) */}
        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <label className="text-xs font-bold text-ink">
                Short Description
              </label>
              {descSource && !manualDescEdited ? (
                <span className="rounded-full bg-tint px-1.5 py-0.5 text-[10px] font-bold text-brand-text">
                  {descSource === 'ai' ? 'AI matched' : 'Auto-filled'}
                </span>
              ) : null}
            </div>
            <button
              type="button"
              disabled={aiSuggesting || name.trim().length < 2}
              onClick={() => {
                setManualDescEdited(false);
                void runDescriptionSuggestion({
                  svcName: name,
                  catName: categoryName,
                  gender: targetGender,
                  mins: durationMinutes,
                });
              }}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-text hover:underline disabled:opacity-45"
            >
              {aiSuggesting ? (
                <>
                  <Loader2 size={11} className="animate-spin" /> Writing...
                </>
              ) : (
                <>
                  <Sparkles size={11} /> {description.trim() ? 'Rewrite' : 'Auto-fill'}
                </>
              )}
            </button>
          </div>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setManualDescEdited(true);
              setDescSource(null);
            }}
            maxLength={500}
            placeholder="Auto-fills with exact service steps once you type a name..."
            className="w-full rounded-xl border border-hairline bg-canvas px-2.5 py-2 text-xs text-ink outline-none focus:border-brand"
          />
        </div>

        {/* Assigned Stylists Checkboxes */}
        <div className="rounded-2xl border border-hairline bg-canvas p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-bold text-ink">
              <Users size={13} className="shrink-0 text-brand" />
              <span className="truncate">
                Stylists Performing This Service
              </span>
              <span className="shrink-0 whitespace-nowrap">
                ({selectedStylistIds.length}/{activeStaff.length})
              </span>
            </span>
            {activeStaff.length > 0 ? (
              <button
                type="button"
                onClick={() =>
                  setSelectedStylistIds(
                    allSelected ? [] : activeStaff.map((s) => s.id),
                  )
                }
                className="shrink-0 whitespace-nowrap text-[11px] font-bold text-brand-text hover:underline"
              >
                {allSelected ? 'Clear all' : 'Select all'}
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
                    className={`rounded-xl border px-2.5 py-1 text-xs font-bold transition ${checked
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
      </form>
    </Modal>
  );
}
