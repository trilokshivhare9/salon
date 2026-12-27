export interface NearbyGeoContext {
  lat?: number;
  lng?: number;
  city?: string;
  countryCode?: string; // ISO-2 e.g. IN
}

export interface PlaceSuggestion {
  id: string;
  source: 'arcgis' | 'photon' | 'nominatim';
  primary: string;
  secondary: string;
  fullText: string;
  city: string;
  address: string;
  latitude?: number;
  longitude?: number;
  magicKey?: string;
  distanceKm?: number;
}

const INDIA_BBOX = '68.0,6.5,97.5,35.7';

const INDIAN_STATE_TOKENS = new Set([
  'india',
  'ind',
  'mp',
  'madhya pradesh',
  'mh',
  'maharashtra',
  'dl',
  'delhi',
  'new delhi',
  'ka',
  'karnataka',
  'gj',
  'gujarat',
  'rj',
  'rajasthan',
  'up',
  'uttar pradesh',
  'hr',
  'haryana',
  'pb',
  'punjab',
  'tn',
  'tamil nadu',
  'ts',
  'telangana',
  'ap',
  'andhra pradesh',
  'wb',
  'west bengal',
  'br',
  'bihar',
  'kl',
  'kerala',
  'ga',
  'goa',
  'uk',
  'uttarakhand',
  'cg',
  'chhattisgarh',
  'jh',
  'jharkhand',
  'or',
  'odisha',
  'as',
  'assam',
  'hp',
  'himachal pradesh',
  'jk',
  'jammu and kashmir',
  'chandigarh',
]);

function isIgnoredAdminToken(token: string): boolean {
  const lower = token.trim().toLowerCase();
  return (
    !lower ||
    INDIAN_STATE_TOKENS.has(lower) ||
    /^ward\s+\d+$/i.test(lower) ||
    /^\d{5,6}$/.test(lower)
  );
}

export function inferCityFromText(rawText: string): string {
  const parts = rawText
    .split(',')
    .map((p) => p.replace(/\b\d{5,6}\b/g, '').trim())
    .filter((p) => p.length >= 2 && !isIgnoredAdminToken(p));

  if (parts.length === 0) return rawText.trim();
  if (parts.length === 1) return parts[0];
  return parts[parts.length - 1];
}

function buildCleanLabel(parts: Array<string | undefined>): string {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const part of parts) {
    const trimmed = part?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      clean.push(trimmed);
    }
  }
  return clean.join(', ');
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseArcGisTextParts(rawText: string): {
  primary: string;
  secondary: string;
  fullText: string;
  city: string;
  address: string;
} {
  const rawParts = rawText
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p && p.toUpperCase() !== 'IND' && !/^ward\s+\d+$/i.test(p));

  const primary = rawParts[0] || rawText.trim();
  const rest = rawParts.slice(1);
  const secondary = rest.join(', ');
  const fullText = rawParts.filter((p) => p.toLowerCase() !== 'india').join(', ');

  // City is the last non-state, non-pincode token (or inferred cleanly)
  const city = inferCityFromText(rawParts.join(', '));
  const addressParts = rawParts.filter(
    (p) => !INDIAN_STATE_TOKENS.has(p.toLowerCase()) && p.toLowerCase() !== city.toLowerCase(),
  );
  const address = buildCleanLabel([...addressParts, city]) || fullText;

  return { primary, secondary, fullText, city, address };
}

/**
 * Quietly resolves approximate location bias (granted GPS first, then GeoJS IP fallback)
 * without triggering a browser location permission popup.
 */
export async function detectNearbyGeoContext(): Promise<NearbyGeoContext> {
  // 1. If user already granted GPS earlier, read accurate coords silently
  try {
    if (typeof navigator !== 'undefined' && 'permissions' in navigator && 'geolocation' in navigator) {
      const status = await navigator.permissions.query({ name: 'geolocation' });
      if (status.state === 'granted') {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 4000,
            maximumAge: 60000,
          });
        });
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        const rev = await reverseGeocodeCoordinates(lat, lng);
        return {
          lat,
          lng,
          city: rev?.city,
          countryCode: 'IN',
        };
      }
    }
  } catch {
    // Fall back silently to IP geolocation
  }

  // 2. IP geolocation fallback (fast, CORS-open, zero popup)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch('https://get.geojs.io/v1/ip/geo.json', {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as {
        latitude?: string;
        longitude?: string;
        city?: string;
        country_code?: string;
      };
      const lat = data.latitude ? Number(data.latitude) : undefined;
      const lng = data.longitude ? Number(data.longitude) : undefined;
      return {
        lat: Number.isFinite(lat) ? lat : undefined,
        lng: Number.isFinite(lng) ? lng : undefined,
        city: data.city?.trim() || undefined,
        countryCode: data.country_code?.trim() || 'IN',
      };
    }
  } catch {
    // Default cleanly to India context
  }

  return { countryCode: 'IN' };
}

/**
 * Fetches nearby neighborhoods / landmarks around detected coordinates for instant focus suggestions.
 */
export async function fetchNearbySuggestions(
  context: NearbyGeoContext,
  signal?: AbortSignal,
): Promise<PlaceSuggestion[]> {
  if (typeof context.lat !== 'number' || typeof context.lng !== 'number') {
    return [];
  }

  try {
    const querySeed = context.city ? `${context.city}` : 'center';
    const res = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(querySeed)}&lat=${encodeURIComponent(context.lat)}&lon=${encodeURIComponent(context.lng)}&location_bias_scale=0.8&bbox=${INDIA_BBOX}&limit=5&lang=en`,
      { headers: { Accept: 'application/json' }, signal },
    );
    if (!res.ok) return [];

    const data = (await res.json()) as {
      features?: Array<{
        geometry?: { coordinates?: [number, number] };
        properties?: Record<string, string | undefined>;
      }>;
    };

    const items: PlaceSuggestion[] = [];
    const seen = new Set<string>();
    for (const feature of data.features || []) {
      const coords = feature.geometry?.coordinates;
      const props = feature.properties;
      if (!coords || !props) continue;

      const lng = Number(coords[0]);
      const lat = Number(coords[1]);
      const city = props.city || props.town || props.village || context.city || '';
      const locality = props.locality || props.district || props.suburb || '';
      const primary = props.name || locality || city || '';
      if (!primary || seen.has(primary.toLowerCase())) continue;
      seen.add(primary.toLowerCase());

      const secondary = buildCleanLabel([
        locality && locality !== primary ? locality : undefined,
        city && city !== primary ? city : undefined,
        props.state,
      ]);
      const fullText = buildCleanLabel([primary, locality, city, props.state]);
      items.push({
        id: `nearby-${lat}-${lng}-${primary}`,
        source: 'photon',
        primary,
        secondary,
        fullText,
        city: city || inferCityFromText(fullText),
        address: buildCleanLabel([primary, locality, props.postcode]) || fullText,
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lng.toFixed(6)),
        distanceKm: Number(haversineKm(context.lat, context.lng, lat, lng).toFixed(1)),
      });
    }

    return items.slice(0, 5);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    return [];
  }
}

/**
 * Location-biased search combining ArcGIS Suggest (strong for local Indian POIs, landmarks & streets)
 * and India-bounded Photon prefix autocomplete.
 */
export async function searchPlacesNearby(
  query: string,
  context: NearbyGeoContext,
  signal?: AbortSignal,
): Promise<PlaceSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const country3 = context.countryCode === 'IN' || !context.countryCode ? 'IND' : '';
  const hasCoords = typeof context.lat === 'number' && typeof context.lng === 'number';

  const arcgisParams = new URLSearchParams({
    text: trimmed,
    maxSuggestions: '6',
    f: 'json',
  });
  if (country3) arcgisParams.set('countryCode', country3);
  if (hasCoords) {
    arcgisParams.set('location', `${context.lng},${context.lat}`);
  }

  const photonParams = new URLSearchParams({
    q: trimmed,
    limit: '6',
    lang: 'en',
    bbox: INDIA_BBOX,
  });
  if (hasCoords) {
    photonParams.set('lat', String(context.lat));
    photonParams.set('lon', String(context.lng));
    photonParams.set('location_bias_scale', '0.45');
  }

  const [arcgisRes, photonRes] = await Promise.allSettled([
    fetch(
      `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/suggest?${arcgisParams.toString()}`,
      { signal },
    ),
    fetch(`https://photon.komoot.io/api/?${photonParams.toString()}`, {
      headers: { Accept: 'application/json' },
      signal,
    }),
  ]);

  const combined: PlaceSuggestion[] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (item: PlaceSuggestion) => {
    const key = `${item.primary.toLowerCase()}|${item.city.toLowerCase()}`;
    if (!item.primary || seenKeys.has(key)) return;
    seenKeys.add(key);
    combined.push(item);
  };

  if (arcgisRes.status === 'fulfilled' && arcgisRes.value.ok) {
    const data = (await arcgisRes.value.json()) as {
      suggestions?: Array<{ text: string; magicKey: string; isCollection?: boolean }>;
    };
    for (const s of data.suggestions || []) {
      if (!s.text || s.isCollection) continue;
      const parsed = parseArcGisTextParts(s.text);
      pushUnique({
        id: `arc-${s.magicKey.slice(0, 18)}-${parsed.primary}`,
        source: 'arcgis',
        magicKey: s.magicKey,
        primary: parsed.primary,
        secondary: parsed.secondary,
        fullText: parsed.fullText,
        city: parsed.city,
        address: parsed.address,
      });
    }
  } else if (
    arcgisRes.status === 'rejected' &&
    arcgisRes.reason instanceof DOMException &&
    arcgisRes.reason.name === 'AbortError'
  ) {
    throw arcgisRes.reason;
  }

  if (photonRes.status === 'fulfilled' && photonRes.value.ok) {
    const data = (await photonRes.value.json()) as {
      features?: Array<{
        geometry?: { coordinates?: [number, number] };
        properties?: Record<string, string | undefined>;
      }>;
    };
    for (const feature of data.features || []) {
      const coords = feature.geometry?.coordinates;
      const props = feature.properties;
      if (!coords || !props) continue;

      const lng = Number(coords[0]);
      const lat = Number(coords[1]);
      const city =
        props.city || props.town || props.village || props.county || props.state || '';
      const streetLine = [props.housenumber, props.street].filter(Boolean).join(' ');
      const locality = props.locality || props.district || props.suburb || '';
      const primary = props.name || streetLine || locality || city || '';
      const secondary = buildCleanLabel([
        locality && locality !== primary ? locality : undefined,
        city && city !== primary ? city : undefined,
        props.state && props.state !== city ? props.state : undefined,
        props.postcode,
      ]);
      const fullText = buildCleanLabel([primary, locality, city, props.state]);
      const address =
        buildCleanLabel([
          props.name && props.name !== city ? props.name : undefined,
          streetLine,
          locality,
          props.postcode,
        ]) || fullText;

      const distanceKm =
        hasCoords && typeof context.lat === 'number' && typeof context.lng === 'number'
          ? Number(haversineKm(context.lat, context.lng, lat, lng).toFixed(1))
          : undefined;

      pushUnique({
        id: `photon-${lat}-${lng}-${primary}`,
        source: 'photon',
        primary,
        secondary,
        fullText,
        city: city || inferCityFromText(fullText),
        address,
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lng.toFixed(6)),
        distanceKm,
      });
    }
  } else if (
    photonRes.status === 'rejected' &&
    photonRes.reason instanceof DOMException &&
    photonRes.reason.name === 'AbortError'
  ) {
    throw photonRes.reason;
  }

  if (combined.length < 2) {
    const areaOnly = trimmed
      .replace(/\b(salons?|parlou?rs?|studios?|spas?|unisex|grooming|barbers?|hair)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (areaOnly.length >= 3 && areaOnly.toLowerCase() !== trimmed.toLowerCase()) {
      try {
        const fbArcParams = new URLSearchParams({
          text: areaOnly,
          maxSuggestions: '4',
          f: 'json',
        });
        if (country3) fbArcParams.set('countryCode', country3);
        if (hasCoords) fbArcParams.set('location', `${context.lng},${context.lat}`);
        const fbRes = await fetch(
          `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/suggest?${fbArcParams.toString()}`,
          { signal },
        );
        if (fbRes.ok) {
          const fbData = (await fbRes.json()) as {
            suggestions?: Array<{ text: string; magicKey: string; isCollection?: boolean }>;
          };
          for (const s of fbData.suggestions || []) {
            if (!s.text || s.isCollection) continue;
            const parsed = parseArcGisTextParts(s.text);
            pushUnique({
              id: `arc-fb-${s.magicKey.slice(0, 16)}-${parsed.primary}`,
              source: 'arcgis',
              magicKey: s.magicKey,
              primary: parsed.primary,
              secondary: parsed.secondary,
              fullText: parsed.fullText,
              city: parsed.city,
              address: parsed.address,
            });
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') throw err;
      }
    }
  }

  // Rank results matching user's detected city and close distance first
  const userCityLower = context.city?.trim().toLowerCase() || '';
  const queryLower = trimmed.toLowerCase();

  combined.sort((a, b) => {
    const scoreItem = (item: PlaceSuggestion) => {
      let score = 0;
      const inCity =
        userCityLower &&
        (item.city.toLowerCase() === userCityLower ||
          item.fullText.toLowerCase().includes(userCityLower));
      if (inCity) score += 100;
      if (item.primary.toLowerCase().startsWith(queryLower.split(/\s+/)[0] || '')) {
        score += 30;
      }
      if (typeof item.distanceKm === 'number') {
        if (item.distanceKm <= 25) score += 60 - item.distanceKm;
        else if (item.distanceKm <= 100) score += 20;
      }
      if (item.source === 'arcgis') score += 10;
      return score;
    };

    return scoreItem(b) - scoreItem(a);
  });

  return combined.slice(0, 6);
}

/**
 * Resolves exact coordinates when a user picks an ArcGIS suggestion.
 */
export async function resolvePlaceSuggestion(
  item: PlaceSuggestion,
): Promise<{
  displayText: string;
  city: string;
  address: string;
  latitude?: number;
  longitude?: number;
}> {
  if (typeof item.latitude === 'number' && typeof item.longitude === 'number') {
    return {
      displayText: item.fullText,
      city: item.city,
      address: item.address,
      latitude: item.latitude,
      longitude: item.longitude,
    };
  }

  if (item.source === 'arcgis') {
    try {
      const params = new URLSearchParams({
        SingleLine: item.fullText,
        outFields: 'PlaceName,Place_addr,City,Region,Postal,Country',
        maxLocations: '1',
        f: 'json',
      });
      if (item.magicKey) {
        params.set('magicKey', item.magicKey);
      }
      const res = await fetch(
        `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?${params.toString()}`,
      );
      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{
            address?: string;
            location?: { x: number; y: number };
            attributes?: Record<string, string | undefined>;
          }>;
        };
        const top = data.candidates?.[0];
        if (top?.location) {
          const lat = Number(top.location.y.toFixed(6));
          const lng = Number(top.location.x.toFixed(6));
          const placeAddr = top.attributes?.Place_addr || '';
          const parsedCity = inferCityFromText(placeAddr || item.fullText);
          return {
            displayText: item.fullText,
            city: parsedCity || item.city,
            address: item.address,
            latitude: lat,
            longitude: lng,
          };
        }
      }
    } catch {
      // Return text fields smoothly without blocking selection
    }
  }

  return {
    displayText: item.fullText,
    city: item.city,
    address: item.address,
  };
}

export async function reverseGeocodeCoordinates(
  lat: number,
  lng: number,
): Promise<{ displayText: string; city: string; address: string } | null> {
  try {
    const res = await fetch(
      `https://photon.komoot.io/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`,
      { headers: { Accept: 'application/json' } },
    );
    if (res.ok) {
      const data = (await res.json()) as {
        features?: Array<{ properties?: Record<string, string | undefined> }>;
      };
      const props = data.features?.[0]?.properties;
      if (props) {
        const city =
          props.city || props.town || props.village || props.county || props.state || '';
        const streetLine = [props.housenumber, props.street].filter(Boolean).join(' ');
        const locality = props.suburb || props.district || props.locality || '';
        const displayText = buildCleanLabel([
          props.name && props.name !== city ? props.name : undefined,
          streetLine,
          locality,
          city,
          props.state,
        ]);
        const address = buildCleanLabel([
          props.name && props.name !== city ? props.name : undefined,
          streetLine,
          locality,
          props.postcode,
        ]);
        if (displayText || city) {
          return {
            displayText: displayText || city,
            city: city || inferCityFromText(displayText),
            address: address || displayText || city,
          };
        }
      }
    }
  } catch {
    // Fallback to Nominatim
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&format=json&addressdetails=1`,
      { headers: { Accept: 'application/json' } },
    );
    if (res.ok) {
      const data = (await res.json()) as {
        display_name?: string;
        address?: Record<string, string | undefined>;
      };
      const addr = data.address;
      if (addr) {
        const city =
          addr.city ||
          addr.town ||
          addr.village ||
          addr.municipality ||
          addr.state_district ||
          addr.county ||
          '';
        const road = [addr.house_number, addr.road].filter(Boolean).join(' ');
        const locality =
          addr.neighbourhood || addr.suburb || addr.residential || addr.city_district || '';
        const landmark = addr.amenity || addr.shop;
        const displayText = buildCleanLabel([landmark, road, locality, city, addr.state]);
        const address = buildCleanLabel([landmark, road, locality, addr.postcode]);
        return {
          displayText:
            displayText ||
            (data.display_name ? data.display_name.split(',').slice(0, 3).join(', ').trim() : city),
          city: city || inferCityFromText(displayText),
          address: address || displayText || city,
        };
      }
    }
  } catch {
    // Ignore
  }

  return null;
}
