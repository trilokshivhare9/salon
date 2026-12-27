import { SITE_CONFIG } from '@/config/site';
import type { PlatformStatsSnapshot } from '@/types/site';

export async function fetchLivePlatformStats(
  signal?: AbortSignal,
): Promise<PlatformStatsSnapshot | null> {
  const endpoint = `${SITE_CONFIG.apiBaseUrl.replace(/\/+$/, '')}/public/platform-stats`;

  const timeoutController = new AbortController();
  const timeoutId = setTimeout(() => timeoutController.abort(), 5000);

  const combinedSignal = signal
    ? AbortSignal.any([signal, timeoutController.signal])
    : timeoutController.signal;

  try {
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: combinedSignal,
    });
    if (!res.ok) return null;

    const json = await res.json();
    const data = json?.data ?? json;
    if (
      typeof data?.registeredSalons === 'number' &&
      typeof data?.totalCustomers === 'number' &&
      typeof data?.totalAppointments === 'number' &&
      typeof data?.activeServices === 'number'
    ) {
      return data as PlatformStatsSnapshot;
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}
