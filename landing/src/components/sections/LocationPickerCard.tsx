'use client';

import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Loader2,
  MapPin,
  Navigation,
  Search,
  X,
} from 'lucide-react';
import type { LocationCaptureType } from '@/types/site';
import {
  detectNearbyGeoContext,
  fetchNearbySuggestions,
  inferCityFromText,
  resolvePlaceSuggestion,
  reverseGeocodeCoordinates,
  searchPlacesNearby,
  type NearbyGeoContext,
  type PlaceSuggestion,
} from '@/lib/location-search';

export interface LocationPickerValue {
  displayText: string;
  city: string;
  address: string;
  latitude?: number;
  longitude?: number;
  googleMapsUrl?: string;
  locationType: LocationCaptureType;
}

interface LocationPickerCardProps {
  value: LocationPickerValue;
  onChange: (next: LocationPickerValue) => void;
}

/**
 * Extracts lat/lng coordinates if a user pastes a Google Maps URL into the location field.
 */
function parseGoogleMapsCoordinates(url: string): { lat: number; lng: number } | null {
  const trimmed = url.trim();
  if (!trimmed.includes('http') && !trimmed.includes('@')) return null;

  const patterns = [
    /@(-?\d+\.\d+),(-?\d+\.\d+)/,
    /[?&](?:q|ll|query|center)=(-?\d+\.\d+),(-?\d+\.\d+)/,
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
  ];

  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180
      ) {
        return { lat, lng };
      }
    }
  }

  return null;
}

export function LocationPickerCard({ value, onChange }: LocationPickerCardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [geoContext, setGeoContext] = useState<NearbyGeoContext>({ countryCode: 'IN' });
  const [nearbyDefaults, setNearbyDefaults] = useState<PlaceSuggestion[]>([]);
  const [locating, setLocating] = useState(false);
  const [searching, setSearching] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [errorText, setErrorText] = useState('');

  // Silently prime user's nearby city + coordinates on mount so searches prioritize local places
  useEffect(() => {
    let active = true;
    const nearbyController = new AbortController();

    detectNearbyGeoContext()
      .then(async (ctx) => {
        if (!active) return;
        setGeoContext(ctx);
        const nearby = await fetchNearbySuggestions(ctx, nearbyController.signal);
        if (active && nearby.length > 0) {
          setNearbyDefaults(nearby);
        }
      })
      .catch(() => {
        // Ignore silent warm-up failures
      });

    return () => {
      active = false;
      nearbyController.abort();
    };
  }, []);

  // Close suggestions dropdown on outside click
  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      abortRef.current?.abort();
    };
  }, []);

  const triggerAutocomplete = (text: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    abortRef.current?.abort();

    const trimmed = text.trim();
    if (trimmed.length < 2) {
      setSuggestions(nearbyDefaults);
      setSearching(false);
      setDropdownOpen(nearbyDefaults.length > 0);
      return;
    }

    if (trimmed.startsWith('http')) {
      setSuggestions([]);
      setSearching(false);
      setDropdownOpen(false);
      return;
    }

    setSearching(true);
    setDropdownOpen(true);

    debounceRef.current = setTimeout(async () => {
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const effectiveContext: NearbyGeoContext =
          typeof value.latitude === 'number' && typeof value.longitude === 'number'
            ? {
                ...geoContext,
                lat: value.latitude,
                lng: value.longitude,
                city: value.city || geoContext.city,
              }
            : geoContext;

        const results = await searchPlacesNearby(
          trimmed,
          effectiveContext,
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setSuggestions(results);
          setSearching(false);
          setDropdownOpen(true);
        }
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          setSearching(false);
        }
      }
    }, 240);
  };

  const handleInputChange = async (raw: string) => {
    setErrorText('');

    const coords = parseGoogleMapsCoordinates(raw);
    if (coords) {
      const lat = Number(coords.lat.toFixed(6));
      const lng = Number(coords.lng.toFixed(6));
      const resolved = await reverseGeocodeCoordinates(lat, lng);
      onChange({
        displayText: resolved?.displayText || raw,
        city: resolved?.city || value.city || geoContext.city || 'Indore',
        address: resolved?.address || raw,
        latitude: lat,
        longitude: lng,
        googleMapsUrl: raw.trim(),
        locationType: 'MAPS_PIN',
      });
      setDropdownOpen(false);
      return;
    }

    onChange({
      displayText: raw,
      city: inferCityFromText(raw),
      address: raw.trim(),
      latitude: undefined,
      longitude: undefined,
      googleMapsUrl: undefined,
      locationType: 'MANUAL',
    });

    triggerAutocomplete(raw);
  };

  const handleSelectSuggestion = async (item: PlaceSuggestion) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    abortRef.current?.abort();

    setErrorText('');
    setDropdownOpen(false);
    setResolving(true);

    // Immediately show chosen place text so UI feels instant
    onChange({
      displayText: item.fullText,
      city: item.city,
      address: item.address,
      latitude: item.latitude,
      longitude: item.longitude,
      googleMapsUrl:
        typeof item.latitude === 'number' && typeof item.longitude === 'number'
          ? `https://maps.google.com/?q=${item.latitude},${item.longitude}`
          : undefined,
      locationType: 'MAPS_PIN',
    });

    const resolved = await resolvePlaceSuggestion(item);
    setResolving(false);
    onChange({
      displayText: resolved.displayText,
      city: resolved.city,
      address: resolved.address,
      latitude: resolved.latitude,
      longitude: resolved.longitude,
      googleMapsUrl:
        typeof resolved.latitude === 'number' && typeof resolved.longitude === 'number'
          ? `https://maps.google.com/?q=${resolved.latitude},${resolved.longitude}`
          : undefined,
      locationType: 'MAPS_PIN',
    });
  };

  const handleUseCurrentLocation = async () => {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      setErrorText('GPS is not supported in this browser. Search your shop area above.');
      return;
    }

    setLocating(true);
    setErrorText('');
    setDropdownOpen(false);

    // Proactively show nearby fallback suggestions if browser permission was previously blocked
    const fallbackToNearby = async (message: string) => {
      setLocating(false);
      setErrorText(message);
      if (nearbyDefaults.length > 0) {
        setSuggestions(nearbyDefaults);
        setDropdownOpen(true);
      } else {
        try {
          const nearby = await fetchNearbySuggestions(geoContext);
          if (nearby.length > 0) {
            setNearbyDefaults(nearby);
            setSuggestions(nearby);
            setDropdownOpen(true);
          }
        } catch {
          // Ignore silent fallback lookup errors
        }
      }
    };

    try {
      if ('permissions' in navigator) {
        const perm = await navigator.permissions.query({ name: 'geolocation' });
        if (perm.state === 'denied') {
          await fallbackToNearby(
            'Location permission is blocked in your browser. Tap the lock/settings icon in the address bar to allow Location, or pick a nearby area below.',
          );
          return;
        }
      }
    } catch {
      // Some browsers (Safari) throw on permissions.query({ name: 'geolocation' }) — continue to getCurrentPosition
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const resolved = await reverseGeocodeCoordinates(lat, lng);
        const displayText =
          resolved?.displayText || `${lat.toFixed(4)}, ${lng.toFixed(4)}`;

        const updatedCity = resolved?.city || inferCityFromText(displayText);
        setGeoContext((prev) => ({
          ...prev,
          lat,
          lng,
          city: updatedCity || prev.city,
        }));

        onChange({
          displayText,
          city: updatedCity,
          address: resolved?.address || displayText,
          latitude: lat,
          longitude: lng,
          googleMapsUrl: `https://maps.google.com/?q=${lat},${lng}`,
          locationType: 'GPS',
        });
        setLocating(false);
      },
      async (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          await fallbackToNearby(
            'Location access was denied or blocked on this site. Allow Location in browser site settings, or type/select your area below.',
          );
        } else if (err.code === err.TIMEOUT) {
          await fallbackToNearby('GPS timed out. Try again or pick/search your area below.');
        } else {
          await fallbackToNearby('Could not fetch GPS. Type your shop area or landmark below.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  };

  const handleClear = () => {
    setErrorText('');
    setSuggestions(nearbyDefaults);
    setDropdownOpen(false);
    onChange({
      displayText: '',
      city: '',
      address: '',
      latitude: undefined,
      longitude: undefined,
      googleMapsUrl: undefined,
      locationType: 'MANUAL',
    });
  };

  const handleFocus = () => {
    if (value.displayText.trim().length < 2 && nearbyDefaults.length > 0) {
      setSuggestions(nearbyDefaults);
      setDropdownOpen(true);
    } else if (suggestions.length > 0) {
      setDropdownOpen(true);
    }
  };

  const hasPin =
    typeof value.latitude === 'number' && typeof value.longitude === 'number';
  const showingNearby =
    value.displayText.trim().length < 2 && suggestions.length > 0;

  return (
    <div ref={containerRef} className="relative sm:col-span-2">
      <label
        htmlFor="salon-location-search"
        className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-ink-secondary"
      >
        <span>Salon Location *</span>
        {resolving ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted">
            <Loader2 size={11} className="animate-spin" />
            Pinning location...
          </span>
        ) : hasPin && value.city ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-text">
            <CheckCircle2 size={12} />
            {value.city} pinned
          </span>
        ) : geoContext.city ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted">
            <Navigation size={11} className="text-brand" />
            Near {geoContext.city}
          </span>
        ) : null}
      </label>

      <div className="flex h-11 w-full items-center gap-2 rounded-xl border border-hairline bg-canvas pl-3.5 pr-1.5 transition focus-within:border-brand focus-within:bg-surface">
        <Search size={15} className="shrink-0 text-ink-muted" />

        <input
          id="salon-location-search"
          name="salon-location-autocomplete"
          type="text"
          required
          autoComplete="off"
          placeholder={
            geoContext.city
              ? `Search area in ${geoContext.city}...`
              : 'Search shop area or landmark'
          }
          value={value.displayText}
          onFocus={handleFocus}
          onChange={(e) => handleInputChange(e.target.value)}
          className="min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-ink-muted outline-none"
        />

        <div className="flex shrink-0 items-center gap-1">
          {value.displayText ? (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear location"
              className="rounded-lg p-1.5 text-ink-muted transition hover:bg-surface hover:text-ink"
            >
              <X size={14} />
            </button>
          ) : null}

          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={locating}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-mintborder bg-tint px-2.5 text-[11.5px] font-bold text-brand-text transition hover:bg-brand hover:text-white disabled:cursor-wait disabled:opacity-60"
          >
            {locating ? (
              <>
                <Loader2 size={12} className="animate-spin" />
                <span className="hidden sm:inline">Locating...</span>
              </>
            ) : (
              <>
                <Compass size={12} />
                <span className="hidden sm:inline">Current Location</span>
                <span className="sm:hidden">GPS</span>
              </>
            )}
          </button>
        </div>
      </div>

      {errorText ? (
        <p className="mt-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11.5px] font-medium text-amber-700 dark:text-amber-300">
          {errorText}
        </p>
      ) : null}

      {/* Autocomplete / Nearby Places Dropdown */}
      {dropdownOpen ? (
        <div className="absolute left-0 right-0 z-30 mt-1.5 overflow-hidden rounded-2xl border border-hairline bg-surface shadow-xl">
          {showingNearby ? (
            <div className="border-b border-hairline bg-canvas/70 px-4 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">
              Nearby in {geoContext.city || 'your area'}
            </div>
          ) : null}

          {searching ? (
            <div className="flex items-center gap-2 px-4 py-3 text-xs text-ink-muted">
              <Loader2 size={13} className="animate-spin text-brand" />
              Searching nearby places...
            </div>
          ) : suggestions.length > 0 ? (
            <ul className="max-h-64 divide-y divide-hairline overflow-y-auto">
              {suggestions.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleSelectSuggestion(item)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition hover:bg-tint/60"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <MapPin size={15} className="mt-0.5 shrink-0 text-brand" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-ink">
                          {item.primary}
                        </div>
                        {item.secondary ? (
                          <div className="truncate text-[11px] text-ink-muted">
                            {item.secondary}
                          </div>
                        ) : null}
                      </div>
                    </div>

                    {typeof item.distanceKm === 'number' && item.distanceKm <= 80 ? (
                      <span className="shrink-0 rounded-full bg-canvas px-2 py-0.5 text-[10.5px] font-semibold text-ink-muted">
                        {item.distanceKm < 1
                          ? `${Math.round(item.distanceKm * 1000)} m`
                          : `${item.distanceKm} km`}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-4 py-3 text-xs text-ink-muted">
              No exact map match for &ldquo;{value.displayText}&rdquo; — you can keep this address or tap{' '}
              <button
                type="button"
                onClick={handleUseCurrentLocation}
                className="font-bold text-brand hover:underline"
              >
                Current Location
              </button>
              .
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
