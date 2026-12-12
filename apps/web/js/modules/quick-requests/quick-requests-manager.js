
/**
 * QUICK BOOKING REQUESTS CONTROLLER (QuickRequestsManager)
 *
 * Manages dedicated page state (channel filter, search query, per-card processing locks)
 * and delegates actions back to the dashboard API orchestrator.
 */
import { QuickRequestsView } from './quick-requests-view.js';

export class QuickRequestsManager {
  constructor(options = {}) {
    this.options = {
      getRequestsPool: options.getRequestsPool || (() => []),
      onAccept: options.onAccept || (async () => { }),
      onReject: options.onReject || (async () => { }),
      onRefresh: options.onRefresh || (async () => { }),
      onBack: options.onBack || (() => { }),
      getBackLabel: options.getBackLabel || (() => 'Dashboard'),
      onViewQueue: options.onViewQueue || (() => { }),
    };

    this.state = {
      filter: 'ALL',
      searchQuery: '',
      processingIds: new Set(),
      isRefreshing: false,
    };
  }

  getPendingRequests() {
    const pool = this.options.getRequestsPool() || [];
    return pool.filter(
      (a) => a.status === 'PENDING_ACCEPTANCE' || (a.source === 'QUICK_BOOK' && a.status === 'PENDING_ACCEPTANCE'),
    );
  }

  getFilteredRequests(allRequests) {
    const q = this.state.searchQuery.trim().toLowerCase();
    return allRequests.filter((req) => {
      if (this.state.filter !== 'ALL' && req.source !== this.state.filter) {
        return false;
      }
      if (!q) return true;
      const clientName = (req.customer?.name || req.customerName || req.salonUser?.fullName || req.user?.name || '').toLowerCase();
      const clientPhone = (req.customer?.phone || req.customerPhone || req.salonUser?.phone || req.user?.phone || '').toLowerCase();
      const serviceName = (
        (Array.isArray(req.services) ? req.services.map((s) => s?.name || s?.service?.name || s?.serviceNameSnapshot || '').join(' ') : '') ||
        req.service?.name ||
        req.serviceName ||
        req.serviceNameSnapshot ||
        ''
      ).toLowerCase();
      const stylistName = (req.stylist?.name || req.staff?.name || '').toLowerCase();
      return (
        clientName.includes(q) ||
        clientPhone.includes(q) ||
        serviceName.includes(q) ||
        stylistName.includes(q)
      );
    });
  }

  getHtml() {
    const allRequests = this.getPendingRequests();
    const filteredRequests = this.getFilteredRequests(allRequests);
    return QuickRequestsView.render({
      allRequests,
      filteredRequests,
      filter: this.state.filter,
      searchQuery: this.state.searchQuery,
      processingIds: this.state.processingIds,
      isRefreshing: this.state.isRefreshing,
      backLabel: this.options.getBackLabel(),
    });
  }

  rerender(container) {
    if (!container) return;
    const searchEl = container.querySelector('#qr-page-search');
    const hadSearchFocus = document.activeElement === searchEl;
    const caretPos = hadSearchFocus && searchEl ? searchEl.selectionStart : null;

    container.innerHTML = this.getHtml();
    this.attachEventListeners(container);

    if (hadSearchFocus) {
      const nextSearch = container.querySelector('#qr-page-search');
      if (nextSearch) {
        nextSearch.focus();
        if (caretPos !== null && typeof nextSearch.setSelectionRange === 'function') {
          nextSearch.setSelectionRange(caretPos, caretPos);
        }
      }
    }
  }

  attachEventListeners(container) {
    if (!container) return;

    // Channel Filter Chips
    container.querySelectorAll('.qr-filter-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        this.state.filter = chip.getAttribute('data-filter') || 'ALL';
        this.rerender(container);
      });
    });

    // Live Search Input
    container.querySelector('#qr-page-search')?.addEventListener('input', (e) => {
      this.state.searchQuery = e.target.value || '';
      this.rerender(container);
    });

    // Reset Filters
    container.querySelector('.btn-qr-reset-filters')?.addEventListener('click', () => {
      this.state.filter = 'ALL';
      this.state.searchQuery = '';
      this.rerender(container);
    });

    // Manual Refresh
    container.querySelector('#btn-qr-page-refresh')?.addEventListener('click', async () => {
      if (this.state.isRefreshing) return;
      this.state.isRefreshing = true;
      this.rerender(container);
      try {
        await this.options.onRefresh();
      } finally {
        this.state.isRefreshing = false;
        this.rerender(container);
      }
    });

    // Back Navigation & Empty State Shortcuts
    container.querySelector('#btn-qr-back')?.addEventListener('click', () => {
      this.options.onBack();
    });
    container.querySelector('#btn-qr-goto-queue')?.addEventListener('click', () => {
      this.options.onViewQueue();
    });

    // Accept Action
    container.querySelectorAll('.btn-qr-accept').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-id');
        if (!id || this.state.processingIds.has(id)) return;
        this.state.processingIds.add(id);
        this.rerender(container);
        try {
          await this.options.onAccept(id);
        } finally {
          this.state.processingIds.delete(id);
          if (document.body.contains(container)) {
            this.rerender(container);
          }
        }
      });
    });

    // Reject Action
    container.querySelectorAll('.btn-qr-reject').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-id');
        if (!id || this.state.processingIds.has(id)) return;
        this.state.processingIds.add(id);
        this.rerender(container);
        try {
          await this.options.onReject(id);
        } finally {
          this.state.processingIds.delete(id);
          if (document.body.contains(container)) {
            this.rerender(container);
          }
        }
      });
    });
  }
}

