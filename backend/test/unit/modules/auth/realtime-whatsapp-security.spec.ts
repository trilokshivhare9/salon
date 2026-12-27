import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { AdminRole } from '@prisma/client';
import { WhatsAppController } from '../../../../src/modules/channels/whatsapp/whatsapp.controller';
import { AppointmentsController } from '../../../../src/modules/salon-admin/appointments/appointments.controller';
import { AppointmentEventsService } from '../../../../src/modules/salon-admin/appointments/events/appointment-events.service';
import { SseTicketGuard } from '../../../../src/modules/salon-admin/appointments/guards/sse-ticket.guard';

describe('Realtime SSE Ticket Auth & WhatsApp Tenant Security', () => {
  describe('AppointmentEventsService & AppointmentsController SSE Auth', () => {
    it('issues salon-scoped tickets and rejects missing, tampered, or cross-salon tickets', () => {
      const eventsService = new AppointmentEventsService();
      const { ticket, expiresInSeconds } = eventsService.issueStreamTicket('salon-A', 'adm-1');

      expect(expiresInSeconds).toBe(60);
      expect(eventsService.verifyStreamTicket(ticket, 'salon-A')).toBe(true);
      expect(eventsService.verifyStreamTicket(ticket, 'salon-B')).toBe(false);
      expect(eventsService.verifyStreamTicket(`${ticket}tamper`, 'salon-A')).toBe(false);
      expect(eventsService.verifyStreamTicket(undefined, 'salon-A')).toBe(false);

      const controller = new AppointmentsController(
        {} as any,
        {} as any,
        {} as any,
        eventsService,
      );

      const issued = controller.issueStreamTicket(
        { tenantSalonId: 'salon-A' },
        { id: 'adm-1', role: AdminRole.SALON_OWNER, salonId: 'salon-A' } as any,
        undefined,
      );
      expect(eventsService.verifyStreamTicket(issued.ticket, 'salon-A')).toBe(true);

      const sseGuard = new SseTicketGuard(eventsService);
      const mockSetHeader = jest.fn();
      expect(
        sseGuard.canActivate({
          switchToHttp: () => ({
            getRequest: () => ({ params: { salonId: 'salon-A' }, query: { ticket: issued.ticket } }),
            getResponse: () => ({ headersSent: false, setHeader: mockSetHeader }),
          }),
        } as any),
      ).toBe(true);
      expect(mockSetHeader).toHaveBeenCalledWith('X-Accel-Buffering', 'no');
      expect(() =>
        sseGuard.canActivate({
          switchToHttp: () => ({
            getRequest: () => ({ params: { salonId: 'salon-A' }, query: {} }),
          }),
        } as any),
      ).toThrow(UnauthorizedException);

      expect(() =>
        controller.issueStreamTicket(
          { tenantSalonId: 'salon-A' },
          { id: 'adm-1', role: AdminRole.SALON_OWNER, salonId: 'salon-A' } as any,
          'salon-B',
        ),
      ).toThrow(ForbiddenException);
    });
  });

  describe('WhatsAppController RBAC & Tenant Scoping', () => {
    it('enforces tenant isolation for SALON_OWNER and allows scoped SUPER_ADMIN access', async () => {
      const whatsappServiceMock = {
        getLogs: jest.fn().mockResolvedValue({ total: 0, logs: [] }),
        getSalonWhatsAppStatus: jest.fn().mockResolvedValue({ connected: true }),
      } as any;

      const controller = new WhatsAppController(
        whatsappServiceMock,
        {} as any,
        {} as any,
        {} as any,
      );

      const ownerUser = {
        id: 'adm-1',
        role: AdminRole.SALON_OWNER,
        salonId: 'salon-A',
      } as any;

      await controller.getLogs(ownerUser, undefined, undefined, '25');
      expect(whatsappServiceMock.getLogs).toHaveBeenCalledWith({
        phone: undefined,
        salonId: 'salon-A',
        limit: 25,
      });

      await expect(
        controller.getLogs(ownerUser, undefined, 'salon-B', '25'),
      ).rejects.toThrow(ForbiddenException);

      const superUser = {
        id: 'super-1',
        role: AdminRole.SUPER_ADMIN,
        salonId: null,
      } as any;

      await controller.getLogs(superUser, undefined, 'salon-B', '10');
      expect(whatsappServiceMock.getLogs).toHaveBeenCalledWith({
        phone: undefined,
        salonId: 'salon-B',
        limit: 10,
      });
    });
  });
});
