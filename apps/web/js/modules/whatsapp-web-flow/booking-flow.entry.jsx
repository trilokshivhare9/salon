import React from 'react';
import { createRoot } from 'react-dom/client';
import { BookingApp } from './components/BookingApp';

export function mountWhatsAppBookingFlow(rootId, token, options = {}) {
  const container = document.getElementById(rootId);
  if (!container) return null;
  const root = createRoot(container);
  root.render(
    <React.StrictMode>
      <BookingApp token={token} salonSlug={options?.salonSlug || null} />
    </React.StrictMode>,
  );
  return root;
}
