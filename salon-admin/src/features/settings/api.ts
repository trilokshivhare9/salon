import { ENDPOINTS } from '@/config/endpoints';
import { apiRequest } from '@/lib/http/http-client';
import type {
  ChangePasswordPayload,
  DetectedGpsLocation,
  PersonalProfileOwner,
  PersonalProfileSalon,
  StoreSettingsData,
  UpdatePersonalProfilePayload,
  UpdateSalonProfilePayload,
} from '@/features/settings/types';

async function reverseGeocodeCoordinates(
  lat: number,
  lng: number,
): Promise<{
  street: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
}> {
  let street = '';
  let landmark = '';
  let city = '';
  let state = '';
  let pincode = '';

  try {
    const pRes = await fetch(
      `https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}`,
    );
    if (pRes.ok) {
      const pData = (await pRes.json()) as {
        features?: Array<{ properties?: Record<string, string> }>;
      };
      const props = pData.features?.[0]?.properties || {};
      street = props.street || props.name || '';
      city = props.city || props.district || '';
      state = props.state || '';
      const areaParts = [props.county, props.district]
        .filter(Boolean)
        .filter((x) => x !== city);
      landmark = areaParts.join(', ');
      if (props.postcode && /^\d{6}$/.test(props.postcode.trim())) {
        pincode = props.postcode.trim();
      }
    }
  } catch {
    // Non-blocking fallback handled by Nominatim below
  }

  try {
    const nRes = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&addressdetails=1`,
    );
    if (nRes.ok) {
      const nData = (await nRes.json()) as { address?: Record<string, string> };
      const addr = nData.address || {};
      if (!pincode && addr.postcode && /^\d{6}$/.test(addr.postcode.trim())) {
        pincode = addr.postcode.trim();
      }
      if (!city && (addr.city || addr.town || addr.village)) {
        city = addr.city || addr.town || addr.village || '';
      }
      if (!state && addr.state) {
        state = addr.state;
      }
      if (!street) {
        street = [addr.road, addr.suburb || addr.neighbourhood]
          .filter(Boolean)
          .join(', ');
      }
      if (!landmark) {
        const parts = [
          addr.suburb || addr.neighbourhood,
          addr.county || addr.city_district,
        ]
          .filter(Boolean)
          .filter((x) => x !== city);
        landmark = [...new Set(parts)].join(', ');
      }
    }
  } catch {
    // Best-effort reverse geocode
  }

  return { street, landmark, city, state, pincode };
}

async function detectViaIpFallback(): Promise<DetectedGpsLocation> {
  const res = await fetch('https://ipwho.is/');
  if (!res.ok) {
    throw new Error('Could not detect location automatically. Please enter your address.');
  }
  const data = (await res.json()) as {
    success?: boolean;
    latitude?: number;
    longitude?: number;
    city?: string;
    region?: string;
    postal?: string;
  };
  if (data.success === false || !data.latitude || !data.longitude) {
    throw new Error('Location permission denied. Please enter address or Google Maps link manually.');
  }

  const lat = Number(data.latitude);
  const lng = Number(data.longitude);
  const geo = await reverseGeocodeCoordinates(lat, lng);

  return {
    latitude: lat,
    longitude: lng,
    googleMapsUrl: `https://www.google.com/maps?q=${lat},${lng}`,
    locationType: 'NETWORK_IP',
    street: geo.street,
    landmark: geo.landmark,
    city: geo.city || data.city || '',
    state: geo.state || data.region || '',
    pincode:
      geo.pincode ||
      (data.postal && /^\d{6}$/.test(data.postal.trim()) ? data.postal.trim() : ''),
  };
}

export const settingsApi = {
  async fetchStoreSettings(): Promise<StoreSettingsData> {
    const [personal, fullSalon] = await Promise.all([
      apiRequest<{ owner: PersonalProfileOwner; salon: PersonalProfileSalon }>(
        ENDPOINTS.SALONS.PERSONAL_PROFILE,
        { method: 'GET' },
      ),
      apiRequest<PersonalProfileSalon>(ENDPOINTS.SALONS.PROFILE, {
        method: 'GET',
      }).catch(() => null),
    ]);

    return {
      owner: personal.owner,
      salon: {
        ...personal.salon,
        ...(fullSalon || {}),
      },
    };
  },

  updatePersonalProfile(
    payload: UpdatePersonalProfilePayload,
  ): Promise<StoreSettingsData> {
    return apiRequest<StoreSettingsData>(ENDPOINTS.SALONS.PERSONAL_PROFILE, {
      method: 'PUT',
      body: payload,
    });
  },

  updateSalonProfile(
    payload: UpdateSalonProfilePayload,
  ): Promise<PersonalProfileSalon> {
    return apiRequest<PersonalProfileSalon>(ENDPOINTS.SALONS.PROFILE, {
      method: 'PUT',
      body: payload,
    });
  },

  changePassword(
    payload: ChangePasswordPayload,
  ): Promise<{ message?: string }> {
    return apiRequest<{ message?: string }>(ENDPOINTS.AUTH.CHANGE_PASSWORD, {
      method: 'PATCH',
      body: payload,
    });
  },

  detectCurrentLocation(): Promise<DetectedGpsLocation> {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return detectViaIpFallback();
    }

    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const lat = Number(pos.coords.latitude.toFixed(6));
            const lng = Number(pos.coords.longitude.toFixed(6));
            const geo = await reverseGeocodeCoordinates(lat, lng);
            resolve({
              latitude: lat,
              longitude: lng,
              googleMapsUrl: `https://www.google.com/maps?q=${lat},${lng}`,
              locationType: 'GPS',
              street: geo.street,
              landmark: geo.landmark,
              city: geo.city,
              state: geo.state,
              pincode: geo.pincode,
            });
          } catch (err) {
            reject(err);
          }
        },
        async () => {
          try {
            resolve(await detectViaIpFallback());
          } catch (fallbackErr) {
            reject(fallbackErr);
          }
        },
        { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 },
      );
    });
  },
};
