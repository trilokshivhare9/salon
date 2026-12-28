import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Scissors,
  User,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks';
import { settingsApi } from '@/features/settings/api';
import { STORE_SETTINGS_QUERY_KEY } from '@/features/settings/hooks/useStoreSettings';
import type { ServiceRecord } from '@/features/services/types';
import type { StylistProfileRecord } from '@/features/stylists/types';
import {
  stylistFormSchema,
  type StylistFormInput,
} from '@/features/stylists/schemas';
import { sanitizePhoneInput } from '@/lib/validation/common';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { StylistAvatar } from '@/features/stylists/components/StylistAvatar';
import { StylistServicePicker } from '@/features/stylists/components/StylistServicePicker';

interface StylistFormModalProps {
  open: boolean;
  editingStylist: StylistProfileRecord | null;
  services: ServiceRecord[];
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: StylistFormInput, editingId?: string) => Promise<unknown>;
}

type ModalStep = 'profile' | 'services';

function normalizeDefaultSalonPhone(raw?: string | null): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (
    digits.length === 12 &&
    digits.startsWith('91') &&
    /^[6-9]/.test(digits.slice(2))
  ) {
    return digits.slice(2);
  }
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return digits;
  }
  return sanitizePhoneInput(String(raw || ''));
}

export function StylistFormModal({
  open,
  editingStylist,
  services,
  submitting = false,
  onClose,
  onSubmit,
}: StylistFormModalProps) {
  const formId = useId();
  const { user } = useAuth();
  const [step, setStep] = useState<ModalStep>('profile');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [bio, setBio] = useState('');
  const [profileImageUrl, setProfileImageUrl] = useState<string | null>(null);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  const phoneEditedRef = useRef(false);
  const emailEditedRef = useRef(false);

  const storeSettingsQuery = useQuery({
    queryKey: STORE_SETTINGS_QUERY_KEY,
    queryFn: () => settingsApi.fetchStoreSettings(),
    enabled: open && !editingStylist,
    staleTime: 60_000,
  });

  const defaultSalonPhone = normalizeDefaultSalonPhone(
    storeSettingsQuery.data?.salon.phone ||
      storeSettingsQuery.data?.owner.phone ||
      user?.phone ||
      storeSettingsQuery.data?.salon.whatsappDisplayPhoneNumber,
  );
  const defaultSalonEmail = (
    storeSettingsQuery.data?.salon.email ||
    storeSettingsQuery.data?.owner.email ||
    user?.email ||
    ''
  ).trim();

  const activeServices = useMemo(
    () => services.filter((s) => s.status === 'ACTIVE'),
    [services],
  );

  const hasServicesStep = !editingStylist && activeServices.length > 0;

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setStep('profile');
    phoneEditedRef.current = false;
    emailEditedRef.current = false;

    if (editingStylist) {
      setName(editingStylist.name);
      setPhone(editingStylist.phone || '');
      setEmail(editingStylist.email || '');
      setBio(editingStylist.bio || '');
      setProfileImageUrl(editingStylist.profileImageUrl || null);
      setSelectedServiceIds(editingStylist.assignedServiceIds);
    } else {
      setName('');
      setPhone(defaultSalonPhone);
      setEmail(defaultSalonEmail);
      setBio('');
      setProfileImageUrl(null);
      setSelectedServiceIds(activeServices.map((s) => s.id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingStylist]);

  useEffect(() => {
    if (!open || editingStylist) return;
    if (!phoneEditedRef.current && !phone && defaultSalonPhone) {
      setPhone(defaultSalonPhone);
    }
    if (!emailEditedRef.current && !email && defaultSalonEmail) {
      setEmail(defaultSalonEmail);
    }
  }, [open, editingStylist, defaultSalonPhone, defaultSalonEmail, phone, email]);

  const followsSalonScheduleValue = editingStylist
    ? editingStylist.followsSalonSchedule
    : true;

  const validateProfileFields = () => {
    const parsed = stylistFormSchema.safeParse({
      name,
      phone: phone.trim() || undefined,
      email: email.trim() || undefined,
      bio: bio.trim(),
      profileImageUrl: profileImageUrl ?? '',
      followsSalonSchedule: followsSalonScheduleValue,
      serviceIds: editingStylist ? undefined : selectedServiceIds,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Check stylist details.');
      return null;
    }
    setErrorMsg('');
    return parsed.data;
  };

  const handleGoToServicesStep = (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.preventDefault();
    e?.stopPropagation();
    if (!validateProfileFields()) return;
    setStep('services');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hasServicesStep && step === 'profile') {
      handleGoToServicesStep();
      return;
    }

    const data = validateProfileFields();
    if (!data) {
      setStep('profile');
      return;
    }

    await onSubmit(data, editingStylist?.id);
    onClose();
  };

  const modalTitle = editingStylist
    ? `Edit ${editingStylist.name}`
    : step === 'services'
      ? `Services for ${name.trim() || 'Stylist'}`
      : 'Add New Stylist';

  const modalSubtitle = editingStylist
    ? 'Update photo, contact details & specialty bio'
    : step === 'services'
      ? 'Filter by category, gender, or tap chips'
      : 'Stylist details & automatic salon hours';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={modalTitle}
      subtitle={modalSubtitle}
      hideSubtitleOnMobile
      maxWidthClass="max-w-lg"
      panelClassName="h-[90dvh] sm:h-auto sm:min-h-[560px]"
      footer={
        hasServicesStep ? (
          step === 'profile' ? (
            <div className="flex items-center justify-end gap-2">
              <Button
                key="btn-cancel-profile"
                variant="secondary"
                size="sm"
                onClick={onClose}
                className="flex-1 sm:flex-initial"
              >
                Cancel
              </Button>
              <Button
                key="btn-next-services"
                type="button"
                size="sm"
                onClick={handleGoToServicesStep}
                className="flex-1 sm:flex-initial"
              >
                <span>Assign Services</span>
                <ArrowRight size={14} />
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <Button
                key="btn-back-profile"
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setStep('profile')}
              >
                <ArrowLeft size={14} />
                <span>Back</span>
              </Button>

              <Button
                key="btn-create-stylist"
                type="submit"
                form={formId}
                size="sm"
                loading={submitting}
                className="flex-1 sm:flex-initial"
              >
                Add Stylist ({selectedServiceIds.length})
              </Button>
            </div>
          )
        ) : (
          <div className="flex items-center justify-end gap-2">
            <Button
              key="btn-cancel-single"
              variant="secondary"
              size="sm"
              onClick={onClose}
              className="flex-1 sm:flex-initial"
            >
              Cancel
            </Button>
            <Button
              key="btn-save-single"
              type="submit"
              form={formId}
              size="sm"
              loading={submitting}
              className="flex-1 sm:flex-initial"
            >
              {editingStylist ? 'Save Profile' : 'Add Stylist'}
            </Button>
          </div>
        )
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-3">
        {/* Free-Switch 2-Step Tabs on Create */}
        {hasServicesStep ? (
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-hairline bg-canvas p-1">
            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setStep('profile');
              }}
              className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-[11.5px] font-bold transition ${
                step === 'profile'
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <User size={13} className={step === 'profile' ? 'text-brand' : ''} />
              <span>1. Profile</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setStep('services');
              }}
              className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-[11.5px] font-bold transition ${
                step === 'services'
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Scissors
                size={13}
                className={step === 'services' ? 'text-brand' : ''}
              />
              <span>2. Services ({selectedServiceIds.length})</span>
            </button>
          </div>
        ) : null}

        {step === 'profile' ? (
          <div className="space-y-2.5">
            {/* Centered Photo Picker */}
            <div className="flex flex-col items-center justify-center pt-0.5 pb-1">
              <StylistAvatar
                name={name || editingStylist?.name || 'Stylist'}
                imageUrl={profileImageUrl}
                size="lg"
                circular
                editable
                onUploadPhoto={(dataUrl) => {
                  setErrorMsg('');
                  setProfileImageUrl(dataUrl);
                }}
                onUploadError={(msg) => setErrorMsg(msg)}
              />
              {profileImageUrl ? (
                <button
                  type="button"
                  onClick={() => setProfileImageUrl(null)}
                  className="mt-1 text-[10.5px] font-bold text-rose-600 hover:underline dark:text-rose-400"
                >
                  Remove photo
                </button>
              ) : (
                <span className="mt-1 text-[10.5px] font-medium text-ink-muted">
                  Tap camera to add photo (optional)
                </span>
              )}
            </div>

            {/* One-by-one Clean Full-Width Fields */}
            <div>
              <label className="mb-1 block text-xs font-bold text-ink">
                Stylist Full Name *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="e.g. Rohan Sharma, Priya Verma"
                maxLength={60}
                className="h-9 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold text-ink outline-none focus:border-brand sm:h-10"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-ink">
                WhatsApp / Mobile Number
              </label>
              <input
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => {
                  phoneEditedRef.current = true;
                  setPhone(sanitizePhoneInput(e.target.value));
                }}
                placeholder="9876543210"
                className="h-9 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold tabular-nums text-ink outline-none focus:border-brand sm:h-10"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-ink">
                Email Address (Optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  emailEditedRef.current = true;
                  setEmail(e.target.value);
                }}
                placeholder="stylist@salon.com"
                className="h-9 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold text-ink outline-none focus:border-brand sm:h-10"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-ink">
                  Bio / Specialty (Optional)
                </label>
                <span className="text-[10px] font-medium tabular-nums text-ink-muted">
                  {bio.length}/240
                </span>
              </div>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="e.g. Senior Hair & Keratin Specialist · 6+ yrs exp"
                maxLength={240}
                className="w-full resize-none rounded-xl border border-hairline bg-canvas px-3 py-1.5 text-xs font-medium text-ink outline-none focus:border-brand sm:py-2"
              />
            </div>
          </div>
        ) : (
          <StylistServicePicker
            key={open ? 'open' : 'closed'}
            services={activeServices}
            selectedIds={selectedServiceIds}
            onChange={setSelectedServiceIds}
            emptyMessage="No services match these filters."
          />
        )}

        {errorMsg ? (
          <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300">
            {errorMsg}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
