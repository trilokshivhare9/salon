/**
 * SERVICE DETAIL PAGE VIEW
 *
 * Clean, non-technical detail screen for a single salon service:
 * - Simple Back, Edit, Delete navigation
 * - Clear Service Summary (Name, Category, Audience, Price, Duration, Description)
 * - Stylists list with live status and quick jump to stylist profile
 */
import { Icons } from '../../icons.js';

export class ServiceDetailView {
  static escapeHtml(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  static formatCategoryLabel(raw) {
    const str = String(raw || 'General').trim();
    if (!str) return 'General';
    // Convert ALL CAPS category names (e.g. "HAIR AND REFORMATION") into calm Title Case
    if (str === str.toUpperCase()) {
      return str
        .toLowerCase()
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
    }
    return str;
  }

  static getAudienceLabel(raw) {
    const g = String(raw || 'UNISEX').toUpperCase();
    if (g === 'MALE') return 'Men';
    if (g === 'FEMALE') return 'Women';
    if (g === 'KIDS') return 'Kids';
    return 'Unisex';
  }

  static getCategoryIcon(cat, name) {
    const text = `${cat || ''} ${name || ''}`.toLowerCase();
    if (text.includes('beard') || text.includes('shave') || text.includes('mustache')) return '🪒';
    if (text.includes('facial') || text.includes('skin') || text.includes('glow') || text.includes('clean')) return '✨';
    if (text.includes('massage') || text.includes('spa') || text.includes('therapy')) return '💆';
    if (text.includes('nail') || text.includes('mani') || text.includes('pedi')) return '💅';
    if (text.includes('color') || text.includes('dye') || text.includes('bleach') || text.includes('highlight')) return '🎨';
    if (text.includes('wash') || text.includes('shampoo')) return '🧴';
    if (text.includes('wax') || text.includes('thread')) return '🪄';
    return '✂️';
  }

  static resolveAssignedStylists(service, staffList = []) {
    const hasExplicitStylists = Array.isArray(service?.stylists);
    const rawLinks = hasExplicitStylists ? service.stylists : [];
    const linkedIds = new Set(
      rawLinks
        .map((s) => (typeof s === 'string' ? s : s?.stylistId || s?.stylist?.id || s?.id))
        .filter(Boolean)
        .map(String),
    );

    const matched = (staffList || []).filter((st) => {
      if (hasExplicitStylists) {
        return linkedIds.has(String(st.id));
      }
      return Array.isArray(st.services) && st.services.some(
        (sv) => String(sv?.serviceId || sv?.service?.id || sv?.id || sv) === String(service.id),
      );
    });

    if (matched.length > 0 || hasExplicitStylists) return matched;

    return rawLinks
      .map((s) => s?.stylist || (s?.name ? s : null))
      .filter(Boolean);
  }

  static render(ctx, service) {
    const safeName = this.escapeHtml(service.name || 'Service');
    const safeCat = this.escapeHtml(this.formatCategoryLabel(service.category));
    const audience = this.getAudienceLabel(service.targetGender);
    const audienceKey = String(service.targetGender || 'UNISEX').toLowerCase();
    const catIcon = this.getCategoryIcon(service.category, service.name);
    const price = Number(service.price || 0);
    const duration = Number(service.durationMinutes || 30);
    const descText = String(service.description || '').trim();
    const assignedStylists = this.resolveAssignedStylists(service, ctx?.staffList || []);

    return `
      <div class="svc-detail-shell">
        <!-- Top Navigation & Actions -->
        <div class="svc-detail-nav">
          <button type="button" class="btn-staff-back" id="btn-back-to-services" aria-label="Back to Services">
            <span class="back-chevron">‹</span>
            <span>Back</span>
          </button>

          <div class="svc-detail-nav-actions">
            <button type="button" class="btn btn-secondary btn-sm svc-detail-edit-btn" id="btn-detail-edit-service">
              ${Icons.edit({ size: 13, color: '#e2e8f0' })}
              <span>Edit</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm svc-detail-del-btn" id="btn-detail-delete-service" title="Delete Service">
              ${Icons.trash({ size: 13, color: '#fca5a5' })}
              <span class="svc-del-label">Delete</span>
            </button>
          </div>
        </div>

        <!-- Main Responsive Detail Grid -->
        <div class="svc-detail-grid">
          <!-- Card 1: Core Service Overview -->
          <div class="svc-detail-card glass-panel">
            <div class="svc-detail-hero">
              <div class="svc-detail-icon">${catIcon}</div>
              <div class="svc-detail-title-col">
                <h2 class="svc-detail-title">${safeName}</h2>
                <div class="svc-detail-badges">
                  <span class="svc-detail-cat">${safeCat}</span>
                  <span class="svc-detail-dot">&bull;</span>
                  <span class="svc-detail-audience gender-${audienceKey}">${audience}</span>
                </div>
              </div>
            </div>

            <div class="svc-detail-metrics">
              <div class="svc-detail-metric-box">
                <span class="svc-metric-label">Price</span>
                <span class="svc-metric-val price">₹${price.toLocaleString('en-IN')}</span>
              </div>
              <div class="svc-detail-metric-box">
                <span class="svc-metric-label">Duration</span>
                <span class="svc-metric-val duration">
                  ${Icons.clock({ size: 14, color: '#a5b4fc' })}
                  <span>${duration} mins</span>
                </span>
              </div>
            </div>

            <div class="svc-detail-desc-section">
              ${descText ? `
                <p class="svc-detail-desc-body">${this.escapeHtml(descText)}</p>
              ` : `
                <p class="svc-detail-desc-empty">No description added yet. Tap <strong>Edit</strong> to add a short description.</p>
              `}
            </div>
          </div>

          <!-- Card 2: Stylists Who Perform This Service -->
          <div class="svc-detail-card glass-panel">
            <div class="svc-staff-header">
              <div class="svc-section-heading-row">
                <span class="svc-section-heading" style="margin-bottom: 0;">Stylists</span>
                <span class="svc-staff-count-badge">${assignedStylists.length}</span>
              </div>
              <button type="button" class="svc-manage-link" id="btn-detail-assign-staff">
                Change ›
              </button>
            </div>

            ${assignedStylists.length === 0 ? `
              <div class="svc-staff-empty">
                <div class="svc-staff-empty-icon">${Icons.users({ size: 20, color: '#94a3b8' })}</div>
                <p>No stylists assigned to this service yet.</p>
                <button type="button" class="btn btn-primary btn-sm" id="btn-detail-empty-assign">Assign Stylists</button>
              </div>
            ` : `
              <div class="svc-detail-staff-list">
                ${assignedStylists.map((st) => {
                  const stName = this.escapeHtml(st.name || 'Stylist');
                  const initials = String(st.name || 'S')
                    .trim()
                    .split(/\s+/)
                    .map((n) => n[0])
                    .join('')
                    .toUpperCase()
                    .slice(0, 2);
                  const stRole = this.escapeHtml(st.role || 'Stylist');
                  const statusCode = st.operationalStatus || (st.status === 'ACTIVE' ? 'AVAILABLE' : 'INACTIVE');
                  const statusLabel = st.statusLabel || (
                    statusCode === 'WORKING' ? 'In Chair'
                      : statusCode === 'ON_BREAK' ? 'On Break'
                        : statusCode === 'ON_LEAVE' ? 'On Leave'
                          : statusCode === 'INACTIVE' ? 'Inactive' : 'Available'
                  );
                  const statusDotClass = st.statusDotClass || (
                    statusCode === 'WORKING' ? 'status-working'
                      : statusCode === 'ON_BREAK' ? 'status-break'
                        : statusCode === 'ON_LEAVE' ? 'status-leave'
                          : statusCode === 'INACTIVE' ? 'status-inactive' : 'status-available'
                  );

                  return `
                    <button type="button" class="svc-detail-stylist-row" data-staff-id="${st.id}" title="View ${stName}">
                      <div class="svc-stylist-left">
                        <div class="svc-stylist-avatar">
                          <span>${initials}</span>
                          <span class="svc-stylist-dot ${statusDotClass}"></span>
                        </div>
                        <div class="svc-stylist-info">
                          <span class="svc-stylist-name">${stName}</span>
                          <span class="svc-stylist-role">${stRole}</span>
                        </div>
                      </div>
                      <div class="svc-stylist-right">
                        <span class="svc-stylist-status ${statusDotClass}">${this.escapeHtml(statusLabel)}</span>
                        <span class="svc-stylist-chevron">${Icons.chevronRight({ size: 13, color: '#64748b' })}</span>
                      </div>
                    </button>
                  `;
                }).join('')}
              </div>
            `}
          </div>
        </div>
      </div>
    `;
  }
}
