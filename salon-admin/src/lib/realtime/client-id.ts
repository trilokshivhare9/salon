const CLIENT_ID_STORAGE_KEY = 'styleslot_admin_client_id';

export function getRealtimeClientId(): string {
  if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') {
    return 'ssr-client';
  }
  try {
    let id = sessionStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (!id) {
      id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `cid_${crypto.randomUUID()}`
          : `cid_${Math.random().toString(36).slice(2)}_${Date.now()}`;
      sessionStorage.setItem(CLIENT_ID_STORAGE_KEY, id);
    }
    return id;
  } catch {
    return `cid_${Date.now()}`;
  }
}
