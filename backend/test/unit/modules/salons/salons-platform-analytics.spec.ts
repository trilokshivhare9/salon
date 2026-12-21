import { NotFoundException } from '@nestjs/common';
import {
  AppointmentStatus,
  BookingSource,
  CancelledBy,
  ErrorSeverity,
  ErrorStatus,
  NotificationStatus,
  SalonStatus,
  WhatsAppMessageDirection,
  WhatsAppMessageStatus,
} from '@prisma/client';
import { DateTime } from 'luxon';
import { SalonsPlatformAnalyticsService } from '../../../../src/modules/salon-admin/salons/salons-platform-analytics.service';

describe('SalonsPlatformAnalyticsService (Super Admin Analytics & Diagnostics)', () => {
  it('computes platform-wide KPIs and per-salon health badges across tenants', async () => {
    const prisma: any = {
      appointment: {
        groupBy: jest
          .fn()
          // 1. allTimeApptGroups
          .mockResolvedValueOnce([
            { salonId: 's-healthy', status: AppointmentStatus.COMPLETED, _count: { _all: 8 }, _sum: { price: 4000 } },
            { salonId: 's-idle', status: AppointmentStatus.COMPLETED, _count: { _all: 2 }, _sum: { price: 800 } },
          ])
          // 2. recent7dApptGroups
          .mockResolvedValueOnce([
            { salonId: 's-healthy', _count: { _all: 4 } },
          ]),
      },
      whatsAppLog: {
        groupBy: jest.fn().mockResolvedValue([
          { salonId: 's-attn', _count: { _all: 3 } },
        ]),
      },
      salonWorkingHours: {
        groupBy: jest.fn().mockResolvedValue([
          { salonId: 's-healthy', _count: { _all: 7 } },
          { salonId: 's-idle', _count: { _all: 6 } },
          { salonId: 's-attn', _count: { _all: 6 } },
          { salonId: 's-setup', _count: { _all: 0 } },
        ]),
      },
      errorLog: {
        groupBy: jest.fn().mockResolvedValue([
          { salonId: 's-attn', _count: { _all: 2 } },
        ]),
      },
    };

    const salonsService: any = {
      getAllSalonsForPlatformAdmin: jest.fn().mockResolvedValue({
        stats: { totalSalons: 4, activeSalons: 3, totalAppointments: 15 },
        salons: [
          { id: 's-healthy', name: 'Healthy Salon', status: SalonStatus.ACTIVE, _count: { stylists: 2, services: 5, appointments: 8, salonUsers: 6 } },
          { id: 's-idle', name: 'Idle Salon', status: SalonStatus.ACTIVE, _count: { stylists: 1, services: 3, appointments: 2, salonUsers: 2 } },
          { id: 's-attn', name: 'Alert Salon', status: SalonStatus.ACTIVE, _count: { stylists: 1, services: 4, appointments: 5, salonUsers: 4 } },
          { id: 's-setup', name: 'New Salon', status: SalonStatus.DEACTIVATED, _count: { stylists: 0, services: 0, appointments: 0, salonUsers: 0 } },
        ],
      }),
    };

    const svc = new SalonsPlatformAnalyticsService(prisma, salonsService, {} as any);
    const result = await svc.getAllSalonsOverview();

    expect(result.stats).toMatchObject({
      totalSalons: 4,
      activeSalons: 3,
      totalCustomers: 12,
      appointmentsLast7d: 4,
      completionRatePct: 67,
      failedWhatsapp7d: 3,
      unresolvedErrors: 2,
    });

    const byId = new Map(result.salons.map((s: any) => [s.id, s]));
    expect(byId.get('s-healthy').metrics.healthBadge).toBe('HEALTHY');
    expect(byId.get('s-idle').metrics.healthBadge).toBe('IDLE_7D');
    expect(byId.get('s-attn').metrics.healthBadge).toBe('ATTENTION');
    expect(byId.get('s-setup').metrics.healthBadge).toBe('NEEDS_SETUP');
  });

  it('throws NotFoundException when requested salon does not exist', async () => {
    const prisma: any = {
      salon: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    const svc = new SalonsPlatformAnalyticsService(prisma, {} as any, {} as any);
    await expect(svc.getSalonDetailedAnalytics('missing-id', 14)).rejects.toThrow(NotFoundException);
  });

  it('returns zero-filled daily charts, customer retention, channel breakdown & actionable diagnostics', async () => {
    const nowDt = DateTime.now().setZone('Asia/Kolkata');
    const todayIso = nowDt.toISODate()!;
    const yesterdayDate = nowDt.minus({ days: 1 }).set({ hour: 11, minute: 0 }).toJSDate();
    const todayDate = nowDt.set({ hour: 15, minute: 0 }).toJSDate();

    const prisma: any = {
      salon: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'salon-1',
          name: 'Kechi Salon',
          slug: 'kechi',
          salonCode: 'KECH01',
          status: SalonStatus.ACTIVE,
          phone: '+919999999999',
          email: 'owner@kechi.in',
          city: 'Indore',
          address: 'Vijay Nagar',
          timezone: 'Asia/Kolkata',
          createdAt: new Date('2026-11-01T00:00:00Z'),
          admins: [{ id: 'a1', name: 'Abhishek', email: 'owner@kechi.in', phone: '+919999999999' }],
          whatsappAccount: { id: 'wa1', mode: 'SHARED', phoneNumberId: null, displayPhoneNumber: null, isActive: true },
          workingHours: [{ dayOfWeek: 'MONDAY', isClosed: false }, { dayOfWeek: 'TUESDAY', isClosed: false }],
          services: [{ id: 'svc-1', name: 'Haircut', price: 300, durationMinutes: 30 }],
          stylists: [
            { id: 'st-1', name: 'Rahul', _count: { services: 1 } },
            { id: 'st-2', name: 'Idle Staff', _count: { services: 0 } },
          ],
          _count: { salonUsers: 4, appointments: 10, services: 1, stylists: 2, serviceCategories: 1 },
        }),
      },
      appointment: {
        findMany: jest
          .fn()
          // periodAppointments
          .mockResolvedValueOnce([
            { id: 'ap1', status: AppointmentStatus.COMPLETED, source: BookingSource.WHATSAPP, cancelledBy: null, price: 300, startAt: yesterdayDate, stylistId: 'st-1', serviceNameSnapshot: 'Haircut' },
            { id: 'ap2', status: AppointmentStatus.COMPLETED, source: BookingSource.WHATSAPP, cancelledBy: null, price: 500, startAt: todayDate, stylistId: 'st-1', serviceNameSnapshot: 'Haircut + Beard' },
            { id: 'ap3', status: AppointmentStatus.CANCELLED, source: BookingSource.WEB, cancelledBy: CancelledBy.SYSTEM, price: 300, startAt: todayDate, stylistId: 'st-1', serviceNameSnapshot: 'Haircut' },
            { id: 'ap4', status: AppointmentStatus.CANCELLED, source: BookingSource.WHATSAPP, cancelledBy: CancelledBy.USER, price: 300, startAt: todayDate, stylistId: 'st-1', serviceNameSnapshot: 'Haircut' },
            { id: 'ap5', status: AppointmentStatus.BOOKED, source: BookingSource.QUICK_BOOK, cancelledBy: null, price: 200, startAt: todayDate, stylistId: 'st-1', serviceNameSnapshot: 'Beard Trim' },
          ])
          // recentAppointments
          .mockResolvedValueOnce([
            { id: 'ap5', appointmentNumber: 'APT-5', status: AppointmentStatus.BOOKED, source: BookingSource.QUICK_BOOK, price: 200, startAt: todayDate, serviceNameSnapshot: 'Beard Trim', stylist: { name: 'Rahul' }, salonUser: { user: { name: 'Rohan', phone: '+919111111111' } } },
          ]),
        groupBy: jest
          .fn()
          // allTimeStatusGroups
          .mockResolvedValueOnce([
            { status: AppointmentStatus.COMPLETED, cancelledBy: null, _count: { _all: 6 }, _sum: { price: 3000 } },
            { status: AppointmentStatus.CANCELLED, cancelledBy: CancelledBy.SYSTEM, _count: { _all: 4 }, _sum: { price: 1200 } },
          ])
          // customerVisitGroups
          .mockResolvedValueOnce([
            { salonUserId: 'cu1', _count: { _all: 3 } },
            { salonUserId: 'cu2', _count: { _all: 2 } },
            { salonUserId: 'cu3', _count: { _all: 1 } },
          ]),
      },
      salonUser: {
        count: jest
          .fn()
          .mockResolvedValueOnce(2) // newCustomersInPeriod
          .mockResolvedValueOnce(1), // blockedCustomersCount
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'cu1',
            yearlyNoShowCount: 1,
            isBookingBlocked: false,
            createdAt: yesterdayDate,
            user: { name: 'Rohan', phone: '+919111111111' },
            _count: { appointments: 3 },
            appointments: [{ startAt: todayDate, status: AppointmentStatus.COMPLETED, price: 500 }],
          },
        ]),
      },
      whatsAppLog: {
        groupBy: jest.fn().mockResolvedValue([
          { direction: WhatsAppMessageDirection.INBOUND, status: WhatsAppMessageStatus.RECEIVED, _count: { _all: 12 } },
          { direction: WhatsAppMessageDirection.OUTBOUND, status: WhatsAppMessageStatus.SENT, _count: { _all: 14 } },
          { direction: WhatsAppMessageDirection.OUTBOUND, status: WhatsAppMessageStatus.FAILED, _count: { _all: 2 } },
        ]),
        findMany: jest.fn().mockResolvedValue([
          { id: 'wl1', phone: '919111111111', errorCode: 131047, errorMessage: 'Re-engagement window closed', messageText: 'Reminder', createdAt: todayDate },
        ]),
      },
      notification: {
        groupBy: jest.fn().mockResolvedValue([
          { status: NotificationStatus.SENT, _count: { _all: 8 } },
          { status: NotificationStatus.FAILED, _count: { _all: 2 } },
        ]),
      },
      appointmentService: {
        groupBy: jest.fn().mockResolvedValue([
          { serviceNameSnapshot: 'Haircut', _count: { _all: 3 }, _sum: { price: 900 } },
        ]),
      },
      errorLog: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'err1', status: ErrorStatus.UNRESOLVED, severity: ErrorSeverity.HIGH, errorType: 'BadRequestException', message: 'Invalid date', endpoint: '/api/v1/appointments', statusCode: 400, occurrenceCount: 2, lastSeenAt: todayDate },
        ]),
      },
    };

    const whatsAppService: any = {
      buildSalonWhatsAppBookingUrl: jest.fn().mockResolvedValue({
        mode: 'SHARED',
        whatsappBookingUrl: 'https://wa.me/917999817743?text=KECH01',
        displayPhoneNumber: '+91 79998 17743',
      }),
    };

    const svc = new SalonsPlatformAnalyticsService(prisma, {} as any, whatsAppService);
    const analytics = await svc.getSalonDetailedAnalytics('salon-1', 7);

    expect(analytics.periodDays).toBe(7);
    expect(analytics.charts.dailyTrend).toHaveLength(7);
    const todayBucket = analytics.charts.dailyTrend.find((d: any) => d.date === todayIso);
    expect(todayBucket).toMatchObject({ total: 4, completed: 1, cancelled: 2 });

    expect(analytics.kpis).toMatchObject({
      totalCustomers: 4,
      newCustomersInPeriod: 2,
      repeatCustomers: 2,
      repeatRatePct: 50,
      blockedCustomersCount: 1,
      periodBookings: 5,
      periodCompleted: 2,
      completionRatePct: 40,
      periodCancelledByCustomer: 1,
      periodCancelledBySystem: 1,
      cancelRatePct: 40,
      whatsappInbound: 12,
      whatsappOutbound: 16,
      whatsappFailed: 2,
      whatsappDeliveryRatePct: 88,
      notificationSuccessRate: 80,
    });
    expect((analytics.kpis as any).periodCompletedRevenue).toBeUndefined();
    expect((analytics.kpis as any).allTimeRevenue).toBeUndefined();

    const insightCodes = analytics.insights.map((i: any) => i.code);
    expect(insightCodes).toEqual(
      expect.arrayContaining([
        'WHATSAPP_FAILURES',
        'SYSTEM_ERRORS',
        'HIGH_CANCELLATION',
        'UNASSIGNED_STYLIST',
      ]),
    );
    expect(analytics.topServices[0]).toEqual({ name: 'Haircut', count: 3, sharePct: 100 });
    expect(analytics.charts.sourceBreakdown[0].source).toBe(BookingSource.WHATSAPP);
  });
});
