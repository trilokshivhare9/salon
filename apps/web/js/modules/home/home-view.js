/**
 * HOME DASHBOARD VIEW ENGINE
 * 
 * Generates the comprehensive, front-desk-first executive operational interface:
 * 1. Today's Revenue & Operational Pulse Cockpit:
 *    - Today's Revenue Take + [Store QR] + [Share Link]
 *    - 4 Core Telemetry Metrics: TOTAL BOOKED, IN QUEUE, IN CHAIR, COMPLETED
 *    - Floor Readiness Pulse: Available Walk-In Chairs & WhatsApp Bot Status
 * 2. Pending Quick Bookings (1-Click Accept / Reject Action Bar)
 * 3. Upcoming Queue (Next 3 in Line with 1-Click [Check In])
 * 4. Stylist Floor Radar (Compact Available vs In-Chair Floor Grid)
 * 5. Reception Fast Action Launchpad (Fast Walk-In, QR Standee, Full Queue, Share Link)
 * 6. Meta WhatsApp Monthly Free Quota Tracker (1,000 Free Chats Progress Bar & Health)
 */

import { Icons } from '../../icons.js';

export class HomeView {
  /**
   * Main render entrypoint.
   */
  static render(state = {}) {
    const {
      salonProfile = {},
      summaryData = {},
      todayAppointments = [],
      recentAppointments = [],
      staffList = [],
      servicesList = [],
      categoriesList = [],
      todayClosure = null,
      labelPrefix = "TODAY'S",
    } = state;

    const alertsHtml = this.renderStoreAlerts(salonProfile, summaryData, todayClosure, staffList, servicesList);

    return `
      <div class="home-cockpit-layout">
        ${alertsHtml}

        <!-- MOBILE-FIRST COMPACT DASHBOARD HERO (< 992px only; Desktop uses full KPI strip below) -->
        ${this.renderMobileDashboardHero(summaryData, salonProfile, labelPrefix, todayAppointments, staffList, todayClosure, state.selectedDate)}

        <!-- ROW 1 (DESKTOP): 4 EXECUTIVE KPI CARDS + QUICK ACTION TOOLBAR -->
        ${this.renderExecutiveKpiStrip(summaryData, salonProfile, labelPrefix, todayAppointments, staffList, todayClosure, state.selectedDate)}

        <!-- ROW 2: BALANCED 3-COLUMN SUMMARY OPERATIONS -->
        <div class="home-bento-main">
          ${this.renderUpcomingQueue(todayAppointments, recentAppointments, summaryData?.upcomingQueue, summaryData?.recentAppointments)}
          ${this.renderLiveQuickRequestsPanel(todayAppointments, summaryData?.quickRequests)}
          ${this.renderLiveStylistFloor(staffList, todayAppointments, todayClosure, state.selectedDate, summaryData?.staffSummary)}
        </div>
      </div>
    `;
  }

  /**
   * Store Alerts (Store Closed or Inactive Warning)
   */
  static renderStoreAlerts(profile = {}, summary = {}, todayClosure = null, staffList = [], servicesList = []) {
    let html = '';

    const closure = summary?.storeAlert?.isClosedToday
      ? { closureType: summary.storeAlert.closureType || 'Store Holiday', reason: summary.storeAlert.closureReason || 'Scheduled Closure' }
      : todayClosure;

    if (closure) {
      html += `
        <div style="background: rgba(239, 68, 68, 0.12); border: 1px solid rgba(239, 68, 68, 0.35); border-radius: 14px; padding: 12px 18px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
          <div style="display: flex; align-items: center; gap: 10px; color: #f87171; font-size: 0.86rem; font-weight: 700;">
            <span style="font-size: 1.2rem;">🚨</span>
            <span>STORE CLOSED TODAY (${closure.closureType}): ${closure.reason || 'Holiday'}</span>
          </div>
          <button type="button" class="btn btn-secondary btn-sm btn-open-closures-modal" style="border-color: rgba(239, 68, 68, 0.4); color: #f87171; font-size: 0.76rem; padding: 4px 10px;">
            Manage Closures →
          </button>
        </div>
      `;
    }

    // ARCHITECTURAL RULE: Prevent duplicate alerts. If the salon has incomplete setup (0 staff or 0 services),
    // the global setup-required onboarding banner at the top of the shell is the single source of truth.
    const stylistCount = (Array.isArray(staffList) && staffList.length > 0)
      ? staffList.length
      : (profile?._count?.stylists ?? (summary?.pulse?.totalStylists ?? 0));

    const serviceCount = (Array.isArray(servicesList) && servicesList.length > 0)
      ? servicesList.length
      : (profile?._count?.services ?? (summary?.serviceCount ?? 0));

    const isInitialOnboarding = stylistCount === 0 || serviceCount === 0;

    const isInactive = profile.status === 'INACTIVE' || profile.status === 'DEACTIVATED' || summary.status === 'INACTIVE' || summary?.storeAlert?.salonStatus === 'INACTIVE';

    // Only render if operations were explicitly paused/deactivated AFTER initial setup was already completed
    if (isInactive && !isInitialOnboarding) {
      html += `
        <div style="background: rgba(239, 68, 68, 0.12); border: 1px solid #ef4444; border-radius: 14px; padding: 14px 18px; color: #fca5a5; display: flex; align-items: center; justify-content: space-between; gap: 14px;">
          <div style="display: flex; align-items: center; gap: 12px;">
            <span style="font-size: 1.4rem;">🛑</span>
            <div>
              <div style="font-weight: 700; font-size: 0.92rem; color: #fee2e2;">Salon Storefront Paused</div>
              <div style="font-size: 0.80rem; color: #fca5a5; line-height: 1.4;">Automated WhatsApp booking is currently paused for your store.</div>
            </div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-goto-services-banner" style="font-size: 0.78rem; padding: 6px 14px;">Settings →</button>
        </div>
      `;
    }

    return html;
  }

  static computeFloorMetrics(staffList = [], todayAppointments = [], todayClosure = null, selectedDate = null, precomputedStaffSummary = null) {
    const todayDateIso = (selectedDate || new Date().toISOString().split('T')[0]);
    const now = new Date();
    const curHour = String(now.getHours()).padStart(2, '0');
    const curMin = String(now.getMinutes()).padStart(2, '0');
    const curTime = `${curHour}:${curMin}`;
    const dayNames = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
    const currentDay = dayNames[now.getDay()];

    let availableCount = 0;
    let inChairCount = 0;
    let onBreakCount = 0;
    let offDutyCount = 0;

    const roster = (staffList || []).map((st) => {
      const isAbsent = (st.absences || []).some((ab) => {
        if (ab.status !== 'ACTIVE') return false;
        const s = (ab.startDate || '').split('T')[0];
        const e = (ab.endDate || s).split('T')[0];
        return todayDateIso >= s && todayDateIso <= e;
      });
      const isOffDay = (st.workingHours || []).some((wh) =>
        wh.dayOfWeek === currentDay && (wh.isClosed || wh.isOff || wh.isWorking === false),
      );

      let state = 'FREE';
      let activeClient = '';

      if (
        todayClosure ||
        isAbsent ||
        st.status === 'INACTIVE' ||
        st.operationalStatus === 'ON_LEAVE' ||
        st.operationalStatus === 'WEEKLY_OFF' ||
        st.operationalStatus === 'SALON_OFF' ||
        isOffDay
      ) {
        state = 'OFF';
        offDutyCount++;
      } else {
        const activeAppt = (todayAppointments || []).find((a) => {
          const isThisStaff = (a.staff?.id || a.staffId) === st.id;
          const inService = a.status === 'SEATED_IN_CHAIR' || a.status === 'IN_SERVICE';
          return isThisStaff && inService;
        });
        if (activeAppt || st.operationalStatus === 'WORKING') {
          state = 'IN_CHAIR';
          activeClient = activeAppt?.customer?.name || activeAppt?.customerName || activeAppt?.salonUser?.fullName || '';
          inChairCount++;
        } else {
          const isBreak = st.operationalStatus === 'ON_BREAK' || (Array.isArray(st.breaks) && st.breaks.some((b) => {
            if (Array.isArray(b.days) ? !b.days.includes(currentDay) : (b.dayOfWeek && b.dayOfWeek !== currentDay)) return false;
            return b.startTime && b.endTime && curTime >= b.startTime && curTime <= b.endTime;
          }));
          if (isBreak) {
            state = 'BREAK';
            onBreakCount++;
          } else {
            state = 'FREE';
            availableCount++;
          }
        }
      }

      return { ...st, floorState: state, activeClient };
    });

    if (precomputedStaffSummary && typeof precomputedStaffSummary === 'object' && precomputedStaffSummary.total !== undefined && roster.length === 0) {
      return {
        total: precomputedStaffSummary.total,
        free: precomputedStaffSummary.free,
        inChair: precomputedStaffSummary.inChair,
        onBreak: precomputedStaffSummary.onBreak,
        offDuty: precomputedStaffSummary.offDuty,
        roster,
      };
    }

    return {
      total: roster.length,
      free: availableCount,
      inChair: inChairCount,
      onBreak: onBreakCount,
      offDuty: offDutyCount,
      roster,
    };
  }

  static renderMobileDashboardHero(summary = {}, profile = {}, labelPrefix = "TODAY'S", todayAppointments = [], staffList = [], todayClosure = null, selectedDate = null) {
    const appts = Array.isArray(todayAppointments) && todayAppointments.length > 0
      ? todayAppointments
      : (Array.isArray(summary.todayAppointments) ? summary.todayAppointments : []);

    const pulse = summary.pulse || null;
    const sc = summary.statusCounts || {};

    const completedCount = appts.length > 0
      ? appts.filter((a) => a.status === 'COMPLETED').length
      : (pulse?.completed ?? sc.completed ?? 0);
    const inChairCount = appts.length > 0
      ? appts.filter((a) => a.status === 'SEATED_IN_CHAIR' || a.status === 'IN_SERVICE').length
      : (pulse?.inChair ?? Math.max(sc.seatedInChair || 0, sc.inService || 0));
    const upcomingCount = appts.length > 0
      ? appts.filter((a) => ['CONFIRMED', 'BOOKED', 'CHECKED_IN', 'ON_THE_WAY'].includes(a.status)).length
      : (pulse?.inQueue ?? ((sc.confirmed || 0) + (sc.booked || 0) + (sc.checkedIn || 0) + (sc.onTheWay || 0)));
    const totalBookedCount = appts.length > 0
      ? appts.filter((a) => a.status !== 'CANCELLED' && a.status !== 'REJECTED').length
      : (pulse?.totalBooked ?? (sc.total !== undefined ? Math.max(0, (sc.total || 0) - (sc.cancelled || 0) - (sc.rejected || 0)) : (completedCount + inChairCount + upcomingCount)));
    const pendingCount = appts.length > 0
      ? appts.filter((a) => a.status === 'PENDING_ACCEPTANCE').length
      : (pulse?.pendingRequestsCount ?? sc.pendingAcceptance ?? 0);

    let todayRevenue = Number(pulse?.todayRevenue ?? summary.todayRevenue ?? 0);
    if (todayRevenue === 0 && appts.length > 0) {
      todayRevenue = appts
        .filter((a) => a.status === 'COMPLETED')
        .reduce((sum, a) => sum + (Number(a.price) || Number(a.service?.price) || 0), 0);
    }

    const staffMetrics = this.computeFloorMetrics(staffList, appts, todayClosure, selectedDate, summary?.staffSummary);

    return `
      <div class="home-mobile-hero">
        <div class="m-hero-card">
          <!-- Top: Revenue + Store QR & Share -->
          <div class="m-hero-top">
            <div class="m-hero-rev-block">
              <div class="m-hero-rev-label">${labelPrefix} REVENUE</div>
              <div class="m-hero-rev-row">
                <span class="m-hero-rev-val">₹${Number(todayRevenue).toLocaleString('en-IN')}</span>
                <span class="m-hero-rev-sub">${completedCount} done</span>
              </div>
            </div>

            <div class="m-hero-share-actions">
              <button type="button" class="m-hero-chip-btn btn-home-store-qr" title="Show Store Booking QR">
                ${Icons.qrCode({ size: 12, color: '#e2e8f0' })}
                <span>QR</span>
              </button>
              <button type="button" class="m-hero-chip-btn btn-home-download-qr" title="Download Printable QR Poster">
                ${Icons.download({ size: 12, color: '#4ade80' })}
                <span>Poster</span>
              </button>
              <button type="button" class="m-hero-chip-btn btn-home-copy-link" title="Share WhatsApp Booking Link">
                ${Icons.copy({ size: 12, color: '#e2e8f0' })}
                <span>Share</span>
              </button>
            </div>
          </div>

          <!-- Middle: Compact 3-Metric Strip -->
          <div class="m-hero-stats-row">
            <button type="button" class="m-hero-stat home-pulse-metric-cell" data-filter="ALL">
              <span class="m-stat-val blue">${totalBookedCount}</span>
              <span class="m-stat-lbl">Booked</span>
              <span class="m-stat-sub">${upcomingCount}q · ${inChairCount}ch</span>
            </button>

            <button type="button" class="m-hero-stat btn-open-quick-modal ${pendingCount > 0 ? 'has-amber' : ''}">
              <span class="m-stat-val ${pendingCount > 0 ? 'amber' : ''}">${pendingCount}</span>
              <span class="m-stat-lbl">Requests</span>
              <span class="m-stat-sub">${pendingCount > 0 ? 'Tap to review' : 'Caught up'}</span>
            </button>

            <button type="button" class="m-hero-stat btn-home-manage-staff">
              <span class="m-stat-val green">${staffMetrics.free}<small>/${staffMetrics.total}</small></span>
              <span class="m-stat-lbl">Stylists Free</span>
              <span class="m-stat-sub">${staffMetrics.inChair} in chair</span>
            </button>
          </div>

          ${profile.salonCode ? `
            <div class="m-hero-footer">
              <span class="m-hero-code">WhatsApp Code: <strong>${profile.salonCode}</strong></span>
              <span class="m-hero-floor-dot">
                <span style="width:6px;height:6px;border-radius:50%;background:${staffMetrics.free > 0 ? '#10b981' : '#94a3b8'};display:inline-block;"></span>
                ${staffMetrics.free > 0 ? `${staffMetrics.free} ready` : 'Busy floor'}
              </span>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  static renderExecutiveKpiStrip(summary = {}, profile = {}, labelPrefix = "TODAY'S", todayAppointments = [], staffList = [], todayClosure = null, selectedDate = null) {
    const appts = Array.isArray(todayAppointments) && todayAppointments.length > 0
      ? todayAppointments
      : (Array.isArray(summary.todayAppointments) ? summary.todayAppointments : []);

    const pulse = summary.pulse || null;
    const sc = summary.statusCounts || {};

    const completedCount = appts.length > 0
      ? appts.filter((a) => a.status === 'COMPLETED').length
      : (pulse?.completed ?? sc.completed ?? 0);
    const inChairCount = appts.length > 0
      ? appts.filter((a) => a.status === 'SEATED_IN_CHAIR' || a.status === 'IN_SERVICE').length
      : (pulse?.inChair ?? Math.max(sc.seatedInChair || 0, sc.inService || 0));
    const upcomingCount = appts.length > 0
      ? appts.filter((a) => ['CONFIRMED', 'BOOKED', 'CHECKED_IN', 'ON_THE_WAY'].includes(a.status)).length
      : (pulse?.inQueue ?? ((sc.confirmed || 0) + (sc.booked || 0) + (sc.checkedIn || 0) + (sc.onTheWay || 0)));
    const totalBookedCount = appts.length > 0
      ? appts.filter((a) => a.status !== 'CANCELLED' && a.status !== 'REJECTED').length
      : (pulse?.totalBooked ?? (sc.total !== undefined ? Math.max(0, (sc.total || 0) - (sc.cancelled || 0) - (sc.rejected || 0)) : (completedCount + inChairCount + upcomingCount)));
    const pendingCount = appts.length > 0
      ? appts.filter((a) => a.status === 'PENDING_ACCEPTANCE').length
      : (pulse?.pendingRequestsCount ?? sc.pendingAcceptance ?? 0);

    let todayRevenue = Number(pulse?.todayRevenue ?? summary.todayRevenue ?? 0);
    if (todayRevenue === 0 && appts.length > 0) {
      todayRevenue = appts
        .filter((a) => a.status === 'COMPLETED')
        .reduce((sum, a) => sum + (Number(a.price) || Number(a.service?.price) || 0), 0);
    }

    const staffMetrics = this.computeFloorMetrics(staffList, appts, todayClosure, selectedDate, summary?.staffSummary);
    const readyPct = staffMetrics.total > 0 ? Math.round((staffMetrics.free / staffMetrics.total) * 100) : 0;

    return `
      <div class="home-kpi-section">
        <div class="home-kpi-grid">
          <!-- KPI 1: Revenue -->
          <div class="home-kpi-card home-kpi-gold" id="home-revenue-pulse-card">
            <div class="home-kpi-top">
              <span class="home-kpi-label">${labelPrefix} REVENUE</span>
              <span class="home-kpi-icon gold">${Icons.trendingUp({ size: 15, color: '#fbbf24' })}</span>
            </div>
            <div class="home-kpi-value">₹${Number(todayRevenue).toLocaleString('en-IN')}</div>
            <div class="home-kpi-sub">${completedCount} completed visit${completedCount === 1 ? '' : 's'}</div>
          </div>

          <!-- KPI 2: Today's Appointments -->
          <div class="home-kpi-card home-pulse-metric-cell" data-filter="ALL" title="Open today's appointments">
            <div class="home-kpi-top">
              <span class="home-kpi-label">APPOINTMENTS</span>
              <span class="home-kpi-icon blue">${Icons.calendar({ size: 15, color: '#38bdf8' })}</span>
            </div>
            <div class="home-kpi-value">${totalBookedCount}</div>
            <div class="home-kpi-sub">
              <span style="color:#fbbf24;">${upcomingCount} queue</span> &bull;
              <span style="color:#c084fc;">${inChairCount} in chair</span>
            </div>
          </div>

          <!-- KPI 3: Quick Booking Requests -->
          <div class="home-kpi-card ${pendingCount > 0 ? 'home-kpi-amber-active' : ''}" id="home-quick-booking-card" title="Review WhatsApp & QR booking requests">
            <div class="home-kpi-top">
              <span class="home-kpi-label">QUICK REQUESTS</span>
              <span class="home-kpi-icon amber">${Icons.zap({ size: 15, color: '#fbbf24' })}</span>
            </div>
            <div class="home-kpi-value" style="color: ${pendingCount > 0 ? '#fbbf24' : '#fff'};">${pendingCount}</div>
            <div class="home-kpi-sub">
              ${pendingCount > 0
                ? `<span style="color:#fbbf24; font-weight:700;">Waiting approval →</span>`
                : `<span style="color:#34d399;">All caught up</span>`}
            </div>
          </div>

          <!-- KPI 4: Stylists On Floor -->
          <div class="home-kpi-card btn-home-manage-staff" title="Manage stylists">
            <div class="home-kpi-top">
              <span class="home-kpi-label">STYLISTS READY</span>
              <span class="home-kpi-icon green">${Icons.users({ size: 15, color: '#34d399' })}</span>
            </div>
            <div class="home-kpi-value">${staffMetrics.free}<span style="font-size: 1rem; color: #64748b; font-weight: 700;">/${staffMetrics.total}</span></div>
            <div class="home-kpi-sub">
              ${staffMetrics.total === 0
                ? 'Add staff to begin'
                : `${readyPct}% floor available`}
            </div>
          </div>
        </div>

        <!-- Compact Quick Action Bar -->
        <div class="home-quick-toolbar">
          <div class="home-toolbar-meta">
            ${profile.salonCode ? `<span class="home-code-chip">Code: <code>${profile.salonCode}</code></span>` : ''}
            <span class="home-toolbar-status">
              <span style="width:7px;height:7px;border-radius:50%;background:${staffMetrics.free > 0 ? '#10b981' : '#94a3b8'};display:inline-block;"></span>
              ${staffMetrics.free > 0 ? `${staffMetrics.free} stylist${staffMetrics.free > 1 ? 's' : ''} available` : (staffMetrics.inChair > 0 ? `${staffMetrics.inChair} seated in chair` : 'Floor schedule active')}
            </span>
          </div>
          <div class="home-toolbar-actions">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-home-store-qr" style="gap: 5px; padding: 6px 11px; font-size: 0.75rem;">
              ${Icons.qrCode({ size: 13, color: '#e2e8f0' })}
              <span>Store QR</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-home-download-qr" style="gap: 5px; padding: 6px 11px; font-size: 0.75rem; border-color: rgba(34, 197, 94, 0.35); background: rgba(34, 197, 94, 0.1); color: #4ade80;">
              ${Icons.download({ size: 13, color: '#4ade80' })}
              <span>Download QR</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-home-copy-link" style="gap: 5px; padding: 6px 11px; font-size: 0.75rem;">
              ${Icons.copy({ size: 13, color: '#e2e8f0' })}
              <span>Share Link</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  static renderLiveStylistFloor(staffList = [], todayAppointments = [], todayClosure = null, selectedDate = null, precomputedStaffSummary = null) {
    const metrics = this.computeFloorMetrics(staffList, todayAppointments, todayClosure, selectedDate, precomputedStaffSummary);

    return `
      <div id="home-floor-radar-section" class="glass-panel home-bento-card">
        <div class="home-card-header">
          <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
            <div style="width: 28px; height: 28px; border-radius: 8px; background: rgba(56, 189, 248, 0.12); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
              ${Icons.users({ size: 15, color: '#38bdf8' })}
            </div>
            <div style="min-width: 0;">
              <div style="font-size: 0.85rem; font-weight: 800; color: #fff; white-space: nowrap;">Live Stylist Floor</div>
              <div style="font-size: 0.67rem; color: #94a3b8; white-space: nowrap;">${metrics.free} free &bull; ${metrics.inChair} in chair &bull; ${metrics.onBreak} break</div>
            </div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm btn-home-manage-staff" id="btn-home-manage-staff" style="font-size: 0.71rem; padding: 4px 10px; white-space: nowrap; flex-shrink: 0;">
            Show more →
          </button>
        </div>

        ${metrics.roster.length === 0 ? `
          <div style="text-align: center; padding: 24px 12px; border: 1px dashed rgba(255,255,255,0.08); border-radius: 10px; font-size: 0.76rem; color: #94a3b8; margin-top: 4px;">
            No stylists added yet. Click <strong>Show more →</strong> to add your team.
          </div>
        ` : `
          <div style="display: flex; flex-direction: column; gap: 8px;">
            ${metrics.roster.slice(0, 3).map((st) => {
              const name = st.name || 'Stylist';
              const initials = name.split(' ').map((w) => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || 'S';
              const isFree = st.floorState === 'FREE';
              const isChair = st.floorState === 'IN_CHAIR';
              const isBreak = st.floorState === 'BREAK';

              const badgeStyle = isFree
                ? 'background: rgba(16,185,129,0.14); color: #34d399; border: 1px solid rgba(16,185,129,0.28);'
                : isChair
                  ? 'background: rgba(168,85,247,0.14); color: #d8b4fe; border: 1px solid rgba(168,85,247,0.28);'
                  : isBreak
                    ? 'background: rgba(245,158,11,0.14); color: #fbbf24; border: 1px solid rgba(245,158,11,0.28);'
                    : 'background: rgba(148,163,184,0.12); color: #94a3b8; border: 1px solid rgba(148,163,184,0.2);';
              const badgeText = isFree ? 'Free' : isChair ? (st.activeClient ? `With ${st.activeClient}` : 'In Chair') : isBreak ? 'On Break' : 'Off Duty';

              return `
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 11px; border-radius: 11px; background: rgba(255,255,255,0.025); border: 1px solid rgba(255,255,255,0.06);">
                  <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1;">
                    <div style="width: 30px; height: 30px; border-radius: 50%; background: rgba(168,85,247,0.18); border: 1px solid rgba(168,85,247,0.3); color: #e9d5ff; font-size: 0.72rem; font-weight: 800; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                      ${initials}
                    </div>
                    <div style="min-width: 0; flex: 1;">
                      <div style="font-size: 0.82rem; font-weight: 700; color: #f8fafc; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${name}</div>
                      <div style="font-size: 0.68rem; color: #94a3b8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${st.specialization || 'Stylist'}</div>
                    </div>
                  </div>
                  <div style="display: flex; align-items: center; gap: 7px; flex-shrink: 0;">
                    <span style="font-size: 0.68rem; font-weight: 700; padding: 2px 8px; border-radius: 999px; ${badgeStyle}">${badgeText}</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;
  }

  static renderMobileQuickAlertBanner(todayAppointments = [], precomputedQuickRequests = null) {
    const apptsPool = Array.isArray(todayAppointments) && todayAppointments.length > 0
      ? todayAppointments
      : (Array.isArray(precomputedQuickRequests) ? precomputedQuickRequests : []);
    const pendingCount = apptsPool.filter(
      (a) => a.status === 'PENDING_ACCEPTANCE' || (a.source === 'QUICK_BOOK' && a.status === 'PENDING_ACCEPTANCE'),
    ).length;

    if (pendingCount === 0) return '';

    return `
      <div class="home-mobile-quick-alert btn-open-quick-modal" role="button" tabindex="0">
        <div class="home-mobile-quick-alert-left">
          <div class="home-mobile-quick-alert-icon">
            ${Icons.zap({ size: 15, color: '#fbbf24' })}
          </div>
          <div style="min-width: 0;">
            <div class="home-mobile-quick-alert-title">${pendingCount} Pending WhatsApp Request${pendingCount > 1 ? 's' : ''}</div>
            <div class="home-mobile-quick-alert-sub">Tap to review, accept, or reject</div>
          </div>
        </div>
        <span class="home-mobile-quick-alert-cta">Review →</span>
      </div>
    `;
  }

  static renderLiveQuickRequestsPanel(todayAppointments = [], precomputedQuickRequests = null) {
    const apptsPool = Array.isArray(todayAppointments) && todayAppointments.length > 0
      ? todayAppointments
      : (Array.isArray(precomputedQuickRequests) ? precomputedQuickRequests : []);
    const pending = apptsPool.filter(
      (a) => a.status === 'PENDING_ACCEPTANCE' || (a.source === 'QUICK_BOOK' && a.status === 'PENDING_ACCEPTANCE'),
    );

    const formatReqTime = (raw) => {
      if (!raw) return 'ASAP';
      const str = String(raw).trim();
      if (/^\d{1,2}:\d{2}\s*(AM|PM)?$/i.test(str)) return str;
      const d = new Date(str);
      if (isNaN(d.getTime())) return str;
      return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    };

    const previewItems = pending.slice(0, 3);
    const hasMore = pending.length > previewItems.length;

    return `
      <div id="home-live-quick-requests-panel" class="glass-panel home-bento-card ${pending.length > 0 ? 'has-amber-border' : ''}">
        <div class="home-card-header">
          <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
            <div style="width: 28px; height: 28px; border-radius: 8px; background: rgba(245, 158, 11, 0.14); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
              ${Icons.zap({ size: 14, color: '#fbbf24' })}
            </div>
            <div style="min-width: 0;">
              <div style="display: flex; align-items: center; gap: 6px;">
                <span style="font-size: 0.85rem; font-weight: 800; color: #fff; white-space: nowrap;">Quick Requests</span>
                <span style="font-size: 0.65rem; font-weight: 800; padding: 1px 7px; border-radius: 999px; background: ${pending.length > 0 ? 'rgba(245,158,11,0.18)' : 'rgba(16,185,129,0.14)'}; color: ${pending.length > 0 ? '#fbbf24' : '#34d399'}; border: 1px solid ${pending.length > 0 ? 'rgba(245,158,11,0.35)' : 'rgba(16,185,129,0.28)'};">
                  ${pending.length} Pending
                </span>
              </div>
              <div style="font-size: 0.67rem; color: #94a3b8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">WhatsApp booking approvals</div>
            </div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm btn-open-quick-modal" style="font-size: 0.71rem; padding: 4px 10px; white-space: nowrap; flex-shrink: 0;">
            Show more →
          </button>
        </div>

        ${pending.length === 0 ? `
          <div style="text-align: center; padding: 14px 12px; border: 1px dashed rgba(255,255,255,0.08); border-radius: 10px; font-size: 0.75rem; color: #94a3b8;">
            No pending requests. New WhatsApp bookings appear here live.
          </div>
        ` : `
          <div class="home-qr-list">
            ${previewItems.map((req) => {
              const clientName = req.customer?.name || req.customerName || req.salonUser?.fullName || req.user?.name || 'WhatsApp Client';
              const parts = String(clientName).trim().split(/\s+/);
              const initials = parts.length >= 2
                ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
                : String(clientName).trim().slice(0, 2).toUpperCase() || 'CL';
              const serviceName = (Array.isArray(req.services) && req.services.length > 0
                ? req.services.map((s) => s?.name || s?.service?.name || s?.serviceNameSnapshot).filter(Boolean).join(' + ')
                : '') || req.service?.name || req.serviceName || req.serviceNameSnapshot || 'Salon Service';
              const stylistName = req.stylist?.name || req.staff?.name || 'Any Stylist';
              const timeStr = formatReqTime(req.startTime || req.startAt);
              const price = Number(req.totalPrice || req.price || req.service?.price || 0);

              return `
                <div class="home-qr-row">
                  <div class="home-qr-row-left">
                    <div class="home-qr-avatar">${initials}</div>
                    <div class="home-qr-meta">
                      <div class="home-qr-title-line">
                        <span class="home-qr-name">${clientName}</span>
                        <span class="home-qr-time">&bull; ${timeStr}</span>
                      </div>
                      <div class="home-qr-sub-line">
                        <span style="color: #e9d5ff; font-weight: 600;">${serviceName}</span>
                        <span>&bull; ${stylistName}</span>
                        ${price > 0 ? `<span style="color: #34d399; font-weight: 700;">&bull; ₹${price}</span>` : ''}
                      </div>
                    </div>
                  </div>
                  <div class="home-qr-actions">
                    <button type="button" class="btn-qr-circle accept btn-home-accept-quick" data-id="${req.id}" title="Accept booking" aria-label="Accept booking">
                      ${Icons.check({ size: 15, color: '#fff', strokeWidth: 2.5 })}
                    </button>
                    <button type="button" class="btn-qr-circle reject btn-home-decline-quick" data-id="${req.id}" title="Reject booking" aria-label="Reject booking">
                      ${Icons.x({ size: 15, color: '#fca5a5', strokeWidth: 2.5 })}
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
          ${hasMore ? `
            <button type="button" class="home-qr-show-more-footer btn-open-quick-modal">
              <span>Show ${pending.length - previewItems.length} more request${pending.length - previewItems.length > 1 ? 's' : ''}</span>
              <span>→</span>
            </button>
          ` : ''}
        `}
      </div>
    `;
  }

  static renderWhatsAppChannelCompact(profile = {}, summary = {}, servicesList = []) {
    const quota = summary?.whatsappQuota || {};
    const limit = quota.limit || 1000;
    const used = quota.used || 0;
    const remaining = quota.remaining !== undefined ? quota.remaining : Math.max(0, limit - used);
    const percentUsed = quota.percentUsed || Math.min(100, Math.round((used / limit) * 100));
    const isDedicated = profile.whatsappMode === 'DEDICATED';
    const serviceCount = Array.isArray(servicesList) ? servicesList.length : (profile?._count?.services || 0);

    return `
      <div class="glass-panel" style="background: rgba(22, 17, 30, 0.72); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 16px; padding: 14px 18px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px;">
          <div style="display: flex; align-items: center; gap: 8px;">
            <div style="width: 28px; height: 28px; border-radius: 8px; background: rgba(37, 211, 102, 0.14); display: flex; align-items: center; justify-content: center; color: #25D366;">
              ${Icons.whatsapp({ size: 15 })}
            </div>
            <div>
              <div style="font-size: 0.84rem; font-weight: 800; color: #fff;">WhatsApp Bot &amp; Quota</div>
              <div style="font-size: 0.68rem; color: #94a3b8;">${isDedicated ? 'Dedicated WhatsApp' : 'Central Shared Bot'}${profile.salonCode ? ` &bull; ${profile.salonCode}` : ''}</div>
            </div>
          </div>
          <span style="font-size: 0.69rem; font-weight: 700; color: #34d399; background: rgba(16,185,129,0.12); border: 1px solid rgba(16,185,129,0.25); padding: 2px 8px; border-radius: 999px;">
            ${remaining} free left
          </span>
        </div>

        <div style="width: 100%; height: 5px; background: rgba(255,255,255,0.07); border-radius: 999px; overflow: hidden; margin-bottom: 10px;">
          <div style="width: ${Math.max(2, percentUsed)}%; height: 100%; background: linear-gradient(90deg, #10b981, #34d399); border-radius: 999px;"></div>
        </div>

        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 0.71rem; color: #94a3b8;">
          <span><strong style="color: #e2e8f0;">${used}</strong> / ${limit} monthly sessions used</span>
          <button type="button" class="btn btn-secondary btn-sm btn-home-manage-services" id="btn-home-manage-services" style="padding: 3px 9px; font-size: 0.7rem;">
            Menu (${serviceCount} services) →
          </button>
        </div>
      </div>
    `;
  }

  /**
   * SECTION 1: TODAY'S REVENUE & OPERATIONAL PULSE COCKPIT
   * Displays the authentic salon operational pulse:
   * - Total Booked: All scheduled visits for today
   * - In Queue: Confirmed bookings in line awaiting styling
   * - In Chair: Clients actively in styling chairs right now
   * - Completed: Finished visits (generating collected revenue)
   * - Secondary Floor Readiness: Free chairs ready for walk-in & WhatsApp quota
   */
  static renderHeroPulse(summary = {}, profile = {}, labelPrefix = "TODAY'S", todayAppointments = [], staffList = [], todayClosure = null) {
    const appts = Array.isArray(todayAppointments) && todayAppointments.length > 0
      ? todayAppointments
      : (Array.isArray(summary.todayAppointments) ? summary.todayAppointments : []);

    const pulse = summary.pulse || null;
    const sc = summary.statusCounts || {};

    // 1. COMPLETED: Finished visits today
    const completedCount = appts.length > 0
      ? appts.filter((a) => a.status === 'COMPLETED').length
      : (pulse?.completed ?? sc.completed ?? 0);

    // 2. IN CHAIR: Clients currently seated receiving styling/services
    const inChairCount = appts.length > 0
      ? appts.filter((a) => a.status === 'SEATED_IN_CHAIR' || a.status === 'IN_SERVICE').length
      : (pulse?.inChair ?? Math.max(sc.seatedInChair || 0, sc.inService || 0));

    // 3. IN QUEUE: Confirmed clients scheduled in line today
    const upcomingCount = appts.length > 0
      ? appts.filter((a) => ['CONFIRMED', 'BOOKED', 'CHECKED_IN', 'ON_THE_WAY'].includes(a.status)).length
      : (pulse?.inQueue ?? ((sc.confirmed || 0) + (sc.booked || 0) + (sc.checkedIn || 0) + (sc.onTheWay || 0)));

    // 4. TOTAL BOOKED: All valid appointments booked for today
    const totalBookedCount = appts.length > 0
      ? appts.filter((a) => a.status !== 'CANCELLED' && a.status !== 'REJECTED').length
      : (pulse?.totalBooked ?? (sc.total !== undefined ? Math.max(0, (sc.total || 0) - (sc.cancelled || 0) - (sc.rejected || 0)) : (completedCount + inChairCount + upcomingCount)));

    // 5. PENDING REQUESTS: Incoming quick bookings awaiting acceptance
    const pendingCount = appts.length > 0
      ? appts.filter((a) => a.status === 'PENDING_ACCEPTANCE').length
      : (pulse?.pendingRequestsCount ?? sc.pendingAcceptance ?? 0);

    // 6. Floor & Stylist Capacity Calculations
    let availableStaffCount = pulse?.floorCapacity?.availableStaff;
    let onDutyStaffCount = pulse?.floorCapacity?.onDutyStaff;

    if (availableStaffCount === undefined || onDutyStaffCount === undefined) {
      const todayDateIso = new Date().toISOString().split('T')[0];
      availableStaffCount = 0;
      onDutyStaffCount = 0;

      (staffList || []).forEach((st) => {
        const isAbsent = (st.absences || []).some((ab) => {
          if (ab.status !== 'ACTIVE') return false;
          const s = (ab.startDate || '').split('T')[0];
          const e = (ab.endDate || s).split('T')[0];
          return todayDateIso >= s && todayDateIso <= e;
        });
        if (isAbsent || todayClosure) return;
        onDutyStaffCount++;

        const isBusy = appts.some((a) => {
          const isThisStaff = (a.staff?.id || a.staffId) === st.id;
          const isInChair = a.status === 'SEATED_IN_CHAIR' || a.status === 'IN_SERVICE';
          return isThisStaff && isInChair;
        });

        if (!isBusy) availableStaffCount++;
      });
    }

    // Revenue calculation
    let todayRevenue = Number(pulse?.todayRevenue ?? summary.todayRevenue ?? 0);
    if (todayRevenue === 0 && appts.length > 0) {
      const completedAppts = appts.filter((a) => a.status === 'COMPLETED');
      if (completedAppts.length > 0) {
        todayRevenue = completedAppts.reduce((sum, a) => sum + (Number(a.price) || Number(a.service?.price) || 0), 0);
      }
    }

    let subtitle = 'No closed visits yet today';
    if (completedCount > 0) {
      subtitle = `Collected from ${completedCount} completed visit${completedCount === 1 ? '' : 's'}`;
      if (upcomingCount > 0) subtitle += ` • ${upcomingCount} in queue`;
      if (inChairCount > 0) subtitle += ` • ${inChairCount} in chair`;
    } else if (upcomingCount > 0 || inChairCount > 0) {
      subtitle = `${upcomingCount} in queue • ${inChairCount} in chair`;
    }

    const whatsappRemaining = summary.whatsappQuota?.remaining !== undefined ? summary.whatsappQuota.remaining : 1000;

    return `
      <div id="home-revenue-pulse-card" class="glass-panel" style="height: 100%; display: flex; flex-direction: column; justify-content: space-between; background: linear-gradient(145deg, #181324 0%, #0d0a14 100%); border: 1px solid rgba(245, 158, 11, 0.24); border-radius: 20px; padding: 20px 20px 18px 20px; position: relative; overflow: hidden; box-shadow: 0 12px 35px rgba(0,0,0,0.45);">
        
        <!-- Subtle Top Ambient Glow -->
        <div style="position: absolute; top: -40px; right: -40px; width: 160px; height: 160px; background: radial-gradient(circle, rgba(245, 158, 11, 0.15) 0%, transparent 70%); pointer-events: none;"></div>

        <!-- Top Header: Title & Quick Glass Action Buttons -->
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; flex-wrap: wrap; gap: 8px;">
          <div style="display: flex; align-items: center; gap: 7px;">
            ${Icons.sparkles({ size: 14, color: '#fbbf24' })}
            <span style="font-size: 0.72rem; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #fbbf24;">
              ${labelPrefix} REVENUE TAKE
            </span>
          </div>

          <!-- Top Quick Actions (Store QR + Download QR + Share Link) -->
          <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
            <button type="button" id="btn-home-store-qr" style="background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.14); color: #f1f5f9; padding: 4px 10px; border-radius: 9999px; font-size: 0.70rem; font-weight: 600; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; transition: all 0.2s ease;">
              ${Icons.qrCode({ size: 12, color: '#f1f5f9' })}
              <span>Store QR</span>
            </button>
            <button type="button" id="btn-home-download-qr" style="background: rgba(34, 197, 94, 0.12); border: 1px solid rgba(34, 197, 94, 0.35); color: #4ade80; padding: 4px 10px; border-radius: 9999px; font-size: 0.70rem; font-weight: 600; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; transition: all 0.2s ease;">
              ${Icons.download({ size: 12, color: '#4ade80' })}
              <span>Download QR</span>
            </button>
            <button type="button" id="btn-home-copy-link" style="background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.14); color: #f1f5f9; padding: 4px 10px; border-radius: 9999px; font-size: 0.70rem; font-weight: 600; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; transition: all 0.2s ease;">
              ${Icons.copy({ size: 12, color: '#f1f5f9' })}
              <span>Share Link</span>
            </button>
          </div>
        </div>

        <!-- Middle: Big Revenue & Subtitle in Clean Hierarchy -->
        <div style="margin-bottom: 16px;">
          <div style="font-size: 2.5rem; font-weight: 900; letter-spacing: -0.03em; color: #ffffff; line-height: 1.05; margin-bottom: 5px; font-family: var(--font-heading, sans-serif);">
            ₹${Number(todayRevenue).toLocaleString('en-IN')}
          </div>
          <div style="font-size: 0.78rem; color: #94a3b8; font-weight: 500;">
            ${subtitle}
          </div>
        </div>

        <!-- Primary 4-Cell Telemetry Grid (Guaranteed Full Operational Overview) -->
        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; padding-top: 14px; border-top: 1px solid rgba(255, 255, 255, 0.08);">
          
          <!-- Cell 1: Total Booked -->
          <div class="home-pulse-metric-cell" data-filter="ALL" style="text-align: center; background: rgba(56, 189, 248, 0.04); border: 1px solid rgba(56, 189, 248, 0.16); border-radius: 10px; padding: 8px 2px; cursor: pointer; transition: all 0.2s ease;">
            <div style="font-size: 1.25rem; font-weight: 800; color: #38bdf8; line-height: 1.1; font-family: var(--font-heading, sans-serif);">${totalBookedCount}</div>
            <div style="font-size: 0.62rem; color: #94a3b8; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; margin-top: 3px;">Total Booked</div>
          </div>

          <!-- Cell 2: In Queue -->
          <div class="home-pulse-metric-cell" data-filter="WAITING" style="text-align: center; background: rgba(245, 158, 11, 0.04); border: 1px solid rgba(245, 158, 11, 0.16); border-radius: 10px; padding: 8px 2px; cursor: pointer; transition: all 0.2s ease;">
            <div style="font-size: 1.25rem; font-weight: 800; color: #fbbf24; line-height: 1.1; font-family: var(--font-heading, sans-serif);">${upcomingCount}</div>
            <div style="font-size: 0.62rem; color: #94a3b8; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; margin-top: 3px;">In Queue</div>
          </div>

          <!-- Cell 3: In Chair -->
          <div class="home-pulse-metric-cell" data-filter="IN_CHAIR" style="text-align: center; background: rgba(192, 132, 252, 0.04); border: 1px solid rgba(192, 132, 252, 0.16); border-radius: 10px; padding: 8px 2px; cursor: pointer; transition: all 0.2s ease;">
            <div style="font-size: 1.25rem; font-weight: 800; color: #c084fc; line-height: 1.1; font-family: var(--font-heading, sans-serif);">${inChairCount}</div>
            <div style="font-size: 0.62rem; color: #94a3b8; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; margin-top: 3px;">In Chair</div>
          </div>

          <!-- Cell 4: Completed -->
          <div class="home-pulse-metric-cell" data-filter="COMPLETED" style="text-align: center; background: rgba(52, 211, 153, 0.04); border: 1px solid rgba(52, 211, 153, 0.16); border-radius: 10px; padding: 8px 2px; cursor: pointer; transition: all 0.2s ease;">
            <div style="font-size: 1.25rem; font-weight: 800; color: #34d399; line-height: 1.1; font-family: var(--font-heading, sans-serif);">${completedCount}</div>
            <div style="font-size: 0.62rem; color: #94a3b8; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; margin-top: 3px;">Completed</div>
          </div>

        </div>

      </div>
    `;
  }

  /**
   * CARD 2: QUICK BOOKING REQUESTS HUB
   * Number-driven, front-desk first layout:
   * - Big number for immediate visibility
   * - Short labels that never truncate on mobile
   * - Zero fluff text, purely actionable metrics
   */
  static renderQuickBookingCard(todayAppointments = [], precomputedQuickRequests = null) {
    const apptsPool = Array.isArray(todayAppointments) && todayAppointments.length > 0
      ? todayAppointments
      : (Array.isArray(precomputedQuickRequests) ? precomputedQuickRequests : []);
    const pendingRequests = apptsPool.filter((a) => a.status === 'PENDING_ACCEPTANCE');
    const pendingCount = pendingRequests.length;
    const isPending = pendingCount > 0;

    return `
      <div id="home-quick-booking-card" class="glass-panel" style="height: 100%; display: flex; flex-direction: column; justify-content: space-between; background: linear-gradient(145deg, #181324 0%, #0d0a14 100%); border: 1px solid ${isPending ? 'rgba(245, 158, 11, 0.45)' : 'rgba(255, 255, 255, 0.1)'}; border-radius: 20px; padding: 18px 20px; position: relative; overflow: hidden; box-shadow: 0 8px 25px rgba(0,0,0,0.35); cursor: pointer; transition: all 0.25s ease;">
        
        <!-- Row 1: Header (Short, Crisp Title & Action Button) -->
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
          <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
            <div style="width: 28px; height: 28px; border-radius: 8px; background: rgba(245, 158, 11, 0.16); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
              ${Icons.zap({ size: 15, color: '#fbbf24' })}
            </div>
            <div style="min-width: 0;">
              <div style="font-size: 0.78rem; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; color: #fbbf24; line-height: 1.1; white-space: nowrap;">
                Quick Bookings
              </div>
              <div style="font-size: 0.65rem; color: #94a3b8; line-height: 1.1; margin-top: 2px; white-space: nowrap;">
                WhatsApp & QR Requests
              </div>
            </div>
          </div>

          <!-- Action Button -->
          <button type="button" class="btn-open-quick-modal" style="background: ${isPending ? 'rgba(245, 158, 11, 0.22)' : 'rgba(255, 255, 255, 0.06)'}; border: 1px solid ${isPending ? 'rgba(245, 158, 11, 0.5)' : 'rgba(255, 255, 255, 0.12)'}; color: ${isPending ? '#fbbf24' : '#cbd5e1'}; font-size: 0.70rem; font-weight: 700; padding: 5px 12px; border-radius: 8px; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; flex-shrink: 0; transition: all 0.2s ease;">
            <span>${isPending ? `Review (${pendingCount})` : 'View Requests'}</span>
            <span style="font-size: 0.74rem;">→</span>
          </button>
        </div>

        <!-- Row 2: Big Number Metric & Live Status -->
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-top: 12px;">
          
          <!-- Left: Big Number + Labels -->
          <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
            <span style="font-size: 2.2rem; font-weight: 900; letter-spacing: -0.02em; color: ${isPending ? '#fbbf24' : '#ffffff'}; line-height: 1; font-family: var(--font-heading, sans-serif); flex-shrink: 0;">
              ${pendingCount}
            </span>
            <div style="display: flex; flex-direction: column; justify-content: center; gap: 2px; min-width: 0;">
              <span style="font-size: 0.68rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: ${isPending ? '#fbbf24' : '#cbd5e1'}; line-height: 1.2; white-space: nowrap;">
                Pending Requests
              </span>
              <span style="font-size: 0.66rem; color: #94a3b8; line-height: 1.2; white-space: nowrap;">
                ${isPending 
                  ? `<strong style="color: #f87171;">${pendingCount} waiting for approval</strong>` 
                  : 'All requests processed'}
              </span>
            </div>
          </div>

          <!-- Right: Status Badge -->
          <div style="flex-shrink: 0;">
            ${isPending ? `
              <span style="background: rgba(239, 68, 68, 0.16); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.35); font-size: 0.68rem; font-weight: 800; padding: 4px 10px; border-radius: 9999px; display: inline-flex; align-items: center; gap: 5px; white-space: nowrap;">
                <span style="width: 6px; height: 6px; border-radius: 50%; background: #f87171; box-shadow: 0 0 6px #f87171;"></span>
                ${pendingCount} Pending
              </span>
            ` : `
              <span style="background: rgba(16, 185, 129, 0.12); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.25); font-size: 0.68rem; font-weight: 700; padding: 4px 10px; border-radius: 9999px; display: inline-flex; align-items: center; gap: 5px; white-space: nowrap;">
                <span style="width: 6px; height: 6px; border-radius: 50%; background: #34d399;"></span>
                All Caught Up
              </span>
            `}
          </div>

        </div>

        <div style="margin-top: 14px; padding-top: 11px; border-top: 1px solid rgba(255, 255, 255, 0.08); display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 0.72rem; color: #94a3b8;">
          <span>${isPending ? 'Tap card to accept or assign incoming requests' : 'Incoming WhatsApp &amp; QR requests appear here live'}</span>
          <span style="color: #c4b5fd; font-weight: 700; white-space: nowrap;">Auto-Sync ON</span>
        </div>

      </div>
    `;
  }

  /**
   * SECTION 3: UPCOMING QUEUE (NEXT 3 IN LINE)
   * Senior UI/UX Styling:
   * - Responsive header with non-wrapping pills
   * - Clean empty state (unwanted walk-in button removed)
   */
  /**
   * SECTION 3: UPCOMING QUEUE & QUEUE SUMMARY HUB
   * - Shows live upcoming appointments if clients are in line
   * - When 0 in line, serves as an executive Queue Summary Cockpit:
   *   - Live queue status headline with dynamic intelligence
   *   - 3-Pill interactive telemetry (In Line, In Chair, Completed)
   *   - Floor availability telemetry and quick timeline link
   * - Unwanted walk-in button strictly excluded
   */
  /**
   * SECTION 3: UPCOMING BOOKINGS / OLD BOOKINGS
   * - Shows only top 3 upcoming user bookings when active
   * - When no upcoming bookings, cleanly displays up to 3 old/past bookings under "Old Bookings"
   * - "Full Queue →" button redirects directly to the queue section
   * - Simple, clean, and not confusing
   */
  static renderUpcomingQueue(todayAppointments = [], recentAppointments = [], precomputedUpcoming = null, precomputedRecent = null) {
    const activeStatuses = ['CONFIRMED', 'BOOKED', 'CHECKED_IN', 'ON_THE_WAY'];
    const todayFiltered = (todayAppointments || [])
      .filter((a) => activeStatuses.includes(a.status))
      .sort((a, b) => (a.startTime || a.startAt || '').localeCompare(b.startTime || b.startAt || ''));
    const precomputedFiltered = Array.isArray(precomputedUpcoming)
      ? precomputedUpcoming.filter((a) => activeStatuses.includes(a.status))
      : [];
    const filteredUpcoming = todayFiltered.length > 0 ? todayFiltered : precomputedFiltered;
    const upcomingList = filteredUpcoming.slice(0, 3);

    const hasUpcoming = upcomingList.length > 0;

    // If no upcoming bookings, get up to 3 old / past bookings
    let oldBookings = [];
    if (!hasUpcoming) {
      if (Array.isArray(precomputedRecent) && precomputedRecent.length > 0) {
        oldBookings = precomputedRecent;
      } else {
        const pool = [...(todayAppointments || []), ...(recentAppointments || [])];
        const seenIds = new Set();
        oldBookings = pool
          .filter((a) => {
            if (!a || !a.id || seenIds.has(a.id)) return false;
            seenIds.add(a.id);
            return !activeStatuses.includes(a.status);
          })
          .sort((a, b) => new Date(b.createdAt || b.updatedAt || 0) - new Date(a.createdAt || a.updatedAt || 0))
          .slice(0, 3);
      }
    }

    const title = hasUpcoming ? 'Upcoming Bookings' : 'Old Bookings';
    const badgeText = hasUpcoming ? `Next ${upcomingList.length}` : 'Recent Visits';
    const displayList = hasUpcoming ? upcomingList : oldBookings;

    // Format clean date/time (e.g. "23 Oct, 1:05 PM" or "10:30 AM")
    const formatDateTime = (rawTimeOrDate) => {
      if (!rawTimeOrDate) return '';
      const str = String(rawTimeOrDate).trim();
      if (/^\d{1,2}:\d{2}\s*(AM|PM)?$/i.test(str)) {
        return str;
      }
      const d = new Date(str);
      if (isNaN(d.getTime())) return str;
      const now = new Date();
      const isToday = d.toDateString() === now.toDateString();
      const timePart = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
      if (isToday) {
        return timePart;
      }
      const datePart = d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
      return `${datePart}, ${timePart}`;
    };

    // Helper: 2-letter client initials
    const getInitials = (name) => {
      if (!name || name === 'Client' || name === 'In-Salon Guest') return 'G';
      const parts = name.trim().split(/\s+/);
      return parts.length >= 2
        ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
        : parts[0].substring(0, 2).toUpperCase();
    };

    // Helper: status pill with color-coded dot
    const getStatusPill = (status, isUpcoming, apptId) => {
      if (isUpcoming) {
        const isCheckedIn = status === 'CHECKED_IN';
        if (!isCheckedIn) {
          return `
            <button type="button" class="btn btn-secondary btn-sm btn-status" data-id="${apptId}" data-status="CHECKED_IN" style="background: rgba(16, 185, 129, 0.14); border: 1px solid rgba(16, 185, 129, 0.35); color: #34d399; font-size: 0.70rem; padding: 4px 10px; font-weight: 700; border-radius: 6px; white-space: nowrap; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; transition: all 0.2s ease;">
              <span>Check In</span>
            </button>
          `;
        }
        return `
          <span style="background: rgba(16, 185, 129, 0.14); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.28); font-size: 0.68rem; font-weight: 700; padding: 3px 8px; border-radius: 9999px; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;">
            <span style="width: 5px; height: 5px; border-radius: 50%; background: #34d399;"></span>
            Checked In
          </span>
        `;
      }

      switch (status) {
        case 'COMPLETED':
          return `
            <span style="background: rgba(16, 185, 129, 0.12); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.25); font-size: 0.68rem; font-weight: 700; padding: 3px 8px; border-radius: 9999px; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;">
              <span style="width: 5px; height: 5px; border-radius: 50%; background: #34d399;"></span>
              Completed
            </span>
          `;
        case 'CANCELLED':
        case 'REJECTED':
          return `
            <span style="background: rgba(239, 68, 68, 0.12); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.25); font-size: 0.68rem; font-weight: 700; padding: 3px 8px; border-radius: 9999px; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;">
              <span style="width: 5px; height: 5px; border-radius: 50%; background: #f87171;"></span>
              Cancelled
            </span>
          `;
        case 'IN_SERVICE':
        case 'SEATED_IN_CHAIR':
          return `
            <span style="background: rgba(192, 132, 252, 0.12); color: #c084fc; border: 1px solid rgba(168, 85, 247, 0.25); font-size: 0.68rem; font-weight: 700; padding: 3px 8px; border-radius: 9999px; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;">
              <span style="width: 5px; height: 5px; border-radius: 50%; background: #c084fc;"></span>
              In Chair
            </span>
          `;
        case 'NO_SHOW':
          return `
            <span style="background: rgba(245, 158, 11, 0.12); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.25); font-size: 0.68rem; font-weight: 700; padding: 3px 8px; border-radius: 9999px; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;">
              <span style="width: 5px; height: 5px; border-radius: 50%; background: #fbbf24;"></span>
              No Show
            </span>
          `;
        default:
          return `
            <span style="background: rgba(148, 163, 184, 0.12); color: #cbd5e1; border: 1px solid rgba(148, 163, 184, 0.25); font-size: 0.68rem; font-weight: 600; padding: 3px 8px; border-radius: 9999px; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;">
              ${status || 'Concluded'}
            </span>
          `;
      }
    };

    return `
      <div id="home-upcoming-queue-section" class="glass-panel home-bento-card">
        
        <!-- Header: Clean & Simple Layout -->
        <div class="home-card-header">
          <div style="display: flex; align-items: center; gap: 9px; min-width: 0;">
            <div style="width: 28px; height: 28px; border-radius: 8px; background: rgba(168, 85, 247, 0.14); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
              ${hasUpcoming ? Icons.clock({ size: 15, color: '#c084fc' }) : Icons.calendar({ size: 15, color: '#c084fc' })}
            </div>
            <div style="min-width: 0;">
              <div style="display: flex; align-items: center; gap: 6px;">
                <span style="font-size: 0.84rem; font-weight: 800; color: #fff; letter-spacing: -0.01em; white-space: nowrap;">
                  ${title}
                </span>
                <span style="background: rgba(168, 85, 247, 0.15); color: #c084fc; font-size: 0.65rem; font-weight: 700; padding: 1px 6px; border-radius: 4px; white-space: nowrap;">
                  ${badgeText}
                </span>
              </div>
              <div style="font-size: 0.66rem; color: #94a3b8; margin-top: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                ${hasUpcoming ? 'Next clients arriving for service' : 'Recent appointment history'}
              </div>
            </div>
          </div>

          <!-- View Queue Button (Redirects to Queue Section) -->
          <button type="button" class="btn btn-secondary btn-sm" id="btn-home-view-queue" style="font-size: 0.71rem; font-weight: 700; padding: 4px 10px; border-radius: 7px; color: #c084fc; border: 1px solid rgba(168, 85, 247, 0.3); background: rgba(168, 85, 247, 0.08); cursor: pointer; flex-shrink: 0; white-space: nowrap; transition: all 0.2s ease;">
            <span>Show more →</span>
          </button>
        </div>

        <!-- Bookings List (Max 3 Items) -->
        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${displayList.length === 0 ? `
            <div style="text-align: center; padding: 28px 16px; color: #94a3b8; font-size: 0.8rem; background: rgba(255,255,255,0.015); border: 1px dashed rgba(255,255,255,0.08); border-radius: 12px; display: flex; flex-direction: column; align-items: center; gap: 10px;">
              <div>No active or recent WhatsApp bookings yet.</div>
            </div>
          ` : displayList.map((appt) => {
            const rawClient = appt.customer?.name || appt.customerName || appt.salonUser?.fullName || appt.user?.name || '';
            const clientName = rawClient && rawClient !== 'Client' ? rawClient : (appt.service?.name ? `Guest (${appt.service.name.split(' ')[0]})` : 'Salon Guest');
            const initials = getInitials(clientName);
            const serviceName = (Array.isArray(appt.services) && appt.services.length > 0
              ? appt.services.map((s) => s?.name || s?.service?.name || s?.serviceNameSnapshot).filter(Boolean).join(' + ')
              : '') || appt.service?.name || appt.serviceName || appt.serviceNameSnapshot || 'Salon Service';
            const stylistName = appt.staff?.name || appt.stylist?.name || '';
            const price = appt.totalPrice ?? appt.price ?? appt.service?.price ?? 0;
            const status = appt.status || 'BOOKED';

            const timeStr = formatDateTime(appt.startTime || appt.startAt || appt.createdAt);
            const statusBadge = getStatusPill(status, hasUpcoming, appt.id);

            return `
              <div class="booking-row-card" style="background: rgba(255, 255, 255, 0.025); border: 1px solid rgba(255, 255, 255, 0.06); border-radius: 12px; padding: 10px 12px; display: flex; align-items: center; justify-content: space-between; gap: 12px;">
                
                <!-- Left: Initials Avatar + Info Stack -->
                <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1;">
                  <div style="width: 32px; height: 32px; border-radius: 50%; background: linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%); display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 0.72rem; color: #fff; flex-shrink: 0;">
                    ${initials}
                  </div>

                  <div style="min-width: 0; flex: 1;">
                    <div style="display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap;">
                      <span style="font-weight: 700; font-size: 0.84rem; color: #ffffff; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                        ${clientName}
                      </span>
                      ${timeStr ? `
                        <span style="color: #94a3b8; font-size: 0.68rem; line-height: 1.2; white-space: nowrap;">
                          • ${timeStr}
                        </span>
                      ` : ''}
                    </div>

                    <div style="font-size: 0.70rem; color: #94a3b8; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                      <span style="color: #c084fc; font-weight: 600;">${serviceName}</span>
                      ${stylistName ? `<span style="color: #64748b;"> • ${stylistName}</span>` : ''}
                      ${price > 0 ? `<span style="color: #fbbf24;"> • ₹${price}</span>` : ''}
                    </div>
                  </div>
                </div>

                <!-- Right: Status Badge / Action -->
                <div style="flex-shrink: 0;">
                  ${statusBadge}
                </div>

              </div>
            `;
          }).join('')}
        </div>

      </div>
    `;
  }


  /**
   * SECTION 4: STAFF SUMMARY (EXECUTIVE FLOOR OVERVIEW)
   * Executive front-desk staff summary:
   * - Total Staff
   * - Available / Free (Ready for walk-in)
   * - Busy / In Chair (Actively serving)
   * - On Break (Lunch / routine break)
   * - Off Duty / Leave (Absence or weekly off)
   * - Visual floor distribution progress bar
   * - Direct 1-click link to full Stylists roster tab
   */
  static renderStaffSummary(staffList = [], todayAppointments = [], todayClosure = null, selectedDate = null, precomputedStaffSummary = null) {
    let totalStaff = 0;
    let availableCount = 0;
    let inChairCount = 0;
    let onBreakCount = 0;
    let offDutyCount = 0;
    let freePct = 0;
    let busyPct = 0;
    let breakPct = 0;
    let offPct = 0;
    let statusHighlight = '';

    if (precomputedStaffSummary && typeof precomputedStaffSummary === 'object' && precomputedStaffSummary.total !== undefined) {
      totalStaff = precomputedStaffSummary.total;
      availableCount = precomputedStaffSummary.free;
      inChairCount = precomputedStaffSummary.inChair;
      onBreakCount = precomputedStaffSummary.onBreak;
      offDutyCount = precomputedStaffSummary.offDuty;
      freePct = precomputedStaffSummary.freePct;
      busyPct = precomputedStaffSummary.busyPct;
      breakPct = precomputedStaffSummary.breakPct;
      offPct = precomputedStaffSummary.offPct;
      statusHighlight = precomputedStaffSummary.highlight || '';
    } else {
      const todayDateIso = (selectedDate || new Date().toISOString().split('T')[0]);
      const now = new Date();
      const curHour = String(now.getHours()).padStart(2, '0');
      const curMin = String(now.getMinutes()).padStart(2, '0');
      const curTime = `${curHour}:${curMin}`;
      const dayNames = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
      const currentDay = dayNames[now.getDay()];

      totalStaff = (staffList || []).length;

      (staffList || []).forEach((st) => {
        // 1. Off Duty / Leave / Closed
        const isAbsent = (st.absences || []).some((ab) => {
          if (ab.status !== 'ACTIVE') return false;
          const s = (ab.startDate || '').split('T')[0];
          const e = (ab.endDate || s).split('T')[0];
          return todayDateIso >= s && todayDateIso <= e;
        });

        const isOffDay = (st.workingHours || []).some((wh) => {
          return wh.dayOfWeek === currentDay && (wh.isClosed || wh.isOff || wh.isWorking === false);
        });

        if (
          todayClosure ||
          isAbsent ||
          st.status === 'INACTIVE' ||
          st.operationalStatus === 'ON_LEAVE' ||
          st.operationalStatus === 'WEEKLY_OFF' ||
          st.operationalStatus === 'SALON_OFF' ||
          isOffDay
        ) {
          offDutyCount++;
          return;
        }

        // 2. In Chair / Busy
        const activeAppt = (todayAppointments || []).find((a) => {
          const isThisStaff = (a.staff?.id || a.staffId) === st.id;
          const inService = a.status === 'SEATED_IN_CHAIR' || a.status === 'IN_SERVICE';
          return isThisStaff && inService;
        });

        if (activeAppt || st.operationalStatus === 'WORKING') {
          inChairCount++;
          return;
        }

        const isBreak = st.operationalStatus === 'ON_BREAK' || (Array.isArray(st.breaks) && st.breaks.some((b) => {
          if (Array.isArray(b.days) ? !b.days.includes(currentDay) : (b.dayOfWeek && b.dayOfWeek !== currentDay)) return false;
          return b.startTime && b.endTime && curTime >= b.startTime && curTime <= b.endTime;
        }));

        if (isBreak) {
          onBreakCount++;
          return;
        }

        // 4. Available (Free)
        availableCount++;
      });

      freePct = totalStaff > 0 ? Math.round((availableCount / totalStaff) * 100) : 0;
      busyPct = totalStaff > 0 ? Math.round((inChairCount / totalStaff) * 100) : 0;
      breakPct = totalStaff > 0 ? Math.round((onBreakCount / totalStaff) * 100) : 0;
      offPct = totalStaff > 0 ? Math.max(0, 100 - freePct - busyPct - breakPct) : 0;

      if (totalStaff === 0) {
        statusHighlight = 'No specialists registered yet. Click "Manage Staff" to add team members.';
      } else if (availableCount > 0) {
        statusHighlight = `<span style="color: #34d399; font-weight: 700;">🟢 ${availableCount} of ${totalStaff} specialists</span> are free and ready for walk-in clients right now.`;
      } else if (inChairCount > 0) {
        statusHighlight = `<span style="color: #c084fc; font-weight: 700;">🟣 All on-duty specialists</span> are currently seated with clients in chair.`;
      } else {
        statusHighlight = `<span style="color: #94a3b8; font-weight: 700;">⚪ No specialists on floor</span> at this moment (all off duty or on scheduled leave).`;
      }
    }

    return `
      <div id="home-floor-radar-section" class="glass-panel" style="background: rgba(22, 17, 30, 0.85); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 14px; padding: 12px 16px;">
        
        <!-- COMPACT HEADER -->
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
          <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0;">
            ${Icons.users({ size: 16, color: '#38bdf8' })}
            <span style="font-size: 0.86rem; font-weight: 800; color: #fff; letter-spacing: -0.01em; white-space: nowrap;">Staff Summary</span>
            <span style="font-size: 0.66rem; font-weight: 700; color: #38bdf8; background: rgba(56, 189, 248, 0.12); border: 1px solid rgba(56, 189, 248, 0.25); padding: 1px 7px; border-radius: 6px; white-space: nowrap;">
              ${totalStaff}
            </span>
          </div>

          <button type="button" class="btn-home-manage-staff" id="btn-home-manage-staff" style="background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.12); color: #fff; font-size: 0.70rem; font-weight: 700; padding: 4px 10px; border-radius: 6px; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; flex-shrink: 0; transition: all 0.15s ease;">
            <span>Manage Staff</span>
            <span style="font-size: 0.76rem;">→</span>
          </button>
        </div>

        <!-- 5-COLUMN COMPACT METRIC ROW -->
        <div style="display: grid; grid-template-columns: repeat(5, 1fr); gap: 5px; margin: 10px 0 8px 0;">
          
          <!-- 1. TOTAL -->
          <div style="background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 8px; padding: 6px 2px; text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 48px;">
            <div style="font-size: 1.15rem; font-weight: 800; color: #fff; line-height: 1;">
              ${totalStaff}
            </div>
            <div style="font-size: 0.58rem; font-weight: 700; color: #94a3b8; text-transform: uppercase; margin-top: 4px; white-space: nowrap;">
              Total
            </div>
          </div>

          <!-- 2. AVAILABLE / FREE -->
          <div style="background: rgba(16, 185, 129, 0.06); border: 1px solid rgba(16, 185, 129, 0.25); border-radius: 8px; padding: 6px 2px; text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 48px;">
            <div style="font-size: 1.15rem; font-weight: 800; color: #34d399; line-height: 1;">
              ${availableCount}
            </div>
            <div style="font-size: 0.58rem; font-weight: 700; color: #34d399; text-transform: uppercase; margin-top: 4px; white-space: nowrap;">
              Free
            </div>
          </div>

          <!-- 3. BUSY / IN CHAIR -->
          <div style="background: rgba(168, 85, 247, 0.06); border: 1px solid rgba(168, 85, 247, 0.25); border-radius: 8px; padding: 6px 2px; text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 48px;">
            <div style="font-size: 1.15rem; font-weight: 800; color: #c084fc; line-height: 1;">
              ${inChairCount}
            </div>
            <div style="font-size: 0.58rem; font-weight: 700; color: #c084fc; text-transform: uppercase; margin-top: 4px; white-space: nowrap;">
              In Chair
            </div>
          </div>

          <!-- 4. ON BREAK -->
          <div style="background: rgba(245, 158, 11, 0.06); border: 1px solid rgba(245, 158, 11, 0.25); border-radius: 8px; padding: 6px 2px; text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 48px;">
            <div style="font-size: 1.15rem; font-weight: 800; color: #fbbf24; line-height: 1;">
              ${onBreakCount}
            </div>
            <div style="font-size: 0.58rem; font-weight: 700; color: #fbbf24; text-transform: uppercase; margin-top: 4px; white-space: nowrap;">
              Break
            </div>
          </div>

          <!-- 5. OFF DUTY -->
          <div style="background: rgba(148, 163, 184, 0.06); border: 1px solid rgba(148, 163, 184, 0.18); border-radius: 8px; padding: 6px 2px; text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 48px;">
            <div style="font-size: 1.15rem; font-weight: 800; color: #94a3b8; line-height: 1;">
              ${offDutyCount}
            </div>
            <div style="font-size: 0.58rem; font-weight: 700; color: #94a3b8; text-transform: uppercase; margin-top: 4px; white-space: nowrap;">
              Off
            </div>
          </div>

        </div>

        <!-- SLIM FLOOR COVERAGE BAR & STATUS -->
        ${totalStaff > 0 ? `
          <div style="display: flex; height: 4px; border-radius: 999px; overflow: hidden; background: rgba(255,255,255,0.06); margin-top: 6px;">
            <div style="width: ${freePct}%; background: #10b981;" title="${availableCount} Free (${freePct}%)"></div>
            <div style="width: ${busyPct}%; background: #a855f7;" title="${inChairCount} In Chair (${busyPct}%)"></div>
            <div style="width: ${breakPct}%; background: #f59e0b;" title="${onBreakCount} Break (${breakPct}%)"></div>
            <div style="width: ${offPct}%; background: #64748b;" title="${offDutyCount} Off Duty (${offPct}%)"></div>
          </div>

          <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 6px; font-size: 0.68rem; gap: 6px;">
            <span style="color: #94a3b8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
              ${availableCount > 0 ? `🟢 <strong style="color:#fff;">${availableCount}</strong> available for walk-ins` : 'All specialists currently busy'}
            </span>
            <span style="color: #34d399; font-weight: 700; white-space: nowrap; flex-shrink: 0;">
              ${freePct}% Ready
            </span>
          </div>
        ` : `
          <div style="font-size: 0.70rem; color: #64748b; text-align: center; padding: 4px 0;">
            No specialists added yet. Tap "Manage Staff" to add team.
          </div>
        `}

      </div>
    `;
  }

  /**
   * SECTION 5: SERVICES SUMMARY (MENU & CATALOG OVERVIEW)
   * Front-desk operational overview of salon services:
   * - Total Services Count
   * - Active Categories Count
   * - Price Range (Min - Max) & Average Price
   * - Average Session Duration
   * - Category badge breakdown
   * - 1-Click link to full Service Menu tab
   */
  static renderServicesSummary(servicesList = [], categoriesList = [], precomputedServicesSummary = null) {
    const services = Array.isArray(servicesList) ? servicesList : [];
    let totalServices = 0;
    let activeCount = 0;
    let totalCategories = 0;
    let minPrice = 0;
    let maxPrice = 0;
    let avgPrice = 0;
    let avgDuration = 30;
    const catMap = {};

    if (precomputedServicesSummary && typeof precomputedServicesSummary === 'object' && precomputedServicesSummary.activeCount !== undefined) {
      activeCount = precomputedServicesSummary.activeCount;
      totalServices = precomputedServicesSummary.activeCount;
      totalCategories = precomputedServicesSummary.totalCategories;
      avgPrice = precomputedServicesSummary.avgTicket;
      avgDuration = precomputedServicesSummary.avgDurationMinutes;
      minPrice = precomputedServicesSummary.minPrice || 0;
      maxPrice = precomputedServicesSummary.maxPrice || 0;
      (precomputedServicesSummary.categories || []).forEach((c) => {
        catMap[c.name] = c.count;
      });
    } else {
      const activeServices = services.filter((s) => s.status !== 'INACTIVE');
      totalServices = services.length;
      activeCount = activeServices.length;

      activeServices.forEach((s) => {
        const catName = (s.category || 'General').trim();
        catMap[catName] = (catMap[catName] || 0) + 1;
      });

      const distinctCatsFallback = Object.keys(catMap);
      totalCategories = Math.max(distinctCatsFallback.length, (categoriesList || []).length);

      const prices = activeServices.map((s) => Number(s.price || 0)).filter((p) => p > 0);
      minPrice = prices.length > 0 ? Math.min(...prices) : 0;
      maxPrice = prices.length > 0 ? Math.max(...prices) : 0;
      avgPrice = prices.length > 0 ? Math.round(prices.reduce((a, b) => a + b, 0) / prices.length) : 0;

      const durations = activeServices.map((s) => Number(s.durationMinutes || s.duration || 0)).filter((d) => d > 0);
      avgDuration = durations.length > 0 ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : 30;
    }

    const distinctCats = Object.keys(catMap);

    return `
      <div id="home-services-summary-section" class="glass-panel" style="background: rgba(22, 17, 30, 0.85); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 14px; padding: 12px 16px;">
        
        <!-- COMPACT HEADER -->
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
          <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0;">
            ${Icons.scissors({ size: 16, color: '#f43f5e' })}
            <span style="font-size: 0.86rem; font-weight: 800; color: #fff; letter-spacing: -0.01em; white-space: nowrap;">Services Summary</span>
            <span style="font-size: 0.66rem; font-weight: 700; color: #f43f5e; background: rgba(244, 63, 94, 0.12); border: 1px solid rgba(244, 63, 94, 0.25); padding: 1px 7px; border-radius: 6px; white-space: nowrap;">
              ${totalServices}
            </span>
          </div>

          <button type="button" class="btn-home-manage-services" id="btn-home-manage-services" style="background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.12); color: #fff; font-size: 0.70rem; font-weight: 700; padding: 4px 10px; border-radius: 6px; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; flex-shrink: 0; transition: all 0.15s ease;">
            <span>Manage Menu</span>
            <span style="font-size: 0.76rem;">→</span>
          </button>
        </div>

        <!-- 4-COLUMN COMPACT METRIC ROW -->
        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin: 10px 0 8px 0;">
          
          <!-- 1. ACTIVE SERVICES -->
          <div style="background: rgba(244, 63, 94, 0.05); border: 1px solid rgba(244, 63, 94, 0.22); border-radius: 8px; padding: 6px 2px; text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 48px;">
            <div style="font-size: 1.15rem; font-weight: 800; color: #fb7185; line-height: 1;">
              ${activeCount}
            </div>
            <div style="font-size: 0.58rem; font-weight: 700; color: #fb7185; text-transform: uppercase; margin-top: 4px; white-space: nowrap;">
              Active
            </div>
          </div>

          <!-- 2. CATEGORIES -->
          <div style="background: rgba(129, 140, 248, 0.05); border: 1px solid rgba(129, 140, 248, 0.22); border-radius: 8px; padding: 6px 2px; text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 48px;">
            <div style="font-size: 1.15rem; font-weight: 800; color: #a5b4fc; line-height: 1;">
              ${totalCategories}
            </div>
            <div style="font-size: 0.55rem; font-weight: 700; color: #a5b4fc; text-transform: uppercase; margin-top: 4px; white-space: nowrap; letter-spacing: 0.01em;">
              Categories
            </div>
          </div>

          <!-- 3. PRICE RANGE -->
          <div style="background: rgba(16, 185, 129, 0.05); border: 1px solid rgba(16, 185, 129, 0.22); border-radius: 8px; padding: 6px 2px; text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 48px;" title="Range: ₹${minPrice} - ₹${maxPrice}">
            <div style="font-size: 1.10rem; font-weight: 800; color: #34d399; line-height: 1; white-space: nowrap;">
              ₹${avgPrice}
            </div>
            <div style="font-size: 0.58rem; font-weight: 700; color: #34d399; text-transform: uppercase; margin-top: 4px; white-space: nowrap;">
              Avg Ticket
            </div>
          </div>

          <!-- 4. AVG DURATION -->
          <div style="background: rgba(245, 158, 11, 0.05); border: 1px solid rgba(245, 158, 11, 0.22); border-radius: 8px; padding: 6px 2px; text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 48px;">
            <div style="font-size: 1.15rem; font-weight: 800; color: #fbbf24; line-height: 1;">
              ${avgDuration}m
            </div>
            <div style="font-size: 0.58rem; font-weight: 700; color: #fbbf24; text-transform: uppercase; margin-top: 4px; white-space: nowrap;">
              Avg Time
            </div>
          </div>

        </div>

        <!-- CATEGORIES CLEAN WRAPPING STRIP -->
        ${distinctCats.length > 0 ? `
          <div style="margin-top: 10px; padding-top: 9px; border-top: 1px solid rgba(255, 255, 255, 0.06);">
            <div style="display: flex; align-items: center; flex-wrap: wrap; gap: 6px; padding: 1px 0;">
              <span style="font-size: 0.60rem; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; white-space: nowrap; flex-shrink: 0;">
                Categories:
              </span>
              ${distinctCats.map((cat) => `
                <span style="display: inline-flex; align-items: center; gap: 4px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 6px; padding: 2px 7px; font-size: 0.68rem; color: #cbd5e1; white-space: nowrap;">
                  <span>${cat}</span>
                  <span style="background: rgba(244, 63, 94, 0.16); color: #fb7185; font-weight: 700; padding: 0 4px; border-radius: 4px; font-size: 0.60rem;">${catMap[cat]}</span>
                </span>
              `).join('')}
            </div>
          </div>
        ` : `
          <div style="font-size: 0.70rem; color: #64748b; text-align: center; padding: 4px 0;">
            No service categories configured yet.
          </div>
        `}

      </div>
    `;
  }

  /**
   * Backwards-compatible alias for renderFloorRadar
   */
  static renderFloorRadar(staffList = [], todayAppointments = [], todayClosure = null, selectedDate = null) {
    return this.renderStaffSummary(staffList, todayAppointments, todayClosure, selectedDate);
  }

  /**
   * SECTION 5: RECEPTION FAST ACTION COMMAND LAUNCHPAD
   * 4 Bento tiles for instant floor actions:
   * - Fast Walk-In: Register client in 10s and assign chair
   * - Booking QR Poster: Printable acrylic counter standee
   * - Chair Queue: Real-time operational timeline
   * - Share Booking Link: Instant copy for Instagram bio & WhatsApp
   */
  static renderQuickActions(profile = {}, todayAppointments = []) {
    const queueCount = (todayAppointments || []).length;

    return `
      <div class="glass-panel" style="background: rgba(22, 17, 30, 0.85); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 16px; padding: 18px 20px;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px;">
          <div style="display: flex; align-items: center; gap: 8px;">
            ${Icons.zap({ size: 16, color: '#fbbf24' })}
            <span style="font-size: 0.86rem; font-weight: 800; color: #fff; letter-spacing: -0.01em;">Fast Reception Actions</span>
          </div>
          <span style="font-size: 0.70rem; color: #94a3b8; font-weight: 600;">Instant Store Operations</span>
        </div>

        <div class="action-tiles-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px;">
          
          <!-- Tile 1: Booking QR Poster -->
          <div class="action-tile" id="card-action-qr" style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); border-radius: 14px; padding: 14px; cursor: pointer; transition: all 0.2s ease;">
            <div class="action-tile-icon" style="background: rgba(16, 185, 129, 0.15); border: 1px solid rgba(16, 185, 129, 0.3); width: 36px; height: 36px; border-radius: 10px; display: flex; align-items: center; justify-content: center; margin-bottom: 8px;">
              ${Icons.qrCode({ size: 18, color: '#34d399' })}
            </div>
            <div class="action-tile-title" style="font-weight: 700; font-size: 0.88rem; color: #fff;">Booking QR Standee</div>
            <div class="action-tile-desc" style="font-size: 0.72rem; color: #94a3b8; margin-top: 2px;">Print QR standee for salon counter</div>
          </div>

          <!-- Tile 3: Live Queue -->
          <div class="action-tile" id="card-action-queue" style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); border-radius: 14px; padding: 14px; cursor: pointer; transition: all 0.2s ease;">
            <div class="action-tile-icon" style="background: rgba(168, 85, 247, 0.15); border: 1px solid rgba(168, 85, 247, 0.3); width: 36px; height: 36px; border-radius: 10px; display: flex; align-items: center; justify-content: center; margin-bottom: 8px;">
              ${Icons.clock({ size: 18, color: '#c084fc' })}
            </div>
            <div class="action-tile-title" style="font-weight: 700; font-size: 0.88rem; color: #fff;">Full Queue (${queueCount})</div>
            <div class="action-tile-desc" style="font-size: 0.72rem; color: #94a3b8; margin-top: 2px;">Manage station timers & client ETA</div>
          </div>

          <!-- Tile 4: Share Link -->
          <div class="action-tile" id="card-action-copy" style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); border-radius: 14px; padding: 14px; cursor: pointer; transition: all 0.2s ease;">
            <div class="action-tile-icon" style="background: rgba(14, 165, 233, 0.15); border: 1px solid rgba(14, 165, 233, 0.3); width: 36px; height: 36px; border-radius: 10px; display: flex; align-items: center; justify-content: center; margin-bottom: 8px;">
              ${Icons.copy({ size: 18, color: '#38bdf8' })}
            </div>
            <div class="action-tile-title" style="font-weight: 700; font-size: 0.88rem; color: #fff;">Share Booking Link</div>
            <div class="action-tile-desc" style="font-size: 0.72rem; color: #94a3b8; margin-top: 2px;">Copy URL for Instagram & Google Maps</div>
          </div>

        </div>
      </div>
    `;
  }

  /**
   * SECTION 6: WHATSAPP BOT & META MONTHLY FREE QUOTA TRACKER
   * Tracks the official Meta 1,000 free customer conversation sessions per month.
   */
  static renderWhatsAppQuotaCard(quota = {}) {
    const limit = quota?.limit || 1000;
    const used = quota?.used || 0;
    const remaining = quota?.remaining !== undefined ? quota.remaining : Math.max(0, limit - used);
    const percentUsed = quota?.percentUsed || Math.min(100, Math.round((used / limit) * 100));
    const resetsOn = quota?.resetsOn || '1st of next month';

    const barColor = percentUsed >= 90
      ? 'linear-gradient(90deg, #f43f5e, #fb7185)'
      : percentUsed >= 75
      ? 'linear-gradient(90deg, #f59e0b, #fbbf24)'
      : 'linear-gradient(90deg, #10b981, #34d399)';

    return `
      <div class="glass-panel" style="background: linear-gradient(135deg, rgba(37,211,102,0.06) 0%, rgba(18, 14, 25, 0.9) 100%); border: 1px solid rgba(37,211,102,0.22); border-radius: 16px; padding: 18px 20px;">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 12px;">
          <div style="display: flex; align-items: center; gap: 12px;">
            <div style="width: 40px; height: 40px; border-radius: 10px; background: rgba(37,211,102,0.15); border: 1px solid rgba(37,211,102,0.3); display: flex; align-items: center; justify-content: center; font-size: 1.25rem;">
              💬
            </div>
            <div>
              <div style="font-weight: 800; font-size: 0.95rem; color: #fff; letter-spacing: -0.01em;">WhatsApp Automation Engine</div>
              <div style="font-size: 0.74rem; color: #94a3b8;">1,000 free customer booking sessions included every month by Meta</div>
            </div>
          </div>
          <span style="background: rgba(37,211,102,0.15); border: 1px solid rgba(37,211,102,0.3); color: #34d399; font-size: 0.72rem; font-weight: 700; padding: 4px 10px; border-radius: 9999px;">
            ${remaining} Free Sessions Left
          </span>
        </div>

        <!-- Quota Progress Bar -->
        <div style="width: 100%; height: 6px; background: rgba(255, 255, 255, 0.08); border-radius: 6px; overflow: hidden; margin-bottom: 10px;">
          <div style="width: ${Math.max(2, percentUsed)}%; height: 100%; background: ${barColor}; border-radius: 6px; transition: width 0.4s ease;"></div>
        </div>

        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 0.74rem; color: #94a3b8; flex-wrap: wrap; gap: 8px;">
          <div>
            <strong style="color: #fff;">${used}</strong> / ${limit} sessions used this month (${percentUsed}%)
          </div>
          <div style="display: flex; align-items: center; gap: 6px;">
            <span style="color: #34d399;">●</span>
            <span>Resets on <strong style="color: #cbd5e1;">${resetsOn}</strong></span>
          </div>
        </div>
      </div>
    `;
  }
}
