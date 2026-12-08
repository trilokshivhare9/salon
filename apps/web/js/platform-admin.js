import { ApiClient, PlatformAuth, formatTime12h } from './api.js';
import { LocationPicker } from './location-picker.js';
import { AppSnackbar } from './modules/shared/app-snackbar.js';
import { CalendarState } from './modules/calendar/index.js';

export class PlatformAdminPortal {
  constructor(containerId, currentUser = null) {
    this.container = document.getElementById(containerId);
    this.currentUser = currentUser;
    this.data = null;
    this.activeTab = 'tenants'; // 'tenants' | 'errors'
    this.errorLogFilters = { status: 'UNRESOLVED', severity: '', search: '', page: 1, limit: 20 };
  }

  async init() {
    this.renderLoading();
    try {
      this.data = await ApiClient.getAllSalonsPlatform();
      this.render();
    } catch (err) {
      console.error(err);
      const isConnectionIssue = (typeof navigator !== 'undefined' && !navigator.onLine) || err.status === 0;

      if (isConnectionIssue) {
        this.container.innerHTML = `
          <div style="min-height: 80vh; display: flex; align-items: center; justify-content: center; padding: 24px;">
            <div class="glass-panel text-center" style="max-width: 440px; text-align: center; padding: 40px;">
              <div style="font-size: 2.5rem; margin-bottom: 12px;">📶</div>
              <h3 style="color: #f59e0b; margin-bottom: 8px;">Connection Unavailable</h3>
              <p style="color: var(--text-secondary); font-size: 0.88rem; margin-bottom: 20px;">
                ${err.message || 'Unable to reach the platform server. Please check your network connection.'}
              </p>
              <button class="btn btn-primary" id="btn-admin-retry" style="width: 100%;">Try Again</button>
            </div>
          </div>
        `;
        document.getElementById('btn-admin-retry')?.addEventListener('click', () => this.init());
        return;
      }

      this.container.innerHTML = `
        <div style="min-height: 80vh; display: flex; align-items: center; justify-content: center; padding: 24px;">
          <div class="glass-panel text-center" style="max-width: 440px; text-align: center; padding: 40px;">
            <div style="font-size: 2.5rem; margin-bottom: 12px;">⚡</div>
            <h3 style="color: var(--danger); margin-bottom: 8px;">Super Admin Access Required</h3>
            <p style="color: var(--text-secondary); font-size: 0.88rem; margin-bottom: 20px;">Please login with verified platform master credentials.</p>
            <button class="btn btn-primary" id="btn-admin-login" style="width: 100%; background: linear-gradient(135deg, #ec4899 0%, #be185d 100%);">Login as Super Admin →</button>
          </div>
        </div>
      `;
      document.getElementById('btn-admin-login')?.addEventListener('click', async () => {
        await PlatformAuth.logout();
        window.location.hash = '#superadmin-login';
        window.location.reload();
      });
    }
  }

  renderLoading() {
    this.container.innerHTML = `
      <div style="min-height: 80vh; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 40px;">
        <div class="brand-icon-box" style="width: 52px; height: 52px; font-size: 1.6rem; margin-bottom: 16px; background: linear-gradient(135deg, rgba(236,72,153,0.3), rgba(139, 61, 255,0.3));">⚡</div>
        <div style="font-size: 1.3rem; font-family: var(--font-heading); color: var(--accent); font-weight: 700;">Loading Multi-Tenant Control Engine...</div>
        <p style="color: var(--text-muted); font-size: 0.85rem; margin-top: 4px;">Auditing tenant database shards & platform volume</p>
      </div>
    `;
  }

  render() {
    const { stats, salons } = this.data;

    this.container.innerHTML = `
      <!-- Dedicated Super Admin Header Bar -->
      <header class="portal-header" style="border-bottom-color: rgba(236,72,153,0.25);">
        <div class="portal-header-content">
          <div style="display: flex; align-items: center; gap: 14px;">
            <div class="brand-icon-box" style="background: linear-gradient(135deg, rgba(236,72,153,0.3), rgba(139, 61, 255,0.3)); border-color: rgba(236,72,153,0.4);">⚡</div>
            <div>
              <div style="display: flex; align-items: center; gap: 8px;">
                <span style="font-family: var(--font-heading); font-size: 1.15rem; font-weight: 800; color: #fff;">SalonFlow Multi-Tenant Engine</span>
                <span class="badge" style="background: rgba(236,72,153,0.2); color: var(--accent); font-size: 0.65rem; border: 1px solid rgba(236,72,153,0.4);">SUPER ADMIN MODE</span>
              </div>
              <div style="font-size: 0.75rem; color: var(--text-muted);">Master Tenant Provisioning & Platform Administration</div>
            </div>
          </div>

          <div style="display: flex; gap: 10px; align-items: center;">
            <button class="btn btn-primary btn-sm" id="btn-open-create-salon" style="background: linear-gradient(135deg, #ec4899 0%, #be185d 100%); border-color: rgba(255,255,255,0.2); box-shadow: 0 4px 16px rgba(236,72,153,0.35);">
              ⚡ + Create New Salon
            </button>
            <div style="height: 24px; width: 1px; background: var(--border-subtle); margin: 0 4px;"></div>
            <button class="btn btn-secondary btn-sm" id="btn-super-logout" style="color: var(--text-muted);">
              🚪 Logout
            </button>
          </div>
        </div>
      </header>

      <!-- Main Workspace -->
      <main style="max-width: 1300px; margin: 0 auto; padding: 24px 16px;">
        <!-- Workspace Navigation Tabs -->
        <div style="display: flex; gap: 10px; margin-bottom: 20px; border-bottom: 1px solid var(--border-subtle); padding-bottom: 12px;">
          <button class="btn btn-sm ${this.activeTab === 'tenants' ? 'btn-primary' : 'btn-secondary'}" id="tab-btn-tenants" style="font-weight: 700; ${this.activeTab === 'tenants' ? 'background: linear-gradient(135deg, #ec4899 0%, #be185d 100%);' : ''}">
            🏢 Salon Tenant Shards (${salons.length})
          </button>
          <button class="btn btn-sm ${this.activeTab === 'errors' ? 'btn-primary' : 'btn-secondary'}" id="tab-btn-errors" style="font-weight: 700; ${this.activeTab === 'errors' ? 'background: linear-gradient(135deg, #ef4444 0%, #b91c1c 100%); border-color: #ef4444; color: #fff;' : 'background: rgba(239, 68, 68, 0.15); border-color: rgba(239, 68, 68, 0.3); color: #f87171;'}">
            ⚡ System Error Logs Hub
          </button>
        </div>

        <div id="platform-tab-content">
          ${this.activeTab === 'tenants' ? this.renderTenantsHtml(stats, salons) : `<div id="platform-subview-container"></div>`}
        </div>
      </main>

      <!-- Super Admin Modals -->
      <div id="superadmin-modal-container"></div>
    `;

    this.attachEventListeners();

    if (this.activeTab === 'errors') {
      this.renderErrorLogsView();
    }
  }

  renderTenantsHtml(stats, salons) {
    return `
      <!-- Platform KPI Cards -->
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">TOTAL REGISTERED SALONS</div>
          <div class="stat-value" style="color: #ec4899;">${stats.totalSalons}</div>
          <div class="stat-sub">Across all cities</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">ACTIVE LIVE SALONS</div>
          <div class="stat-value" style="color: var(--success);">${stats.activeSalons}</div>
          <div class="stat-sub">Ready & accepting bookings</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">LIFETIME PLATFORM BOOKINGS</div>
          <div class="stat-value" style="color: #A855F7;">${stats.totalAppointments}</div>
          <div class="stat-sub">Total bookings processed</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">SYSTEM HEALTH PROBE</div>
          <div class="stat-value" style="color: #10b981; font-size: 1.3rem; line-height: 1.8;">🟢 OPERATIONAL</div>
          <div class="stat-sub">PostgreSQL • Meta Cloud API</div>
        </div>
      </div>

      <!-- Tenant Salons Grid -->
      <div class="glass-panel">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; flex-wrap: wrap; gap: 12px;">
          <div>
            <h3 style="font-size: 1.25rem;">Registered Salon Tenants (${salons.length})</h3>
            <p style="color: var(--text-secondary); font-size: 0.85rem;">Manage tenant lifecycle, inspect real staff/service counts, and toggle active status.</p>
          </div>
          <div style="display: flex; gap: 8px;">
            <button class="btn btn-secondary btn-sm" id="btn-manage-master-categories" style="background: rgba(139, 61, 255,0.15); border-color: rgba(139, 61, 255,0.3); color: #a5b4fc;">🏷️ Master Categories</button>
            <button class="btn btn-secondary btn-sm" id="btn-refresh-platform">🔄 Refresh List</button>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 20px;">
          ${salons.map((s) => {
            const owner = s.admins && s.admins[0] ? s.admins[0] : (s.users && s.users[0] ? s.users[0] : { name: 'Owner', email: s.email });
            const staffCount = s._count?.stylists ?? s._count?.staff ?? 0;
            const serviceCount = s._count?.services ?? 0;
            const hasMinCatalog = staffCount >= 1 && serviceCount >= 1;
            const isOperational = s.status === 'ACTIVE';

            return `
              <div class="glass-panel" style="margin-bottom: 0; padding: 20px; display: flex; flex-direction: column; justify-content: space-between; border-color: ${isOperational ? 'rgba(16,185,129,0.3)' : 'var(--border-subtle)'};">
                <div>
                  <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px;">
                    <div>
                      <h4 style="font-size: 1.1rem; font-weight: 800; color: #fff; margin-bottom: 2px;">${s.name}</h4>
                      <div style="font-size: 0.78rem; color: var(--text-muted);">📍 ${s.city || 'Location N/A'} • Slug: <code>${s.slug}</code></div>
                    </div>
                    <span class="badge" style="background: ${isOperational ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)'}; color: ${isOperational ? '#34d399' : '#f87171'}; border: 1px solid ${isOperational ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)'};">
                      ${s.status}
                    </span>
                  </div>

                  <div style="background: rgba(255,255,255,0.03); border-radius: var(--radius-sm); padding: 12px; margin-bottom: 16px;">
                    <div style="font-size: 0.78rem; color: var(--text-secondary); margin-bottom: 4px;">
                      👤 <strong>${owner.name || 'Salon Owner'}</strong> (${owner.email || 'N/A'})
                    </div>
                    <div style="font-size: 0.78rem; color: var(--text-muted); font-family: monospace;">
                      📞 Phone: ${s.phone || 'N/A'}
                    </div>
                    <div style="font-size: 0.72rem; color: #34d399; margin-top: 4px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                      ${s.salonCode ? `<span style="background: rgba(168,85,247,0.18); border: 1px solid rgba(168,85,247,0.4); color: #e9d5ff; padding: 1px 6px; border-radius: 4px; font-family: monospace; font-weight: 700;">CODE: ${s.salonCode}</span>` : ''}
                      ${(s.whatsappMode === 'DEDICATED' && s.whatsappAccount?.phoneNumberId) ? `
                        <span>👑 Dedicated WA:</span> <code>${s.whatsappAccount.displayPhoneNumber || s.whatsappAccount.phoneNumberId}</code>
                      ` : `
                        <span>⚡ Central Shared Bot</span>
                      `}
                    </div>
                  </div>

                  <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; text-align: center; background: rgba(0,0,0,0.2); padding: 10px; border-radius: var(--radius-sm); margin-bottom: 16px;">
                    <div>
                      <div style="font-size: 0.72rem; color: var(--text-muted); font-weight: 700;">STAFF</div>
                      <div style="font-weight: 800; font-size: 1.1rem; color: ${staffCount > 0 ? '#fff' : '#f43f5e'};">${staffCount}</div>
                    </div>
                    <div>
                      <div style="font-size: 0.72rem; color: var(--text-muted); font-weight: 700;">SERVICES</div>
                      <div style="font-weight: 800; font-size: 1.1rem; color: ${serviceCount > 0 ? '#fff' : '#f43f5e'};">${serviceCount}</div>
                    </div>
                    <div>
                      <div style="font-size: 0.72rem; color: var(--text-muted); font-weight: 700;">BOOKINGS</div>
                      <div style="font-weight: 800; font-size: 1.1rem; color: #10b981;">${s._count?.appointments || 0}</div>
                    </div>
                  </div>
                </div>

                <div style="display: flex; gap: 6px; justify-content: space-between; border-top: 1px solid var(--border-subtle); padding-top: 14px; align-items: center;">
                  <a href="#book/${s.slug}" target="_blank" class="btn btn-secondary btn-sm" style="flex: 1; text-align: center;">
                    🌐 Public Link
                  </a>
                  <button class="btn btn-secondary btn-sm btn-toggle-salon-status" data-id="${s.id}" data-name="${s.name}" data-ready="${hasMinCatalog}" style="color: ${!isOperational ? 'var(--success)' : 'var(--warning)'}; font-size: 0.78rem;">
                    ${!isOperational ? 'Activate' : 'Deactivate'}
                  </button>
                  <button class="btn btn-sm btn-delete-salon" data-id="${s.id}" data-name="${s.name}" style="background: rgba(244,63,94,0.12); border: 1px solid rgba(244,63,94,0.3); color: #f43f5e; padding: 6px 10px; border-radius: var(--radius-sm); font-size: 0.78rem; cursor: pointer;" title="Delete this salon permanently">
                    🗑️ Delete
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  async renderErrorLogsView() {
    const container = document.getElementById('platform-subview-container');
    if (!container) return;

    container.innerHTML = `
      <div style="text-align: center; padding: 40px; color: var(--text-muted);">
        Loading Application Error Logs...
      </div>
    `;

    try {
      const res = await ApiClient.getErrorLogs(this.errorLogFilters);
      const logs = res.data || [];
      const meta = res.meta || { total: 0, unresolvedCount: 0, criticalCount: 0, highCount: 0 };

      container.innerHTML = `
        <!-- KPI Summary Stats -->
        <div class="stats-grid" style="margin-bottom: 20px;">
          <div class="stat-card">
            <div class="stat-label">UNRESOLVED ERRORS</div>
            <div class="stat-value" style="color: #ef4444;">${meta.unresolvedCount || 0}</div>
            <div class="stat-sub">Requires Super Admin investigation</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">CRITICAL FAULTS</div>
            <div class="stat-value" style="color: #dc2626;">${meta.criticalCount || 0}</div>
            <div class="stat-sub">Database & System Level Failures</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">HIGH SEVERITY FAULTS</div>
            <div class="stat-value" style="color: #f97316;">${meta.highCount || 0}</div>
            <div class="stat-sub">Unhandled 500 exceptions</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">TOTAL RECORDED ERRORS</div>
            <div class="stat-value" style="color: #A855F7;">${meta.total || 0}</div>
            <div class="stat-sub">Historical system log records</div>
          </div>
        </div>

        <!-- Filters & Search Toolbar -->
        <div class="glass-panel" style="margin-bottom: 20px; padding: 16px;">
          <div style="display: flex; gap: 12px; align-items: center; flex-wrap: wrap; justify-content: space-between;">
            <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap; flex: 1;">
              <select class="form-control" id="err-filter-status" style="max-width: 170px;">
                <option value="" ${!this.errorLogFilters.status ? 'selected' : ''}>All Statuses</option>
                <option value="UNRESOLVED" ${this.errorLogFilters.status === 'UNRESOLVED' ? 'selected' : ''}>🔴 UNRESOLVED</option>
                <option value="RESOLVED" ${this.errorLogFilters.status === 'RESOLVED' ? 'selected' : ''}>✅ RESOLVED</option>
              </select>

              <select class="form-control" id="err-filter-severity" style="max-width: 170px;">
                <option value="" ${!this.errorLogFilters.severity ? 'selected' : ''}>All Severities</option>
                <option value="CRITICAL" ${this.errorLogFilters.severity === 'CRITICAL' ? 'selected' : ''}>CRITICAL</option>
                <option value="HIGH" ${this.errorLogFilters.severity === 'HIGH' ? 'selected' : ''}>HIGH</option>
                <option value="MEDIUM" ${this.errorLogFilters.severity === 'MEDIUM' ? 'selected' : ''}>MEDIUM</option>
                <option value="LOW" ${this.errorLogFilters.severity === 'LOW' ? 'selected' : ''}>LOW</option>
              </select>

              <input type="text" class="form-control" id="err-filter-search" placeholder="Search error message, endpoint, email, salon..." value="${this.errorLogFilters.search || ''}" style="max-width: 320px; flex: 1;" />
            </div>

            <button class="btn btn-secondary btn-sm" id="btn-refresh-errors">🔄 Refresh Logs</button>
          </div>
        </div>

        <!-- Error Logs Data Table -->
        <div class="glass-panel" style="overflow-x: auto;">
          ${logs.length === 0 ? `
            <div style="text-align: center; padding: 40px; color: var(--text-muted);">
              🎉 No application errors match current filters. System is clean & operational!
            </div>
          ` : `
            <table style="width: 100%; border-collapse: collapse; text-align: left; font-size: 0.85rem;">
              <thead>
                <tr style="border-bottom: 1px solid var(--border-subtle); color: var(--text-secondary); text-transform: uppercase; font-size: 0.7rem; letter-spacing: 0.05em;">
                  <th style="padding: 12px;">SEVERITY</th>
                  <th style="padding: 12px;">ERROR TYPE & MESSAGE</th>
                  <th style="padding: 12px;">ENDPOINT</th>
                  <th style="padding: 12px;">SALON / USER</th>
                  <th style="padding: 12px;">OCCURRENCES</th>
                  <th style="padding: 12px;">LAST SEEN</th>
                  <th style="padding: 12px;">STATUS</th>
                  <th style="padding: 12px; text-align: right;">ACTION</th>
                </tr>
              </thead>
              <tbody>
                ${logs.map((log) => {
                  const isUnresolved = log.status === 'UNRESOLVED';
                  const sevColor = log.severity === 'CRITICAL' ? '#ef4444' : log.severity === 'HIGH' ? '#f97316' : '#eab308';
                  return `
                    <tr style="border-bottom: 1px solid rgba(255,255,255,0.03);">
                      <td style="padding: 12px;">
                        <span class="badge" style="background: ${sevColor}22; color: ${sevColor}; border: 1px solid ${sevColor}55; font-weight: 800; font-size: 0.68rem;">
                          ${log.severity}
                        </span>
                      </td>
                      <td style="padding: 12px; max-width: 320px;">
                        <div style="font-weight: 700; color: #fff; font-size: 0.88rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${log.errorType}</div>
                        <div style="font-size: 0.78rem; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${log.message}">${log.message}</div>
                      </td>
                      <td style="padding: 12px; font-family: monospace; font-size: 0.8rem; color: #a5b4fc;">
                        <span style="font-weight: 800; color: #fff;">${log.httpMethod}</span> ${log.endpoint}
                      </td>
                      <td style="padding: 12px; font-size: 0.8rem;">
                        <div style="color: #fff; font-weight: 600;">${log.salonName || log.salonId || 'Platform Global'}</div>
                        <div style="color: var(--text-muted); font-size: 0.75rem;">${log.userEmail || log.userId || 'Anonymous'}</div>
                      </td>
                      <td style="padding: 12px; font-weight: 800; color: #38bdf8;">
                        ${log.occurrenceCount}x
                      </td>
                      <td style="padding: 12px; color: var(--text-muted); font-size: 0.78rem;">
                        ${new Date(log.lastSeenAt || log.createdAt).toLocaleString()}
                      </td>
                      <td style="padding: 12px;">
                        ${isUnresolved ? `
                          <span class="badge" style="background: rgba(239, 68, 68, 0.2); color: #f87171; border: 1px solid rgba(239,68,68,0.4); font-weight: 800; font-size: 0.68rem;">🔴 UNRESOLVED</span>
                        ` : `
                          <span class="badge" style="background: rgba(16, 185, 129, 0.2); color: #34d399; border: 1px solid rgba(16,185,129,0.4); font-weight: 800; font-size: 0.68rem;">✅ RESOLVED</span>
                        `}
                      </td>
                      <td style="padding: 12px; text-align: right;">
                        <button class="btn btn-secondary btn-sm btn-inspect-error" data-id="${log.id}" style="font-size: 0.78rem;">
                          🔍 Debug Details
                        </button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          `}
        </div>
      `;

      // Filter Handlers
      document.getElementById('err-filter-status')?.addEventListener('change', (e) => {
        this.errorLogFilters.status = e.target.value;
        this.renderErrorLogsView();
      });

      document.getElementById('err-filter-severity')?.addEventListener('change', (e) => {
        this.errorLogFilters.severity = e.target.value;
        this.renderErrorLogsView();
      });

      let debounceTimer;
      document.getElementById('err-filter-search')?.addEventListener('input', (e) => {
        this.errorLogFilters.search = e.target.value;
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => this.renderErrorLogsView(), 300);
      });

      document.getElementById('btn-refresh-errors')?.addEventListener('click', () => {
        this.renderErrorLogsView();
      });

      // Debug Modal Trigger
      container.querySelectorAll('.btn-inspect-error').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          const id = e.currentTarget.getAttribute('data-id');
          this.showErrorDetailModal(id);
        });
      });
    } catch (err) {
      container.innerHTML = `<div style="color: var(--danger); padding: 20px;">Error loading system error logs: ${err.message}</div>`;
    }
  }

  async showErrorDetailModal(id) {
    const modalContainer = document.getElementById('superadmin-modal-container');
    modalContainer.innerHTML = `<div class="modal-backdrop show"><div class="modal-content glass-panel" style="max-width: 720px; padding: 24px; color: #fff;">Loading debug details...</div></div>`;

    try {
      const log = await ApiClient.getErrorLogById(id);
      const isUnresolved = log.status === 'UNRESOLVED';
      const sevColor = log.severity === 'CRITICAL' ? '#ef4444' : log.severity === 'HIGH' ? '#f97316' : '#eab308';

      modalContainer.innerHTML = `
        <div class="modal-backdrop show">
          <div class="modal-content glass-panel" style="max-width: 840px; max-height: 90vh; overflow-y: auto; padding: 28px;">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; border-bottom: 1px solid var(--border-subtle); padding-bottom: 14px;">
              <div>
                <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 4px;">
                  <span class="badge" style="background: ${sevColor}22; color: ${sevColor}; border: 1px solid ${sevColor}55; font-weight: 800; font-size: 0.75rem;">
                    ${log.severity}
                  </span>
                  <h3 style="margin: 0; font-size: 1.25rem; font-weight: 800; color: #fff;">${log.errorType}</h3>
                </div>
                <div style="font-size: 0.8rem; color: var(--text-muted); font-family: monospace;">ID: ${log.id} • Fingerprint: ${log.fingerprint.slice(0, 16)}...</div>
              </div>
              <button class="btn btn-secondary btn-sm" id="btn-close-error-modal">✕</button>
            </div>

            <!-- Error Message Box -->
            <div style="background: rgba(239,68,68,0.12); border: 1px solid rgba(239,68,68,0.3); border-radius: 10px; padding: 14px; margin-bottom: 20px;">
              <div style="font-size: 0.72rem; color: #f87171; font-weight: 800; text-transform: uppercase; margin-bottom: 4px;">ERROR MESSAGE</div>
              <div style="color: #fff; font-size: 0.95rem; font-weight: 700; word-break: break-word;">${log.message}</div>
            </div>

            <!-- Structured Context Grid -->
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px;">
              
              <!-- HTTP & Endpoint Context -->
              <div style="background: rgba(0,0,0,0.25); border: 1px solid var(--border-subtle); border-radius: 10px; padding: 14px;">
                <div style="font-size: 0.72rem; color: #a5b4fc; font-weight: 800; text-transform: uppercase; margin-bottom: 8px;">🌐 HTTP & REQUEST CONTEXT</div>
                <div style="font-size: 0.82rem; color: var(--text-secondary); line-height: 1.6;">
                  <div><strong>Method:</strong> <span style="color: #fff; font-weight: 700;">${log.httpMethod}</span></div>
                  <div><strong>Endpoint:</strong> <code style="color: #A855F7;">${log.endpoint}</code></div>
                  <div><strong>Status Code:</strong> <span style="color: ${log.statusCode >= 500 ? '#ef4444' : '#f59e0b'}; font-weight: 700;">${log.statusCode}</span></div>
                  <div><strong>Correlation ID:</strong> <code>${log.correlationId || 'N/A'}</code></div>
                </div>
              </div>

              <!-- Tenant & User Context -->
              <div style="background: rgba(0,0,0,0.25); border: 1px solid var(--border-subtle); border-radius: 10px; padding: 14px;">
                <div style="font-size: 0.72rem; color: #a5b4fc; font-weight: 800; text-transform: uppercase; margin-bottom: 8px;">👤 USER & TENANT CONTEXT</div>
                <div style="font-size: 0.82rem; color: var(--text-secondary); line-height: 1.6;">
                  <div><strong>Salon Name:</strong> <span style="color: #fff; font-weight: 700;">${log.salonName || log.salonId || 'Platform Global'}</span></div>
                  <div><strong>User Email:</strong> ${log.userEmail || log.userId || 'Anonymous Request'}</div>
                  <div><strong>User Role:</strong> <span class="badge" style="font-size: 0.65rem;">${log.userRole || 'ANONYMOUS'}</span></div>
                  <div><strong>Occurrences:</strong> <strong style="color: #38bdf8;">${log.occurrenceCount} times</strong></div>
                </div>
              </div>

            </div>

            <!-- Code Origin Context -->
            ${log.originFile ? `
              <div style="background: rgba(139, 61, 255,0.1); border: 1px solid rgba(139, 61, 255,0.3); border-radius: 10px; padding: 12px; margin-bottom: 20px; font-size: 0.82rem;">
                <div style="font-size: 0.72rem; color: #a5b4fc; font-weight: 800; text-transform: uppercase; margin-bottom: 4px;">📍 CODE ORIGIN LOCATION</div>
                <code style="color: #e0e7ff; word-break: break-all;">${log.originFile}</code>
              </div>
            ` : ''}

            <!-- Sanitized Request Data (Headers, Query, Body) -->
            <div style="margin-bottom: 20px;">
              <div style="font-size: 0.75rem; color: var(--text-muted); font-weight: 800; text-transform: uppercase; margin-bottom: 8px;">🔒 SANITIZED REQUEST PAYLOAD (SENSITIVE CREDENTIALS REDACTED)</div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
                <div>
                  <div style="font-size: 0.7rem; color: var(--text-secondary); margin-bottom: 4px;">Query Parameters:</div>
                  <pre style="background: rgba(0,0,0,0.4); padding: 10px; border-radius: 8px; font-size: 0.75rem; color: #34d399; max-height: 120px; overflow-y: auto; margin: 0;">${JSON.stringify(log.queryParams || {}, null, 2)}</pre>
                </div>
                <div>
                  <div style="font-size: 0.7rem; color: var(--text-secondary); margin-bottom: 4px;">Request Body:</div>
                  <pre style="background: rgba(0,0,0,0.4); padding: 10px; border-radius: 8px; font-size: 0.75rem; color: #34d399; max-height: 120px; overflow-y: auto; margin: 0;">${JSON.stringify(log.requestBody || {}, null, 2)}</pre>
                </div>
              </div>
            </div>

            <!-- Full Stack Trace Container -->
            ${log.stackTrace ? `
              <div style="margin-bottom: 20px;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                  <span style="font-size: 0.75rem; color: var(--text-muted); font-weight: 800; text-transform: uppercase;">💻 FULL EXCEPTION STACK TRACE</span>
                </div>
                <pre style="background: #090d16; border: 1px solid var(--border-subtle); padding: 14px; border-radius: 10px; font-size: 0.75rem; color: #f87171; max-height: 220px; overflow: auto; line-height: 1.5; white-space: pre-wrap; word-break: break-all; margin: 0;">${log.stackTrace}</pre>
              </div>
            ` : ''}

            <!-- Resolution Section -->
            <div style="background: rgba(255,255,255,0.03); border: 1px solid var(--border-subtle); border-radius: 12px; padding: 18px;">
              <div style="font-size: 0.8rem; font-weight: 800; color: #fff; margin-bottom: 10px; text-transform: uppercase;">RESOLUTION WORKFLOW STATUS</div>
              
              ${isUnresolved ? `
                <form id="form-resolve-error">
                  <div class="form-group" style="margin-bottom: 14px;">
                    <label for="err-resolution-notes" style="font-size: 0.8rem;">Resolution Notes (e.g. Fix commit / root cause):</label>
                    <textarea class="form-control" id="err-resolution-notes" rows="2" placeholder="Optional resolution notes (e.g. Fixed null pointer check in booking creation flow)..." style="font-size: 0.82rem;"></textarea>
                  </div>
                  <div style="display: flex; justify-content: flex-end; gap: 10px;">
                    <button type="submit" class="btn btn-primary" id="btn-submit-resolve-error" style="background: linear-gradient(135deg, #10b981 0%, #059669 100%); border-color: #10b981; font-weight: 800;">
                      ✅ Mark as RESOLVED
                    </button>
                  </div>
                </form>
              ` : `
                <div style="background: rgba(16,185,129,0.12); border: 1px solid #10b981; border-radius: 8px; padding: 12px; font-size: 0.82rem; color: #34d399;">
                  <div>✅ <strong>Status: RESOLVED</strong></div>
                  <div><strong>Resolved By:</strong> ${log.resolvedByName || 'Super Admin'}</div>
                  <div><strong>Resolved At:</strong> ${new Date(log.resolvedAt).toLocaleString()}</div>
                  <div style="margin-top: 6px; color: #a7f3d0;"><strong>Notes:</strong> ${log.resolutionNotes || 'No notes specified.'}</div>
                </div>
              `}
            </div>
          </div>
        </div>
      `;

      document.getElementById('btn-close-error-modal')?.addEventListener('click', () => {
        modalContainer.innerHTML = '';
      });

      document.getElementById('form-resolve-error')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById('btn-submit-resolve-error');
        const notes = document.getElementById('err-resolution-notes').value.trim();

        submitBtn.textContent = 'Updating Status...';
        submitBtn.setAttribute('disabled', 'true');

        try {
          await ApiClient.resolveErrorLog(id, notes);
          this.showToast('🎉 Error marked as RESOLVED!', 'success');
          modalContainer.innerHTML = '';
          this.renderErrorLogsView();
        } catch (err) {
          this.showToast(err.message || 'Error resolving issue', 'error');
          submitBtn.textContent = '✅ Mark as RESOLVED';
          submitBtn.removeAttribute('disabled');
        }
      });
    } catch (err) {
      modalContainer.innerHTML = `<div class="modal-backdrop show"><div class="modal-content glass-panel" style="max-width: 500px; padding: 24px; color: var(--danger);">Error loading error details: ${err.message}</div></div>`;
    }
  }

  attachEventListeners() {
    // Header Navigation Tabs
    document.getElementById('tab-btn-tenants')?.addEventListener('click', () => {
      this.activeTab = 'tenants';
      this.render();
    });

    document.getElementById('tab-btn-errors')?.addEventListener('click', () => {
      this.activeTab = 'errors';
      this.render();
    });

    // Create Salon Modal
    document.getElementById('btn-open-create-salon')?.addEventListener('click', () => {
      this.showCreateSalonModal();
    });

    // Refresh Platform List
    document.getElementById('btn-refresh-platform')?.addEventListener('click', async () => {
      this.renderLoading();
      this.data = await ApiClient.getAllSalonsPlatform();
      this.render();
    });

    // Logout
    document.getElementById('btn-super-logout')?.addEventListener('click', async () => {
      await PlatformAuth.logout();
      window.location.hash = '#superadmin-login';
      window.location.reload();
    });
  }

  async init() {
    this.renderLoading();
    try {
      this.data = await ApiClient.getAllSalonsPlatform();
      this.render();
    } catch (err) {
      console.error(err);
      this.container.innerHTML = `
        <div style="min-height: 80vh; display: flex; align-items: center; justify-content: center; padding: 24px;">
          <div class="glass-panel text-center" style="max-width: 440px; text-align: center; padding: 40px;">
            <div style="font-size: 2.5rem; margin-bottom: 12px;">⚡</div>
            <h3 style="color: var(--danger); margin-bottom: 8px;">Super Admin Access Required</h3>
            <p style="color: var(--text-secondary); font-size: 0.88rem; margin-bottom: 20px;">Please login with verified platform master credentials.</p>
            <button class="btn btn-primary" id="btn-admin-login" style="width: 100%; background: linear-gradient(135deg, #ec4899 0%, #be185d 100%);">Login as Super Admin →</button>
          </div>
        </div>
      `;
      document.getElementById('btn-admin-login')?.addEventListener('click', async () => {
        await PlatformAuth.logout();
        window.location.hash = '#superadmin-login';
        window.location.reload();
      });
    }
  }

  renderLoading() {
    this.container.innerHTML = `
      <div style="min-height: 80vh; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 40px;">
        <div class="brand-icon-box" style="width: 52px; height: 52px; font-size: 1.6rem; margin-bottom: 16px; background: linear-gradient(135deg, rgba(236,72,153,0.3), rgba(139, 61, 255,0.3));">⚡</div>
        <div style="font-size: 1.3rem; font-family: var(--font-heading); color: var(--accent); font-weight: 700;">Loading Multi-Tenant Control Engine...</div>
        <p style="color: var(--text-muted); font-size: 0.85rem; margin-top: 4px;">Auditing tenant database shards & platform volume</p>
      </div>
    `;
  }

  render() {
    const { stats, salons } = this.data;

    this.container.innerHTML = `
      <!-- Dedicated Super Admin Header Bar -->
      <header class="portal-header" style="border-bottom-color: rgba(236,72,153,0.25);">
        <div class="portal-header-content">
          <div style="display: flex; align-items: center; gap: 14px;">
            <div class="brand-icon-box" style="background: linear-gradient(135deg, rgba(236,72,153,0.3), rgba(139, 61, 255,0.3)); border-color: rgba(236,72,153,0.4);">⚡</div>
            <div>
              <div style="display: flex; align-items: center; gap: 8px;">
                <span style="font-family: var(--font-heading); font-size: 1.15rem; font-weight: 800; color: #fff;">SalonFlow Multi-Tenant Engine</span>
                <span class="badge" style="background: rgba(236,72,153,0.2); color: var(--accent); font-size: 0.65rem; border: 1px solid rgba(236,72,153,0.4);">SUPER ADMIN MODE</span>
              </div>
              <div style="font-size: 0.75rem; color: var(--text-muted);">Master Tenant Provisioning & Platform Administration</div>
            </div>
          </div>

          <div style="display: flex; gap: 10px; align-items: center;">
            <button class="btn btn-primary btn-sm" id="btn-open-create-salon" style="background: linear-gradient(135deg, #ec4899 0%, #be185d 100%); border-color: rgba(255,255,255,0.2); box-shadow: 0 4px 16px rgba(236,72,153,0.35);">
              ⚡ + Create New Salon
            </button>
            <div style="height: 24px; width: 1px; background: var(--border-subtle); margin: 0 4px;"></div>
            <button class="btn btn-secondary btn-sm" id="btn-super-logout" style="color: var(--text-muted);">
              🚪 Logout
            </button>
          </div>
        </div>
      </header>

      <!-- Main Workspace -->
      <main style="max-width: 1300px; margin: 0 auto; padding: 24px 16px;">
        
        <!-- Platform KPI Cards -->
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-label">TOTAL REGISTERED SALONS</div>
            <div class="stat-value" style="color: #ec4899;">${stats.totalSalons}</div>
            <div class="stat-sub">Across all cities</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">ACTIVE LIVE SALONS</div>
            <div class="stat-value" style="color: var(--success);">${stats.activeSalons}</div>
            <div class="stat-sub">Ready & accepting bookings</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">LIFETIME PLATFORM BOOKINGS</div>
            <div class="stat-value" style="color: #A855F7;">${stats.totalAppointments}</div>
            <div class="stat-sub">Total bookings processed</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">SYSTEM HEALTH PROBE</div>
            <div class="stat-value" style="color: #10b981; font-size: 1.3rem; line-height: 1.8;">🟢 OPERATIONAL</div>
            <div class="stat-sub">PostgreSQL • Meta Cloud API</div>
          </div>
        </div>

        <!-- Tenant Salons Grid -->
        <div class="glass-panel">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; flex-wrap: wrap; gap: 12px;">
            <div>
              <h3 style="font-size: 1.25rem;">Registered Salon Tenants (${salons.length})</h3>
              <p style="color: var(--text-secondary); font-size: 0.85rem;">Manage tenant lifecycle, inspect real staff/service counts, and toggle active status.</p>
            </div>
            <div style="display: flex; gap: 8px;">
              <button class="btn btn-secondary btn-sm" id="btn-manage-master-categories" style="background: rgba(139, 61, 255,0.15); border-color: rgba(139, 61, 255,0.3); color: #a5b4fc;">🏷️ Master Categories</button>
              <button class="btn btn-secondary btn-sm" id="btn-refresh-platform">🔄 Refresh List</button>
            </div>
          </div>

          <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 20px;">
            ${salons.map((s) => {
      const owner = s.admins && s.admins[0] ? s.admins[0] : (s.users && s.users[0] ? s.users[0] : { name: 'Owner', email: s.email });
      const staffCount = s._count?.stylists ?? s._count?.staff ?? 0;
      const serviceCount = s._count?.services ?? 0;
      const hasMinCatalog = staffCount >= 1 && serviceCount >= 1;
      const isOperational = s.status === 'ACTIVE' && hasMinCatalog;
      const waId = s.whatsappAccount?.phoneNumberId;
      const waMode = s.whatsappMode || s.whatsappAccount?.mode || (waId ? 'DEDICATED' : 'SHARED');
      const isDedicated = waMode === 'DEDICATED' && Boolean(waId);

      return `
                <div class="staff-card" style="display: flex; flex-direction: column; justify-content: space-between;">
                  <div>
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px;">
                      <div>
                        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                          <div style="font-weight: 800; font-size: 1.15rem; color: #fff;">${s.name}</div>
                          ${s.salonCode ? `<span style="font-size: 0.72rem; font-family: monospace; font-weight: 800; padding: 2px 7px; border-radius: 5px; background: rgba(168,85,247,0.18); border: 1px solid rgba(168,85,247,0.45); color: #e9d5ff; letter-spacing: 0.04em;">${s.salonCode}</span>` : ''}
                        </div>
                        <div style="font-size: 0.8rem; color: #A855F7; font-family: monospace;">/#book/${s.slug}</div>
                      </div>
                      <span class="badge ${isOperational ? 'badge-completed' : 'badge-cancelled'}" style="font-size: 0.65rem; ${!hasMinCatalog ? 'background: rgba(245,158,11,0.15); border-color: rgba(245,158,11,0.4); color: #f59e0b;' : ''}">
                        ${isOperational ? '● ACTIVE' : (!hasMinCatalog ? '⚪ INACTIVE (Setup Req)' : '⚪ INACTIVE (Paused)')}
                      </span>
                    </div>

                    <div style="font-size: 0.85rem; color: var(--text-secondary); margin-bottom: 12px; line-height: 1.6;">
                      👤 Owner: <strong style="color: #fff;">${owner.name}</strong> (${owner.email})<br />
                      📞 Salon Phone: <strong style="color: #fff;">${s.phone}</strong><br />
                      📍 Location: <strong>${s.city || 'India'}</strong> ${s.address ? `• ${s.address}` : ''}
                    </div>

                    <!-- Meta WhatsApp Bot Status -->
                    <div style="margin-bottom: 14px; padding: 8px 10px; background: rgba(0,0,0,0.3); border-radius: var(--radius-sm); border: 1px solid rgba(255,255,255,0.06); font-size: 0.78rem;">
                      ${isDedicated ? `
                        <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap;">
                          <span style="color: #10b981; font-weight: 700; display: flex; align-items: center; gap: 4px;">
                            <span style="display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: #10b981;"></span>
                            👑 Dedicated Bot Active
                          </span>
                          <code style="color: #cbd5e1; font-size: 0.75rem; background: rgba(255,255,255,0.06); padding: 2px 6px; border-radius: 4px;">${s.whatsappAccount?.displayPhoneNumber || waId}</code>
                        </div>
                      ` : `
                        <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap;">
                          <span style="color: #34d399; font-weight: 700; display: flex; align-items: center; gap: 4px;">
                            <span style="display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: #34d399;"></span>
                            ⚡ Central Shared Bot
                          </span>
                          <button class="btn btn-xs btn-open-link-wa" data-id="${s.id}" data-name="${s.name}" style="background: rgba(168,85,247,0.15); border: 1px solid rgba(168,85,247,0.35); color: #d8b4fe; font-size: 0.72rem; padding: 3px 8px; border-radius: 4px; cursor: pointer; font-weight: 600;">
                            👑 Upgrade to Dedicated
                          </button>
                        </div>
                      `}
                    </div>

                    <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; background: rgba(0,0,0,0.3); padding: 12px; border-radius: var(--radius-sm); margin-bottom: 16px; text-align: center;">
                      <div>
                        <div style="font-size: 0.72rem; color: var(--text-muted); font-weight: 700;">STAFF</div>
                        <div style="font-weight: 800; font-size: 1.1rem; color: ${staffCount > 0 ? '#fff' : '#f43f5e'};">${staffCount}</div>
                      </div>
                      <div>
                        <div style="font-size: 0.72rem; color: var(--text-muted); font-weight: 700;">SERVICES</div>
                        <div style="font-weight: 800; font-size: 1.1rem; color: ${serviceCount > 0 ? '#fff' : '#f43f5e'};">${serviceCount}</div>
                      </div>
                      <div>
                        <div style="font-size: 0.72rem; color: var(--text-muted); font-weight: 700;">BOOKINGS</div>
                        <div style="font-weight: 800; font-size: 1.1rem; color: #10b981;">${s._count?.appointments || 0}</div>
                      </div>
                    </div>
                  </div>

                  <div style="display: flex; gap: 6px; justify-content: space-between; border-top: 1px solid var(--border-subtle); padding-top: 14px; align-items: center;">
                    <a href="#book/${s.slug}" target="_blank" class="btn btn-secondary btn-sm" style="flex: 1; text-align: center;">
                      🌐 Public Link
                    </a>
                    <button class="btn btn-secondary btn-sm btn-toggle-salon-status" data-id="${s.id}" data-name="${s.name}" data-ready="${hasMinCatalog}" style="color: ${!isOperational ? 'var(--success)' : 'var(--warning)'}; font-size: 0.78rem;">
                      ${!isOperational ? 'Activate' : 'Deactivate'}
                    </button>
                    <button class="btn btn-sm btn-delete-salon" data-id="${s.id}" data-name="${s.name}" style="background: rgba(244,63,94,0.12); border: 1px solid rgba(244,63,94,0.3); color: #f43f5e; padding: 6px 10px; border-radius: var(--radius-sm); font-size: 0.78rem; cursor: pointer;" title="Delete this salon permanently">
                      🗑️ Delete
                    </button>
                  </div>
                </div>
              `;
    }).join('')}
          </div>
        </div>
      </main>

      <!-- Super Admin Modals -->
      <div id="superadmin-modal-container"></div>
    `;

    this.attachEventListeners();
  }

  showCreateSalonModal() {
    const modalContainer = document.getElementById('superadmin-modal-container');

    const iconBolt = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`;
    const iconCalendar = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`;
    const iconClock = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;
    const iconCoffee = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/></svg>`;

    modalContainer.innerHTML = `
      <div class="modal-backdrop show">
        <style>
          .prov-wizard-modal {
            max-width: 700px !important;
            width: 95% !important;
            max-height: 90vh !important;
            padding: 0 !important;
            display: flex !important;
            flex-direction: column !important;
            overflow: hidden !important;
          }
          .prov-modal-head {
            padding: 16px 22px 14px;
            border-bottom: 1px solid rgba(255,255,255,0.07);
            background: rgba(20, 12, 32, 0.55);
            flex-shrink: 0;
          }
          .prov-modal-body {
            flex: 1;
            overflow-y: auto;
            padding: 16px 22px;
          }
          .prov-modal-footer {
            padding: 12px 22px;
            border-top: 1px solid rgba(255,255,255,0.07);
            background: rgba(16, 10, 26, 0.88);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            flex-shrink: 0;
          }
          .prov-field-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            min-height: 20px;
            margin-bottom: 6px;
          }
          .prov-field-header label {
            margin-bottom: 0 !important;
            white-space: nowrap;
          }
          #create-salon-form input:-webkit-autofill,
          #create-salon-form input:-webkit-autofill:hover,
          #create-salon-form input:-webkit-autofill:focus {
            -webkit-text-fill-color: #f8fafc !important;
            -webkit-box-shadow: 0 0 0 1000px #1f1632 inset !important;
            transition: background-color 5000s ease-in-out 0s;
            caret-color: #f8fafc;
          }
          @media (max-width: 620px) {
            .prov-grid-2col { grid-template-columns: 1fr !important; }
          }
        </style>
        <div class="modal-content prov-wizard-modal">
          <!-- Pinned Top Header + Stepper -->
          <div class="prov-modal-head">
            <div class="modal-header" style="margin-bottom: 12px;">
              <div style="display: flex; align-items: center; gap: 10px;">
                <div class="brand-icon-box" style="width: 36px; height: 36px; color: #f472b6; background: linear-gradient(135deg, rgba(236,72,153,0.24), rgba(139, 61, 255,0.24)); display: flex; align-items: center; justify-content: center;">
                  ${iconBolt}
                </div>
                <div>
                  <h3 style="font-size: 1.15rem; font-weight: 800; color: #fff; line-height: 1.2;">Create New Salon</h3>
                  <p style="font-size: 0.74rem; color: var(--text-muted); margin-top: 2px;">Starts clean as Deactivated until owner adds staff &amp; services</p>
                </div>
              </div>
              <button class="close-btn" id="btn-close-super-modal">&times;</button>
            </div>

            <!-- 3-Step Wizard Progress Strip -->
            <div id="prov-wizard-pills" style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px;">
              <div class="prov-pill-step" data-step="1" style="padding: 7px 10px; border-radius: 8px; font-size: 0.75rem; font-weight: 700; display: flex; align-items: center; gap: 6px; background: rgba(168,85,247,0.18); border: 1px solid rgba(168,85,247,0.55); color: #f3e8ff;">
                <span>1.</span><span>Salon &amp; Location</span>
              </div>
              <div class="prov-pill-step" data-step="2" style="padding: 7px 10px; border-radius: 8px; font-size: 0.75rem; font-weight: 600; display: flex; align-items: center; gap: 6px; background: rgba(255,255,255,0.03); border: 1px solid var(--border-subtle); color: var(--text-muted);">
                <span>2.</span><span>Weekly Hours</span>
              </div>
              <div class="prov-pill-step" data-step="3" style="padding: 7px 10px; border-radius: 8px; font-size: 0.75rem; font-weight: 600; display: flex; align-items: center; gap: 6px; background: rgba(255,255,255,0.03); border: 1px solid var(--border-subtle); color: var(--text-muted);">
                <span>3.</span><span>Review &amp; Create</span>
              </div>
            </div>
          </div>

          <form id="create-salon-form" style="display: flex; flex-direction: column; flex: 1; min-height: 0;">
            <div id="super-provision-step-container" class="prov-modal-body">
              <!-- STEP 1: Basic Salon, Owner, WhatsApp & Address -->
              <div id="prov-step-1" class="prov-wizard-step" style="display: block;">
                <!-- Salon Name & Auto-Generated Uppercase Salon Code -->
                <div class="prov-grid-2col" style="display: grid; grid-template-columns: 1.35fr 1fr; gap: 14px; margin-bottom: 12px;">
                  <div class="form-group" style="margin-bottom: 0;">
                    <div class="prov-field-header">
                      <label for="prov-name">Salon Business Name *</label>
                    </div>
                    <input type="text" class="form-control" id="prov-name" placeholder="e.g. Royal Men's Barber Shop" minlength="3" required autocomplete="off" />
                  </div>

                  <div class="form-group" style="margin-bottom: 0;">
                    <div class="prov-field-header">
                      <label for="prov-salon-code">Salon Code *</label>
                      <button type="button" id="btn-suggest-salon-code" style="background: none; border: none; padding: 0; font-size: 0.72rem; color: #c084fc; font-weight: 700; cursor: pointer;">
                        Auto
                      </button>
                    </div>
                    <input type="text" class="form-control" id="prov-salon-code" placeholder="E.G. ROYAL01" maxlength="12" minlength="3" required autocomplete="off" style="text-transform: uppercase; font-family: monospace; font-weight: 800; letter-spacing: 0.08em;" />
                    <div id="prov-salon-code-status" style="font-size: 0.7rem; margin-top: 4px; color: var(--text-muted);">
                      Unique ID (A-Z, 0-9) for shared routing
                    </div>
                  </div>
                </div>

                <!-- Owner Details -->
                <div class="prov-grid-2col" style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 12px;">
                  <div class="form-group" style="margin-bottom: 0;">
                    <div class="prov-field-header">
                      <label for="prov-owner-name">Owner Full Name *</label>
                    </div>
                    <input type="text" class="form-control" id="prov-owner-name" placeholder="e.g. Rahul Sharma" minlength="2" required autocomplete="off" />
                  </div>

                  <div class="form-group" style="margin-bottom: 0;">
                    <div class="prov-field-header">
                      <label for="prov-email">Owner Email *</label>
                    </div>
                    <input type="email" class="form-control" id="prov-email" placeholder="owner@example.com" required autocomplete="off" />
                  </div>
                </div>

                <!-- WhatsApp Onboarding Mode (Compact Side-by-Side Cards) -->
                <div class="form-group" style="margin-bottom: 12px;">
                  <div class="prov-field-header">
                    <label>WhatsApp Onboarding Mode *</label>
                    <span id="prov-wa-mode-hint" style="font-size: 0.7rem; color: #34d399; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Central Phone ID prefilled</span>
                  </div>
                  <input type="hidden" id="prov-whatsapp-mode" value="SHARED" />
                  <div class="prov-grid-2col" style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                    <button type="button" id="btn-wa-mode-shared" data-wa-mode="SHARED" style="text-align: left; padding: 9px 12px; border-radius: 10px; border: 1.5px solid #10b981; background: rgba(16,185,129,0.12); color: #fff; cursor: pointer; transition: all 0.15s;">
                      <div style="font-weight: 700; font-size: 0.82rem; color: #34d399; display: flex; align-items: center; gap: 5px;">
                        ${iconBolt}<span>Shared Central Bot</span>
                      </div>
                      <div style="font-size: 0.7rem; color: #cbd5e1; margin-top: 2px;">Uses central Phone ID + Salon Code</div>
                    </button>
                    <button type="button" id="btn-wa-mode-dedicated" data-wa-mode="DEDICATED" style="text-align: left; padding: 9px 12px; border-radius: 10px; border: 1.5px solid var(--border-subtle); background: rgba(255,255,255,0.03); color: #cbd5e1; cursor: pointer; transition: all 0.15s;">
                      <div style="font-weight: 700; font-size: 0.82rem; color: #c084fc;">Dedicated Meta Number</div>
                      <div style="font-size: 0.7rem; color: var(--text-muted); margin-top: 2px;">Salon connects its own Meta Phone ID</div>
                    </button>
                  </div>
                </div>

                <!-- Meta WhatsApp Phone Number ID -->
                <div id="prov-dedicated-wa-section" class="form-group" style="margin-bottom: 12px; padding: 10px 12px; background: rgba(16,185,129,0.06); border: 1px solid rgba(16,185,129,0.26); border-radius: 10px;">
                  <div class="prov-field-header" style="margin-bottom: 5px;">
                    <label for="prov-whatsapp-phone-id">Meta Phone Number ID *</label>
                    <span id="prov-wa-id-badge" style="font-size: 0.7rem; color: #34d399; font-weight: 600;">
                      Central .env Phone ID
                    </span>
                  </div>
                  <div style="display: flex; gap: 8px; align-items: stretch;">
                    <input type="text" class="form-control" id="prov-whatsapp-phone-id" placeholder="Loading central Phone Number ID..." readonly style="flex: 1; min-width: 0; height: 36px; font-size: 0.84rem; background: rgba(16,185,129,0.08); border-color: rgba(16,185,129,0.35); color: #34d399; font-family: monospace; font-weight: 700; cursor: not-allowed;" />
                    <button type="button" id="btn-verify-meta-phone" class="btn btn-secondary btn-sm" style="display: none; flex-shrink: 0; white-space: nowrap; font-size: 0.78rem; padding: 6px 12px; background: rgba(139, 61, 255,0.18); border: 1px solid rgba(139, 61, 255,0.4); color: #c4b5fd; cursor: pointer; border-radius: var(--radius-sm); font-weight: 600;">
                      Verify &amp; Fetch
                    </button>
                  </div>
                  <div id="prov-wa-verify-result" style="margin-top: 6px; display: none;"></div>
                  <div id="prov-wa-id-hint" style="font-size: 0.69rem; color: #6ee7b7; margin-top: 4px;">
                    Prefilled from central config. Clients reach this salon via its Salon Code.
                  </div>
                </div>

                <!-- Owner WhatsApp / Mobile & Portal Password (Cleanly Aligned) -->
                <div class="prov-grid-2col" style="display: grid; grid-template-columns: 1.2fr 1fr; gap: 14px; margin-bottom: 12px;">
                  <div class="form-group" style="margin-bottom: 0;">
                    <div class="prov-field-header">
                      <label for="prov-phone">Owner WhatsApp / Mobile *</label>
                      <span id="prov-phone-mode-badge" style="font-size: 0.69rem; color: #34d399; font-weight: 600;">
                        Login &amp; alerts
                      </span>
                    </div>
                    <input type="tel" class="form-control" id="prov-phone" placeholder="e.g. +919876543210" required autocomplete="off" />
                    <div id="prov-phone-hint" style="font-size: 0.69rem; color: var(--text-muted); margin-top: 4px;">
                      Include country code (e.g. +919876543210)
                    </div>
                  </div>

                  <div class="form-group" style="margin-bottom: 0;">
                    <div class="prov-field-header">
                      <label for="prov-password">Owner Password *</label>
                      <a href="#" id="btn-gen-pass" style="font-size: 0.72rem; color: var(--accent); font-weight: 700; text-decoration: none;">Gen Pass</a>
                    </div>
                    <input type="text" class="form-control" id="prov-password" value="Pass@${Math.floor(100000 + Math.random() * 900000)}" minlength="6" required autocomplete="off" />
                  </div>
                </div>

                <!-- City + Clean 2-Option Address Picker -->
                <div class="form-group" style="margin-bottom: 12px;">
                  <div class="prov-field-header">
                    <label for="prov-city">City *</label>
                  </div>
                  <input type="text" class="form-control" id="prov-city" placeholder="e.g. Indore / Bhopal" required autocomplete="new-password" style="color-scheme: dark;" />
                </div>

                <div id="prov-location-picker-container"></div>
              </div>

              <!-- STEP 2: Weekly Operating Schedule (Clean Salon Settings UI Style) -->
              <div id="prov-step-2" class="prov-wizard-step" style="display: none;">
                <div class="stylist-routine-card" style="padding: 14px; background: rgba(15, 23, 42, 0.55); border: 1px solid rgba(255,255,255,0.08); border-radius: 14px;">
                  <!-- Top Segmented Tabs -->
                  <div class="stylist-schedule-top-row" style="margin-bottom: 12px; justify-content: space-between; flex-wrap: wrap; gap: 8px;">
                    <div class="stylist-schedule-segmented-tabs" id="prov-schedule-tabs" style="max-width: 340px; width: 100%;">
                      <button type="button" class="schedule-tab-btn active" data-tab="shifts" id="prov-tab-btn-shifts">
                        <span style="display: inline-flex; align-items: center; gap: 5px;">${iconClock}<span>Operating Hours</span></span>
                      </button>
                      <button type="button" class="schedule-tab-btn" data-tab="breaks" id="prov-tab-btn-breaks">
                        <span style="display: inline-flex; align-items: center; gap: 5px;">${iconCoffee}<span>Facility Breaks</span></span>
                        <span class="breaks-count-chip" id="prov-breaks-count">1</span>
                      </button>
                    </div>
                    <span style="font-size: 0.72rem; color: var(--text-muted);">Toggle days open/closed or edit hours</span>
                  </div>

                  <!-- TAB 1: OPERATING HOURS -->
                  <div id="prov-tab-content-shifts" style="display: block;">
                    <div style="display: flex; flex-direction: column; gap: 10px;">
                      <!-- Bulk All-Day Default Hours Card -->
                      <div class="stylist-bulk-setter-card">
                        <div class="bulk-setter-row" style="flex-wrap: wrap; gap: 10px;">
                          <div class="bulk-setter-info">
                            <span class="bulk-setter-title">${iconBolt}<span>All-Day Default Hours</span></span>
                            <span class="bulk-setter-sub">Apply same opening &amp; closing time to all open days</span>
                          </div>
                          <div class="bulk-time-inputs" style="flex-wrap: wrap; gap: 8px;">
                            <div class="bulk-time-group">
                              <span class="bulk-time-label">Opens</span>
                              <input type="time" class="form-control bulk-time-inp" id="tmpl-open-time" value="09:00" />
                            </div>
                            <span class="bulk-time-sep" style="margin-top: 14px;">to</span>
                            <div class="bulk-time-group">
                              <span class="bulk-time-label">Closes</span>
                              <input type="time" class="form-control bulk-time-inp" id="tmpl-close-time" value="19:00" />
                            </div>
                            <button type="button" class="btn btn-sm btn-primary" id="btn-apply-schedule-template" style="margin-top: 14px; background: linear-gradient(135deg, #10b981 0%, #059669 100%); border: none; padding: 7px 12px; font-size: 0.75rem; font-weight: 700; white-space: nowrap;">
                              Apply to Open Days
                            </button>
                          </div>
                        </div>
                      </div>

                      <!-- 7-Day Compact Weekly Schedule Roster -->
                      <div class="stylist-roster-card">
                        <div class="stylist-roster-header">
                          <div class="stylist-roster-header-left">
                            <span style="display: inline-flex; color: #c4b5fd;">${iconCalendar}</span>
                            <span class="stylist-roster-title">Weekly Schedule</span>
                          </div>
                          <span class="stylist-roster-count" id="prov-roster-active-count">6 of 7 Open Days</span>
                        </div>
                        <div id="prov-schedule-days-container">
                          <!-- Dynamically populated compact roster rows -->
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- TAB 2: FACILITY BREAKS -->
                  <div id="prov-tab-content-breaks" style="display: none;">
                    <div class="stylist-breaks-container">
                      <div class="stylist-breaks-header-row">
                        <div style="display: flex; align-items: center; gap: 8px;">
                          <span style="display: inline-flex; color: #fbbf24;">${iconCoffee}</span>
                          <h4 style="font-size: 0.88rem; font-weight: 800; color: #fff; margin: 0;">Routine Daily Breaks</h4>
                          <span class="breaks-count-chip" id="prov-breaks-header-count">1</span>
                        </div>
                        <button type="button" class="btn-compact-add-break" id="btn-add-prov-routine-break">
                          + Add Break
                        </button>
                      </div>
                      <div id="prov-routine-breaks-list" style="display: flex; flex-direction: column; gap: 8px;">
                        <!-- Dynamically populated routine break cards -->
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <!-- STEP 3: Review & Confirmation -->
              <div id="prov-step-3" class="prov-wizard-step" style="display: none;">
                <div id="prov-review-summary-container">
                  <!-- Summary HTML -->
                </div>

                <!-- Error Banner -->
                <div id="prov-error" style="background: rgba(244,63,94,0.15); border: 1px solid var(--danger-border); color: #f43f5e; padding: 12px; border-radius: var(--radius-sm); font-size: 0.85rem; margin-top: 12px; display: none;"></div>
              </div>
            </div>

            <!-- Pinned Modal Footer -->
            <div class="prov-modal-footer">
              <!-- Footer Actions: Step 1 -->
              <div id="prov-footer-1" style="display: flex; justify-content: flex-end; align-items: center; gap: 10px; width: 100%;">
                <button type="button" class="btn btn-secondary" id="btn-cancel-super-modal">Cancel</button>
                <button type="button" class="btn btn-primary" id="btn-next-step-2" style="background: linear-gradient(135deg, #ec4899 0%, #be185d 100%);">
                  Next: Weekly Hours →
                </button>
              </div>
              <!-- Footer Actions: Step 2 -->
              <div id="prov-footer-2" style="display: none; justify-content: space-between; align-items: center; gap: 10px; width: 100%;">
                <button type="button" class="btn btn-secondary" id="btn-back-step-1">← Back to Basic Info</button>
                <button type="button" class="btn btn-primary" id="btn-next-step-3" style="background: linear-gradient(135deg, #ec4899 0%, #be185d 100%);">
                  Next: Review &amp; Confirm →
                </button>
              </div>
              <!-- Footer Actions: Step 3 -->
              <div id="prov-footer-3" style="display: none; justify-content: space-between; align-items: center; gap: 10px; width: 100%;">
                <button type="button" class="btn btn-secondary" id="btn-back-step-2">← Back to Schedule</button>
                <button type="submit" class="btn btn-primary" id="btn-submit-provision" style="background: linear-gradient(135deg, #ec4899 0%, #be185d 100%); font-weight: 800; padding: 10px 20px;">
                  Confirm &amp; Create Salon →
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    `;

    // Handlers & Initial State for 7-Day Schedule
    document.getElementById('btn-close-super-modal')?.addEventListener('click', () => { modalContainer.innerHTML = ''; });
    document.getElementById('btn-cancel-super-modal')?.addEventListener('click', () => { modalContainer.innerHTML = ''; });

    // Mount Clean 2-Option Location & Address Picker (Live Location | Manual Address only)
    const locationPicker = new LocationPicker('prov-location-picker-container', {
      allowedModes: ['gps', 'manual'],
      defaultMode: 'manual',
      hideHeader: true,
      hideCityInput: true,
      syncCityInputId: 'prov-city',
      getCity: () => document.getElementById('prov-city')?.value?.trim() || '',
      onChange: (locData) => {
        if (locData.city) {
          const cityEl = document.getElementById('prov-city');
          if (cityEl && !cityEl.value) cityEl.value = locData.city;
        }
      },
    });

    // Initial 7-Day Schedule & Routine Breaks State (Defaults: Mon, Wed-Sun 09:00-19:00 with 13:00-14:00 Lunch Break; Tue CLOSED)
    const dayNames = [
      { key: 'MONDAY', label: 'Monday', short: 'MON', defaultOpen: true },
      { key: 'TUESDAY', label: 'Tuesday', short: 'TUE', defaultOpen: false },
      { key: 'WEDNESDAY', label: 'Wednesday', short: 'WED', defaultOpen: true },
      { key: 'THURSDAY', label: 'Thursday', short: 'THU', defaultOpen: true },
      { key: 'FRIDAY', label: 'Friday', short: 'FRI', defaultOpen: true },
      { key: 'SATURDAY', label: 'Saturday', short: 'SAT', defaultOpen: true },
      { key: 'SUNDAY', label: 'Sunday', short: 'SUN', defaultOpen: true },
    ];

    let provScheduleState = dayNames.map((d) => ({
      dayOfWeek: d.key,
      label: d.label,
      short: d.short,
      isClosed: !d.defaultOpen,
      startTime: '09:00',
      endTime: '19:00',
      breaks: d.defaultOpen
        ? [{ id: `brk-${d.key}-1`, startTime: '13:00', endTime: '14:00', title: 'Lunch Break' }]
        : [],
    }));

    let provRoutineBreaks = [
      {
        id: 'prov-rb-lunch',
        title: 'Lunch Break',
        startTime: '13:00',
        endTime: '14:00',
        days: dayNames.filter((d) => d.defaultOpen).map((d) => d.key),
      },
    ];
    let editingDayIndex = null;

    const syncRoutineBreaksToDays = () => {
      provScheduleState.forEach((day) => {
        if (day.isClosed) {
          day.breaks = [];
        } else {
          day.breaks = provRoutineBreaks
            .filter((rb) => rb.days.includes(day.dayOfWeek))
            .map((rb) => ({
              id: `${rb.id}-${day.dayOfWeek}`,
              title: (rb.title || 'Facility Break').trim(),
              startTime: rb.startTime,
              endTime: rb.endTime,
            }));
        }
      });
    };

    const renderProvRoutineBreaks = () => {
      const list = document.getElementById('prov-routine-breaks-list');
      const count1 = document.getElementById('prov-breaks-count');
      const count2 = document.getElementById('prov-breaks-header-count');
      if (count1) count1.textContent = String(provRoutineBreaks.length);
      if (count2) count2.textContent = String(provRoutineBreaks.length);
      if (!list) return;

      if (provRoutineBreaks.length === 0) {
        list.innerHTML = `
          <div class="empty-routine-breaks">
            <div class="empty-breaks-icon">☕</div>
            <div class="empty-breaks-text">
              <strong>No Routine Breaks Configured</strong>
              <span>Continuous operating hours with zero scheduled facility pauses</span>
            </div>
          </div>
        `;
        return;
      }

      const dayLetters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
      list.innerHTML = provRoutineBreaks.map((rb, idx) => `
        <div class="routine-break-row-card" style="cursor: default;">
          <div class="routine-break-card-top" style="gap: 8px; flex-wrap: wrap;">
            <div class="routine-break-title-wrap" style="flex: 1; min-width: 150px;">
              <div class="routine-break-icon-wrap">☕</div>
              <input type="text" class="form-control prov-rb-title" data-idx="${idx}" value="${(rb.title || 'Lunch Break').replace(/"/g, '&quot;')}" style="height: 30px; padding: 2px 8px; font-size: 0.82rem; font-weight: 700;" />
            </div>
            <div style="display: flex; align-items: center; gap: 6px;">
              <input type="time" class="form-control prov-rb-start" data-idx="${idx}" value="${rb.startTime}" style="height: 30px; padding: 2px 6px; font-size: 0.78rem; width: 105px;" />
              <span style="color: var(--text-muted); font-size: 0.75rem;">to</span>
              <input type="time" class="form-control prov-rb-end" data-idx="${idx}" value="${rb.endTime}" style="height: 30px; padding: 2px 6px; font-size: 0.78rem; width: 105px;" />
              <button type="button" class="btn-del-routine-break-direct btn-prov-del-rb" data-idx="${idx}" title="Delete Break">🗑️</button>
            </div>
          </div>
          <div class="routine-break-card-bottom" style="margin-top: 8px;">
            <div class="routine-break-time-badge">
              <span>${formatTime12h(rb.startTime)} &ndash; ${formatTime12h(rb.endTime)}</span>
            </div>
            <div class="routine-break-days-matrix">
              ${dayNames.map((d, dIdx) => {
                const isActive = rb.days.includes(d.key);
                return `<button type="button" class="break-matrix-day ${isActive ? 'active' : ''} btn-prov-rb-day" data-idx="${idx}" data-day="${d.key}" style="border: none; cursor: pointer;" title="Toggle ${d.label}">${dayLetters[dIdx]}</button>`;
              }).join('')}
            </div>
          </div>
        </div>
      `).join('');

      list.querySelectorAll('.prov-rb-title').forEach((inp) => {
        inp.addEventListener('input', (e) => {
          const i = parseInt(e.currentTarget.getAttribute('data-idx'), 10);
          provRoutineBreaks[i].title = e.currentTarget.value;
          syncRoutineBreaksToDays();
        });
      });
      list.querySelectorAll('.prov-rb-start').forEach((inp) => {
        inp.addEventListener('change', (e) => {
          const i = parseInt(e.currentTarget.getAttribute('data-idx'), 10);
          provRoutineBreaks[i].startTime = e.currentTarget.value;
          syncRoutineBreaksToDays();
          renderProvRoutineBreaks();
        });
      });
      list.querySelectorAll('.prov-rb-end').forEach((inp) => {
        inp.addEventListener('change', (e) => {
          const i = parseInt(e.currentTarget.getAttribute('data-idx'), 10);
          provRoutineBreaks[i].endTime = e.currentTarget.value;
          syncRoutineBreaksToDays();
          renderProvRoutineBreaks();
        });
      });
      list.querySelectorAll('.btn-prov-rb-day').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          const i = parseInt(e.currentTarget.getAttribute('data-idx'), 10);
          const dKey = e.currentTarget.getAttribute('data-day');
          const daysList = provRoutineBreaks[i].days;
          const pos = daysList.indexOf(dKey);
          if (pos >= 0) daysList.splice(pos, 1);
          else daysList.push(dKey);
          syncRoutineBreaksToDays();
          renderProvRoutineBreaks();
        });
      });
      list.querySelectorAll('.btn-prov-del-rb').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          const i = parseInt(e.currentTarget.getAttribute('data-idx'), 10);
          provRoutineBreaks.splice(i, 1);
          syncRoutineBreaksToDays();
          renderProvRoutineBreaks();
        });
      });
    };

    const renderProvScheduleDays = () => {
      syncRoutineBreaksToDays();
      const container = document.getElementById('prov-schedule-days-container');
      const countBadge = document.getElementById('prov-roster-active-count');
      if (countBadge) {
        const openCount = provScheduleState.filter((d) => !d.isClosed).length;
        countBadge.textContent = `${openCount} of 7 Open Days`;
      }
      if (!container) return;

      container.innerHTML = provScheduleState.map((day, idx) => {
        const isOpen = !day.isClosed;
        const isEditing = editingDayIndex === idx && isOpen;
        return `
          <div style="border-bottom: 1px solid rgba(255,255,255,0.05);">
            <div class="stylist-roster-row ${!isOpen ? 'is-off' : ''}" data-idx="${idx}" style="border-bottom: none;">
              <div class="stylist-roster-left">
                <span class="stylist-day-badge ${isOpen ? 'working' : 'off'}">${day.short}</span>
                <div class="stylist-roster-timing-wrap" style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                  <span class="stylist-roster-time ${!isOpen ? 'is-off' : ''}">
                    ${isOpen ? `${formatTime12h(day.startTime)} &ndash; ${formatTime12h(day.endTime)}` : 'Store Closed all day'}
                  </span>
                  ${isOpen && day.breaks.length > 0 ? `<span style="font-size: 0.67rem; font-weight: 600; color: #fbbf24; background: rgba(245,158,11,0.12); border: 1px solid rgba(245,158,11,0.25); padding: 1px 7px; border-radius: 999px;">${day.breaks.length} break${day.breaks.length > 1 ? 's' : ''}</span>` : ''}
                </div>
              </div>
              <div class="stylist-roster-right">
                <label class="roster-day-switch" title="Set ${day.label} ${isOpen ? 'Closed' : 'Open'}">
                  <input type="checkbox" class="prov-roster-switch" data-idx="${idx}" ${isOpen ? 'checked' : ''} />
                  <span class="roster-switch-slider"></span>
                </label>
                ${isOpen ? `
                  <button type="button" class="stylist-roster-action-btn btn-prov-edit-day" data-idx="${idx}" title="Edit ${day.label} hours" style="display: inline-flex; align-items: center; justify-content: center; color: #c4b5fd;">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                  </button>
                ` : ''}
              </div>
            </div>
            ${isEditing ? `
              <div style="padding: 8px 14px 12px 54px; display: flex; align-items: center; gap: 10px; background: rgba(168,85,247,0.06);">
                <div style="display: flex; align-items: center; gap: 6px;">
                  <span style="font-size: 0.72rem; color: #cbd5e1;">Opens</span>
                  <input type="time" class="form-control prov-day-start" data-idx="${idx}" value="${day.startTime}" style="height: 30px; padding: 2px 8px; font-size: 0.78rem; width: 112px;" />
                </div>
                <span style="font-size: 0.72rem; color: var(--text-muted);">to</span>
                <div style="display: flex; align-items: center; gap: 6px;">
                  <span style="font-size: 0.72rem; color: #cbd5e1;">Closes</span>
                  <input type="time" class="form-control prov-day-end" data-idx="${idx}" value="${day.endTime}" style="height: 30px; padding: 2px 8px; font-size: 0.78rem; width: 112px;" />
                </div>
                <button type="button" class="btn btn-xs btn-secondary btn-prov-done-edit" style="font-size: 0.72rem; padding: 4px 10px;">Done</button>
              </div>
            ` : ''}
          </div>
        `;
      }).join('');

      container.querySelectorAll('.prov-roster-switch').forEach((chk) => {
        chk.addEventListener('change', (e) => {
          const idx = parseInt(e.currentTarget.getAttribute('data-idx'), 10);
          provScheduleState[idx].isClosed = !e.currentTarget.checked;
          if (provScheduleState[idx].isClosed && editingDayIndex === idx) editingDayIndex = null;
          renderProvScheduleDays();
          renderProvRoutineBreaks();
        });
      });

      container.querySelectorAll('.btn-prov-edit-day').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          const idx = parseInt(e.currentTarget.getAttribute('data-idx'), 10);
          editingDayIndex = editingDayIndex === idx ? null : idx;
          renderProvScheduleDays();
        });
      });

      container.querySelectorAll('.btn-prov-done-edit').forEach((btn) => {
        btn.addEventListener('click', () => {
          editingDayIndex = null;
          renderProvScheduleDays();
        });
      });

      container.querySelectorAll('.prov-day-start').forEach((inp) => {
        inp.addEventListener('change', (e) => {
          const idx = parseInt(e.currentTarget.getAttribute('data-idx'), 10);
          provScheduleState[idx].startTime = e.currentTarget.value;
        });
      });

      container.querySelectorAll('.prov-day-end').forEach((inp) => {
        inp.addEventListener('change', (e) => {
          const idx = parseInt(e.currentTarget.getAttribute('data-idx'), 10);
          provScheduleState[idx].endTime = e.currentTarget.value;
        });
      });
    };

    // Segmented Tabs for Step 2 (Operating Hours | Facility Breaks)
    document.querySelectorAll('#prov-schedule-tabs .schedule-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-tab');
        document.querySelectorAll('#prov-schedule-tabs .schedule-tab-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById('prov-tab-content-shifts').style.display = tab === 'shifts' ? 'block' : 'none';
        document.getElementById('prov-tab-content-breaks').style.display = tab === 'breaks' ? 'block' : 'none';
        if (tab === 'breaks') renderProvRoutineBreaks();
      });
    });

    document.getElementById('btn-add-prov-routine-break')?.addEventListener('click', () => {
      provRoutineBreaks.push({
        id: `prov-rb-${Date.now()}`,
        title: 'Evening Tea Break',
        startTime: '16:30',
        endTime: '17:00',
        days: provScheduleState.filter((d) => !d.isClosed).map((d) => d.dayOfWeek),
      });
      syncRoutineBreaksToDays();
      renderProvRoutineBreaks();
      renderProvScheduleDays();
    });

    // Step Wizard Navigation Logic
    const goToStep = (stepNum) => {
      document.getElementById('prov-step-1').style.display = stepNum === 1 ? 'block' : 'none';
      document.getElementById('prov-step-2').style.display = stepNum === 2 ? 'block' : 'none';
      document.getElementById('prov-step-3').style.display = stepNum === 3 ? 'block' : 'none';

      const f1 = document.getElementById('prov-footer-1');
      const f2 = document.getElementById('prov-footer-2');
      const f3 = document.getElementById('prov-footer-3');
      if (f1) f1.style.display = stepNum === 1 ? 'flex' : 'none';
      if (f2) f2.style.display = stepNum === 2 ? 'flex' : 'none';
      if (f3) f3.style.display = stepNum === 3 ? 'flex' : 'none';

      const scrollBody = document.getElementById('super-provision-step-container');
      if (scrollBody) scrollBody.scrollTop = 0;

      document.querySelectorAll('#prov-wizard-pills .prov-pill-step').forEach((el) => {
        const s = parseInt(el.getAttribute('data-step'), 10);
        const isCurrent = s === stepNum;
        const isDone = s < stepNum;
        el.style.background = isCurrent
          ? 'rgba(168,85,247,0.18)'
          : isDone
            ? 'rgba(16,185,129,0.12)'
            : 'rgba(255,255,255,0.03)';
        el.style.borderColor = isCurrent
          ? 'rgba(168,85,247,0.55)'
          : isDone
            ? 'rgba(16,185,129,0.4)'
            : 'var(--border-subtle)';
        el.style.color = isCurrent ? '#f3e8ff' : isDone ? '#34d399' : 'var(--text-muted)';
      });

      if (stepNum === 2) {
        renderProvScheduleDays();
        renderProvRoutineBreaks();
      } else if (stepNum === 3) {
        syncRoutineBreaksToDays();
        renderReviewSummary();
      }
    };

    const renderReviewSummary = () => {
      const summaryDiv = document.getElementById('prov-review-summary-container');
      if (!summaryDiv) return;

      const locData = locationPicker ? locationPicker.getValue() : {};
      const rName = document.getElementById('prov-name')?.value.trim() || '';
      const rCode = (document.getElementById('prov-salon-code')?.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const rOwner = document.getElementById('prov-owner-name')?.value.trim() || '';
      const rEmail = document.getElementById('prov-email')?.value.trim() || '';
      const rPhone = document.getElementById('prov-phone')?.value.trim() || '';
      const rCity = document.getElementById('prov-city')?.value.trim() || '';
      const rWaMode = document.getElementById('prov-whatsapp-mode')?.value || 'SHARED';
      const isDedicated = rWaMode === 'DEDICATED';
      const openDaysCount = provScheduleState.filter((d) => !d.isClosed).length;

      summaryDiv.innerHTML = `
        <div style="display: flex; flex-direction: column; gap: 12px;">
          <!-- Salon & Owner Summary Card -->
          <div style="background: rgba(15, 23, 42, 0.55); border: 1px solid rgba(255,255,255,0.08); border-radius: 14px; padding: 14px 16px;">
            <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding-bottom: 12px; border-bottom: 1px solid rgba(255,255,255,0.06);">
              <div>
                <div style="font-size: 1.02rem; font-weight: 800; color: #fff;">${rName || 'Unnamed Salon'}</div>
                <div style="font-size: 0.76rem; color: #94a3b8; margin-top: 2px;">${rCity || locData.city || 'City'}</div>
              </div>
              <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                <code style="font-size: 0.76rem; font-weight: 800; color: #e9d5ff; background: rgba(168,85,247,0.16); border: 1px solid rgba(168,85,247,0.35); padding: 3px 9px; border-radius: 6px; letter-spacing: 0.05em;">${rCode}</code>
                <span style="font-size: 0.72rem; font-weight: 700; color: ${isDedicated ? '#c084fc' : '#34d399'}; background: ${isDedicated ? 'rgba(168,85,247,0.12)' : 'rgba(16,185,129,0.12)'}; border: 1px solid ${isDedicated ? 'rgba(168,85,247,0.3)' : 'rgba(16,185,129,0.3)'}; padding: 3px 9px; border-radius: 6px;">
                  ${isDedicated ? 'Dedicated Meta' : 'Central Shared'}
                </span>
              </div>
            </div>

            <div class="prov-grid-2col" style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; padding-top: 12px; font-size: 0.8rem;">
              <div>
                <div style="font-size: 0.68rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 2px;">Owner</div>
                <div style="font-weight: 700; color: #f8fafc;">${rOwner}</div>
                <div style="font-size: 0.74rem; color: #94a3b8;">${rEmail}</div>
              </div>
              <div>
                <div style="font-size: 0.68rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 2px;">WhatsApp &amp; Login Mobile</div>
                <div style="font-family: monospace; font-weight: 700; color: #f8fafc; font-size: 0.82rem;">${rPhone}</div>
              </div>
            </div>

            <div style="padding-top: 10px; margin-top: 10px; border-top: 1px solid rgba(255,255,255,0.06); display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
              <div style="min-width: 0; flex: 1;">
                <div style="font-size: 0.68rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 2px;">Shop Address</div>
                <div style="font-size: 0.8rem; color: #f1f5f9;">${locData.address || 'Standard Address'}</div>
              </div>
              ${locData.directionsUrl ? `
                <a href="${locData.directionsUrl}" target="_blank" rel="noopener noreferrer" style="font-size: 0.73rem; color: #c4b5fd; background: rgba(139,61,255,0.14); border: 1px solid rgba(139,61,255,0.3); padding: 5px 10px; border-radius: 7px; text-decoration: none; font-weight: 600; white-space: nowrap;">
                  Preview Route ↗
                </a>
              ` : ''}
            </div>
          </div>

          <!-- Weekly Operating Schedule Roster (Clean Single-Column 7-Row List) -->
          <div class="stylist-roster-card" style="background: rgba(15, 23, 42, 0.55); border: 1px solid rgba(255,255,255,0.08); border-radius: 14px;">
            <div class="stylist-roster-header">
              <div class="stylist-roster-header-left">
                <span style="display: inline-flex; color: #c4b5fd;">${iconCalendar}</span>
                <span class="stylist-roster-title">Weekly Operating Schedule</span>
              </div>
              <span class="stylist-roster-count">${openDaysCount} of 7 Open Days</span>
            </div>
            <div>
              ${provScheduleState.map((d) => `
                <div class="stylist-roster-row ${d.isClosed ? 'is-off' : ''}" style="padding: 9px 14px; border-bottom: 1px solid rgba(255,255,255,0.05);">
                  <div class="stylist-roster-left" style="gap: 10px; flex-wrap: wrap;">
                    <span class="stylist-day-badge ${!d.isClosed ? 'working' : 'off'}">${d.short}</span>
                    <span style="font-size: 0.8rem; font-weight: 600; color: ${d.isClosed ? '#64748b' : '#f1f5f9'}; min-width: 78px;">${d.label}</span>
                    ${!d.isClosed ? (
                      d.breaks.length > 0
                        ? `<span style="font-size: 0.7rem; color: #fbbf24; background: rgba(245,158,11,0.1); border: 1px solid rgba(245,158,11,0.22); padding: 2px 8px; border-radius: 999px;">${d.breaks.map((b) => `${b.title || 'Break'} ${formatTime12h(b.startTime)}–${formatTime12h(b.endTime)}`).join(', ')}</span>`
                        : `<span style="font-size: 0.7rem; color: #34d399; font-weight: 600;">No Breaks</span>`
                    ) : ''}
                  </div>
                  <div style="font-size: 0.78rem; font-weight: 700; color: ${d.isClosed ? '#f87171' : '#34d399'}; white-space: nowrap;">
                    ${d.isClosed ? 'Closed' : `${formatTime12h(d.startTime)} – ${formatTime12h(d.endTime)}`}
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      `;
    };

    // Bulk Hours Default Setter Sync
    const tmplOpenInp = document.getElementById('tmpl-open-time');
    const tmplCloseInp = document.getElementById('tmpl-close-time');

    document.getElementById('btn-apply-schedule-template')?.addEventListener('click', (e) => {
      e.preventDefault();
      const tmplOpen = tmplOpenInp?.value || '09:00';
      const tmplClose = tmplCloseInp?.value || '19:00';
      if (tmplOpen >= tmplClose) {
        this.showToast('Default Opening Time must be earlier than Default Closing Time.', 'warning');
        return;
      }
      provScheduleState.forEach((day) => {
        day.startTime = tmplOpen;
        day.endTime = tmplClose;
      });
      renderProvScheduleDays();
      const btn = document.getElementById('btn-apply-schedule-template');
      if (btn) {
        const origText = btn.innerHTML;
        btn.innerHTML = '✓ Applied!';
        setTimeout(() => { btn.innerHTML = origText; }, 1400);
      }
    });

    // Live Uppercase Salon Code Suggestion & Real-Time Availability Check
    const nameInput = document.getElementById('prov-name');
    const codeInput = document.getElementById('prov-salon-code');
    const codeStatus = document.getElementById('prov-salon-code-status');
    const btnSuggestCode = document.getElementById('btn-suggest-salon-code');
    let isCodeManuallyEdited = false;
    let isCodeAvailable = false;
    let codeCheckTimer = null;
    let suggestTimer = null;

    const sanitizeCode = (val) => (val || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);

    const runCodeAvailabilityCheck = async (rawCode) => {
      const clean = sanitizeCode(rawCode);
      if (codeInput && codeInput.value !== clean) {
        codeInput.value = clean;
      }
      if (!clean || clean.length < 3) {
        isCodeAvailable = false;
        if (codeStatus) {
          codeStatus.innerHTML = '<span style="color: #f59e0b;">Enter at least 3 uppercase characters (A-Z, 0-9).</span>';
        }
        return false;
      }
      if (codeStatus) {
        codeStatus.innerHTML = `<span style="color: var(--text-muted);">Checking <code>${clean}</code>...</span>`;
      }
      try {
        const res = await ApiClient.checkSalonCode(clean);
        isCodeAvailable = Boolean(res?.available);
        if (codeStatus) {
          codeStatus.innerHTML = isCodeAvailable
            ? `<span style="color: #10b981; font-weight: 700;">✅ <code>${res.code}</code> is available!</span>`
            : `<span style="color: #f43f5e; font-weight: 700;">❌ <code>${res.code}</code> is ${res.reason || 'already taken'}.</span>`;
        }
        return isCodeAvailable;
      } catch (err) {
        isCodeAvailable = false;
        if (codeStatus) {
          codeStatus.innerHTML = `<span style="color: #f43f5e;">❌ ${err.message || 'Could not verify code availability'}</span>`;
        }
        return false;
      }
    };

    const fetchSuggestedCode = async () => {
      const salonName = nameInput?.value.trim() || '';
      if (!salonName) return;
      if (codeStatus) {
        codeStatus.innerHTML = '<span style="color: var(--text-muted);">Generating unique code...</span>';
      }
      try {
        const res = await ApiClient.suggestSalonCode(salonName);
        if (res?.suggestedCode && codeInput) {
          codeInput.value = sanitizeCode(res.suggestedCode);
          isCodeAvailable = true;
          if (codeStatus) {
            codeStatus.innerHTML = `<span style="color: #10b981; font-weight: 700;">✅ <code>${codeInput.value}</code> is available!</span>`;
          }
        }
      } catch (_) {
        // Fallback to manual check if suggest fails
      }
    };

    nameInput?.addEventListener('input', () => {
      if (isCodeManuallyEdited) return;
      clearTimeout(suggestTimer);
      suggestTimer = setTimeout(() => {
        fetchSuggestedCode();
      }, 280);
    });

    codeInput?.addEventListener('input', () => {
      isCodeManuallyEdited = true;
      const clean = sanitizeCode(codeInput.value);
      codeInput.value = clean;
      clearTimeout(codeCheckTimer);
      codeCheckTimer = setTimeout(() => {
        runCodeAvailabilityCheck(clean);
      }, 280);
    });

    codeInput?.addEventListener('blur', () => {
      if (codeInput.value) {
        runCodeAvailabilityCheck(codeInput.value);
      }
    });

    btnSuggestCode?.addEventListener('click', () => {
      isCodeManuallyEdited = false;
      fetchSuggestedCode();
    });

    // Live Meta Verification Logic & WhatsApp Mode Toggle (Shared Prefilled vs Dedicated)
    let isMetaPhoneVerified = false;
    let verifiedMetaData = null;
    let centralPhoneNumberId = '';
    let centralDisplayPhone = '';
    let dedicatedDraftPhoneId = '';
    let sharedContactPhoneDraft = '';

    const waModeInput = document.getElementById('prov-whatsapp-mode');
    const btnModeShared = document.getElementById('btn-wa-mode-shared');
    const btnModeDedicated = document.getElementById('btn-wa-mode-dedicated');
    const waModeHint = document.getElementById('prov-wa-mode-hint');
    const waPhoneSection = document.getElementById('prov-dedicated-wa-section');
    const waIdBadge = document.getElementById('prov-wa-id-badge');
    const waIdHint = document.getElementById('prov-wa-id-hint');
    const waIdInput = document.getElementById('prov-whatsapp-phone-id');
    const waVerifyResult = document.getElementById('prov-wa-verify-result');
    const btnVerifyMeta = document.getElementById('btn-verify-meta-phone');
    const phoneInput = document.getElementById('prov-phone');
    const phoneHint = document.getElementById('prov-phone-hint');
    const phoneModeBadge = document.getElementById('prov-phone-mode-badge');

    const syncWaModeUI = () => {
      const mode = waModeInput?.value || 'SHARED';
      const isDedicated = mode === 'DEDICATED';

      if (btnModeShared) {
        btnModeShared.style.borderColor = !isDedicated ? '#10b981' : 'var(--border-subtle)';
        btnModeShared.style.background = !isDedicated ? 'rgba(16,185,129,0.12)' : 'rgba(255,255,255,0.03)';
      }
      if (btnModeDedicated) {
        btnModeDedicated.style.borderColor = isDedicated ? '#a855f7' : 'var(--border-subtle)';
        btnModeDedicated.style.background = isDedicated ? 'rgba(168,85,247,0.14)' : 'rgba(255,255,255,0.03)';
      }

      if (isDedicated) {
        if (waPhoneSection) {
          waPhoneSection.style.display = 'block';
          waPhoneSection.style.background = 'rgba(139,61,255,0.06)';
          waPhoneSection.style.borderColor = 'rgba(139,61,255,0.28)';
        }
        if (waIdBadge) {
          waIdBadge.style.color = '#c084fc';
          waIdBadge.textContent = 'Dedicated Meta ID';
        }
        if (btnVerifyMeta) btnVerifyMeta.style.display = 'inline-flex';
        if (waIdInput) {
          waIdInput.removeAttribute('readonly');
          waIdInput.value = dedicatedDraftPhoneId;
          waIdInput.placeholder = 'Enter 15-17 digit Phone Number ID (e.g. 109876543210987)';
          waIdInput.style.background = '';
          waIdInput.style.borderColor = '';
          waIdInput.style.color = '';
          waIdInput.style.cursor = '';
        }
        if (waIdHint) {
          waIdHint.style.color = 'var(--text-muted)';
          waIdHint.textContent = 'Enter this salon\'s Meta Phone ID and click "Verify & Fetch" to auto-fill.';
        }
        if (waModeHint) {
          waModeHint.style.color = '#c084fc';
          waModeHint.textContent = 'Own Meta Phone ID required';
        }
        if (phoneInput) {
          phoneInput.setAttribute('readonly', 'true');
          phoneInput.style.background = 'rgba(255,255,255,0.04)';
          phoneInput.style.cursor = 'not-allowed';
          phoneInput.placeholder = 'Auto-filled once Phone ID is verified';
          phoneInput.value = isMetaPhoneVerified && verifiedMetaData?.displayPhoneNumber ? verifiedMetaData.displayPhoneNumber : '';
        }
        if (phoneModeBadge) {
          phoneModeBadge.style.color = '#a5b4fc';
          phoneModeBadge.textContent = 'Meta Verified';
        }
        if (phoneHint && !isMetaPhoneVerified) {
          phoneHint.style.color = 'var(--text-muted)';
          phoneHint.textContent = 'Auto-filled after verifying Meta Phone ID above.';
        }
      } else {
        if (waPhoneSection) {
          waPhoneSection.style.display = 'block';
          waPhoneSection.style.background = 'rgba(16,185,129,0.06)';
          waPhoneSection.style.borderColor = 'rgba(16,185,129,0.26)';
        }
        if (waIdBadge) {
          waIdBadge.style.color = '#34d399';
          waIdBadge.textContent = centralDisplayPhone
            ? `Central (${centralDisplayPhone})`
            : 'Central .env Phone ID';
        }
        if (btnVerifyMeta) btnVerifyMeta.style.display = 'none';
        if (waVerifyResult) waVerifyResult.style.display = 'none';
        if (waIdInput) {
          waIdInput.setAttribute('readonly', 'true');
          waIdInput.value = centralPhoneNumberId || 'Not configured in .env';
          waIdInput.style.background = 'rgba(16,185,129,0.08)';
          waIdInput.style.borderColor = 'rgba(16,185,129,0.35)';
          waIdInput.style.color = '#34d399';
          waIdInput.style.cursor = 'not-allowed';
        }
        if (waIdHint) {
          waIdHint.style.color = '#6ee7b7';
          waIdHint.textContent = 'Prefilled from central config. Clients reach this salon via its Salon Code.';
        }
        if (waModeHint) {
          waModeHint.style.color = '#34d399';
          waModeHint.textContent = 'Central Phone ID prefilled';
        }
        if (phoneInput) {
          phoneInput.removeAttribute('readonly');
          phoneInput.value = sharedContactPhoneDraft;
          phoneInput.style.background = '';
          phoneInput.style.cursor = '';
          phoneInput.style.borderColor = '';
          phoneInput.style.color = '';
          phoneInput.style.fontWeight = 'normal';
          phoneInput.placeholder = 'e.g. +919876543210';
        }
        if (phoneModeBadge) {
          phoneModeBadge.style.color = '#34d399';
          phoneModeBadge.textContent = 'Login & alerts';
        }
        if (phoneHint) {
          phoneHint.style.color = 'var(--text-muted)';
          phoneHint.textContent = 'Include country code (e.g. +919876543210)';
        }
      }
    };

    const setWaMode = (nextMode) => {
      const currentMode = waModeInput?.value || 'SHARED';
      if (currentMode === nextMode) return;
      if (currentMode === 'SHARED') {
        sharedContactPhoneDraft = phoneInput?.value || '';
      } else {
        dedicatedDraftPhoneId = waIdInput?.value || '';
      }
      if (waModeInput) waModeInput.value = nextMode;
      syncWaModeUI();
    };

    btnModeShared?.addEventListener('click', () => setWaMode('SHARED'));
    btnModeDedicated?.addEventListener('click', () => setWaMode('DEDICATED'));

    phoneInput?.addEventListener('input', () => {
      if ((waModeInput?.value || 'SHARED') === 'SHARED') {
        sharedContactPhoneDraft = phoneInput.value;
      }
    });

    syncWaModeUI();

    ApiClient.getCentralWhatsAppConfig()
      .then((res) => {
        centralPhoneNumberId = res?.phoneNumberId || '';
        centralDisplayPhone = res?.displayPhoneNumber || '';
        if ((waModeInput?.value || 'SHARED') === 'SHARED') {
          syncWaModeUI();
        }
      })
      .catch(() => {
        if (waIdInput && (waModeInput?.value || 'SHARED') === 'SHARED') {
          waIdInput.placeholder = 'Configured on server (.env)';
        }
      });

    document.getElementById('btn-next-step-2')?.addEventListener('click', async () => {
      // Validate Step 1 basic fields
      const name = document.getElementById('prov-name').value.trim();
      const rawCode = sanitizeCode(codeInput?.value);
      const ownerName = document.getElementById('prov-owner-name').value.trim();
      const email = document.getElementById('prov-email').value.trim();
      const password = document.getElementById('prov-password').value;
      const city = document.getElementById('prov-city').value.trim();
      const phone = phoneInput?.value.trim() || '';

      if (!name || !ownerName || !email || !password || !city || !phone) {
        this.showToast('Please complete all required fields in Step 1 (including Owner Mobile).', 'warning');
        return;
      }
      if (!rawCode || rawCode.length < 3) {
        this.showToast('Please enter a valid 3-12 character UPPERCASE Salon Code.', 'warning');
        return;
      }
      const available = await runCodeAvailabilityCheck(rawCode);
      if (!available) {
        this.showToast(`Salon Code "${rawCode}" is unavailable. Please choose another code.`, 'warning');
        return;
      }
      goToStep(2);
    });

    document.getElementById('btn-back-step-1')?.addEventListener('click', () => { goToStep(1); });
    document.getElementById('btn-next-step-3')?.addEventListener('click', () => {
      syncRoutineBreaksToDays();
      // Validate Step 2 schedule times
      for (const d of provScheduleState) {
        if (!d.isClosed) {
          if (d.startTime >= d.endTime) {
            this.showToast(`Opening time must be earlier than closing time for ${d.label}.`, 'warning');
            return;
          }
          for (let i = 0; i < d.breaks.length; i++) {
            const b = d.breaks[i];
            if (b.startTime >= b.endTime) {
              this.showToast(`Break start time (${b.startTime}) must be earlier than break end time (${b.endTime}) on ${d.label}.`, 'warning');
              return;
            }
            if (b.startTime < d.startTime || b.endTime > d.endTime) {
              this.showToast(`Break ${b.startTime}-${b.endTime} must fall inside operating hours (${d.startTime}-${d.endTime}) on ${d.label}.`, 'warning');
              return;
            }
            for (let j = i + 1; j < d.breaks.length; j++) {
              const b2 = d.breaks[j];
              if (b.startTime < b2.endTime && b2.startTime < b.endTime) {
                this.showToast(`Multiple breaks on ${d.label} overlap: ${b.startTime}-${b.endTime} and ${b2.startTime}-${b2.endTime}.`, 'warning');
                return;
              }
            }
          }
        }
      }
      goToStep(3);
    });

    document.getElementById('btn-back-step-2')?.addEventListener('click', () => { goToStep(2); });

    waIdInput?.addEventListener('input', () => {
      if ((waModeInput?.value || 'SHARED') !== 'DEDICATED') return;
      dedicatedDraftPhoneId = waIdInput.value;
      isMetaPhoneVerified = false;
      verifiedMetaData = null;
      btnVerifyMeta.textContent = '🔍 Verify & Fetch Phone';
      btnVerifyMeta.style.background = 'rgba(139, 61, 255,0.18)';
      btnVerifyMeta.style.borderColor = 'rgba(139, 61, 255,0.4)';
      btnVerifyMeta.style.color = '#a5b4fc';
      waVerifyResult.style.display = 'none';
      phoneInput.value = '';
      phoneInput.style.borderColor = '';
      phoneInput.style.background = 'rgba(255,255,255,0.04)';
      phoneInput.style.color = '';
      phoneInput.style.fontWeight = 'normal';
      phoneHint.textContent = '🔒 Not editable in Dedicated mode. Verify Meta Phone ID above to auto-fill.';
      phoneHint.style.color = 'var(--text-muted)';
    });

    const runMetaVerification = async () => {
      const idVal = waIdInput.value.trim();
      if (!idVal || !/^\d{10,20}$/.test(idVal)) {
        waVerifyResult.style.display = 'block';
        waVerifyResult.innerHTML = `<div style="padding: 6px 10px; background: rgba(244,63,94,0.12); border: 1px solid #f43f5e; border-radius: 6px; color: #f43f5e;">❌ Phone Number ID must be numeric (10-20 digits).</div>`;
        isMetaPhoneVerified = false;
        return false;
      }

      btnVerifyMeta.textContent = '⏳ Probing Meta...';
      btnVerifyMeta.setAttribute('disabled', 'true');
      waVerifyResult.style.display = 'block';
      waVerifyResult.innerHTML = `<div style="padding: 6px 10px; color: var(--text-muted); font-size: 0.8rem;">⏳ Probing Meta Cloud API (v20.0)...</div>`;

      try {
        const res = await ApiClient.verifyMetaPhoneId(idVal);
        isMetaPhoneVerified = true;
        verifiedMetaData = res;

        // Auto-fill phone number from Meta Graph API (Read-only / locked)
        if (res.displayPhoneNumber) {
          phoneInput.value = res.displayPhoneNumber;
          phoneHint.innerHTML = `🔒 <strong>Locked:</strong> Auto-filled from Meta (${res.displayPhoneNumber}). Salon owner logs in with this number.`;
          phoneHint.style.color = '#10b981';
          phoneInput.style.borderColor = '#10b981';
          phoneInput.style.background = 'rgba(16,185,129,0.06)';
          phoneInput.style.color = '#34d399';
          phoneInput.style.fontWeight = '600';
        }

        btnVerifyMeta.textContent = '✅ Verified';
        btnVerifyMeta.style.background = 'rgba(16,185,129,0.18)';
        btnVerifyMeta.style.borderColor = '#10b981';
        btnVerifyMeta.style.color = '#10b981';

        waVerifyResult.innerHTML = `
          <div style="padding: 10px 12px; background: rgba(16,185,129,0.12); border: 1px solid #10b981; border-radius: 8px; color: #10b981; line-height: 1.5; font-size: 0.8rem;">
            <div style="display: flex; align-items: center; justify-content: space-between;">
              <strong>✅ Meta WhatsApp Account Verified</strong>
              <span style="font-size: 0.7rem; background: rgba(16,185,129,0.25); padding: 2px 6px; border-radius: 4px; font-weight: 700;">PASSED</span>
            </div>
            <div style="color: #6ee7b7; font-size: 0.75rem; margin-top: 4px;">
              Account: <strong>${res.verifiedName}</strong> (<code>${res.displayPhoneNumber}</code>)
            </div>
            <div style="color: #a7f3d0; font-size: 0.72rem; margin-top: 2px;">
              ⚡ Phone Number <code>${res.displayPhoneNumber}</code> auto-filled below!
            </div>
          </div>
        `;
        return true;
      } catch (err) {
        isMetaPhoneVerified = false;
        verifiedMetaData = null;
        btnVerifyMeta.textContent = '🔍 Verify & Fetch Phone';
        btnVerifyMeta.style.background = 'rgba(139, 61, 255,0.18)';
        btnVerifyMeta.style.borderColor = 'rgba(139, 61, 255,0.4)';
        btnVerifyMeta.style.color = '#a5b4fc';

        waVerifyResult.innerHTML = `
          <div style="padding: 10px 12px; background: rgba(244,63,94,0.12); border: 1px solid #f43f5e; border-radius: 8px; color: #f43f5e; line-height: 1.4; font-size: 0.8rem;">
            ❌ <strong>Meta API Error:</strong> ${err.message}
          </div>
        `;
        return false;
      } finally {
        btnVerifyMeta.removeAttribute('disabled');
      }
    };

    btnVerifyMeta?.addEventListener('click', runMetaVerification);

    // Generate strong password
    document.getElementById('btn-gen-pass')?.addEventListener('click', (e) => {
      e.preventDefault();
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#';
      let pass = 'Pass@';
      for (let i = 0; i < 4; i++) {
        pass += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      document.getElementById('prov-password').value = pass;
    });

    // Form Submit
    document.getElementById('create-salon-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = document.getElementById('btn-submit-provision');
      const errorDiv = document.getElementById('prov-error');
      submitBtn.textContent = 'Validating & Persisting Schedule...';
      submitBtn.setAttribute('disabled', 'true');
      errorDiv.style.display = 'none';

      const waMode = waModeInput?.value || 'SHARED';
      const cleanCode = sanitizeCode(codeInput?.value);

      if (!cleanCode || cleanCode.length < 3) {
        errorDiv.textContent = 'Salon Code must be at least 3 uppercase alphanumeric characters (A-Z, 0-9).';
        errorDiv.style.display = 'block';
        submitBtn.textContent = 'Confirm & Create Salon →';
        submitBtn.removeAttribute('disabled');
        return;
      }

      const codeAvailable = await runCodeAvailabilityCheck(cleanCode);
      if (!codeAvailable) {
        errorDiv.textContent = `Salon Code "${cleanCode}" is not available. Please choose another code.`;
        errorDiv.style.display = 'block';
        submitBtn.textContent = 'Confirm & Create Salon →';
        submitBtn.removeAttribute('disabled');
        return;
      }

      const rawWaId = waIdInput?.value.trim() || '';
      if (waMode === 'DEDICATED') {
        if (!rawWaId) {
          errorDiv.textContent = 'Meta WhatsApp Phone Number ID is required in Dedicated mode.';
          errorDiv.style.display = 'block';
          submitBtn.textContent = 'Confirm & Create Salon →';
          submitBtn.removeAttribute('disabled');
          return;
        }

        if (!isMetaPhoneVerified) {
          const pass = await runMetaVerification();
          if (!pass) {
            errorDiv.textContent = 'Please verify a valid Meta WhatsApp Phone Number ID before creating the salon.';
            errorDiv.style.display = 'block';
            submitBtn.textContent = 'Confirm & Create Salon →';
            submitBtn.removeAttribute('disabled');
            return;
          }
        }
      }

      const rawPhone = phoneInput.value.trim();
      if (!rawPhone) {
        errorDiv.textContent = waMode === 'DEDICATED'
          ? 'Please verify your Meta WhatsApp Phone ID above to fetch and populate the mobile number.'
          : 'Owner Mobile / WhatsApp Number is required.';
        errorDiv.style.display = 'block';
        submitBtn.textContent = 'Confirm & Create Salon →';
        submitBtn.removeAttribute('disabled');
        return;
      }

      // Pick general open/close times from Monday or default 09:00 - 19:00
      const monState = provScheduleState.find((d) => d.dayOfWeek === 'MONDAY') || provScheduleState[0];

      const locData = locationPicker ? locationPicker.getValue() : {};

      const payload = {
        name: document.getElementById('prov-name').value.trim(),
        salonCode: cleanCode,
        whatsappMode: waMode,
        ownerName: document.getElementById('prov-owner-name').value.trim(),
        email: document.getElementById('prov-email').value.trim(),
        password: document.getElementById('prov-password').value,
        phone: rawPhone,
        city: (locData.city || document.getElementById('prov-city').value || '').trim(),
        address: (locData.address || document.getElementById('prov-address')?.value || '').trim() || undefined,
        latitude: locData.latitude,
        longitude: locData.longitude,
        googleMapsUrl: locData.googleMapsUrl,
        locationType: locData.locationType,
        ...(waMode === 'DEDICATED' ? {
          whatsappPhoneNumberId: rawWaId,
          whatsappDisplayPhoneNumber: verifiedMetaData?.displayPhoneNumber || undefined,
        } : {}),
        timezone: 'Asia/Kolkata',
        openTime: monState.isClosed ? '09:00' : monState.startTime,
        closeTime: monState.isClosed ? '19:00' : monState.endTime,
      };

      try {
        // Step A: Prepare custom 7-day schedule to be saved atomically with salon creation
        const hoursPayload = provScheduleState.map((d) => ({
          dayOfWeek: d.dayOfWeek,
          isClosed: d.isClosed,
          startTime: d.startTime,
          endTime: d.endTime,
          breaks: d.isClosed ? [] : d.breaks.map((b) => ({
            id: b.id,
            startTime: b.startTime,
            endTime: b.endTime,
            title: b.title || 'Break',
          })),
        }));

        payload.schedule = hoursPayload;

        // Step B: Atomically provision salon and custom operating schedule in 1 request
        let createdSalon;
        try {
          createdSalon = await ApiClient.createSalonPlatform(payload);
        } catch (apiErr) {
          if (apiErr?.message && (apiErr.message.includes('latitude should not exist') || apiErr.message.includes('should not exist'))) {
            const fallbackPayload = { ...payload };
            delete fallbackPayload.latitude;
            delete fallbackPayload.longitude;
            delete fallbackPayload.googleMapsUrl;
            delete fallbackPayload.locationType;
            createdSalon = await ApiClient.createSalonPlatform(fallbackPayload);
          } else {
            throw apiErr;
          }
        }

        this.showProvisionSuccessModal(createdSalon, payload.password);
        this.data = await ApiClient.getAllSalonsPlatform();
        this.render();
      } catch (err) {
        if (err.message && (err.message.includes('Session') || err.message.includes('Unauthorized') || err.message.includes('unauthorized'))) {
          errorDiv.innerHTML = `
            <div style="margin-bottom: 6px;"><strong>⚠️ Super Admin Session Expired:</strong> The database was freshly reset.</div>
            <a href="#superadmin-login" class="btn btn-sm btn-primary" style="display: inline-block; background: linear-gradient(135deg, #ec4899 0%, #be185d 100%); font-size: 0.8rem; padding: 6px 12px;">Login as Super Admin (admin@salonsaas.com) →</a>
          `;
        } else {
          errorDiv.textContent = err.message || 'Could not create salon. Please verify input fields.';
        }
        errorDiv.style.display = 'block';
        submitBtn.textContent = 'Confirm & Create Salon →';
        submitBtn.removeAttribute('disabled');
      }
    });
  }

  showLinkWhatsAppModal(salonId, salonName) {
    const modalContainer = document.getElementById('superadmin-modal-container');
    modalContainer.innerHTML = `
      <div class="modal-backdrop show">
        <div class="modal-content glass-panel" style="max-width: 480px; padding: 24px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px;">
            <h3 style="margin: 0; font-size: 1.15rem; color: #fff;">🔗 Link WhatsApp Bot</h3>
            <button class="btn btn-secondary btn-sm" id="btn-close-link-modal">✕</button>
          </div>

          <p style="font-size: 0.85rem; color: var(--text-secondary); margin-bottom: 18px; line-height: 1.5;">
            Connect an active Meta WhatsApp Cloud Phone Number ID to <strong>${salonName}</strong> to enable real-time WhatsApp bot bookings.
          </p>

          <form id="link-wa-form">
            <div class="form-group" style="margin-bottom: 16px;">
              <label for="link-phone-id-input" style="margin-bottom: 6px;">WhatsApp Phone Number or Phone ID *</label>
              <div style="display: flex; gap: 8px; align-items: stretch;">
                <input type="text" class="form-control" id="link-phone-id-input" placeholder="e.g. +91 98XXXXXX00 or 109876543210987" style="flex: 1; min-width: 0;" required />
                <button type="button" id="btn-verify-link-meta" class="btn btn-secondary btn-sm" style="flex-shrink: 0; white-space: nowrap; font-size: 0.8rem; padding: 8px 14px; background: rgba(139, 61, 255,0.18); border: 1px solid rgba(139, 61, 255,0.4); color: #a5b4fc; cursor: pointer;">
                  Verify
                </button>
              </div>
              <div id="link-wa-feedback" style="margin-top: 8px; font-size: 0.78rem; display: none;"></div>
            </div>

            <div id="link-wa-error" style="background: rgba(244,63,94,0.15); border: 1px solid var(--danger-border); color: #f43f5e; padding: 10px; border-radius: var(--radius-sm); font-size: 0.82rem; margin-bottom: 16px; display: none;"></div>

            <div style="display: flex; justify-content: flex-end; gap: 10px;">
              <button type="button" class="btn btn-secondary" id="btn-cancel-link-modal">Cancel</button>
              <button type="submit" class="btn btn-primary" id="btn-submit-link-wa" style="background: linear-gradient(135deg, #10b981 0%, #059669 100%);">
                🔗 Save & Connect Bot
              </button>
            </div>
          </form>
        </div>
      </div>
    `;

    document.getElementById('btn-close-link-modal')?.addEventListener('click', () => { modalContainer.innerHTML = ''; });
    document.getElementById('btn-cancel-link-modal')?.addEventListener('click', () => { modalContainer.innerHTML = ''; });

    const phoneInput = document.getElementById('link-phone-id-input');
    const feedbackDiv = document.getElementById('link-wa-feedback');
    const btnVerify = document.getElementById('btn-verify-link-meta');
    let isVerified = false;
    let verifiedPhoneId = null;

    const verifyPhone = async () => {
      const val = phoneInput.value.trim();
      if (!val) return;
      btnVerify.textContent = '⏳ Checking...';
      btnVerify.setAttribute('disabled', 'true');
      feedbackDiv.style.display = 'block';
      feedbackDiv.innerHTML = `<div style="padding: 6px 10px; color: var(--text-muted);">Probing Meta Cloud API...</div>`;

      try {
        let res;
        if (val.startsWith('+') || val.includes(' ') || val.length < 14) {
          res = await ApiClient.verifySalonPhoneNumber(val, false);
        } else {
          res = await ApiClient.verifyMetaPhoneId(val);
        }
        isVerified = true;
        verifiedPhoneId = res.phoneNumberId;
        feedbackDiv.innerHTML = `
          <div style="padding: 8px 10px; background: rgba(16,185,129,0.12); border: 1px solid #10b981; border-radius: 6px; color: #10b981;">
            ✅ <strong>Meta Verified:</strong> ${res.verifiedName} (<code>${res.displayPhoneNumber}</code>)<br />
            <span style="font-size: 0.72rem; color: #6ee7b7;">● Phone ID auto-resolved: <code>${res.phoneNumberId}</code></span>
          </div>
        `;
      } catch (err) {
        isVerified = false;
        verifiedPhoneId = null;
        feedbackDiv.innerHTML = `
          <div style="padding: 8px 10px; background: rgba(244,63,94,0.12); border: 1px solid #f43f5e; border-radius: 6px; color: #f43f5e;">
            ❌ <strong>Meta Error:</strong> ${err.message}
          </div>
        `;
      } finally {
        btnVerify.textContent = 'Verify';
        btnVerify.removeAttribute('disabled');
      }
    };

    btnVerify?.addEventListener('click', verifyPhone);

    document.getElementById('link-wa-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errDiv = document.getElementById('link-wa-error');
      const submitBtn = document.getElementById('btn-submit-link-wa');
      errDiv.style.display = 'none';

      if (!isVerified || !verifiedPhoneId) {
        await verifyPhone();
        if (!isVerified || !verifiedPhoneId) {
          errDiv.textContent = 'Please verify a valid Meta WhatsApp number or Phone ID before connecting.';
          errDiv.style.display = 'block';
          return;
        }
      }

      submitBtn.textContent = 'Linking Bot...';
      submitBtn.setAttribute('disabled', 'true');

      try {
        await ApiClient.linkSalonWhatsAppAccount(salonId, verifiedPhoneId);
        modalContainer.innerHTML = '';
        this.data = await ApiClient.getAllSalonsPlatform();
        this.render();
      } catch (err) {
        errDiv.textContent = err.message || 'Could not link WhatsApp account.';
        errDiv.style.display = 'block';
        submitBtn.textContent = '🔗 Save & Connect Bot';
        submitBtn.removeAttribute('disabled');
      }
    });
  }

  showProvisionSuccessModal(salon, rawPassword) {
    const modalContainer = document.getElementById('superadmin-modal-container');
    const loginUrl = `${window.location.origin}/#login`;
    const emailSent = Boolean(salon?.onboardingEmail?.sent);
    const emailTarget = salon?.onboardingEmail?.recipient || salon.email;

    modalContainer.innerHTML = `
      <div class="modal-backdrop show">
        <div class="modal-content" style="text-align: center; max-width: 500px;">
          <h2 style="color: var(--success); margin-bottom: 6px; font-size: 1.25rem;">Salon Created Successfully</h2>
          <p style="color: var(--text-secondary); font-size: 0.85rem; margin-bottom: 16px;">
            <strong>${salon.name}</strong> created in <span class="badge badge-cancelled" style="font-size: 0.7rem;">DEACTIVATED (Setup Required)</span> state.
          </p>

          <div style="background: var(--bg-input); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); padding: 14px 16px; text-align: left; margin-bottom: 16px; font-size: 0.84rem; line-height: 1.75;">
            <div><strong>Salon Name:</strong> <span style="color: #fff;">${salon.name}</span></div>
            ${salon.salonCode ? `<div><strong>Salon Code:</strong> <code style="color: #e9d5ff; font-weight: 800; font-size: 0.92rem;">${salon.salonCode}</code> <span style="font-size: 0.74rem; color: #34d399;">(${salon.whatsappMode || 'SHARED'})</span></div>` : ''}
            <div><strong>Owner Email:</strong> <code style="color: #e2e8f0;">${salon.email}</code></div>
            <div><strong>Login Mobile:</strong> <code style="color: #38bdf8; font-weight: 700;">${salon.phone}</code></div>
            <div><strong>Temporary Password:</strong> <code style="color: #10b981; font-weight: 700;">${rawPassword}</code></div>
            ${salon.whatsappBookingUrl ? `<div><strong>Customer Booking Link:</strong> <a href="${salon.whatsappBookingUrl}" target="_blank" style="color: #34d399; word-break: break-all;">${salon.whatsappBookingUrl}</a></div>` : ''}
            <div><strong>Salon Admin Portal:</strong> <a href="${loginUrl}" target="_blank" style="color: #A855F7;">${loginUrl}</a></div>
            ${emailSent ? `
              <div style="margin-top: 10px; padding: 9px 12px; background: rgba(16,185,129,0.12); border: 1px solid rgba(16,185,129,0.3); border-radius: 8px; font-size: 0.77rem; color: #34d399; line-height: 1.45;">
                <strong>Onboarding Email Sent:</strong> Login credentials were emailed privately to <strong>${emailTarget}</strong> (not posted on WhatsApp).
              </div>
            ` : `
              <div style="margin-top: 10px; padding: 9px 12px; background: rgba(245,158,11,0.12); border: 1px solid rgba(245,158,11,0.32); border-radius: 8px; font-size: 0.77rem; color: #fbbf24; line-height: 1.45;">
                <strong>Email Not Dispatched (${salon?.onboardingEmail?.reason || 'SMTP unavailable'}):</strong> Use <strong>Copy Login Details</strong> below to share credentials privately.
              </div>
            `}
          </div>

          <div style="display: flex; gap: 10px;">
            <button class="btn btn-secondary" style="flex: 1;" id="btn-copy-onboarding">Copy Login Details</button>
            <button class="btn btn-primary" style="flex: 1;" id="btn-close-success">Done</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-close-success')?.addEventListener('click', () => { modalContainer.innerHTML = ''; });

    document.getElementById('btn-copy-onboarding')?.addEventListener('click', () => {
      const bookingLine = salon.whatsappBookingUrl ? `\n💬 Booking Link: ${salon.whatsappBookingUrl}` : '';
      const codeLine = salon.salonCode ? `\n🏷️ Salon Code: ${salon.salonCode}` : '';
      const msg = `🎉 StyleSlot Salon Portal Ready!\n\n🏢 Salon: ${salon.name}${codeLine}${bookingLine}\n📱 Login Mobile: ${salon.phone}\n🔑 Password: ${rawPassword}\n🌐 Login Link: ${window.location.origin}/#login\n\nLogin with your mobile number and password to access your salon operations hub.`;
      navigator.clipboard.writeText(msg);
      this.showToast('Copied login details to clipboard!', 'success');
    });
  }

  attachEventListeners() {
    document.getElementById('btn-super-logout')?.addEventListener('click', async () => {
      await PlatformAuth.logout();
      window.location.hash = '#superadmin-login';
      window.location.reload();
    });

    document.getElementById('btn-refresh-platform')?.addEventListener('click', async () => {
      this.renderLoading();
      this.data = await ApiClient.getAllSalonsPlatform();
      this.render();
    });

    document.getElementById('btn-open-create-salon')?.addEventListener('click', () => {
      this.showCreateSalonModal();
    });

    document.getElementById('btn-manage-master-categories')?.addEventListener('click', () => {
      this.showMasterCategoriesModal();
    });

    this.container.querySelectorAll('.btn-toggle-salon-status').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const salonId = e.currentTarget.getAttribute('data-id');
        const salonName = e.currentTarget.getAttribute('data-name');

        const originalText = btn.textContent;
        btn.textContent = 'Updating...';
        btn.setAttribute('disabled', 'true');

        try {
          await ApiClient.toggleSalonStatusPlatform(salonId, false);
          this.data = await ApiClient.getAllSalonsPlatform();
          this.render();
          this.showToast(`Salon "${salonName}" status updated successfully.`, 'success');
        } catch (err) {
          btn.textContent = originalText;
          btn.removeAttribute('disabled');

          // Active/Future Bookings Deactivation Protection Protocol
          if (err.message && (err.message.includes('active/future booking') || err.message.includes('cancelled before deactivation'))) {
            const preview = await ApiClient.getDeactivationPreview(salonId).catch(() => null);
            const count = preview?.activeBookingsCount || 1;
            const inChair = preview?.inServiceCount || 0;

            let warnMsg = `⚠️ DEACTIVATION WARNING: Salon "${salonName}" has ${count} active/future booking(s)`;
            if (inChair > 0) warnMsg += ` (${inChair} currently in chair)`;
            warnMsg += `.\n\nDeactivating this salon will AUTOMATICALLY CANCEL all ${count} active booking(s) and dispatch WhatsApp cancellation notifications to customers.\n\nDo you want to cancel all active bookings and deactivate this salon?`;

            const ok = await CalendarState.confirm({
              title: 'Deactivate Salon & Cancel Bookings',
              message: `Salon "${salonName}" has ${count} active/future booking(s). Deactivating will automatically cancel them and notify customers on WhatsApp. Do you want to proceed?`,
              confirmText: 'Deactivate & Cancel All',
              cancelText: 'Cancel',
              icon: '⚠️',
              type: 'danger',
            });
            if (ok) {
              try {
                btn.textContent = 'Cancelling & Deactivating...';
                btn.setAttribute('disabled', 'true');
                await ApiClient.toggleSalonStatusPlatform(salonId, true);
                this.data = await ApiClient.getAllSalonsPlatform();
                this.render();
                this.showToast(`Salon "${salonName}" deactivated successfully. ${count} active booking(s) were cancelled.`, 'success');
              } catch (forceErr) {
                btn.textContent = originalText;
                btn.removeAttribute('disabled');
                this.showToast(forceErr.message, 'error');
              }
            }
          } else {
            this.showToast(err.message, 'error');
          }
        }
      });
    });

    this.container.querySelectorAll('.btn-open-link-wa').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const salonId = e.currentTarget.getAttribute('data-id');
        const salonName = e.currentTarget.getAttribute('data-name');
        this.showLinkWhatsAppModal(salonId, salonName);
      });
    });

    this.container.querySelectorAll('.btn-delete-salon').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const salonId = e.currentTarget.getAttribute('data-id');
        const salonName = e.currentTarget.getAttribute('data-name');
        this.showDeleteConfirmModal(salonId, salonName);
      });
    });
  }

  showDeleteConfirmModal(salonId, salonName) {
    const modalContainer = document.getElementById('superadmin-modal-container');
    if (!modalContainer) return;
    modalContainer.innerHTML = `
      <div class="modal-backdrop show" style="position: fixed; inset: 0; background: rgba(0,0,0,0.8); backdrop-filter: blur(8px); z-index: 99999; display: flex; align-items: center; justify-content: center; padding: 20px;">
        <div class="glass-panel" style="max-width: 440px; width: 100%; text-align: center; padding: 32px 28px; border-color: rgba(244,63,94,0.3); box-shadow: 0 25px 50px -12px rgba(0,0,0,0.7); animation: fadeIn 0.2s ease-out;">
          <div style="width: 56px; height: 56px; border-radius: 16px; background: rgba(244,63,94,0.15); border: 1px solid rgba(244,63,94,0.3); display: inline-flex; align-items: center; justify-content: center; font-size: 1.8rem; margin-bottom: 16px;">
            🗑️
          </div>
          <h3 style="color: #fff; margin-bottom: 8px; font-size: 1.25rem; font-weight: 800;">Delete Salon?</h3>
          <p style="color: var(--text-secondary); font-size: 0.88rem; margin-bottom: 20px; line-height: 1.5;">
            Are you sure you want to permanently delete <strong style="color: #fff;">"${salonName}"</strong>?<br/>
            All stylists, services, working hours, and owner logins will be completely removed.
          </p>
          <div id="delete-modal-error" style="color: #f87171; font-size: 0.82rem; margin-bottom: 14px; display: none; background: rgba(244,63,94,0.1); padding: 8px 12px; border-radius: 6px; border: 1px solid rgba(244,63,94,0.25);"></div>
          <div style="display: flex; gap: 10px; justify-content: center;">
            <button type="button" class="btn btn-secondary" id="btn-cancel-delete" style="flex: 1; padding: 10px;">Cancel</button>
            <button type="button" class="btn btn-primary" id="btn-confirm-delete" style="flex: 1; padding: 10px; background: linear-gradient(135deg, #f43f5e 0%, #be123c 100%); border-color: rgba(244,63,94,0.4); font-weight: 700;">
              Yes, Delete Permanently
            </button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-cancel-delete')?.addEventListener('click', () => {
      modalContainer.innerHTML = '';
    });

    document.getElementById('btn-confirm-delete')?.addEventListener('click', async () => {
      const confirmBtn = document.getElementById('btn-confirm-delete');
      const errEl = document.getElementById('delete-modal-error');
      if (confirmBtn) {
        confirmBtn.textContent = 'Deleting...';
        confirmBtn.setAttribute('disabled', 'true');
      }
      try {
        await ApiClient.deleteSalonPlatform(salonId);
        modalContainer.innerHTML = '';
        this.data = await ApiClient.getAllSalonsPlatform();
        this.render();
        this.showToast(`Salon "${salonName}" deleted successfully.`, 'success');
      } catch (err) {
        if (confirmBtn) {
          confirmBtn.textContent = 'Yes, Delete Permanently';
          confirmBtn.removeAttribute('disabled');
        }
        if (errEl) {
          const isAuthErr = err.message?.toLowerCase().includes('unauthorized') || err.message?.toLowerCase().includes('forbidden');
          if (isAuthErr) {
            errEl.innerHTML = `
              <div><strong>Session Expired / Unauthorized</strong></div>
              <div style="margin-top: 4px; font-size: 0.78rem;">Please log in with Super Admin credentials.</div>
              <button type="button" class="btn btn-sm btn-secondary" id="btn-modal-relogin" style="margin-top: 8px; font-size: 0.75rem; padding: 4px 10px;">Go to Super Admin Login →</button>
            `;
            document.getElementById('btn-modal-relogin')?.addEventListener('click', async () => {
              await PlatformAuth.logout();
              window.location.hash = '#superadmin-login';
              window.location.reload();
            });
          } else {
            errEl.textContent = err.message || 'Failed to delete salon.';
          }
          errEl.style.display = 'block';
        }
      }
    });
  }

  async showMasterCategoriesModal() {
    const modalContainer = document.getElementById('superadmin-modal-container');
    modalContainer.innerHTML = `
      <div class="modal-backdrop show">
        <div class="modal-content" style="max-width: 620px; max-height: 90vh; overflow-y: auto;">
          <div class="modal-header">
            <div style="display: flex; align-items: center; gap: 10px;">
              <div class="brand-icon-box" style="width: 38px; height: 38px; font-size: 1.2rem; background: linear-gradient(135deg, rgba(139, 61, 255,0.3), rgba(236,72,153,0.3));">🏷️</div>
              <div>
                <h3 style="font-size: 1.25rem; font-weight: 800; color: #fff;">Super Admin Master Categories</h3>
                <p style="font-size: 0.78rem; color: var(--text-muted);">Global categories inherited by every newly created salon upon provisioning.</p>
              </div>
            </div>
            <button class="close-btn" id="btn-close-cat-modal">&times;</button>
          </div>

          <!-- Add New Master Category Form -->
          <form id="create-master-cat-form" style="background: rgba(255,255,255,0.03); padding: 16px; border-radius: var(--radius-sm); margin-bottom: 20px; border: 1px solid var(--border-subtle);">
            <div style="font-size: 0.85rem; font-weight: 700; color: #fff; margin-bottom: 10px;">➕ Add Master Category</div>
            <div style="display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 10px; align-items: flex-end;">
              <div class="form-group" style="margin: 0;">
                <label style="font-size: 0.75rem;">Category Name *</label>
                <input type="text" class="form-control" id="mc-name-input" placeholder="e.g. Hair & Beard Services" required />
              </div>
              <div class="form-group" style="margin: 0;">
                <label style="font-size: 0.75rem;">Icon (Emoji)</label>
                <input type="text" class="form-control" id="mc-icon-input" placeholder="✂️" value="✂️" />
              </div>
              <div class="form-group" style="margin: 0;">
                <label style="font-size: 0.75rem;">Sort Order</label>
                <input type="number" class="form-control" id="mc-sort-input" placeholder="0" value="0" min="0" />
              </div>
            </div>
            <button type="submit" class="btn btn-primary btn-sm" style="margin-top: 12px; width: 100%; font-size: 0.82rem;">Create Master Category →</button>
          </form>

          <!-- Active Master Categories List -->
          <div id="master-cats-list-container">
            <div style="text-align: center; color: var(--text-muted); padding: 20px;">Loading master categories...</div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-close-cat-modal')?.addEventListener('click', () => {
      modalContainer.innerHTML = '';
    });

    const loadMasterCategoriesList = async () => {
      const container = document.getElementById('master-cats-list-container');
      try {
        const categories = await ApiClient.getMasterCategories(true);
        if (!categories || categories.length === 0) {
          container.innerHTML = `<div style="text-align: center; color: var(--text-muted); padding: 20px;">No master categories found. Create one above!</div>`;
          return;
        }

        container.innerHTML = `
          <div style="font-size: 0.85rem; font-weight: 700; color: #fff; margin-bottom: 10px;">Master Categories (${categories.length})</div>
          <div style="display: flex; flex-direction: column; gap: 8px;">
            ${categories.map((c) => `
              <div style="display: flex; align-items: center; justify-content: space-between; background: rgba(255,255,255,0.02); border: 1px solid var(--border-subtle); padding: 10px 14px; border-radius: var(--radius-sm);">
                <div style="display: flex; align-items: center; gap: 10px;">
                  <span style="font-size: 1.2rem;">${c.icon || '✂️'}</span>
                  <div>
                    <div style="font-weight: 700; color: #fff; font-size: 0.9rem;">${c.name}</div>
                    <div style="font-size: 0.72rem; color: var(--text-muted);">Sort Order: ${c.sortOrder}</div>
                  </div>
                </div>
                <div style="display: flex; gap: 6px;">
                  <button class="btn btn-secondary btn-sm btn-edit-mc" data-id="${c.id}" data-name="${c.name}" data-icon="${c.icon}" data-sort="${c.sortOrder}" style="padding: 4px 10px; font-size: 0.75rem;">✏️ Edit</button>
                  <button class="btn btn-danger-outline btn-sm btn-delete-mc" data-id="${c.id}" data-name="${c.name}" style="padding: 4px 10px; font-size: 0.75rem;">🗑️</button>
                </div>
              </div>
            `).join('')}
          </div>
        `;

        container.querySelectorAll('.btn-delete-mc').forEach((btn) => {
          btn.addEventListener('click', async (e) => {
            const id = e.currentTarget.getAttribute('data-id');
            const name = e.currentTarget.getAttribute('data-name');
            const ok = await CalendarState.confirm({
              title: 'Delete Master Category',
              message: `Delete master category "${name}"? Future new salons will not receive this category.`,
              confirmText: 'Delete Category',
              cancelText: 'Cancel',
              icon: '🗑️',
              type: 'danger',
            });
            if (ok) {
              try {
                await ApiClient.deleteMasterCategory(id);
                this.showToast(`Master category "${name}" deleted`, 'success');
                await loadMasterCategoriesList();
              } catch (err) {
                this.showToast(err.message, 'error');
              }
            }
          });
        });

        container.querySelectorAll('.btn-edit-mc').forEach((btn) => {
          btn.addEventListener('click', async (e) => {
            const id = e.currentTarget.getAttribute('data-id');
            const name = e.currentTarget.getAttribute('data-name');
            const icon = e.currentTarget.getAttribute('data-icon');
            const sort = e.currentTarget.getAttribute('data-sort');

            const newName = prompt('Enter new master category name:', name);
            if (newName === null) return;
            const newIcon = prompt('Enter icon (emoji):', icon || '✂️');
            if (newIcon === null) return;
            const newSortStr = prompt('Enter sort order (number):', sort || '0');
            if (newSortStr === null) return;

            try {
              await ApiClient.updateMasterCategory(id, {
                name: newName.trim(),
                icon: newIcon.trim(),
                sortOrder: parseInt(newSortStr, 10) || 0,
              });
              this.showToast(`Master category updated successfully`, 'success');
              await loadMasterCategoriesList();
            } catch (err) {
              this.showToast(err.message, 'error');
            }
          });
        });
      } catch (err) {
        container.innerHTML = `<div style="color: var(--danger); padding: 14px;">Error loading master categories: ${err.message}</div>`;
      }
    };

    await loadMasterCategoriesList();

    document.getElementById('create-master-cat-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('mc-name-input').value.trim();
      const icon = document.getElementById('mc-icon-input').value.trim() || '✂️';
      const sortOrder = parseInt(document.getElementById('mc-sort-input').value, 10) || 0;
      if (!name) return;

      try {
        await ApiClient.createMasterCategory({ name, icon, sortOrder });
        this.showToast(`Master category "${name}" created!`, 'success');
        document.getElementById('mc-name-input').value = '';
        await loadMasterCategoriesList();
      } catch (err) {
        this.showToast(err.message, 'error');
      }
    });
  }

  showToast(message, type = 'info') {
    return AppSnackbar.show(message, type);
  }
}
