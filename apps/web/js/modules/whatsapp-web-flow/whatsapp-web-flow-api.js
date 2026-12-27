import { API_BASE } from '../../network/http-client.js';
import { ENDPOINTS } from '../../network/endpoints.js';

/**
 * Isolated public API gateway for WhatsApp Web-Flow (#wa-book/:token).
 * Intentionally avoids Salon/Platform auth headers and re-auth modals.
 */
async function requestPublicJson(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'ngrok-skip-browser-warning': '1',
      ...(options.headers || {}),
    },
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const rawMsg =
      (Array.isArray(payload?.message) ? payload.message.join(', ') : payload?.message) ||
      payload?.error ||
      `Request failed (${response.status})`;
    const err = new Error(rawMsg);
    err.status = response.status;
    err.payload = payload;
    throw err;
  }

  if (payload && typeof payload === 'object' && 'data' in payload && payload.data !== undefined) {
    return payload.data;
  }
  return payload;
}

export const WhatsAppWebFlowApi = {
  getSession(token, slug = null) {
    return requestPublicJson(ENDPOINTS.WHATSAPP_WEB_FLOW.SESSION(token, slug), {
      method: 'GET',
    });
  },

  getAvailability(token, serviceIds, date, stylistId = null, slug = null) {
    return requestPublicJson(
      ENDPOINTS.WHATSAPP_WEB_FLOW.AVAILABILITY(token, serviceIds, date, stylistId, slug),
      { method: 'GET' },
    );
  },

  confirmBooking(body) {
    return requestPublicJson(ENDPOINTS.WHATSAPP_WEB_FLOW.CONFIRM, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
};

