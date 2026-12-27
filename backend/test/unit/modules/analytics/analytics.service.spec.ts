import { BadRequestException, NotFoundException, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AppointmentStatus, BookingSource, BookingType } from '@prisma/client';
import { PrismaService } from '../../../../src/database/prisma.service';
import { aggregateSalonAnalytics } from '../../../../src/modules/salon-admin/analytics/analytics.aggregator';
import { AnalyticsService } from '../../../../src/modules/salon-admin/analytics/analytics.service';
import { GetAnalyticsQueryDto } from '../../../../src/modules/salon-admin/analytics/dto/get-analytics-query.dto';

describe('AnalyticsService & Aggregator (Earnings & Insights)', () => {
  let service: AnalyticsService;
  let prismaMock: any;

  beforeEach(async () => {
    prismaMock = {
      salon: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'salon-1',
          timezone: 'Asia/Kolkata',
        }),
      },
      appointment: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        aggregate: jest.fn().mockResolvedValue({
          _count: { id: 0 },
          _sum: { price: null },
        }),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AnalyticsService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<AnalyticsService>(AnalyticsService);
  });

  it('throws NotFoundException if salon does not exist', async () => {
    prismaMock.salon.findUnique.mockResolvedValueOnce(null);
    await expect(service.getAnalyticsOverview('missing-salon', '6m')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('queries strictly scoped salonId aggregations and exposes active pipeline + timezone metrics', async () => {
    prismaMock.appointment.findMany.mockResolvedValueOnce([
      {
        id: 'appt-done-1',
        startAt: new Date('2026-12-20T05:00:00.000Z'), // 10:30 AM IST
        price: 500,
        source: BookingSource.WHATSAPP,
        bookingType: BookingType.NORMAL,
        serviceNameSnapshot: 'Hair Cut',
        stylistId: 'st-1',
        salonUserId: 'su-1',
        stylist: { id: 'st-1', name: 'Trilok' },
        salonUser: { id: 'su-1', user: { name: 'Rohan' } },
        services: [],
      },
    ]);
    prismaMock.appointment.count.mockResolvedValueOnce(1);
    prismaMock.appointment.aggregate.mockResolvedValueOnce({
      _count: { id: 1 },
      _sum: { price: 400 },
    });

    const res = await service.getAnalyticsOverview('salon-1', '6m');

    expect(res.timezone).toBe('Asia/Kolkata');
    expect(res.snapshot.allTimeRevenue).toBe(500);
    expect(res.snapshot.activePipelineCount).toBe(1);
    expect(res.snapshot.activePipelineRevenue).toBe(400);
    expect(res.snapshot.periodCancelledCount).toBe(1);
    expect(res.snapshot.topServices[0]).toMatchObject({
      name: 'Hair Cut',
      revenue: 500,
      bookings: 1,
    });
    expect(res.snapshot.peakHours[0].visits).toBe(1); // 10:30 AM IST -> Morning
  });

  it('computes lifetime-consistent Repeat Clients KPI, channel attribution, and deleted-service snapshots', () => {
    const now = new Date('2026-12-27T12:00:00.000Z'); // Dec 27 17:30 IST
    const result = aggregateSalonAnalytics({
      timezone: 'Asia/Kolkata',
      now,
      range: '7d',
      periodCancelledCount: 1,
      activePipelineCount: 1,
      activePipelineRevenue: 400,
      completedAppointments: [
        // Older visit (outside 7d window) for su-1
        {
          id: 'old-1',
          startAt: new Date('2026-12-01T08:00:00.000Z'), // 1:30 PM IST -> Afternoon
          price: 300,
          source: BookingSource.WHATSAPP,
          bookingType: BookingType.NORMAL,
          serviceNameSnapshot: 'Removed Vintage Facial',
          stylistId: 'st-1',
          salonUserId: 'su-1',
          stylist: { id: 'st-1', name: 'Trilok' },
          salonUser: { id: 'su-1', user: { name: 'Rohan' } },
          services: [],
        },
        // Visit inside 7d window for su-1 (should count as Repeat Client even in 7d!)
        {
          id: 'recent-1',
          startAt: new Date('2026-12-26T12:00:00.000Z'), // 5:30 PM IST -> Evening
          price: 450,
          source: BookingSource.WHATSAPP,
          bookingType: BookingType.QUICK, // Quick Book via WhatsApp!
          serviceNameSnapshot: 'Hair Cut',
          stylistId: 'st-1',
          salonUserId: 'su-1',
          stylist: { id: 'st-1', name: 'Trilok' },
          salonUser: { id: 'su-1', user: { name: 'Rohan' } },
          services: [
            { serviceNameSnapshot: 'Hair Cut', price: 300 },
            { serviceNameSnapshot: 'Beard Trim', price: 150 },
          ],
        },
        // Manual desk Walk-In visit for new client su-2 inside 7d
        {
          id: 'recent-2',
          startAt: new Date('2026-12-27T04:30:00.000Z'), // 10:00 AM IST -> Morning
          price: 200,
          source: BookingSource.MANUAL,
          bookingType: BookingType.NORMAL,
          serviceNameSnapshot: 'Deleted Trim',
          stylistId: 'st-2',
          salonUserId: 'su-2',
          stylist: { id: 'st-2', name: 'Kishan' },
          salonUser: { id: 'su-2', user: { name: 'Aman' } },
          services: [],
        },
      ],
    });

    expect(result.snapshot.allTimeRevenue).toBe(950);
    expect(result.snapshot.periodRevenue).toBe(650);
    expect(result.snapshot.periodCompletedVisits).toBe(2);
    expect(result.snapshot.repeatCustomerCount).toBe(1); // su-1 is repeat lifetime!
    expect(result.snapshot.repeatCustomerPct).toBe(50);
    expect(result.loyalty.repeatVisitSharePct).toBe(50); // matches KPI!

    // Deleted service name snapshot preserved cleanly
    expect(result.snapshot.topServices.map((s) => s.name)).toContain('Deleted Trim');

    // Channels accurately separate Quick Book & Manual Walk-In
    const quick = result.snapshot.channels.find((c) => c.channel === 'Quick Book');
    const walkIn = result.snapshot.channels.find((c) => c.channel === 'Walk-In');
    expect(quick?.visits).toBe(1);
    expect(quick?.revenue).toBe(450);
    expect(walkIn?.visits).toBe(1);
    expect(walkIn?.revenue).toBe(200);
  });

  it('rejects unsupported range query parameter cleanly in ValidationPipe', async () => {
    const pipe = new ValidationPipe({ whitelist: true, transform: true });
    await expect(
      pipe.transform({ range: '99y' }, { type: 'query', metatype: GetAnalyticsQueryDto }),
    ).rejects.toThrow(BadRequestException);
  });
});
