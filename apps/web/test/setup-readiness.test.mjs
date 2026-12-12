import assert from 'node:assert/strict';
import {
  computeOperationalReadiness,
  renderSetupBannerMarkup,
  applyOperationalShellSync,
} from '../js/modules/salon-settings/setup-readiness.js';

const mockIcons = {
  sparkles: () => '<svg data-icon="sparkles"></svg>',
  check: () => '<svg data-icon="check"></svg>',
  plus: () => '<svg data-icon="plus"></svg>',
};

// 1. Fresh salon (0/2 Ready -> INACTIVE, banner shown)
const r0 = computeOperationalReadiness({
  salonProfile: { status: 'INACTIVE', _count: { stylists: 0, services: 0 } },
  staffList: [],
  servicesList: [],
  hasLoadedStoreData: true,
});
assert.equal(r0.stylistCount, 0);
assert.equal(r0.serviceCount, 0);
assert.equal(r0.readySteps, 0);
assert.equal(r0.isSetupRequired, true);
assert.equal(r0.badgeText, 'INACTIVE');
assert.equal(r0.indicatorState, 'inactive');
assert.match(renderSetupBannerMarkup(r0, mockIcons), /0\/2 Ready/);

// 2. First stylist added (1/2 Ready -> INACTIVE, Stylist done, Service pending)
const r1 = computeOperationalReadiness({
  salonProfile: { status: 'INACTIVE', _count: { stylists: 0, services: 0 } }, // stale _count ignored once loaded
  staffList: [{ id: 'st-1', status: 'ACTIVE' }],
  servicesList: [],
  hasLoadedStoreData: true,
});
assert.equal(r1.stylistCount, 1);
assert.equal(r1.serviceCount, 0);
assert.equal(r1.readySteps, 1);
assert.equal(r1.isSetupRequired, true);
assert.equal(r1.badgeText, 'INACTIVE');
const banner1 = renderSetupBannerMarkup(r1, mockIcons);
assert.match(banner1, /1\/2 Ready/);
assert.match(banner1, /<span>Added<\/span>/);
assert.match(banner1, /<span>Add Service<\/span>/);

// 3. First service added (2/2 Ready -> immediately flips INACTIVE -> LIVE, banner gone)
const r2 = computeOperationalReadiness({
  salonProfile: { status: 'INACTIVE', _count: { stylists: 1, services: 0 } }, // stale profile before refetch
  staffList: [{ id: 'st-1', status: 'ACTIVE' }],
  servicesList: [{ id: 'svc-1', status: 'ACTIVE' }],
  hasLoadedStoreData: true,
});
assert.equal(r2.stylistCount, 1);
assert.equal(r2.serviceCount, 1);
assert.equal(r2.readySteps, 2);
assert.equal(r2.derivedStatus, 'ACTIVE');
assert.equal(r2.isSetupRequired, false);
assert.equal(r2.badgeText, 'LIVE');
assert.equal(r2.indicatorState, 'live');
assert.equal(renderSetupBannerMarkup(r2, mockIcons), '');

// 4. Last service deleted or marked INACTIVE (2/2 -> 1/2 -> reverts LIVE -> INACTIVE, banner restored)
const r3 = computeOperationalReadiness({
  salonProfile: { status: 'ACTIVE' },
  staffList: [{ id: 'st-1', status: 'ACTIVE' }],
  servicesList: [{ id: 'svc-1', status: 'INACTIVE' }],
  hasLoadedStoreData: true,
});
assert.equal(r3.stylistCount, 1);
assert.equal(r3.serviceCount, 0);
assert.equal(r3.derivedStatus, 'INACTIVE');
assert.equal(r3.isSetupRequired, true);
assert.equal(r3.badgeText, 'INACTIVE');

// 5. Super-Admin DEACTIVATED guard (never auto-promoted even with 1+ stylist & 1+ service)
const rDeactivated = computeOperationalReadiness({
  salonProfile: { status: 'DEACTIVATED' },
  staffList: [{ id: 'st-1', status: 'ACTIVE' }],
  servicesList: [{ id: 'svc-1', status: 'ACTIVE' }],
  hasLoadedStoreData: true,
});
assert.equal(rDeactivated.isDeactivated, true);
assert.equal(rDeactivated.derivedStatus, 'DEACTIVATED');
assert.equal(rDeactivated.isSetupRequired, false);
assert.equal(rDeactivated.badgeText, 'OFFLINE');
assert.equal(rDeactivated.indicatorState, 'offline');

// 6. Store closure override today takes visual priority while preserving counts
const rClosed = computeOperationalReadiness({
  salonProfile: { status: 'ACTIVE' },
  staffList: [{ id: 'st-1', status: 'ACTIVE' }],
  servicesList: [{ id: 'svc-1', status: 'ACTIVE' }],
  hasLoadedStoreData: true,
  todayClosure: { closureType: 'HOLIDAY' },
});
assert.equal(rClosed.isClosedToday, true);
assert.equal(rClosed.badgeText, '🌴 HOLIDAY');
assert.equal(rClosed.indicatorState, 'offline');

// 7. DOM shell sync in-place transitions (banner removed -> banner restored, pill & dot updated)
function makeFakeShell() {
  const dots = [{
    classes: new Set(['brand-live-indicator', 'inactive']),
    attrs: new Map([['title', 'Store Inactive (Setup Required)']]),
    classList: {
      remove: (...cls) => cls.forEach((c) => dots[0].classes.delete(c)),
      add: (...cls) => cls.forEach((c) => dots[0].classes.add(c)),
    },
    hasAttribute: (k) => dots[0].attrs.has(k),
    setAttribute: (k, v) => dots[0].attrs.set(k, v),
  }];
  const dotInner = { style: {} };
  const labelInner = { style: {}, textContent: 'INACTIVE' };
  const pills = [{
    style: {},
    querySelector: (sel) => (sel === '.q-live-dot' ? dotInner : sel === '.q-live-label' ? labelInner : null),
  }];
  let bannerRemoved = false;
  let insertedMarkup = '';
  let clickBound = 0;
  const fakeBanner = {
    remove: () => { bannerRemoved = true; container.banner = null; },
    set outerHTML(html) { insertedMarkup = html; },
    querySelector: (sel) => (sel === '#btn-quick-add-staff' || sel === '#btn-quick-add-service'
      ? { addEventListener: () => { clickBound += 1; } }
      : null),
  };
  const tabContent = {
    parentNode: {},
    insertAdjacentHTML: (_pos, html) => {
      insertedMarkup = html;
      container.banner = fakeBanner;
    },
  };
  const container = {
    banner: fakeBanner,
    querySelectorAll: (sel) => (sel === '.brand-live-indicator' ? dots : sel === '.q-live-pill' ? pills : []),
    querySelector: (sel) => (sel === '#setup-required-banner' ? container.banner : sel === '#tab-content' ? tabContent : null),
  };
  return {
    container,
    get state() {
      return {
        dotClasses: [...dots[0].classes],
        label: labelInner.textContent,
        bannerRemoved,
        hasBanner: Boolean(container.banner),
        insertedMarkup,
        clickBound,
      };
    },
  };
}

const shell = makeFakeShell();
applyOperationalShellSync(shell.container, r2, { icons: mockIcons });
assert.equal(shell.state.label, 'LIVE');
assert.ok(shell.state.dotClasses.includes('live'));
assert.equal(shell.state.bannerRemoved, true);
assert.equal(shell.state.hasBanner, false);

applyOperationalShellSync(shell.container, r3, {
  icons: mockIcons,
  onAddStaff: () => { },
  onAddService: () => { },
});
assert.equal(shell.state.label, 'INACTIVE');
assert.ok(shell.state.dotClasses.includes('inactive'));
assert.equal(shell.state.hasBanner, true);
assert.match(shell.state.insertedMarkup, /1\/2 Ready/);
assert.equal(shell.state.clickBound, 2);

console.log('ALL setup-readiness assertions passed (7/7 scenarios).');

