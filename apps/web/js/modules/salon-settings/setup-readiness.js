/**
 * Pure operational readiness & shell synchronization helpers for SalonDashboard.
 * Keeps initial setup checklist (0/2 -> 1/2 -> 2/2), LIVE/INACTIVE/OFFLINE badges,
 * and #setup-required-banner synchronized in real time across mutations, SSE, and reloads.
 */

export function computeOperationalReadiness({
  salonProfile = {},
  staffList = [],
  servicesList = [],
  hasLoadedStoreData = false,
  todayClosure = null,
} = {}) {
  const safeStaff = Array.isArray(staffList) ? staffList : [];
  const safeServices = Array.isArray(servicesList) ? servicesList : [];

  const activeStaffCount = hasLoadedStoreData
    ? safeStaff.filter((s) => !s?.status || s.status === 'ACTIVE').length
    : (salonProfile?._count?.stylists !== undefined
      ? salonProfile._count.stylists
      : safeStaff.filter((s) => !s?.status || s.status === 'ACTIVE').length);

  const activeServiceCount = hasLoadedStoreData
    ? safeServices.filter((s) => !s?.status || s.status === 'ACTIVE').length
    : (salonProfile?._count?.services !== undefined
      ? salonProfile._count.services
      : safeServices.filter((s) => !s?.status || s.status === 'ACTIVE').length);

  const rawStatus = salonProfile?.status;
  const isDeactivated = rawStatus === 'DEACTIVATED';
  const isSuspended = rawStatus === 'SUSPENDED';

  let derivedStatus = rawStatus || 'INACTIVE';
  if (isDeactivated) {
    derivedStatus = 'DEACTIVATED';
  } else if (isSuspended) {
    derivedStatus = 'SUSPENDED';
  } else if (hasLoadedStoreData) {
    derivedStatus = activeStaffCount >= 1 && activeServiceCount >= 1 ? 'ACTIVE' : 'INACTIVE';
  }

  const isInactive = derivedStatus === 'INACTIVE' || derivedStatus === 'SUSPENDED';
  const isSetupRequired = !isDeactivated && (
    isInactive || (derivedStatus !== 'ACTIVE' && (activeStaffCount === 0 || activeServiceCount === 0))
  );

  const isClosedToday = !!todayClosure;

  let badgeBg = 'rgba(16,185,129,0.2)';
  let badgeBorder = 'rgba(16,185,129,0.4)';
  let badgeColor = '#34d399';
  let badgeText = 'LIVE';
  let indicatorState = 'live';
  let indicatorTitle = 'Real-Time Connected';

  if (isClosedToday) {
    badgeBg = 'rgba(239, 68, 68, 0.2)';
    badgeBorder = 'rgba(239, 68, 68, 0.4)';
    badgeColor = '#f87171';
    badgeText = todayClosure.closureType === 'HOLIDAY' ? '🌴 HOLIDAY' : '🚨 STORE CLOSED';
    indicatorState = 'offline';
    indicatorTitle = 'Offline';
  } else if (isDeactivated) {
    badgeBg = 'rgba(100,116,139,0.2)';
    badgeBorder = 'rgba(100,116,139,0.4)';
    badgeColor = '#94a3b8';
    badgeText = 'OFFLINE';
    indicatorState = 'offline';
    indicatorTitle = 'Offline';
  } else if (isSetupRequired || isInactive) {
    badgeBg = 'rgba(245,158,11,0.2)';
    badgeBorder = 'rgba(245,158,11,0.4)';
    badgeColor = '#fbbf24';
    badgeText = 'INACTIVE';
    indicatorState = 'inactive';
    indicatorTitle = 'Store Inactive (Setup Required)';
  }

  return {
    stylistCount: activeStaffCount,
    serviceCount: activeServiceCount,
    readySteps: (activeStaffCount >= 1 ? 1 : 0) + (activeServiceCount >= 1 ? 1 : 0),
    derivedStatus,
    isDeactivated,
    isSuspended,
    isInactive,
    isSetupRequired,
    isClosedToday,
    badgeBg,
    badgeBorder,
    badgeColor,
    badgeText,
    indicatorState,
    indicatorTitle,
  };
}

export function renderSetupBannerMarkup(readiness, icons = {}) {
  if (!readiness?.isSetupRequired) return '';

  const { stylistCount, serviceCount, readySteps } = readiness;
  const sparklesSvg = typeof icons.sparkles === 'function' ? icons.sparkles({ size: 17, color: '#fbbf24' }) : '';
  const checkSvg = typeof icons.check === 'function' ? icons.check({ size: 13 }) : '';
  const plusSvg = typeof icons.plus === 'function' ? icons.plus({ size: 13 }) : '';

  return `
              <div id="setup-required-banner" class="setup-banner">
                <div class="setup-banner__head">
                  <div class="setup-banner__title-group">
                    <div class="setup-banner__icon">
                      ${sparklesSvg}
                    </div>
                    <div class="setup-banner__title-col">
                      <div class="setup-banner__title">Initial Store Setup Required</div>
                      <div class="setup-banner__sub">Add 1 stylist &amp; 1 service to activate live bookings.</div>
                    </div>
                  </div>
                  <span class="setup-banner__pill">
                    ${readySteps}/2 Ready
                  </span>
                </div>

                <div class="setup-banner__steps">
                  <div class="setup-banner__step ${stylistCount >= 1 ? 'is-done' : ''}">
                    <div class="setup-banner__step-info">
                      <span class="setup-banner__dot"></span>
                      <span>Stylists</span>
                      <strong>(${Math.min(stylistCount, 1)}/1)</strong>
                    </div>
                    <button type="button" class="btn ${stylistCount >= 1 ? 'btn-secondary' : 'btn-primary'} btn-sm setup-banner__btn" id="btn-quick-add-staff">
                      ${stylistCount >= 1 ? checkSvg : plusSvg}
                      <span>${stylistCount >= 1 ? 'Added' : 'Add Stylist'}</span>
                    </button>
                  </div>

                  <div class="setup-banner__step ${serviceCount >= 1 ? 'is-done' : ''}">
                    <div class="setup-banner__step-info">
                      <span class="setup-banner__dot"></span>
                      <span>Services</span>
                      <strong>(${Math.min(serviceCount, 1)}/1)</strong>
                    </div>
                    <button type="button" class="btn ${serviceCount >= 1 ? 'btn-secondary' : 'btn-primary'} btn-sm setup-banner__btn" id="btn-quick-add-service">
                      ${serviceCount >= 1 ? checkSvg : plusSvg}
                      <span>${serviceCount >= 1 ? 'Added' : 'Add Service'}</span>
                    </button>
                  </div>
                </div>
              </div>`;
}

export function applyOperationalShellSync(container, readiness, { icons, onAddStaff, onAddService } = {}) {
  if (!container || !readiness) return;

  container.querySelectorAll('.brand-live-indicator').forEach((dotEl) => {
    dotEl.classList.remove('live', 'inactive', 'offline');
    dotEl.classList.add(readiness.indicatorState);
    if (dotEl.hasAttribute('title')) {
      dotEl.setAttribute('title', readiness.indicatorTitle);
    }
  });

  container.querySelectorAll('.q-live-pill').forEach((pillEl) => {
    pillEl.style.background = readiness.badgeBg;
    pillEl.style.borderColor = readiness.badgeBorder;
    const dot = pillEl.querySelector('.q-live-dot');
    if (dot) dot.style.background = readiness.badgeColor;
    const label = pillEl.querySelector('.q-live-label');
    if (label) {
      label.style.color = readiness.badgeColor;
      label.textContent = readiness.badgeText;
    }
  });

  const existingBanner = container.querySelector('#setup-required-banner');
  if (!readiness.isSetupRequired) {
    if (existingBanner) existingBanner.remove();
    return;
  }

  const nextMarkup = renderSetupBannerMarkup(readiness, icons).trim();
  if (!nextMarkup) return;

  let bannerNode = existingBanner;
  if (existingBanner) {
    existingBanner.outerHTML = nextMarkup;
    bannerNode = container.querySelector('#setup-required-banner');
  } else {
    const tabContent = container.querySelector('#tab-content');
    const mainContent = container.querySelector('#main-content');
    if (tabContent && tabContent.parentNode) {
      tabContent.insertAdjacentHTML('beforebegin', nextMarkup);
      bannerNode = container.querySelector('#setup-required-banner');
    } else if (mainContent) {
      mainContent.insertAdjacentHTML('beforeend', nextMarkup);
      bannerNode = container.querySelector('#setup-required-banner');
    }
  }

  if (bannerNode) {
    bannerNode.querySelector('#btn-quick-add-staff')?.addEventListener('click', () => {
      if (typeof onAddStaff === 'function') onAddStaff();
    });
    bannerNode.querySelector('#btn-quick-add-service')?.addEventListener('click', () => {
      if (typeof onAddService === 'function') onAddService();
    });
  }
}

