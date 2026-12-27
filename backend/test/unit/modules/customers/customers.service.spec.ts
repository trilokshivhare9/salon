import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { CustomersService } from '../../../../src/modules/salon-admin/customers/customers.service';
import {
  UpdateCustomerNotesDto,
  UpdateCustomerStrikesDto,
} from '../../../../src/modules/salon-admin/customers/dto/customers.dto';
import { PrismaService } from '../../../../src/database/prisma.service';
import { WhatsAppService } from '../../../../src/modules/channels/whatsapp/whatsapp.service';
import { AppointmentEventsService } from '../../../../src/modules/salon-admin/appointments/events/appointment-events.service';

describe('CustomersService & DTO Validation', () => {
  let service: CustomersService;
  let prisma: any;
  let whatsAppService: any;
  let eventsService: any;

  const salonId = 'salon-1';

  beforeEach(async () => {
    prisma = {
      salonUser: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      appointment: {
        findMany: jest.fn(),
      },
    };

    whatsAppService = {
      invalidateUserCache: jest.fn().mockResolvedValue(undefined),
      canSendForSalon: jest.fn().mockReturnValue(true),
      sendMetaMessage: jest.fn().mockResolvedValue({}),
    };

    eventsService = {
      emitSalonEvent: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CustomersService,
        { provide: PrismaService, useValue: prisma },
        { provide: WhatsAppService, useValue: whatsAppService },
        { provide: AppointmentEventsService, useValue: eventsService },
      ],
    }).compile();

    service = module.get<CustomersService>(CustomersService);
  });

  describe('getCustomers', () => {
    it('batches appointment stats and computes salon summary counts cleanly', async () => {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;

      prisma.salonUser.findMany.mockResolvedValue([
        {
          id: 'su-vip',
          userId: 'u-1',
          salonId,
          status: 'ACTIVE',
          notes: 'Prefers zero fade',
          yearlyNoShowCount: 0,
          lastNoShowDate: null,
          isBookingBlocked: false,
          createdAt: new Date(now - 60 * dayMs),
          user: { name: 'Rohan Verma', phone: '+919826011111', email: null },
        },
        {
          id: 'su-blocked',
          userId: 'u-2',
          salonId,
          status: 'ACTIVE',
          notes: null,
          yearlyNoShowCount: 3,
          lastNoShowDate: new Date(now - 5 * dayMs),
          isBookingBlocked: true,
          createdAt: new Date(now - 30 * dayMs),
          user: { name: 'Siddharth Rao', phone: '+919826022222', email: null },
        },
      ]);

      prisma.appointment.findMany.mockResolvedValue([
        {
          salonUserId: 'su-vip',
          status: 'COMPLETED',
          startAt: new Date(now - 2 * dayMs),
          price: 400,
          serviceNameSnapshot: 'Hair Cut',
          service: { name: 'Hair Cut' },
          stylist: { name: 'Vishnu' },
          services: [
            { serviceNameSnapshot: 'Hair Cut', price: 200, service: { name: 'Hair Cut' } },
            { serviceNameSnapshot: 'Beard Trim', price: 200, service: { name: 'Beard Trim' } },
          ],
        },
        {
          salonUserId: 'su-vip',
          status: 'COMPLETED',
          startAt: new Date(now - 22 * dayMs),
          price: 200,
          serviceNameSnapshot: 'Hair Cut',
          service: { name: 'Hair Cut' },
          stylist: { name: 'Vishnu' },
          services: [],
        },
        {
          salonUserId: 'su-blocked',
          status: 'CANCELLED',
          startAt: new Date(now - 6 * dayMs),
          price: 200,
          serviceNameSnapshot: 'Hair Cut',
          service: { name: 'Hair Cut' },
          stylist: { name: 'Aman' },
          services: [],
        },
      ]);

      const res = await service.getCustomers(salonId, {
        segment: 'REPEAT',
        sort: 'SPEND',
        page: 1,
        limit: 20,
      });

      expect(prisma.appointment.findMany).toHaveBeenCalledTimes(1);
      expect(res.data).toHaveLength(1);
      expect(res.data[0].id).toBe('su-vip');
      expect(res.data[0].stats).toMatchObject({
        completedVisits: 2,
        totalSpend: 600,
        avgTicket: 300,
        avgVisitGapDays: 20,
        topService: 'Hair Cut',
        topStylist: 'Vishnu',
      });
      expect(res.meta.summary).toEqual({
        allCount: 2,
        vipCount: 0,
        repeatCount: 1,
        attentionCount: 0,
        blockedCount: 1,
      });
    });
  });

  describe('getCustomerById', () => {
    it('computes lifetime stats across all appointments even when history page is capped', async () => {
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;

      prisma.salonUser.findFirst.mockResolvedValue({
        id: 'su-1',
        userId: 'u-1',
        salonId,
        status: 'ACTIVE',
        notes: 'Uses mild shampoo',
        yearlyNoShowCount: 0,
        lastNoShowDate: null,
        isBookingBlocked: false,
        createdAt: new Date(now - 40 * dayMs),
        user: { name: 'Trilok Shivhare', phone: '+917747032315', email: null },
      });

      prisma.appointment.findMany.mockResolvedValue([
        {
          id: 'appt-active',
          status: 'SEATED_IN_CHAIR',
          startAt: new Date(now + 10 * 60 * 1000),
          price: 400,
          serviceNameSnapshot: 'Hair Cut',
          service: { id: 's1', name: 'Hair Cut', durationMinutes: 45, price: 200 },
          stylist: { id: 'st1', name: 'Trilok' },
          services: [
            { serviceNameSnapshot: 'Hair Cut', price: 200, service: { id: 's1', name: 'Hair Cut' } },
            { serviceNameSnapshot: 'Hair Cut', price: 200, service: { id: 's1', name: 'Hair Cut' } },
          ],
        },
        {
          id: 'appt-done-1',
          status: 'COMPLETED',
          startAt: new Date(now - 10 * dayMs),
          price: 500,
          serviceNameSnapshot: 'Color',
          service: { id: 's2', name: 'Color', durationMinutes: 60, price: 500 },
          stylist: { id: 'st1', name: 'Trilok' },
          services: [{ serviceNameSnapshot: 'Color', price: 500, service: { id: 's2', name: 'Color' } }],
        },
        {
          id: 'appt-done-2',
          status: 'COMPLETED',
          startAt: new Date(now - 25 * dayMs),
          price: 200,
          serviceNameSnapshot: 'Hair Cut',
          service: { id: 's1', name: 'Hair Cut', durationMinutes: 45, price: 200 },
          stylist: { id: 'st1', name: 'Trilok' },
          services: [{ serviceNameSnapshot: 'Hair Cut', price: 200, service: { id: 's1', name: 'Hair Cut' } }],
        },
      ]);

      const detail = await service.getCustomerById(salonId, 'su-1', {
        appointmentsPage: 1,
        appointmentsLimit: 1,
      });

      expect(detail.appointments).toHaveLength(1);
      expect(detail.appointmentsMeta).toEqual({
        total: 3,
        page: 1,
        limit: 1,
        totalPages: 3,
      });
      expect(detail.stats).toMatchObject({
        completedVisits: 2,
        upcomingVisits: 1,
        totalSpend: 700,
        avgTicket: 350,
        topStylist: 'Trilok',
      });
      expect(detail.topServices).toEqual([
        { name: 'Color', count: 1, spend: 500 },
        { name: 'Hair Cut', count: 1, spend: 200 },
      ]);
    });

    it('throws NotFoundException when client does not exist in salon', async () => {
      prisma.salonUser.findFirst.mockResolvedValue(null);
      await expect(service.getCustomerById(salonId, 'missing')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('updateCustomerNotes', () => {
    it('trims and persists reception notes to salon_users and emits SSE', async () => {
      prisma.salonUser.findFirst.mockResolvedValue({
        id: 'su-1',
        userId: 'u-1',
        salonId,
      });
      prisma.salonUser.update.mockResolvedValue({
        id: 'su-1',
        userId: 'u-1',
        salonId,
        notes: 'Prefers scissor trim',
      });

      const res = await service.updateCustomerNotes(
        salonId,
        'su-1',
        '  Prefers scissor trim  ',
      );

      expect(prisma.salonUser.update).toHaveBeenCalledWith({
        where: { id: 'su-1' },
        data: { notes: 'Prefers scissor trim' },
      });
      expect(eventsService.emitSalonEvent).toHaveBeenCalledWith(
        salonId,
        'CUSTOMER_UPDATED',
        { customerId: 'su-1', action: 'NOTES_UPDATED' },
      );
      expect(res.customer.notes).toBe('Prefers scissor trim');
    });

    it('stores null when note is cleared', async () => {
      prisma.salonUser.findFirst.mockResolvedValue({
        id: 'su-1',
        userId: 'u-1',
        salonId,
      });
      prisma.salonUser.update.mockResolvedValue({
        id: 'su-1',
        userId: 'u-1',
        salonId,
        notes: null,
      });

      await service.updateCustomerNotes(salonId, 'su-1', '   ');

      expect(prisma.salonUser.update).toHaveBeenCalledWith({
        where: { id: 'su-1' },
        data: { notes: null },
      });
    });
  });

  describe('unblockCustomer & updateCustomerStrikes', () => {
    it('clears strikes + lastNoShowDate and invalidates WhatsApp cache on unblock', async () => {
      prisma.salonUser.findFirst.mockResolvedValue({
        id: 'su-1',
        userId: 'u-1',
        salonId,
        yearlyNoShowCount: 3,
        isBookingBlocked: true,
        user: { name: 'Rohan', phone: '+919826011111' },
        salon: { name: 'Glow Studio', whatsappAccount: { phoneNumberId: 'pn-1' } },
      });
      prisma.salonUser.update.mockResolvedValue({
        id: 'su-1',
        userId: 'u-1',
        salonId,
        yearlyNoShowCount: 0,
        isBookingBlocked: false,
        lastNoShowDate: null,
      });

      await service.unblockCustomer(salonId, 'su-1');

      expect(prisma.salonUser.update).toHaveBeenCalledWith({
        where: { id: 'su-1' },
        data: {
          yearlyNoShowCount: 0,
          isBookingBlocked: false,
          lastNoShowDate: null,
        },
      });
      expect(whatsAppService.invalidateUserCache).toHaveBeenCalledWith(
        salonId,
        '+919826011111',
      );
      expect(whatsAppService.sendMetaMessage).toHaveBeenCalled();
      expect(eventsService.emitSalonEvent).toHaveBeenCalledWith(
        salonId,
        'CUSTOMER_UPDATED',
        { customerId: 'su-1', action: 'UNBLOCKED' },
      );
    });

    it('forces isBookingBlocked=true at 3 strikes and updates lastNoShowDate', async () => {
      prisma.salonUser.findFirst.mockResolvedValue({
        id: 'su-1',
        userId: 'u-1',
        salonId,
        yearlyNoShowCount: 1,
        isBookingBlocked: false,
        lastNoShowDate: null,
        user: { name: 'Rohan', phone: '+919826011111' },
        salon: { name: 'Glow Studio', whatsappAccount: null },
      });
      prisma.salonUser.update.mockResolvedValue({
        id: 'su-1',
        userId: 'u-1',
        salonId,
        yearlyNoShowCount: 3,
        isBookingBlocked: true,
        lastNoShowDate: new Date(),
      });

      await service.updateCustomerStrikes(salonId, 'su-1', 3, false);

      expect(prisma.salonUser.update).toHaveBeenCalledWith({
        where: { id: 'su-1' },
        data: expect.objectContaining({
          yearlyNoShowCount: 3,
          isBookingBlocked: true,
          lastNoShowDate: expect.any(Date),
        }),
      });
      expect(whatsAppService.invalidateUserCache).toHaveBeenCalledWith(
        salonId,
        '+919826011111',
      );
    });
  });

  describe('DTO ValidationPipe', () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    });

    it('rejects notes longer than 500 chars', async () => {
      await expect(
        pipe.transform(
          { notes: 'a'.repeat(501) },
          { type: 'body', metatype: UpdateCustomerNotesDto },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects strikes outside 0..3', async () => {
      await expect(
        pipe.transform(
          { yearlyNoShowCount: 4, isBookingBlocked: true },
          { type: 'body', metatype: UpdateCustomerStrikesDto },
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        pipe.transform(
          { yearlyNoShowCount: -1 },
          { type: 'body', metatype: UpdateCustomerStrikesDto },
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
