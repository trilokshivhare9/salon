import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  ExternalLink,
  LocateFixed,
  MapPin,
  Save,
  Star,
  Store,
  User,
} from 'lucide-react';
import { settingsApi } from '@/features/settings/api';
import type { StoreSettingsData } from '@/features/settings/types';
import {
  buildGoogleMapsDirectionsUrl,
  composeAddressString,
  isRawGpsCoordinateUrl,
  parseAddressParts,
} from '@/features/settings/utils/settings-helpers';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/Toast';

interface StoreProfileTabProps {
  data: StoreSettingsData;
  isSaving: boolean;
  onSave: (input: {
    personal: {
      owner: { name: string; email: string };
      salon: {
        name: string;
        city: string;
        state?: string;
        address: string;
        pincode?: string;
        latitude?: number;
        longitude?: number;
        googleMapsUrl?: string;
        googleReviewUrl?: string;
        locationType?: string;
      };
    };
    salonExtras?: {
      description?: string;
    };
  }) => Promise<unknown>;
}

export function StoreProfileTab({
  data,
  isSaving,
  onSave,
}: StoreProfileTabProps) {
  const { showToast } = useToast();
  const initialParsed = useMemo(
    () =>
      parseAddressParts(data.salon.address, data.salon.city, data.salon.state),
    [data.salon.address, data.salon.city, data.salon.state],
  );

  const [salonName, setSalonName] = useState(data.salon.name || '');
  const [description, setDescription] = useState(data.salon.description || '');
  const [street, setStreet] = useState(initialParsed.street);
  const [landmark, setLandmark] = useState(initialParsed.landmark);
  const [city, setCity] = useState(initialParsed.city);
  const [stateName, setStateName] = useState(initialParsed.state);
  const [pincode, setPincode] = useState(initialParsed.pincode);
  const [latitude, setLatitude] = useState<number | null>(
    typeof data.salon.latitude === 'number' ? data.salon.latitude : null,
  );
  const [longitude, setLongitude] = useState<number | null>(
    typeof data.salon.longitude === 'number' ? data.salon.longitude : null,
  );
  const [googleMapsUrl, setGoogleMapsUrl] = useState(
    data.salon.googleMapsUrl || '',
  );
  const [googleReviewUrl, setGoogleReviewUrl] = useState(
    data.salon.googleReviewUrl || '',
  );
  const [locationType, setLocationType] = useState(
    data.salon.locationType || 'MANUAL',
  );

  const [ownerName, setOwnerName] = useState(data.owner.name || '');
  const [ownerEmail, setOwnerEmail] = useState(data.owner.email || '');
  const [locating, setLocating] = useState(false);
  const [highlightReviewField, setHighlightReviewField] = useState(false);
  const [searchParams] = useSearchParams();
  const reviewInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (searchParams.get('focus') !== 'googleReviewUrl') return;
    setHighlightReviewField(true);
    const scrollTimer = window.setTimeout(() => {
      reviewInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      reviewInputRef.current?.focus();
    }, 120);
    const clearTimer = window.setTimeout(() => {
      setHighlightReviewField(false);
    }, 2600);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [searchParams]);

  useEffect(() => {
    setSalonName(data.salon.name || '');
    setDescription(data.salon.description || '');
    setStreet(initialParsed.street);
    setLandmark(initialParsed.landmark);
    setCity(initialParsed.city);
    setStateName(initialParsed.state);
    setPincode(initialParsed.pincode);
    setLatitude(
      typeof data.salon.latitude === 'number' ? data.salon.latitude : null,
    );
    setLongitude(
      typeof data.salon.longitude === 'number' ? data.salon.longitude : null,
    );
    setGoogleMapsUrl(data.salon.googleMapsUrl || '');
    setGoogleReviewUrl(data.salon.googleReviewUrl || '');
    setLocationType(data.salon.locationType || 'MANUAL');
    setOwnerName(data.owner.name || '');
    setOwnerEmail(data.owner.email || '');
  }, [data, initialParsed]);

  const hasCoords =
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    !Number.isNaN(latitude) &&
    !Number.isNaN(longitude);

  const directionsUrl = useMemo(
    () =>
      buildGoogleMapsDirectionsUrl({
        latitude,
        longitude,
        googleMapsUrl,
        addressParts: [street, landmark, city, stateName, pincode],
      }),
    [latitude, longitude, googleMapsUrl, street, landmark, city, stateName, pincode],
  );

  const handleDetectGps = async () => {
    setLocating(true);
    try {
      const detected = await settingsApi.detectCurrentLocation();
      setLatitude(detected.latitude);
      setLongitude(detected.longitude);
      setGoogleMapsUrl(detected.googleMapsUrl);
      setLocationType(detected.locationType);
      if (detected.street) setStreet(detected.street);
      if (detected.landmark) setLandmark(detected.landmark);
      if (detected.city) setCity(detected.city);
      if (detected.state) setStateName(detected.state);
      if (detected.pincode) setPincode(detected.pincode);
      showToast(
        `Location detected: ${detected.city || 'GPS locked'} (${detected.latitude.toFixed(4)}, ${detected.longitude.toFixed(4)})`,
        'success',
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to detect GPS location.',
        'error',
      );
    } finally {
      setLocating(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!salonName.trim()) {
      showToast('Salon brand name is required.', 'error');
      return;
    }
    if (!city.trim()) {
      showToast('City is required.', 'error');
      return;
    }
    if (pincode.trim() && !/^\d{6}$/.test(pincode.trim())) {
      showToast('PIN code must be exactly 6 digits.', 'error');
      return;
    }
    if (!ownerName.trim() || !ownerEmail.trim()) {
      showToast('Owner name and recovery email are required.', 'error');
      return;
    }

    const cleanMapsUrl = googleMapsUrl.trim();
    if (cleanMapsUrl && !/^https?:\/\//i.test(cleanMapsUrl)) {
      showToast('Google Maps link must start with http:// or https://.', 'error');
      return;
    }

    const cleanReviewUrl = googleReviewUrl.trim();
    if (cleanReviewUrl && !/^https?:\/\//i.test(cleanReviewUrl)) {
      showToast('Google Review link must start with http:// or https://.', 'error');
      return;
    }
    if (isRawGpsCoordinateUrl(cleanReviewUrl)) {
      showToast(
        'Please paste your Google Business / Review link instead of a raw GPS coordinate pin.',
        'error',
      );
      return;
    }

    const address = composeAddressString(street, landmark);

    try {
      await onSave({
        personal: {
          owner: {
            name: ownerName.trim(),
            email: ownerEmail.trim().toLowerCase(),
          },
          salon: {
            name: salonName.trim(),
            city: city.trim(),
            state: stateName.trim() || undefined,
            address,
            pincode: pincode.trim() || undefined,
            ...(hasCoords ? { latitude: latitude!, longitude: longitude! } : {}),
            googleMapsUrl: cleanMapsUrl,
            googleReviewUrl: cleanReviewUrl,
            locationType,
          },
        },
        salonExtras: {
          description: description.trim(),
        },
      });
      showToast('Store & owner details saved!', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to save store settings.',
        'error',
      );
    }
  };

  return (
    <form onSubmit={handleSubmit} className="min-w-0 space-y-3 sm:space-y-4">
      <div className="grid min-w-0 gap-3.5 sm:gap-4 lg:grid-cols-12">
        {/* Salon Identity & Location Card */}
        <Card className="min-w-0 p-4 sm:p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-2 border-b border-hairline pb-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                <Store size={16} />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-extrabold text-ink sm:text-base">
                  Salon Profile
                </h2>
                <p className="hidden truncate text-[11px] text-ink-muted sm:block">
                  Shown on WhatsApp receipts &amp; Google Maps directions
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDetectGps}
              disabled={locating}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-violet-500/35 bg-violet-500/12 px-2.5 text-[11px] font-bold text-violet-700 transition hover:bg-violet-500/20 disabled:opacity-60 dark:text-violet-300 sm:px-3 sm:text-xs"
            >
              <LocateFixed size={13} className={locating ? 'animate-spin' : ''} />
              <span>
                {locating
                  ? 'Locating...'
                  : hasCoords
                    ? 'Update GPS'
                    : 'Detect GPS'}
              </span>
            </button>
          </div>

          <div className="mt-3.5 space-y-3 sm:mt-4 sm:space-y-3.5">
            <div>
              <label
                htmlFor="settings-salon-name"
                className="mb-1 block text-xs font-bold text-ink-secondary"
              >
                Salon Brand Name *
              </label>
              <input
                id="settings-salon-name"
                type="text"
                required
                value={salonName}
                onChange={(e) => setSalonName(e.target.value)}
                placeholder="e.g. MP09 Luxe Hair & Beauty"
                className="h-10 w-full rounded-xl border border-hairline bg-canvas px-3 text-sm font-medium text-ink outline-none transition focus:border-brand"
              />
            </div>

            <div>
              <label
                htmlFor="settings-salon-desc"
                className="mb-1 block text-xs font-bold text-ink-secondary"
              >
                Short Description / Tagline (Optional)
              </label>
              <textarea
                id="settings-salon-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Unisex grooming, hair spa & bridal studio in Vijay Nagar"
                className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-sm text-ink outline-none transition focus:border-brand"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="settings-street"
                  className="mb-1 block text-xs font-bold text-ink-secondary"
                >
                  Shop / Street Address
                </label>
                <input
                  id="settings-street"
                  type="text"
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  placeholder="Shop 12, Orbit Mall Road"
                  className="h-10 w-full rounded-xl border border-hairline bg-canvas px-3 text-sm text-ink outline-none transition focus:border-brand"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-landmark"
                  className="mb-1 block text-xs font-bold text-ink-secondary"
                >
                  Area / Landmark
                </label>
                <input
                  id="settings-landmark"
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="Near C21 Mall, Vijay Nagar"
                  className="h-10 w-full rounded-xl border border-hairline bg-canvas px-3 text-sm text-ink outline-none transition focus:border-brand"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
              <div className="col-span-1">
                <label
                  htmlFor="settings-city"
                  className="mb-1 block text-xs font-bold text-ink-secondary"
                >
                  City *
                </label>
                <input
                  id="settings-city"
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Indore"
                  className="h-9 w-full rounded-xl border border-hairline bg-canvas px-3 text-sm text-ink outline-none transition focus:border-brand sm:h-10"
                />
              </div>

              <div className="col-span-1">
                <label
                  htmlFor="settings-pincode"
                  className="mb-1 block text-xs font-bold text-ink-secondary"
                >
                  PIN Code
                </label>
                <input
                  id="settings-pincode"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                  placeholder="452010"
                  className="h-9 w-full rounded-xl border border-hairline bg-canvas px-3 font-mono text-sm text-ink outline-none transition focus:border-brand sm:h-10"
                />
              </div>

              <div className="col-span-2 sm:col-span-1">
                <label
                  htmlFor="settings-state"
                  className="mb-1 block text-xs font-bold text-ink-secondary"
                >
                  State
                </label>
                <input
                  id="settings-state"
                  type="text"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  placeholder="Madhya Pradesh"
                  className="h-9 w-full rounded-xl border border-hairline bg-canvas px-3 text-sm text-ink outline-none transition focus:border-brand sm:h-10"
                />
              </div>
            </div>

            <div>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
                <label
                  htmlFor="settings-maps-url"
                  className="text-xs font-bold text-ink-secondary"
                >
                  Google Maps Location Link
                </label>
                {hasCoords ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-text">
                    <CheckCircle2 size={12} className="shrink-0" />
                    GPS Pin ({latitude?.toFixed(4)}, {longitude?.toFixed(4)})
                  </span>
                ) : null}
              </div>
              <div className="flex gap-2">
                <input
                  id="settings-maps-url"
                  type="url"
                  value={googleMapsUrl}
                  onChange={(e) => setGoogleMapsUrl(e.target.value)}
                  placeholder="https://maps.google.com/?q=..."
                  className="h-10 min-w-0 flex-1 rounded-xl border border-hairline bg-canvas px-3 text-xs font-mono text-ink outline-none transition focus:border-brand"
                />
                {directionsUrl ? (
                  <a
                    href={directionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-hairline bg-canvas px-3 text-xs font-bold text-ink transition hover:border-brand hover:text-brand"
                  >
                    <MapPin size={13} className="text-brand" />
                    <span className="hidden sm:inline">Test Map</span>
                    <ExternalLink size={12} />
                  </a>
                ) : null}
              </div>
            </div>

            {/* Google Review Link (Optional) */}
            <div className="pt-1">
              <div className="mb-1 flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                <label
                  htmlFor="settings-review-url"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-ink"
                >
                  <Star size={12} className="text-amber-500" />
                  <span>Google Review Link (Optional)</span>
                </label>
                <span className="text-[11px] font-medium text-ink-muted">
                  Sent when client taps 😍 Loved It!
                </span>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <input
                  ref={reviewInputRef}
                  id="settings-review-url"
                  type="url"
                  value={googleReviewUrl}
                  onChange={(e) => setGoogleReviewUrl(e.target.value)}
                  placeholder="https://g.page/r/.../review"
                  className={`h-10 w-full min-w-0 flex-1 rounded-xl border bg-canvas px-3 text-xs font-mono text-ink outline-none transition focus:border-brand sm:min-w-[200px] ${
                    highlightReviewField
                      ? 'border-amber-400 ring-2 ring-amber-400/50'
                      : 'border-hairline'
                  }`}
                />
                <div className="flex items-center gap-2">
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      [salonName.trim(), city.trim()].filter(Boolean).join(' ') || 'salon',
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-hairline bg-canvas px-3 text-xs font-bold text-ink transition hover:border-brand hover:text-brand sm:flex-initial"
                  >
                    <span>Find My Salon</span>
                    <ExternalLink size={12} />
                  </a>
                  {googleReviewUrl.trim() && /^https?:\/\//i.test(googleReviewUrl.trim()) ? (
                    <a
                      href={googleReviewUrl.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 text-xs font-bold text-amber-800 transition hover:bg-amber-100 sm:flex-initial"
                    >
                      <span>Test Link</span>
                      <ExternalLink size={12} />
                    </a>
                  ) : null}
                </div>
              </div>
              {isRawGpsCoordinateUrl(googleReviewUrl) ? (
                <p className="mt-1.5 text-[11px] font-semibold text-red-600">
                  Looks like a raw GPS pin URL. Paste your Google Business / “Ask for
                  reviews” link instead.
                </p>
              ) : (
                <p className="mt-1.5 text-[11px] text-ink-muted">
                  Leave empty to keep built-in WhatsApp feedback without a Google Review
                  button. Never falls back to GPS coordinates.
                </p>
              )}
            </div>
          </div>
        </Card>

        {/* Owner Account Details Card */}
        <Card className="flex min-w-0 flex-col justify-between p-4 sm:p-6 lg:col-span-5">
          <div>
          <div className="flex items-center justify-between gap-2 border-b border-hairline pb-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-200/80 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
                <User size={16} />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-extrabold text-ink sm:text-base">
                  Owner Details
                </h2>
                <p className="hidden truncate text-[11px] text-ink-muted sm:block">
                  Workspace login contact &amp; recovery email
                </p>
              </div>
            </div>
            <Badge tone="brand">Verified</Badge>
          </div>

          <div className="mt-4 space-y-3.5">
            <div>
              <label
                htmlFor="settings-owner-name"
                className="mb-1 block text-xs font-bold text-ink-secondary"
              >
                Owner Full Name *
              </label>
              <input
                id="settings-owner-name"
                type="text"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Your full name"
                className="h-10 w-full rounded-xl border border-hairline bg-canvas px-3 text-sm font-medium text-ink outline-none transition focus:border-brand"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-bold text-ink-secondary">
                  Salon WhatsApp Mobile
                </label>
                <span className="text-[10.5px] font-bold text-ink-muted">
                  Locked
                </span>
              </div>
              <input
                type="tel"
                disabled
                readOnly
                value={data.owner.phone || data.salon.phone || 'Not linked'}
                className="h-10 w-full cursor-not-allowed rounded-xl border border-hairline bg-canvas/60 px-3 text-sm font-medium text-ink-muted"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label
                  htmlFor="settings-owner-email"
                  className="text-xs font-bold text-ink-secondary"
                >
                  Verified Login Email
                </label>
                <span className="text-[10.5px] font-bold text-brand-text">
                  Verified &amp; Locked
                </span>
              </div>
              <input
                id="settings-owner-email"
                type="email"
                disabled
                readOnly
                value={ownerEmail}
                placeholder="owner@gmail.com"
                className="h-10 w-full cursor-not-allowed rounded-xl border border-hairline bg-canvas/60 px-3 text-sm font-medium text-ink-muted"
              />
              <p className="mt-1 text-[10.5px] text-ink-muted">
                Login email is verified during onboarding and cannot be changed here.
              </p>
            </div>

            <div className="rounded-xl border border-hairline bg-canvas px-3.5 py-3 text-xs text-ink-secondary">
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Workspace Timezone</span>
                <span className="font-bold text-ink">
                  {data.salon.timezone || 'Asia/Kolkata'}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between">
                <span className="text-ink-muted">Public Salon Handle</span>
                <span className="font-mono font-bold text-brand-text">
                  @{data.salon.slug}
                </span>
              </div>
            </div>
          </div>
          </div>

          <div className="mt-5">
            <Button
              type="submit"
              disabled={isSaving}
              className="w-full"
            >
              <Save size={15} />
              {isSaving ? 'Saving Profile...' : 'Save Store & Owner Details'}
            </Button>
          </div>
        </Card>
      </div>
    </form>
  );
}
