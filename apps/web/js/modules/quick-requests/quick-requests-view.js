/**
 * QUICK BOOKING REQUESTS PAGE VIEW
 *
 * Dedicated responsive workspace page for reviewing, accepting, and rejecting
 * incoming WhatsApp booking requests across desktop and mobile.
 */
import { Icons } from '../../icons.js';

export class QuickRequestsView {
  static formatTime(raw) {
    if (!raw) return 'ASAP';
    const str = String(raw).trim();
    if (/^\d{1,2}:\d{2}\s*(AM|PM)?$/i.test(str)) return str;
    const d = new Date(str);
    if (isNaN(d.getTime())) return str;
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  }

  static escapeHtml(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  static getInitials(name) {
    if (!name) return 'CL';
    const parts = String(name).trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return String(name).trim().slice(0, 2).toUpperCase() || 'CL';
  }

  static extractServiceName(req) {
    if (Array.isArray(req?.services) && req.services.length > 0) {
      const names = req.services
        .map((s) => s?.name || s?.service?.name || s?.serviceNameSnapshot || '')
        .filter(Boolean);
      if (names.length > 0) return names.join(' + ');
    }
    return req?.service?.name || req?.serviceName || req?.serviceNameSnapshot || 'Salon Service';
  }

  static render(state = {}) {
    const {
      allRequests = [],
      filteredRequests = [],
      filter = 'ALL',
      searchQuery = '',
      processingIds = new Set(),
      isRefreshing = false,
      backLabel = 'Dashboard',
    } = state;

    const totalCount = allRequests.length;
    const whatsappCount = allRequests.filter((r) => r.source === 'WHATSAPP').length;
    const qrCount = allRequests.filter((r) => r.source === 'QUICK_BOOK').length;
    const showSearchRow = totalCount > 0 || Boolean(searchQuery.trim());
    const showChannelFilters = qrCount > 0;

    return `
      <div class="quick-requests-page">
        <!-- Compact Top Back + Toolbar Bar (Clean on Mobile & Desktop) -->
        <div class="qr-page-toolbar glass-panel">
          <div class="qr-subpage-bar">
            <div class="qr-subpage-left">
              <button type="button" class="qr-back-btn" id="btn-qr-back" title="Back to ${this.escapeHtml(backLabel)}">
                ${Icons.chevronLeft({ size: 16, color: '#e2e8f0' })}
                <span>Back</span>
              </button>

              <div class="qr-subpage-heading">
                <span class="qr-subpage-title">Quick Requests</span>
                <span class="qr-pending-pill ${totalCount > 0 ? 'has-pending' : ''}">
                  ${totalCount} Pending
                </span>
              </div>
            </div>

            <div class="qr-subpage-right">
              ${showSearchRow ? `
                <div class="qr-search-wrap">
                  <span class="qr-search-icon">${Icons.search({ size: 14, color: '#94a3b8' })}</span>
                  <input type="text" class="form-control qr-search-input" id="qr-page-search" value="${this.escapeHtml(searchQuery)}" placeholder="Search client, phone, service..." />
                </div>
              ` : ''}

              <button type="button" class="btn btn-secondary btn-sm qr-refresh-btn" id="btn-qr-page-refresh" ${isRefreshing ? 'disabled' : ''}>
                ${Icons.refreshCw({ size: 13 })}
                <span class="qr-refresh-label">${isRefreshing ? 'Syncing...' : 'Refresh'}</span>
              </button>
            </div>
          </div>

          ${showChannelFilters ? `
            <div class="qr-controls-row">
              <div class="qr-filter-row">
                <button type="button" class="qr-filter-chip ${filter === 'ALL' ? 'active' : ''}" data-filter="ALL">
                  All (${totalCount})
                </button>
                <button type="button" class="qr-filter-chip ${filter === 'WHATSAPP' ? 'active' : ''}" data-filter="WHATSAPP">
                  WhatsApp (${whatsappCount})
                </button>
                <button type="button" class="qr-filter-chip ${filter === 'QUICK_BOOK' ? 'active' : ''}" data-filter="QUICK_BOOK">
                  Store QR (${qrCount})
                </button>
              </div>
            </div>
          ` : ''}
        </div>

        <!-- Requests Grid / Empty State -->
        ${filteredRequests.length === 0 ? `
          <div class="qr-empty-card glass-panel">
            <div class="qr-empty-icon">
              ${Icons.check({ size: 24, color: '#34d399', strokeWidth: 2.5 })}
            </div>
            <h3 style="margin: 0 0 6px; font-size: 1.02rem; font-weight: 800; color: #f8fafc;">
              ${totalCount === 0 ? 'All Caught Up' : 'No Matching Requests'}
            </h3>
            <p style="margin: 0; font-size: 0.8rem; color: #94a3b8; max-width: 320px; line-height: 1.5;">
              ${totalCount === 0
          ? 'No pending WhatsApp booking requests right now. New bookings appear here automatically.'
          : 'No pending requests match your current search or filter.'}
            </p>
            <div style="display: flex; gap: 10px; margin-top: 16px; flex-wrap: wrap; justify-content: center;">
              ${totalCount > 0 ? `
                <button type="button" class="btn btn-secondary btn-sm btn-qr-reset-filters">Reset Filters</button>
              ` : ''}
              <button type="button" class="btn btn-secondary btn-sm" id="btn-qr-goto-queue">View Live Queue →</button>
            </div>
          </div>
        ` : `
          <div class="quick-requests-page-grid">
            ${filteredRequests.map((req) => this.renderRequestCard(req, processingIds)).join('')}
          </div>
        `}
      </div>
    `;
  }

  static renderRequestCard(req, processingIds) {
    const clientName = this.escapeHtml(
      req.customer?.name || req.customerName || req.salonUser?.fullName || req.user?.name || 'WhatsApp Client',
    );
    const clientPhone = this.escapeHtml(
      req.customer?.phone || req.customerPhone || req.salonUser?.phone || req.user?.phone || '',
    );
    const serviceName = this.escapeHtml(this.extractServiceName(req));
    const stylistName = this.escapeHtml(req.stylist?.name || req.staff?.name || 'Any Specialist');
    const timeStr = this.escapeHtml(this.formatTime(req.startTime || req.startAt));
    const price = Number(req.totalPrice || req.price || req.service?.price || 0);
    const initials = this.getInitials(clientName);
    const isProcessing = processingIds.has(req.id);

    const isQr = req.source === 'QUICK_BOOK';
    const channelLabel = isQr ? 'Store QR' : 'WhatsApp';
    const channelStyle = isQr
      ? 'background: rgba(245,158,11,0.14); color: #fbbf24; border: 1px solid rgba(245,158,11,0.3);'
      : 'background: rgba(34,197,94,0.14); color: #4ade80; border: 1px solid rgba(34,197,94,0.3);';

    return `
      <div class="qr-request-card glass-panel">
        <div class="qr-card-head">
          <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1;">
            <div class="qr-client-avatar">${initials}</div>
            <div style="min-width: 0; flex: 1;">
              <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                <span style="font-weight: 800; font-size: 0.94rem; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 170px;">
                  ${clientName}
                </span>
                <span style="font-size: 0.65rem; font-weight: 700; padding: 1px 7px; border-radius: 999px; ${channelStyle}">
                  ${channelLabel}
                </span>
              </div>
              ${clientPhone ? `
                <a href="tel:${clientPhone}" style="font-size: 0.74rem; color: #94a3b8; text-decoration: none; display: inline-flex; align-items: center; gap: 4px; margin-top: 2px;">
                  ${Icons.phone({ size: 11, color: '#94a3b8' })}
                  <span>${clientPhone}</span>
                </a>
              ` : ''}
            </div>
          </div>

          <div style="text-align: right; flex-shrink: 0;">
            ${price > 0 ? `<div style="font-size: 1.05rem; font-weight: 800; color: #34d399; line-height: 1.1;">₹${price.toLocaleString('en-IN')}</div>` : ''}
            <div style="font-size: 0.73rem; color: #cbd5e1; font-weight: 600; margin-top: 2px; display: inline-flex; align-items: center; gap: 4px;">
              ${Icons.clock({ size: 11, color: '#94a3b8' })}
              <span>${timeStr}</span>
            </div>
          </div>
        </div>

        <div class="qr-card-details">
          <div>
            <span class="qr-detail-lbl">Service</span>
            <span class="qr-detail-val">${serviceName}</span>
          </div>
          <div>
            <span class="qr-detail-lbl">Specialist</span>
            <span class="qr-detail-val">${stylistName}</span>
          </div>
          <div class="qr-note-slot ${req.notes ? '' : 'is-empty'}" title="${req.notes ? this.escapeHtml(req.notes) : ''}">
            ${req.notes ? `Note: "${this.escapeHtml(req.notes)}"` : 'No customer note'}
          </div>
        </div>

        <div class="qr-card-actions">
          <button type="button" class="btn btn-sm btn-qr-accept" data-id="${req.id}" ${isProcessing ? 'disabled' : ''}>
            ${Icons.check({ size: 14, color: '#fff', strokeWidth: 2.5 })}
            <span>${isProcessing ? 'Processing...' : 'Accept'}</span>
          </button>
          <button type="button" class="btn btn-sm btn-qr-reject" data-id="${req.id}" ${isProcessing ? 'disabled' : ''}>
            ${Icons.x({ size: 14, color: '#fca5a5', strokeWidth: 2.5 })}
            <span>Reject</span>
          </button>
        </div>
      </div>
    `;
  }
}
