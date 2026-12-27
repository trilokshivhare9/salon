import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { ServiceStatus, StylistStatus } from '@prisma/client';
import { ServiceAnalyticsService } from '../../../../src/modules/salon-admin/services/service-analytics.helper';
import { ServicesService } from '../../../../src/modules/salon-admin/services/services.service';
import { CreateServiceDto } from '../../../../src/modules/salon-admin/services/dto/create-service.dto';
import { PrismaService } from '../../../../src/database/prisma.service';
import { AppointmentsService } from '../../../../src/modules/salon-admin/appointments/appointments.service';

describe('ServiceAnalyticsService & Write Hardening', () => {
  let analyticsService: ServiceAnalyticsService;
  let servicesService: ServicesService;
  let prisma: any;
  let eventsMock: any;

  const salonId = 'salon-1';

  beforeEach(async () => {
    prisma = {
      service: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        count: jest.fn().mockResolvedValue(1),
      },
      stylist: {
        findMany: jest.fn(),
        count: jest.fn().mockResolvedValue(1),
      },
      stylistService: {
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      serviceCategory: {
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      salon: {
        findUnique: jest.fn().mockResolvedValue({ status: 'ACTIVE' }),
        update: jest.fn().mockResolvedValue({}),
      },
      appointment: {
        findMany: jest.fn(),
        count: jest.fn().mockResolvedValue(0),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      appointmentService: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      conversation: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };

    eventsMock = { emitSalonEvent: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ServiceAnalyticsService,
        ServicesService,
        { provide: PrismaService, useValue: prisma },
        { provide: AppointmentsService, useValue: eventsMock },
      ],
    }).compile();

    analyticsService = module.get<ServiceAnalyticsService>(ServiceAnalyticsService);
    servicesService = module.get<ServicesService>(ServicesService);
  });

  describe('getServicesSummary', () => {
    it('attributes multi-service add-on revenue strictly per line item and excludes cancelled', async () => {
      prisma.service.findMany.mockResolvedValue([
        { id: 'svc-hair', status: ServiceStatus.ACTIVE },
        { id: 'svc-beard', status: ServiceStatus.ACTIVE },
      ]);

      prisma.appointment.findMany.mockResolvedValue([
        // Completed bundled appointment: Hair Cut ₹200 + Beard Trim ₹150
        {
          id: 'appt-1',
          status: 'COMPLETED',
          serviceId: 'svc-hair',
          price: 350,
          services: [
            { serviceId: 'svc-hair', price: 200 },
            { serviceId: 'svc-beard', price: 150 },
          ],
        },
        // In-chair duplicate add-on: 2x Hair Cut = ₹400 (0 completed revenue, 1 booking)
        {
          id: 'appt-2',
          status: 'SEATED_IN_CHAIR',
          serviceId: 'svc-hair',
          price: 400,
          services: [
            { serviceId: 'svc-hair', price: 200 },
            { serviceId: 'svc-hair', price: 200 },
          ],
        },
      ]);

      const summary = await analyticsService.getServicesSummary(salonId);

      expect(summary.countsByServiceId['svc-hair']).toEqual({
        bookings: 2,
        completedRevenue: 200,
      });
      expect(summary.countsByServiceId['svc-beard']).toEqual({
        bookings: 1,
        completedRevenue: 150,
      });
      expect(summary.topServiceIds).toEqual(['svc-hair', 'svc-beard']);
    });
  });

  describe('getServiceInsights', () => {
    it('aligns totalBookings, stylist bookings, channel split, and chart bars consistently', async () => {
      const fixedNow = new Date('2026-12-27T10:00:00.000Z');

      prisma.service.findFirst.mockResolvedValue({
        id: 'svc-hair',
        salonId,
        name: 'Hair Cut',
        price: 200,
        stylists: [{ stylistId: 'st-1' }],
      });
      prisma.stylist.findMany.mockResolvedValue([
        { id: 'st-1', name: 'Trilok' },
      ]);
      prisma.appointment.findMany.mockResolvedValue([
        {
          id: 'appt-inchair',
          appointmentNumber: 'BK-2',
          status: 'SEATED_IN_CHAIR',
          source: 'WHATSAPP',
          startAt: new Date('2026-12-27T09:45:00.000Z'),
          price: 400,
          serviceId: 'svc-hair',
          salonUser: { user: { name: 'Trilok' } },
          stylist: { id: 'st-1', name: 'Trilok' },
          services: [
            { serviceId: 'svc-hair', price: 200 },
            { serviceId: 'svc-hair', price: 200 },
          ],
        },
        {
          id: 'appt-cancel',
          appointmentNumber: 'BK-1',
          status: 'CANCELLED',
          source: 'QUICK_BOOK',
          startAt: new Date('2026-12-27T07:45:00.000Z'),
          price: 200,
          serviceId: 'svc-hair',
          salonUser: { user: { name: 'Trilok' } },
          stylist: { id: 'st-1', name: 'Trilok' },
          services: [{ serviceId: 'svc-hair', price: 200 }],
        },
      ]);

      const insights = await analyticsService.getServiceInsights(
        salonId,
        'svc-hair',
        6,
        fixedNow,
      );

      // Total bookings, stylist bookings, channels, and Dec bar all agree: 1!
      expect(insights.totalBookings).toBe(1);
      expect(insights.completedBookings).toBe(0);
      expect(insights.activeBookings).toBe(1);
      expect(insights.cancelledBookings).toBe(1);
      expect(insights.totalRevenue).toBe(0);

      expect(insights.stylistPerformance[0].bookings).toBe(1);
      expect(insights.channelSplit).toEqual([
        { channel: 'WhatsApp', bookings: 1, sharePct: 100 },
        { channel: 'Walk-In', bookings: 0, sharePct: 0 },
        { channel: 'Quick Book', bookings: 0, sharePct: 0 },
      ]);

      const decBucket = insights.trendSeries[insights.trendSeries.length - 1];
      expect(decBucket).toMatchObject({
        label: 'Dec',
        bookings: 1,
        completedBookings: 0,
        activeBookings: 1,
        revenue: 0,
      });

      expect(insights.recentBookings[0]).toMatchObject({
        id: 'appt-inchair',
        linePrice: 400,
        lineCount: 2,
      });
    });

    it('throws NotFoundException if service is missing', async () => {
      prisma.service.findFirst.mockResolvedValue(null);
      prisma.stylist.findMany.mockResolvedValue([]);
      prisma.appointment.findMany.mockResolvedValue([]);

      await expect(
        analyticsService.getServiceInsights(salonId, 'missing'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('ServicesService write hardening & DTO bounds', () => {
    it('rejects duplicate service names case-insensitively on create', async () => {
      prisma.service.findFirst.mockResolvedValue({
        id: 'svc-existing',
        name: 'Hair Cut',
      });

      await expect(
        servicesService.createService(salonId, {
          name: '  hair cut ',
          price: 200,
          durationMinutes: 30,
          category: 'Haircut',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('syncs Service.category name when categoryId changes and clears empty description', async () => {
      prisma.service.findFirst
        .mockResolvedValueOnce({ id: 'svc-1', salonId, name: 'Hair Cut' })
        .mockResolvedValueOnce(null);
      prisma.serviceCategory.findFirst.mockResolvedValue({
        id: 'cat-new',
        name: 'Bridal & Makeup',
      });
      prisma.service.update.mockResolvedValue({});
      prisma.service.findUnique.mockResolvedValue({
        id: 'svc-1',
        name: 'Hair Cut',
        category: 'Bridal & Makeup',
        categoryId: 'cat-new',
        description: null,
        stylists: [],
      });

      await servicesService.updateService(salonId, 'svc-1', {
        categoryId: 'cat-new',
        description: '   ',
      });

      expect(prisma.service.update).toHaveBeenCalledWith({
        where: { id: 'svc-1' },
        data: expect.objectContaining({
          categoryId: 'cat-new',
          category: 'Bridal & Makeup',
          description: null,
        }),
      });
    });

    it('rejects duration < 30 in CreateServiceDto ValidationPipe', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: false },
      });

      await expect(
        pipe.transform(
          { name: 'Quick Trim', price: 150, durationMinutes: 15 },
          { type: 'body', metatype: CreateServiceDto },
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
