import { Icons } from '../../icons.js';
import { ApiClient } from '../../api.js';
import { AppSnackbar } from '../shared/app-snackbar.js';

/**
 * BookingQrView
 * Dedicated, modular component for Reception Walk-In QR Badge, WhatsApp Chat Link,
 * Storefront Identity, and A5 Acrylic Standee Printing.
 * Styled with the clean, compact, mobile-friendly design language of the Working Hours section.
 */
export class BookingQrView {
  constructor(container, app) {
    this.container = container;
    this.app = app;
    this.profile = null;
    this.servicesCount = 0;
    this.staffCount = 0;
    this.currentTab = 'qr'; // 'qr' or 'storefront'
  }

  /**
   * Factory initializer
   */
  static async init(container, app) {
    const view = new BookingQrView(container, app);
    await view.loadAndRender();
    return view;
  }

  static getQrImageUrl(targetUrl) {
    return `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=1&data=${encodeURIComponent(targetUrl || '')}`;
  }

  static preloadQrImage(profile) {
    if (typeof Image === 'undefined') return;
    const waInfo = BookingQrView.getWhatsAppLinkInfo(profile);
    if (!waInfo?.targetUrl) return;
    const url = BookingQrView.getQrImageUrl(waInfo.targetUrl);
    if (!BookingQrView._preloadedUrls) BookingQrView._preloadedUrls = new Set();
    if (BookingQrView._preloadedUrls.has(url)) return;
    BookingQrView._preloadedUrls.add(url);
    const img = new Image();
    img.src = url;
  }

  static renderQrImageBox(targetUrl, pxSize, altText) {
    const qrImgUrl = BookingQrView.getQrImageUrl(targetUrl);
    return `
      <div style="position: relative; width: ${pxSize}px; height: ${pxSize}px; display: flex; align-items: center; justify-content: center; border-radius: 6px; overflow: hidden; background: #f8fafc;">
        <div class="qr-img-loader" style="position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; background: #f1f5f9; color: #475569; font-size: 0.68rem; font-weight: 700;">
          <div style="width: 22px; height: 22px; border: 2.5px solid rgba(34, 197, 94, 0.25); border-top-color: #16a34a; border-radius: 50%; animation: initial-spin 0.7s linear infinite;"></div>
          <span>Loading QR...</span>
        </div>
        <img src="${qrImgUrl}" alt="${altText}" onload="this.previousElementSibling && (this.previousElementSibling.style.display='none')" style="position: relative; z-index: 1; width: ${pxSize}px; height: ${pxSize}px; display: block; border-radius: 6px;" />
      </div>
    `;
  }

  static async showQuickQrModal(app) {
    const view = new BookingQrView(null, app);
    await view.loadAndRender();
    view.showQuickQrModal();
    return view;
  }

  static async showStandeeModal(app) {
    const view = new BookingQrView(null, app);
    await view.loadAndRender();
    view.showStandeeModal();
    return view;
  }

  static getWhatsAppLinkInfo(profile) {
    const p = profile || {};
    const slug = p.slug || 'salon';
    const bookingUrl = `${window.location.origin}/#book/${slug}`;
    const salonCode = (p.salonCode || '').trim().toUpperCase();
    const mode = p.whatsappMode || p.whatsappAccount?.mode || 'SHARED';
    const isShared = mode !== 'DEDICATED';
    const backendWaUrl = p.whatsappBookingUrl || null;
    const displayDigits = (p.whatsappDisplayPhoneNumber || p.whatsappAccount?.displayPhoneNumber || '').replace(/\D/g, '');

    let whatsappUrl = backendWaUrl;
    if (!whatsappUrl && displayDigits.length >= 10) {
      const text = isShared && salonCode ? `Hi_${salonCode}` : 'Hi';
      whatsappUrl = `https://wa.me/${displayDigits}?text=${encodeURIComponent(text)}`;
    }

    const hasWaUrl = Boolean(whatsappUrl);
    const targetUrl = whatsappUrl || bookingUrl;
    const step2Text = isShared && salonCode ? `2. SEND "Hi_${salonCode}"` : '2. SEND "Hi"';
    const badgeLabel = isShared
      ? (salonCode ? `⚡ Shared Bot • #${salonCode}` : '⚡ Shared Bot')
      : (displayDigits ? `👑 Dedicated (+${displayDigits})` : '👑 Dedicated Bot');

    return {
      isShared,
      mode,
      salonCode,
      bookingUrl,
      whatsappUrl,
      hasWaUrl,
      targetUrl,
      displayPhone: displayDigits ? `+${displayDigits}` : (hasWaUrl ? 'Central WhatsApp' : 'Not configured'),
      step2Text,
      badgeLabel,
    };
  }

  async loadAndRender() {
    this.profile = { ...(this.app?.currentUser?.salon || {}), ...(this.app?.salonProfile || {}) };
    this.servicesCount = (this.app?.servicesList || []).length;
    this.staffCount = (this.app?.staffList || []).length;

    // Refresh profile in background ONLY if salonCode or WhatsApp link info is still missing
    const initialWaInfo = BookingQrView.getWhatsAppLinkInfo(this.profile);
    if (!this.profile.name || !this.profile.salonCode || !initialWaInfo.hasWaUrl) {
      try {
        const fullProfile = await ApiClient.getPersonalProfile(true);
        if (fullProfile?.salon) {
          this.profile = { ...this.profile, ...fullProfile.salon };
          if (this.app) {
            this.app.salonProfile = { ...(this.app.salonProfile || {}), ...fullProfile.salon };
          }
        }
      } catch (e) {
        console.warn('[BookingQrView] Profile load fallback:', e);
      }
    }

    BookingQrView.preloadQrImage(this.profile);
    this.render();
    this.bindEvents();
  }

  getCleanLocation() {
    const raw = this.profile?.address || this.profile?.city || '';
    if (!raw) return 'Location not specified';
    const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
    return parts.length > 0 ? [...new Set(parts)].join(', ') : 'Location not specified';
  }

  getFormattedPhone() {
    const raw = this.profile?.phone || this.app?.currentUser?.phone || '';
    let digits = raw.replace(/[^\d]/g, '');
    if (digits.length === 10) digits = '91' + digits;
    return digits;
  }

  render() {
    if (!this.container) return;

    const profile = this.profile || {};
    const salonName = profile.name || 'Salon Command';
    const waInfo = BookingQrView.getWhatsAppLinkInfo(profile);
    const bookingUrl = waInfo.bookingUrl;
    const whatsappUrl = waInfo.targetUrl;
    const whatsappShareUrl = waInfo.hasWaUrl
      ? `https://api.whatsapp.com/send?text=${encodeURIComponent(`Book your appointment with ${salonName} on WhatsApp: ${whatsappUrl}`)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(`Book your appointment with ${salonName} online: ${bookingUrl}`)}`;

    const cleanLocation = this.getCleanLocation();
    const todayClosure = typeof this.app?.getTodayClosure === 'function' ? this.app.getTodayClosure() : null;
    const isClosedToday = !!todayClosure;

    this.container.innerHTML = `
      <div class="stylist-routine-card" id="booking-qr-main-card">
        <!-- Top Navigation Row: [ Segmented Tabs | Status Badge ] -->
        <div class="stylist-schedule-top-row" style="margin-bottom: 10px;">
          <div class="stylist-schedule-segmented-tabs" id="booking-qr-tabs" style="max-width: 360px; width: 100%;">
            <button type="button" class="schedule-tab-btn ${this.currentTab === 'qr' ? 'active' : ''}" data-tab="qr" id="tab-btn-booking-qr">
              <span>📱 WhatsApp QR</span>
            </button>
            <button type="button" class="schedule-tab-btn ${this.currentTab === 'storefront' ? 'active' : ''}" data-tab="storefront" id="tab-btn-booking-storefront">
              <span>🏢 Storefront Identity</span>
            </button>
          </div>
          <div class="stylist-autosave-badge" style="color: ${isClosedToday ? '#f87171' : '#34d399'};">
            <span class="autosave-dot ${isClosedToday ? 'error' : ''}"></span>
            <span>${isClosedToday ? `Closed (${todayClosure.closureType})` : 'Live & Accepting'}</span>
          </div>
        </div>

        <!-- TAB 1: WhatsApp QR Badge & Actions View -->
        <div id="booking-qr-tab-content-qr" style="display: ${this.currentTab === 'qr' ? 'block' : 'none'};">
          <div class="stylist-bulk-setter-card" style="background: linear-gradient(135deg, rgba(37, 211, 102, 0.08), rgba(15, 23, 42, 0.5)); border: 1px solid rgba(37, 211, 102, 0.25); border-radius: 12px; padding: 14px; box-sizing: border-box; width: 100%;">
            <!-- Header Row -->
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 1px solid rgba(255, 255, 255, 0.08); flex-wrap: wrap; gap: 6px;">
              <div style="display: flex; align-items: center; gap: 6px; color: #25D366; font-size: 0.76rem; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase;">
                ${Icons.whatsapp ? Icons.whatsapp({ size: 15 }) : '💬'}
                <span>Reception Counter Walk-In QR Badge</span>
              </div>
              <span style="font-size: 0.68rem; color: #34d399; background: rgba(52, 211, 153, 0.12); border: 1px solid rgba(52, 211, 153, 0.28); padding: 2px 8px; border-radius: 999px; font-weight: 700;">
                ${waInfo.badgeLabel}
              </span>
            </div>

            <!-- QR Box (Centered & Compact) -->
            <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; background: #ffffff; padding: 10px; border-radius: 12px; border: 2px solid #25D366; box-shadow: 0 4px 16px rgba(37, 211, 102, 0.25); margin: 0 auto 12px auto; width: 150px; box-sizing: border-box;">
              ${BookingQrView.renderQrImageBox(whatsappUrl, 128, 'Customer WhatsApp Booking QR')}
              <span style="font-size: 0.60rem; font-weight: 800; color: #ffffff; background: #25D366; padding: 2px 8px; border-radius: 12px; letter-spacing: 0.04em; text-transform: uppercase; white-space: nowrap;">
                Scan with Camera
              </span>
            </div>

            <!-- Direct URL Row -->
            <div style="margin-bottom: 10px; width: 100%; box-sizing: border-box;">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 4px;">
                <span style="font-size: 0.70rem; font-weight: 800; color: #25D366; letter-spacing: 0.04em; text-transform: uppercase; display: flex; align-items: center; gap: 4px;">
                  ${Icons.whatsapp ? Icons.whatsapp({ size: 12 }) : '💬'} Direct WhatsApp Link
                </span>
                <span style="font-size: 0.66rem; color: #94a3b8; font-weight: 600;">${waInfo.displayPhone}</span>
              </div>
              <div style="display: flex; align-items: center; gap: 8px; background: rgba(0, 0, 0, 0.45); border: 1px solid rgba(37, 211, 102, 0.3); border-radius: 8px; padding: 6px 10px; width: 100%; box-sizing: border-box; overflow: hidden;">
                <span style="color: #25D366; flex-shrink: 0; display: flex; align-items: center;">${Icons.whatsapp ? Icons.whatsapp({ size: 14 }) : '💬'}</span>
                <span style="font-family: ui-monospace, monospace; font-size: 0.75rem; color: #4ade80; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; user-select: all;" title="${whatsappUrl}">
                  ${whatsappUrl}
                </span>
                <button type="button" class="btn btn-secondary btn-sm" id="btn-copy-qr-link" data-url="${whatsappUrl}" style="height: 28px; padding: 0 10px; font-size: 0.72rem; border-radius: 6px; flex-shrink: 0; display: inline-flex; align-items: center; gap: 4px;">
                  ${Icons.copy({ size: 11 })}
                  <span>Copy</span>
                </button>
              </div>
            </div>

            <!-- Action Buttons Grid (Responsive & Aligned) -->
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 8px; width: 100%; box-sizing: border-box; margin-bottom: 10px;">
              <a href="${whatsappUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-primary" style="text-decoration: none; height: 36px; padding: 0 8px; font-size: 0.74rem; font-weight: 700; border-radius: 8px; background: #25D366; border-color: #25D366; color: #ffffff; display: flex; align-items: center; justify-content: center; gap: 6px; box-shadow: 0 2px 8px rgba(37, 211, 102, 0.25);">
                ${Icons.whatsapp ? Icons.whatsapp({ size: 14 }) : '💬'}
                <span>Open Chat</span>
              </a>
              <a href="${whatsappShareUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary" style="text-decoration: none; height: 36px; padding: 0 8px; font-size: 0.74rem; font-weight: 600; border-radius: 8px; color: #34d399; background: rgba(52, 211, 153, 0.1); border-color: rgba(52, 211, 153, 0.3); display: flex; align-items: center; justify-content: center; gap: 6px;">
                ${Icons.share ? Icons.share({ size: 13 }) : '📤'}
                <span>Share Link</span>
              </a>
              <button type="button" class="btn btn-primary" id="btn-print-standee" style="height: 36px; padding: 0 8px; font-size: 0.74rem; font-weight: 700; border-radius: 8px; background: linear-gradient(135deg, #8B3DFF, #6D28D9); border: none; color: #ffffff; display: flex; align-items: center; justify-content: center; gap: 6px; box-shadow: 0 2px 10px rgba(139, 61, 255, 0.35);">
                ${Icons.qrCode ? Icons.qrCode({ size: 13 }) : '🖨️'}
                <span>Print Standee</span>
              </button>
            </div>

            <!-- Reception Tip Box -->
            <div style="background: rgba(37, 211, 102, 0.05); border: 1px solid rgba(37, 211, 102, 0.18); border-radius: 8px; padding: 8px 10px; font-size: 0.70rem; color: #94a3b8; line-height: 1.45; word-break: break-word;">
              ${hasValidPhone
                ? `💡 <strong style="color: #e2e8f0;">Reception Tip:</strong> When walk-ins scan this QR code with their mobile camera, WhatsApp opens directly to <strong style="color: #4ade80;">+${salonPhone}</strong> to chat and reserve their chair in 30 seconds.`
                : `⚠️ <strong style="color: #f87171;">Phone Required:</strong> Please configure your WhatsApp number in Salon Profile so customers can connect directly.`
              }
            </div>
          </div>
        </div>

        <!-- TAB 2: Verified Storefront Identity View -->
        <div id="booking-qr-tab-content-storefront" style="display: ${this.currentTab === 'storefront' ? 'block' : 'none'};">
          <div class="stylist-roster-card">
            <div class="stylist-roster-header">
              <div class="stylist-roster-header-left">
                ${Icons.store ? Icons.store({ size: 14, color: '#34d399' }) : '🏢'}
                <span class="stylist-roster-title">Verified Store Identity</span>
              </div>
              <span class="stylist-roster-count">Public Profile</span>
            </div>

            <!-- Quick Web Link Row -->
            <div class="roster-sync-banner" id="banner-open-web-store" style="cursor: default;">
              <div class="roster-sync-banner-left">
                <span class="roster-sync-banner-icon" style="background: rgba(52, 211, 153, 0.15); border-color: rgba(52, 211, 153, 0.3); color: #34d399;">🌐</span>
                <div class="roster-sync-banner-info">
                  <span class="roster-sync-banner-title">Online Customer Booking Portal</span>
                  <span class="roster-sync-banner-sub" style="color: #94a3b8;">${bookingUrl}</span>
                </div>
              </div>
              <div style="display: flex; gap: 6px;">
                <button type="button" class="btn btn-secondary btn-sm" id="btn-copy-web-link" data-url="${bookingUrl}" style="height: 28px; padding: 0 8px; font-size: 0.70rem;">
                  ${Icons.copy({ size: 11 })}
                  <span>Copy</span>
                </button>
                <a href="${bookingUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm" style="height: 28px; padding: 0 8px; font-size: 0.70rem; text-decoration: none; color: #a5b4fc;">
                  <span>Open ↗</span>
                </a>
              </div>
            </div>

            <!-- Identity Rows Table -->
            <div style="padding: 10px 14px; display: flex; flex-direction: column; gap: 8px;">
              <div style="display: flex; justify-content: space-between; align-items: center; padding: 4px 0; border-bottom: 1px solid rgba(255,255,255,0.04); font-size: 0.78rem;">
                <span style="color: #94a3b8;">Salon Brand</span>
                <span style="color: #f8fafc; font-weight: 700;">${salonName}</span>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center; padding: 4px 0; border-bottom: 1px solid rgba(255,255,255,0.04); font-size: 0.78rem;">
                <span style="color: #94a3b8;">Store Handle</span>
                <span style="color: #a5b4fc; font-family: ui-monospace, monospace; font-weight: 600;">@${slug}</span>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center; padding: 4px 0; border-bottom: 1px solid rgba(255,255,255,0.04); font-size: 0.78rem;">
                <span style="color: #94a3b8;">Location</span>
                <span style="color: #cbd5e1; max-width: 65%; text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${cleanLocation}">${cleanLocation}</span>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center; padding: 4px 0; border-bottom: 1px solid rgba(255,255,255,0.04); font-size: 0.78rem;">
                <span style="color: #94a3b8;">WhatsApp Phone</span>
                <span style="color: #4ade80; font-weight: 600;">${hasValidPhone ? `+${salonPhone}` : 'Not configured'}</span>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center; padding: 4px 0; font-size: 0.78rem;">
                <span style="color: #94a3b8;">Storefront Status</span>
                <span style="color: ${isClosedToday ? '#f87171' : '#34d399'}; font-weight: 700;">
                  ${isClosedToday ? `🔴 Closed (${todayClosure.closureType})` : '🟢 Live & Accepting Appointments'}
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- Operations Telemetry Metric Strip (High-Density & Clean) -->
        <div class="ops-telemetry-grid" style="margin-top: 10px;">
          <div class="ops-telemetry-item">
            <span class="ops-telemetry-label">Services</span>
            <span class="ops-telemetry-val">${this.servicesCount} items</span>
          </div>
          <div class="ops-telemetry-item">
            <span class="ops-telemetry-label">Stylists</span>
            <span class="ops-telemetry-val">${this.staffCount} active</span>
          </div>
          <div class="ops-telemetry-item">
            <span class="ops-telemetry-label">Queue Flow</span>
            <span class="ops-telemetry-val" style="color: #34d399;">30s Instant</span>
          </div>
          <div class="ops-telemetry-item">
            <span class="ops-telemetry-label">Standee Format</span>
            <span class="ops-telemetry-val" style="color: #a78bfa;">A5 Acrylic</span>
          </div>
        </div>
      </div>
    `;
  }

  bindEvents() {
    if (!this.container) return;

    // Segmented tab switching: QR vs Storefront
    const btnTabQr = this.container.querySelector('#tab-btn-booking-qr');
    const btnTabStore = this.container.querySelector('#tab-btn-booking-storefront');
    const contentQr = this.container.querySelector('#booking-qr-tab-content-qr');
    const contentStore = this.container.querySelector('#booking-qr-tab-content-storefront');

    if (btnTabQr && btnTabStore) {
      btnTabQr.onclick = (e) => {
        e.preventDefault();
        this.currentTab = 'qr';
        btnTabQr.classList.add('active');
        btnTabStore.classList.remove('active');
        if (contentQr) contentQr.style.display = 'block';
        if (contentStore) contentStore.style.display = 'none';
      };

      btnTabStore.onclick = (e) => {
        e.preventDefault();
        this.currentTab = 'storefront';
        btnTabStore.classList.add('active');
        btnTabQr.classList.remove('active');
        if (contentQr) contentQr.style.display = 'none';
        if (contentStore) contentStore.style.display = 'block';
      };
    }

    // Copy QR WhatsApp link button
    this.container.querySelector('#btn-copy-qr-link')?.addEventListener('click', (e) => {
      const url = e.currentTarget.getAttribute('data-url');
      if (url) {
        navigator.clipboard.writeText(url);
        if (typeof this.app?.showToast === 'function') {
          this.app.showToast('WhatsApp booking link copied!', 'success');
        } else {
          AppSnackbar.success('WhatsApp booking link copied!');
        }
      }
    });

    // Copy web booking link button
    this.container.querySelector('#btn-copy-web-link')?.addEventListener('click', (e) => {
      const url = e.currentTarget.getAttribute('data-url');
      if (url) {
        navigator.clipboard.writeText(url);
        if (typeof this.app?.showToast === 'function') {
          this.app.showToast('Online booking link copied!', 'success');
        } else {
          AppSnackbar.success('Online booking link copied!');
        }
      }
    });

    // Print standee button
    this.container.querySelector('#btn-print-standee')?.addEventListener('click', () => {
      this.showStandeeModal();
    });
  }

  static formatTime12h(raw) {
    if (!raw) return '';
    const [hStr, mStr] = String(raw).split(':');
    let h = parseInt(hStr, 10);
    const m = mStr || '00';
    if (isNaN(h)) return raw;
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${m} ${ampm}`;
  }

  static formatDisplayPhone(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('91')) {
      return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
    }
    if (digits.length === 10) {
      return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
    }
    return raw ? String(raw).trim() : '';
  }

  static escapeHtml(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  getPosterData() {
    const p = this.profile || {};
    const waInfo = BookingQrView.getWhatsAppLinkInfo(p);
    const salonName = p.name || 'Salon';
    const city = p.city || (p.address ? p.address.split(',')[0].trim() : '');
    const locationText = p.city || p.address || 'Walk-In Desk';

    let hoursText = '9:00 AM – 9:00 PM';
    const startRaw = p.defaultStartTime || (Array.isArray(p.workingHours) ? p.workingHours.find((w) => !w.isClosed)?.startTime : null);
    const endRaw = p.defaultEndTime || (Array.isArray(p.workingHours) ? p.workingHours.find((w) => !w.isClosed)?.endTime : null);
    if (startRaw && endRaw) {
      hoursText = `Open Daily · ${BookingQrView.formatTime12h(startRaw)} – ${BookingQrView.formatTime12h(endRaw)}`;
    }

    const phoneText = BookingQrView.formatDisplayPhone(p.phone || this.app?.currentUser?.phone || '');
    const waBookingDisplay = BookingQrView.formatDisplayPhone(waInfo.displayPhone) || waInfo.displayPhone;
    const step2Cmd = waInfo.isShared && waInfo.salonCode ? `Send "Hi_${waInfo.salonCode}"` : 'Send "Hi"';
    const shortUrl = waInfo.targetUrl.replace(/^https?:\/\//, '');
    const qrImgUrl = BookingQrView.getQrImageUrl(waInfo.targetUrl);
    const fileSlug = (p.slug || salonName || 'salon')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    return {
      salonName,
      city,
      locationText,
      hoursText,
      phoneText,
      waInfo,
      targetUrl: waInfo.targetUrl,
      shortUrl,
      waBookingDisplay,
      step2Cmd,
      qrImgUrl,
      fileSlug,
    };
  }

  renderPosterSheetHtml(data, { isPrint = false } = {}) {
    const e = BookingQrView.escapeHtml;
    const qrSize = isPrint ? 210 : 162;

    return `
      <div class="poster-sheet" style="position: relative; background: #ffffff; color: #0f172a; border-radius: ${isPrint ? '18px' : '14px'}; padding: ${isPrint ? '30px 26px 22px' : '20px 14px 14px'}; border: 1.5px solid #e2e8f0; text-align: center; box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
        <!-- Top A5 Print Crop Corner Guides -->
        <span style="position:absolute;top:10px;left:10px;width:12px;height:12px;border-top:2px solid #cbd5e1;border-left:2px solid #cbd5e1;border-radius:2px 0 0 0;pointer-events:none;"></span>
        <span style="position:absolute;top:10px;right:10px;width:12px;height:12px;border-top:2px solid #cbd5e1;border-right:2px solid #cbd5e1;border-radius:0 2px 0 0;pointer-events:none;"></span>
        <span style="position:absolute;bottom:10px;left:10px;width:12px;height:12px;border-bottom:2px solid #cbd5e1;border-left:2px solid #cbd5e1;border-radius:0 0 0 2px;pointer-events:none;"></span>
        <span style="position:absolute;bottom:10px;right:10px;width:12px;height:12px;border-bottom:2px solid #cbd5e1;border-right:2px solid #cbd5e1;border-radius:0 0 2px 0;pointer-events:none;"></span>

        <!-- 1. Top Pill & Salon Identity -->
        <div style="display: inline-flex; align-items: center; gap: 6px; background: #16a34a; color: #ffffff; padding: 5px 14px; border-radius: 999px; font-size: ${isPrint ? '11px' : '0.62rem'}; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; margin-bottom: ${isPrint ? '14px' : '10px'};">
          <span>💬 BOOK IN 30 SECONDS ON WHATSAPP</span>
        </div>

        <div style="font-size: ${isPrint ? '30px' : '1.45rem'}; font-weight: 900; letter-spacing: -0.025em; color: #0f172a; line-height: 1.15; margin-bottom: ${isPrint ? '8px' : '6px'};">
          ${e(data.salonName)}
        </div>

        <div style="display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 6px 12px; font-size: ${isPrint ? '12px' : '0.68rem'}; color: #475569; font-weight: 600; margin-bottom: ${isPrint ? '18px' : '12px'};">
          <span>📍 ${e(data.locationText)}</span>
          <span>🕒 ${e(data.hoursText)}</span>
          ${data.phoneText ? `<span>📞 ${e(data.phoneText)}</span>` : ''}
        </div>

        <!-- 2. Hero Emerald-Framed QR Code -->
        <div style="display: inline-flex; align-items: center; justify-content: center; padding: ${isPrint ? '14px' : '10px'}; background: #ffffff; border: 2.5px solid #22c55e; border-radius: 16px; box-shadow: 0 6px 20px rgba(34, 197, 94, 0.12); margin-bottom: ${isPrint ? '12px' : '10px'};">
          ${isPrint
            ? `<img src="${data.qrImgUrl}" alt="WhatsApp Booking QR" style="width:${qrSize}px;height:${qrSize}px;display:block;border-radius:4px;" />`
            : BookingQrView.renderQrImageBox(data.targetUrl, qrSize, 'WhatsApp Booking QR')
          }
        </div>

        <div style="margin-bottom: 8px;">
          <span style="display: inline-flex; align-items: center; gap: 5px; background: #ffffff; border: 1px solid #cbd5e1; color: #334155; padding: 4px 12px; border-radius: 999px; font-size: ${isPrint ? '10px' : '0.58rem'}; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase;">
            📷 SCAN WITH PHONE CAMERA OR GOOGLE LENS
          </span>
        </div>

        <div style="margin-bottom: ${isPrint ? '14px' : '10px'};">
          <span style="display: inline-block; background: #ecfdf5; border: 1px solid #bbf7d0; color: #0f172a; padding: 5px 14px; border-radius: 999px; font-size: ${isPrint ? '13px' : '0.72rem'}; font-weight: 700;">
            ${data.waInfo.salonCode
              ? `Salon Code: <strong style="color:#16a34a;">#${e(data.waInfo.salonCode)}</strong>`
              : `<strong style="color:#16a34a;">Direct WhatsApp Booking</strong>`
            }
          </span>
        </div>

        <!-- 3. Direct Fallback Strip -->
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: ${isPrint ? '10px 14px' : '8px 10px'}; margin-bottom: ${isPrint ? '14px' : '10px'};">
          <div style="font-size: ${isPrint ? '14px' : '0.76rem'}; font-weight: 800; color: #0f172a; margin-bottom: 2px;">
            ${data.waInfo.hasWaUrl ? `💬 WhatsApp Booking: ${e(data.waBookingDisplay)}` : '🌐 Online Booking Portal'}
          </div>
          <div style="font-family: ui-monospace, monospace; font-size: ${isPrint ? '12px' : '0.66rem'}; color: #475569; word-break: break-all;">
            ${e(data.shortUrl)}
          </div>
        </div>

        <!-- 4. 3 Simple Step Cards -->
        <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: ${isPrint ? '10px' : '6px'}; margin-bottom: ${isPrint ? '16px' : '12px'}; text-align: center;">
          <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; padding: ${isPrint ? '10px 6px' : '8px 4px'};">
            <div style="font-size: ${isPrint ? '13px' : '0.72rem'}; font-weight: 800; color: #0f172a; margin-bottom: 2px;">1. Scan QR</div>
            <div style="font-size: ${isPrint ? '10px' : '0.58rem'}; color: #64748b; line-height: 1.3;">Open camera &amp; scan</div>
          </div>
          <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; padding: ${isPrint ? '10px 6px' : '8px 4px'};">
            <div style="font-size: ${isPrint ? '13px' : '0.72rem'}; font-weight: 800; color: #16a34a; margin-bottom: 2px; word-break: break-word;">2. ${e(data.step2Cmd)}</div>
            <div style="font-size: ${isPrint ? '10px' : '0.58rem'}; color: #64748b; line-height: 1.3;">Opens WhatsApp automatically</div>
          </div>
          <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; padding: ${isPrint ? '10px 6px' : '8px 4px'};">
            <div style="font-size: ${isPrint ? '13px' : '0.72rem'}; font-weight: 800; color: #0f172a; margin-bottom: 2px;">3. Book Chair</div>
            <div style="font-size: ${isPrint ? '10px' : '0.58rem'}; color: #64748b; line-height: 1.3;">Pick service, stylist &amp; time</div>
          </div>
        </div>

        <!-- 5. Minimal Footer -->
        <div style="border-top: 1px solid #e2e8f0; padding-top: 8px; font-size: ${isPrint ? '11px' : '0.62rem'}; color: #64748b; font-weight: 600;">
          No App Download Required • Powered by <strong style="color:#0f172a;">StyleSlot</strong>
        </div>
      </div>
    `;
  }

  async downloadPosterPng(data, btnEl) {
    const origHtml = btnEl?.innerHTML;
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.innerHTML = '<span>Generating PNG...</span>';
    }
    try {
      const qrImg = new Image();
      qrImg.crossOrigin = 'anonymous';
      await new Promise((resolve, reject) => {
        qrImg.onload = resolve;
        qrImg.onerror = reject;
        qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=520x520&margin=1&data=${encodeURIComponent(data.targetUrl)}`;
      });

      const W = 1240;
      const H = 1754;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');

      const roundRect = (x, y, w, h, r) => {
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, r);
      };

      // White printable background + outer border + corner marks
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 4;
      roundRect(42, 42, W - 84, H - 84, 34);
      ctx.stroke();

      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 4;
      const m = 24;
      const c = 28;
      [
        [m, m, 1, 1],
        [W - m, m, -1, 1],
        [m, H - m, 1, -1],
        [W - m, H - m, -1, -1],
      ].forEach(([cx, cy, dx, dy]) => {
        ctx.beginPath();
        ctx.moveTo(cx + dx * c, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * c);
        ctx.stroke();
      });

      // Top green badge pill
      ctx.fillStyle = '#16a34a';
      roundRect(W / 2 - 270, 96, 540, 58, 29);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BOOK IN 30 SECONDS ON WHATSAPP', W / 2, 133);

      // Salon Name
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 72px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(data.salonName.slice(0, 26), W / 2, 240);

      // Location | Hours | Phone row
      ctx.fillStyle = '#475569';
      ctx.font = '600 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const metaParts = [`📍 ${data.locationText}`, `🕒 ${data.hoursText}`];
      if (data.phoneText) metaParts.push(`📞 ${data.phoneText}`);
      ctx.fillText(metaParts.join('   •   ').slice(0, 82), W / 2, 296);

      // Emerald QR outer card
      const qrBoxSize = 620;
      const qrBoxX = (W - qrBoxSize) / 2;
      const qrBoxY = 355;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 6;
      roundRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 36);
      ctx.fill();
      ctx.stroke();

      ctx.drawImage(qrImg, qrBoxX + 45, qrBoxY + 45, qrBoxSize - 90, qrBoxSize - 90);

      // Camera scan pill
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3;
      roundRect(W / 2 - 310, 1018, 620, 52, 26);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#334155';
      ctx.font = '800 21px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText('SCAN WITH PHONE CAMERA OR GOOGLE LENS', W / 2, 1051);

      // Salon Code pill
      ctx.fillStyle = '#ecfdf5';
      ctx.strokeStyle = '#bbf7d0';
      roundRect(W / 2 - 220, 1094, 440, 62, 31);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#15803d';
      ctx.font = '800 30px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(
        data.waInfo.salonCode ? `Salon Code: #${data.waInfo.salonCode}` : 'Direct WhatsApp Booking',
        W / 2,
        1135,
      );

      // Direct WhatsApp strip
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#e2e8f0';
      roundRect(96, 1188, W - 192, 130, 22);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.font = '800 34px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(
        data.waInfo.hasWaUrl ? `WhatsApp Booking: ${data.waBookingDisplay}` : 'Online Booking Portal',
        W / 2,
        1242,
      );
      ctx.fillStyle = '#475569';
      ctx.font = '600 25px ui-monospace, Menlo, monospace';
      ctx.fillText(data.shortUrl.slice(0, 64), W / 2, 1290);

      // 3 Step Cards
      const steps = [
        { title: '1. Scan QR', sub: 'Open camera & scan', color: '#0f172a' },
        { title: `2. ${data.step2Cmd}`, sub: 'Opens WhatsApp automatically', color: '#16a34a' },
        { title: '3. Book Chair', sub: 'Pick service, stylist & time', color: '#0f172a' },
      ];
      const gap = 24;
      const cardW = (W - 192 - gap * 2) / 3;
      steps.forEach((st, idx) => {
        const cx = 96 + idx * (cardW + gap);
        const cy = 1352;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 3;
        roundRect(cx, cy, cardW, 186, 22);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = st.color;
        ctx.font = '800 26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(st.title, cx + cardW / 2, cy + 78);
        ctx.fillStyle = '#64748b';
        ctx.font = '600 21px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(st.sub, cx + cardW / 2, cy + 122);
      });

      // Bottom footer
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(96, 1590);
      ctx.lineTo(W - 96, 1590);
      ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.font = '600 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText('No App Download Required  •  Powered by StyleSlot', W / 2, 1648);

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('PNG generation failed');
      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = `${data.fileSlug}-whatsapp-qr-poster.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);
      if (typeof this.app?.showToast === 'function') {
        this.app.showToast('QR Poster PNG downloaded!', 'success');
      } else {
        AppSnackbar.success('QR Poster PNG downloaded!');
      }
    } catch (err) {
      console.warn('[BookingQrView] PNG export fallback to Print/PDF:', err);
      AppSnackbar.warning('Direct PNG download was blocked; opening Print / Save PDF instead.');
      document.getElementById('btn-trigger-print-standee')?.click();
    } finally {
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.innerHTML = origHtml;
      }
    }
  }

  showStandeeModal() {
    const modalContainer = document.getElementById('modal-container');
    if (!modalContainer) return;

    const data = this.getPosterData();
    const sheetPreviewHtml = this.renderPosterSheetHtml(data, { isPrint: false });
    const sheetPrintHtml = this.renderPosterSheetHtml(data, { isPrint: true });

    modalContainer.innerHTML = `
      <div class="modal-backdrop show" style="z-index: 99999;">
        <div class="modal-content" style="max-width: 500px; width: 95%; max-height: 92vh; overflow-y: auto; text-align: center; padding: 18px 14px; border-radius: 16px; margin: 12px auto; box-sizing: border-box;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
            <div style="text-align: left;">
              <h3 style="margin: 0; font-size: 1.05rem; font-weight: 800; color: #fff; display: flex; align-items: center; gap: 8px;">
                <span>🖼️ Printable Salon QR Poster</span>
              </h3>
              <p style="margin: 2px 0 0 0; font-size: 0.72rem; color: #94a3b8;">
                Ready-to-print A5 desk standee for <strong style="color:#e2e8f0;">${BookingQrView.escapeHtml(data.salonName)}</strong>.
              </p>
            </div>
            <button class="close-btn" id="btn-close-standee-modal" style="width: 30px; height: 30px; font-size: 1.1rem;">&times;</button>
          </div>

          <!-- Printable Poster Visual Preview -->
          <div id="standee-print-preview" style="margin-bottom: 14px;">
            ${sheetPreviewHtml}
          </div>

          <!-- Download / Print Actions -->
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            <button type="button" class="btn btn-secondary" id="btn-cancel-standee" style="flex: 0.8; min-width: 78px; height: 38px;">Close</button>
            <button type="button" class="btn btn-secondary" id="btn-trigger-print-standee" style="flex: 1.2; min-width: 118px; height: 38px; font-weight: 700;">
              <span>🖨️ Print / PDF</span>
            </button>
            <button type="button" class="btn btn-primary" id="btn-download-poster-png" style="flex: 1.5; min-width: 145px; height: 38px; background: linear-gradient(135deg, #16a34a 0%, #22c55e 100%); border-color: #16a34a; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${Icons.download ? Icons.download({ size: 15, color: '#ffffff' }) : '⬇️'}
              <span>Download PNG</span>
            </button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-close-standee-modal')?.addEventListener('click', () => (modalContainer.innerHTML = ''));
    document.getElementById('btn-cancel-standee')?.addEventListener('click', () => (modalContainer.innerHTML = ''));

    document.getElementById('btn-download-poster-png')?.addEventListener('click', (e) => {
      this.downloadPosterPng(data, e.currentTarget);
    });

    document.getElementById('btn-trigger-print-standee')?.addEventListener('click', () => {
      const printWin = window.open('', '_blank', 'width=720,height=920');
      if (!printWin) {
        AppSnackbar.warning('Popup blocked! Please allow popups for this site in your browser to print or save PDF.');
        return;
      }
      printWin.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>QR Booking Poster - ${BookingQrView.escapeHtml(data.salonName)}</title>
          <style>
            @page { size: A5 portrait; margin: 8mm; }
            * { box-sizing: border-box; }
            body {
              margin: 0;
              padding: 12px;
              background: #ffffff;
              display: flex;
              align-items: center;
              justify-content: center;
              min-height: 95vh;
            }
            .poster-sheet {
              width: 100%;
              max-width: 490px;
              box-shadow: none !important;
            }
          </style>
        </head>
        <body>
          ${sheetPrintHtml}
          <script>
            (function() {
              var img = document.querySelector('img');
              function trigger() { setTimeout(function() { window.print(); }, 250); }
              if (!img || img.complete) { trigger(); }
              else { img.onload = trigger; img.onerror = trigger; }
            })();
          </script>
        </body>
        </html>
      `);
      printWin.document.close();
    });
  }

  showQuickQrModal() {
    const modalContainer = document.getElementById('modal-container');
    if (!modalContainer) return;

    const profile = this.profile || {};
    const waInfo = BookingQrView.getWhatsAppLinkInfo(profile);
    const targetUrl = waInfo.targetUrl;

    modalContainer.innerHTML = `
      <div class="modal-backdrop show" style="z-index: 99999;">
        <div class="modal-content" style="text-align: center; max-width: 420px; width: 94%; padding: 20px 16px; border-radius: 16px; margin: 16px auto; box-sizing: border-box;">
          <div class="modal-header" style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
            <h3 style="display: flex; align-items: center; gap: 8px; margin: 0; font-size: 1.05rem; font-weight: 800;">
              <span style="color: #25D366;">💬</span> WhatsApp Booking QR
            </h3>
            <button class="close-btn" id="btn-close-wa-modal" style="width: 30px; height: 30px; font-size: 1.1rem;">&times;</button>
          </div>

          <p style="font-size: 0.80rem; color: #94a3b8; margin-bottom: 14px;">
            ${waInfo.hasWaUrl
              ? `Scan this QR code with any phone camera to open <strong>WhatsApp Booking</strong>${waInfo.salonCode ? ` (Salon Code: <code>#${waInfo.salonCode}</code>)` : ''}.`
              : 'Scan this QR code to open the online customer booking portal.'
            }
          </p>

          <div style="background: #ffffff; padding: 12px; border-radius: 14px; display: inline-block; margin-bottom: 14px; box-shadow: 0 8px 30px rgba(37,211,102,0.25); border: 2px solid #25D366;">
            ${BookingQrView.renderQrImageBox(targetUrl, 180, 'Booking QR Code')}
          </div>

          <div style="background: rgba(37,211,102,0.08); padding: 8px 12px; border-radius: 8px; border: 1px solid rgba(37,211,102,0.25); margin-bottom: 16px; text-align: left; width: 100%; box-sizing: border-box; overflow: hidden;">
            <div style="font-size: 0.65rem; color: #25D366; font-weight: 800; letter-spacing: 0.04em;">${waInfo.hasWaUrl ? 'DIRECT WHATSAPP CHAT LINK' : 'ONLINE BOOKING LINK'}</div>
            <div style="font-size: 0.78rem; font-family: monospace; color: #e2e8f0; word-break: break-all; margin-top: 3px;">${targetUrl}</div>
          </div>

          <div style="display: flex; gap: 8px;">
            <button class="btn btn-secondary" style="flex: 1; height: 38px;" id="btn-copy-wa-modal-link">📋 Copy Link</button>
            <a href="${targetUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-primary" style="flex: 1; height: 38px; background: #25D366; border-color: #25D366; color: #ffffff; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; text-decoration: none;">
              ${waInfo.hasWaUrl ? 'Open WhatsApp 💬' : 'Open Booking 🌐'}
            </a>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-close-wa-modal')?.addEventListener('click', () => (modalContainer.innerHTML = ''));

    document.getElementById('btn-copy-wa-modal-link')?.addEventListener('click', () => {
      navigator.clipboard.writeText(targetUrl);
      if (typeof this.app?.showToast === 'function') {
        this.app.showToast('Booking link copied to clipboard!', 'success');
      } else {
        AppSnackbar.success('Booking link copied to clipboard!');
      }
    });
  }
}
