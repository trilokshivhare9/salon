import { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  ImagePlus,
  Loader2,
  Pencil,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AiExtractedService,
  ServiceCategoryRecord,
  ServiceTargetGender,
} from '@/features/services/types';
import { bulkImportPayloadSchema } from '@/features/services/schemas';
import {
  formatDurationLabel,
  SERVICE_DURATION_OPTIONS,
} from '@/features/services/utils/service-filters';
import { guessCategoryIcon } from '@/features/services/utils/category-icons';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

interface AiScannerModalProps {
  open: boolean;
  existingCategories: ServiceCategoryRecord[];
  scanning: boolean;
  importing: boolean;
  onClose: () => void;
  onScanImage: (
    imageBase64: string,
    mimeType: string,
  ) => Promise<AiExtractedService[]>;
  onBulkImport: (items: AiExtractedService[]) => Promise<unknown>;
}

async function compressRateCardImage(
  file: File,
  maxDim = 1600,
  quality = 0.85,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Could not decode selected image.'));
      img.src = String(ev.target?.result || '');
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export function AiScannerModal({
  open,
  existingCategories,
  scanning,
  importing,
  onClose,
  onScanImage,
  onBulkImport,
}: AiScannerModalProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<'capture' | 'scanning' | 'review'>('capture');
  const [items, setItems] = useState<AiExtractedService[]>([]);
  const [renamingCategory, setRenamingCategory] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const resetAndClose = () => {
    if (scanning || importing) return;
    setStep('capture');
    setItems([]);
    setRenamingCategory(null);
    setErrorMsg('');
    onClose();
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg('');
    setStep('scanning');
    try {
      const base64 = await compressRateCardImage(file);
      const extracted = await onScanImage(base64, 'image/jpeg');
      if (extracted.length === 0) {
        setStep('capture');
        setErrorMsg(
          'No services detected on this photo. Please try a sharper, brighter photo of your rate card.',
        );
        return;
      }
      setItems(extracted);
      setStep('review');
    } catch (err) {
      setStep('capture');
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not scan rate card. Try another clear image.',
      );
    }
  };

  const selectedItems = items.filter((i) => i.selected);
  const invalidPriceCount = selectedItems.filter((i) => i.price < 1).length;

  const groupedCategories = (() => {
    const groups = new Map<string, AiExtractedService[]>();
    for (const item of items) {
      const key = item.category.trim() || 'General';
      const arr = groups.get(key) || [];
      arr.push(item);
      groups.set(key, arr);
    }
    return Array.from(groups.entries());
  })();

  const availableCategoryNames = Array.from(
    new Set([
      ...items.map((i) => i.category),
      ...existingCategories.map((c) => c.name),
      'General',
    ]),
  );

  const updateItem = (
    tempId: string,
    patch: Partial<AiExtractedService>,
  ) => {
    setItems((prev) =>
      prev.map((it) => (it.tempId === tempId ? { ...it, ...patch } : it)),
    );
  };

  const removeItem = (tempId: string) => {
    setItems((prev) => prev.filter((it) => it.tempId !== tempId));
  };

  const applyCategoryRename = (oldName: string) => {
    const clean = renameDraft.trim();
    if (!clean || clean === oldName) {
      setRenamingCategory(null);
      return;
    }
    setItems((prev) =>
      prev.map((it) =>
        it.category === oldName ? { ...it, category: clean } : it,
      ),
    );
    setRenamingCategory(null);
  };

  const handleImport = async () => {
    setErrorMsg('');
    const parsed = bulkImportPayloadSchema.safeParse({
      services: selectedItems.map((s) => ({
        tempId: s.tempId,
        selected: s.selected,
        name: s.name,
        category: s.category,
        price: s.price,
        durationMinutes: s.durationMinutes,
        targetGender: s.targetGender,
        description: s.description,
      })),
    });

    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ||
          'Fix highlighted prices/names before importing.',
      );
      return;
    }

    await onBulkImport(selectedItems);
    setStep('capture');
    setItems([]);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={resetAndClose}
      title={
        step === 'review'
          ? `Review Extracted Menu (${selectedItems.length}/${items.length})`
          : 'AI Salon Rate-Card Scanner'
      }
      subtitle={
        step === 'review'
          ? 'Verify service names, ₹ prices, and 15m durations before adding to your menu'
          : 'Snap or upload a photo of your printed menu to auto-build categories & pricing'
      }
      maxWidthClass={step === 'review' ? 'max-w-3xl' : 'max-w-lg'}
    >
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => void handleFilePicked(e)}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/heic,image/jpg"
        className="hidden"
        onChange={(e) => void handleFilePicked(e)}
      />

      {step === 'capture' ? (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="flex w-full items-center gap-3 rounded-2xl border border-indigo-500/35 bg-gradient-to-br from-indigo-500/12 via-surface to-surface p-4 text-left shadow-sm transition hover:border-indigo-500"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Camera size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-extrabold text-ink">
                Take Photo with Camera
              </div>
              <div className="text-xs text-ink-secondary">
                Snap your printed salon menu or price board directly
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="flex w-full items-center gap-3 rounded-2xl border border-emerald-500/35 bg-gradient-to-br from-emerald-500/10 via-surface to-surface p-4 text-left shadow-sm transition hover:border-emerald-500"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <ImagePlus size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-extrabold text-ink">
                Choose from Gallery or Files
              </div>
              <div className="text-xs text-ink-secondary">
                Upload an existing JPG, PNG, WEBP, or rate-card screenshot
              </div>
            </div>
          </button>

          {errorMsg ? (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs font-semibold text-red-600 dark:text-red-400">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          ) : null}

          <p className="rounded-xl border border-hairline bg-canvas p-3 text-[11px] leading-snug text-ink-muted">
            Tip: Hold steady in bright lighting with prices clearly visible. Images are automatically resized before AI extraction.
          </p>
        </div>
      ) : step === 'scanning' ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-500/35 bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
            <Loader2 size={28} className="animate-spin" />
          </span>
          <h3 className="mt-4 text-base font-extrabold text-ink">
            Reading Rate Card with Gemini AI...
          </h3>
          <p className="mt-1 max-w-xs text-xs text-ink-muted">
            Detecting printed categories, service names, ₹ prices, and 15-minute durations.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {/* Top Review Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-2 font-bold text-ink">
              <input
                type="checkbox"
                checked={
                  items.length > 0 && selectedItems.length === items.length
                }
                onChange={(e) =>
                  setItems((prev) =>
                    prev.map((it) => ({ ...it, selected: e.target.checked })),
                  )
                }
                className="h-4 w-4 accent-emerald-600"
              />
              <span>
                Select All ({selectedItems.length}/{items.length})
              </span>
            </label>

            <button
              type="button"
              onClick={() => {
                setStep('capture');
                setItems([]);
              }}
              className="font-bold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Scan Another Photo
            </button>
          </div>

          {invalidPriceCount > 0 ? (
            <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300">
              <AlertCircle size={14} className="shrink-0" />
              <span>
                {invalidPriceCount} selected service
                {invalidPriceCount === 1 ? ' is' : 's are'} missing a ₹1+ price — fix highlighted fields below before importing.
              </span>
            </div>
          ) : null}

          {errorMsg ? (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400">
              {errorMsg}
            </div>
          ) : null}

          {/* Grouped Editable Items */}
          <div className="space-y-3">
            {groupedCategories.map(([catName, catItems]) => (
              <div
                key={catName}
                className="overflow-hidden rounded-2xl border border-hairline bg-canvas/70"
              >
                <div className="flex items-center justify-between gap-2 border-b border-hairline bg-surface px-3 py-2">
                  {renamingCategory === catName ? (
                    <div className="flex flex-1 items-center gap-1.5">
                      <input
                        type="text"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        className="h-8 flex-1 rounded-lg border border-brand bg-canvas px-2 text-xs font-bold text-ink outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => applyCategoryRename(catName)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-brand px-2.5 text-[11px] font-bold text-white"
                      >
                        <Check size={12} /> Save
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex min-w-0 items-center gap-2">
                        <span>{guessCategoryIcon(catName)}</span>
                        <span className="truncate text-xs font-extrabold text-ink">
                          {catName}
                        </span>
                        <span className="rounded-full bg-tint px-2 py-0.5 text-[10px] font-bold text-brand-text">
                          {catItems.length}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingCategory(catName);
                          setRenameDraft(catName);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-ink-muted hover:text-ink"
                      >
                        <Pencil size={11} /> Rename
                      </button>
                    </>
                  )}
                </div>

                <div className="divide-y divide-hairline/70">
                  {catItems.map((row) => {
                    const priceInvalid = row.selected && row.price < 1;
                    return (
                      <div key={row.tempId} className="space-y-2 p-2.5 sm:p-3">
                        <div className="flex items-start gap-2">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(e) =>
                              updateItem(row.tempId, {
                                selected: e.target.checked,
                              })
                            }
                            className="mt-2 h-4 w-4 shrink-0 accent-emerald-600"
                          />

                          <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-12">
                            <input
                              type="text"
                              value={row.name}
                              onChange={(e) =>
                                updateItem(row.tempId, { name: e.target.value })
                              }
                              placeholder="Service name"
                              className="h-8 rounded-lg border border-hairline bg-surface px-2.5 text-xs font-bold text-ink outline-none focus:border-brand sm:col-span-5"
                            />

                            <div className="flex items-center gap-1.5 sm:col-span-7">
                              <input
                                type="number"
                                min={1}
                                value={row.price || ''}
                                onChange={(e) =>
                                  updateItem(row.tempId, {
                                    price: Number(e.target.value) || 0,
                                  })
                                }
                                placeholder="₹"
                                aria-label="Service price"
                                className={`h-8 w-20 rounded-lg border px-2 text-xs font-extrabold tabular-nums outline-none ${
                                  priceInvalid
                                    ? 'border-red-500 bg-red-500/10 text-red-600'
                                    : 'border-hairline bg-surface text-ink focus:border-brand'
                                }`}
                              />

                              <select
                                aria-label="Service duration"
                                value={row.durationMinutes}
                                onChange={(e) =>
                                  updateItem(row.tempId, {
                                    durationMinutes: Number(e.target.value),
                                  })
                                }
                                className="h-8 rounded-lg border border-hairline bg-surface px-2 text-xs font-semibold text-ink outline-none"
                              >
                                {SERVICE_DURATION_OPTIONS.map((m) => (
                                  <option key={m} value={m}>
                                    {formatDurationLabel(m)}
                                  </option>
                                ))}
                              </select>

                              <select
                                aria-label="Service audience"
                                value={row.targetGender}
                                onChange={(e) =>
                                  updateItem(row.tempId, {
                                    targetGender: e.target
                                      .value as ServiceTargetGender,
                                  })
                                }
                                className="h-8 rounded-lg border border-hairline bg-surface px-2 text-xs font-semibold text-ink outline-none"
                              >
                                <option value="UNISEX">Unisex</option>
                                <option value="MALE">Men</option>
                                <option value="FEMALE">Women</option>
                                <option value="KIDS">Kids</option>
                              </select>

                              <select
                                aria-label="Service category"
                                value={row.category}
                                onChange={(e) =>
                                  updateItem(row.tempId, {
                                    category: e.target.value,
                                  })
                                }
                                className="hidden h-8 min-w-0 flex-1 rounded-lg border border-hairline bg-surface px-2 text-xs font-semibold text-ink outline-none md:block"
                              >
                                {availableCategoryNames.map((cn) => (
                                  <option key={cn} value={cn}>
                                    {cn}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => removeItem(row.tempId)}
                            aria-label={`Remove ${row.name}`}
                            className="mt-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-red-500 hover:bg-red-500/10"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>

                        <input
                          type="text"
                          value={row.description}
                          onChange={(e) =>
                            updateItem(row.tempId, {
                              description: e.target.value,
                            })
                          }
                          placeholder="Short description..."
                          className="ml-6 h-7 w-[calc(100%-1.5rem)] rounded-lg border border-hairline/70 bg-surface/80 px-2.5 text-[11px] text-ink-secondary outline-none focus:border-brand"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-hairline pt-3">
            <Button
              type="button"
              variant="secondary"
              disabled={importing}
              onClick={resetAndClose}
            >
              Discard
            </Button>
            <Button
              type="button"
              loading={importing}
              disabled={selectedItems.length === 0 || invalidPriceCount > 0}
              onClick={() => void handleImport()}
            >
              <Sparkles size={14} /> Import {selectedItems.length} Service
              {selectedItems.length === 1 ? '' : 's'}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
