import { useEffect, useRef, useState } from 'react';
import { Camera, Scissors, Trash2 } from 'lucide-react';
import type { ServiceRecord } from '@/features/services/types';
import type { StylistProfileRecord } from '@/features/stylists/types';
import {
  stylistFormSchema,
  type StylistFormInput,
} from '@/features/stylists/schemas';
import { compressStylistAvatarFile } from '@/features/stylists/utils/image-upload';
import { sanitizePhoneInput } from '@/lib/validation/common';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { StylistAvatar } from '@/features/stylists/components/StylistAvatar';

interface StylistFormModalProps {
  open: boolean;
  editingStylist: StylistProfileRecord | null;
  services: ServiceRecord[];
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: StylistFormInput, editingId?: string) => Promise<unknown>;
}

export function StylistFormModal({
  open,
  editingStylist,
  services,
  submitting = false,
  onClose,
  onSubmit,
}: StylistFormModalProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [bio, setBio] = useState('');
  const [profileImageUrl, setProfileImageUrl] = useState<string | null>(null);
  const [followsSalonSchedule, setFollowsSalonSchedule] = useState(true);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const activeServices = services.filter((s) => s.status === 'ACTIVE');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');

    if (editingStylist) {
      setName(editingStylist.name);
      setPhone(editingStylist.phone || '');
      setEmail(editingStylist.email || '');
      setBio(editingStylist.bio || '');
      setProfileImageUrl(editingStylist.profileImageUrl || null);
      setFollowsSalonSchedule(editingStylist.followsSalonSchedule);
      setSelectedServiceIds(editingStylist.assignedServiceIds);
    } else {
      setName('');
      setPhone('');
      setEmail('');
      setBio('');
      setProfileImageUrl(null);
      setFollowsSalonSchedule(true);
      setSelectedServiceIds(activeServices.map((s) => s.id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingStylist]);

  const toggleService = (id: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    try {
      const dataUrl = await compressStylistAvatarFile(file);
      setProfileImageUrl(dataUrl);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to process selected image.',
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const parsed = stylistFormSchema.safeParse({
      name,
      phone: phone.trim() || undefined,
      email: email.trim() || undefined,
      bio: bio.trim(),
      profileImageUrl: profileImageUrl ?? '',
      followsSalonSchedule,
      serviceIds: editingStylist ? undefined : selectedServiceIds,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Check stylist details.');
      return;
    }

    await onSubmit(parsed.data, editingStylist?.id);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingStylist ? `Edit ${editingStylist.name}` : 'Add New Stylist'}
      subtitle="Upload profile photo, add specialty bio, and set schedule preferences"
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Profile Photo Picker */}
        <div className="flex items-center gap-3.5 rounded-2xl border border-hairline bg-canvas p-3">
          <StylistAvatar
            name={name || editingStylist?.name || 'Stylist'}
            imageUrl={profileImageUrl}
            size="lg"
          />

          <div className="min-w-0 flex-1">
            <div className="text-xs font-extrabold text-ink">
              Profile Photo (Optional)
            </div>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              Without a photo, the stylist&apos;s first initial is shown cleanly
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handlePhotoSelect(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-mintborder bg-tint px-2.5 text-[11px] font-bold text-brand-text transition hover:bg-brand hover:text-white"
              >
                <Camera size={12} />
                {profileImageUrl ? 'Change Photo' : 'Upload Photo'}
              </button>

              {profileImageUrl ? (
                <button
                  type="button"
                  onClick={() => setProfileImageUrl(null)}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 text-[11px] font-bold text-rose-700 transition hover:bg-rose-500/20 dark:text-rose-300"
                >
                  <Trash2 size={11} /> Remove
                </button>
              ) : null}
            </div>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-ink">
            Stylist Full Name *
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Rohan Sharma, Priya Verma"
            maxLength={60}
            className="h-10 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold text-ink outline-none focus:border-brand"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-ink">
              WhatsApp / Mobile Number
            </label>
            <input
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
              placeholder="9876543210"
              className="h-10 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold tabular-nums text-ink outline-none focus:border-brand"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-ink">
              Email Address (Optional)
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="stylist@salon.com"
              className="h-10 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold text-ink outline-none focus:border-brand"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-ink">
            Stylist Bio / Specialty Description (Optional)
          </label>
          <textarea
            rows={2}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="e.g. Senior Hair & Keratin Specialist · 6+ yrs experience in balayage & smoothing"
            maxLength={240}
            className="w-full resize-none rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs font-medium text-ink outline-none focus:border-brand"
          />
          <div className="mt-0.5 text-right text-[10px] font-medium text-ink-muted">
            {bio.length}/240
          </div>
        </div>

        <div className="rounded-xl border border-hairline bg-canvas p-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-ink">
                Follow Salon Opening Hours
              </div>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Sync timings &amp; lunch breaks automatically with the main salon schedule
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={followsSalonSchedule}
              onClick={() => setFollowsSalonSchedule((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border transition ${
                followsSalonSchedule
                  ? 'border-brand bg-brand'
                  : 'border-hairline bg-surface'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                  followsSalonSchedule ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
        </div>

        {!editingStylist && activeServices.length > 0 ? (
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <Scissors size={12} className="text-brand" />
                Services Enabled ({selectedServiceIds.length}/{activeServices.length})
              </label>
              <button
                type="button"
                onClick={() =>
                  setSelectedServiceIds(
                    selectedServiceIds.length === activeServices.length
                      ? []
                      : activeServices.map((s) => s.id),
                  )
                }
                className="text-[11px] font-bold text-brand-text hover:underline"
              >
                {selectedServiceIds.length === activeServices.length
                  ? 'Clear all'
                  : 'Select all'}
              </button>
            </div>

            <div className="grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto rounded-xl border border-hairline bg-canvas p-2 sm:grid-cols-2">
              {activeServices.map((svc) => {
                const checked = selectedServiceIds.includes(svc.id);
                return (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => toggleService(svc.id)}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-bold transition ${
                      checked
                        ? 'border-mintborder bg-tint text-brand-text'
                        : 'border-hairline bg-surface text-ink-secondary'
                    }`}
                  >
                    <span className="truncate">{svc.name}</span>
                    <span className="shrink-0 tabular-nums text-[10px] opacity-75">
                      ₹{svc.price}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {errorMsg ? (
          <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300">
            {errorMsg}
          </p>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-hairline pt-3">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={submitting}>
            {editingStylist ? 'Save Profile' : 'Add Stylist'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
