/**
 * SERVICE DETAIL CONTROLLER (ServiceDetailManager)
 *
 * Manages selected service state and delegates detail-page actions
 * (Back to Services, Edit, Delete, and Stylist profile navigation).
 */
import { ServiceDetailView } from './service-detail-view.js';

export class ServiceDetailManager {
  constructor(dashboardContext) {
    this.ctx = dashboardContext;
    this.selectedServiceId = null;
  }

  setService(serviceId) {
    this.selectedServiceId = serviceId || null;
    this.ctx.selectedServiceId = this.selectedServiceId;
  }

  getActiveService() {
    if (!this.selectedServiceId) return null;
    return (this.ctx.servicesList || []).find(
      (s) => String(s.id) === String(this.selectedServiceId),
    ) || null;
  }

  render() {
    const service = this.getActiveService();
    if (!service) {
      this.setService(null);
      return null;
    }
    return ServiceDetailView.render(this.ctx, service);
  }

  attachListeners(container) {
    if (!container) return;
    const service = this.getActiveService();
    if (!service) return;

    container.querySelector('#btn-back-to-services')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.setService(null);
      this.ctx.render();
    });

    const openEdit = (e) => {
      e.preventDefault();
      this.ctx.showEditServiceModal?.(service);
    };

    container.querySelector('#btn-detail-edit-service')?.addEventListener('click', openEdit);
    container.querySelector('#btn-detail-assign-staff')?.addEventListener('click', openEdit);
    container.querySelector('#btn-detail-empty-assign')?.addEventListener('click', openEdit);

    container.querySelector('#btn-detail-delete-service')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.ctx.showDeleteServiceModal?.(service.id, service.name);
    });

    container.querySelectorAll('.svc-detail-stylist-row[data-staff-id]').forEach((row) => {
      row.addEventListener('click', (e) => {
        e.preventDefault();
        const staffId = row.getAttribute('data-staff-id');
        if (staffId && this.ctx.staffManager) {
          this.setService(null);
          this.ctx.staffManager.setStaff(staffId, 'overview');
          this.ctx.switchTab('staff');
        }
      });
    });
  }
}

