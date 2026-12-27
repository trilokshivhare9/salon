import { AppointmentStatus, SalonStatus } from '@prisma/client';
import { PublicStatsService } from '../../../../src/modules/core/public-stats/public-stats.service';

describe('PublicStatsService', () => {
  it('computes aggregated non-PII platform counts and serves from Redis/memory cache on subsequent calls', async () => {
    const prismaMock = {
      salon: { count: jest.fn(async () => 12) },
      user: { count: jest.fn(async () => 340) },
      appointment: { count: jest.fn(async () => 890) },
      service: { count: jest.fn(async () => 145) },
    } as any;

    const store = new Map<string, string>();
    const redisMock = {
      isReady: jest.fn(() => true),
      client: {
        get: jest.fn(async (k: string) => store.get(k) ?? null),
        set: jest.fn(async (k: string, v: string) => {
          store.set(k, v);
          return 'OK';
        }),
      },
    } as any;

    const service = new PublicStatsService(prismaMock, redisMock);
    const first = await service.getPlatformStats();

    expect(first).toEqual(
      expect.objectContaining({
        registeredSalons: 12,
        totalCustomers: 340,
        totalAppointments: 890,
        activeServices: 145,
      }),
    );
    expect(prismaMock.salon.count).toHaveBeenCalledWith({
      where: { status: SalonStatus.ACTIVE },
    });
    expect(prismaMock.appointment.count).toHaveBeenCalledWith({
      where: { status: { not: AppointmentStatus.CANCELLED } },
    });
    expect(redisMock.client.set).toHaveBeenCalledTimes(1);

    // Second call uses cached snapshot without extra Prisma queries
    const second = await service.getPlatformStats();
    expect(second).toEqual(first);
    expect(prismaMock.salon.count).toHaveBeenCalledTimes(1);

    // New service instance hits warm Redis cache without querying Prisma
    const coldService = new PublicStatsService(prismaMock, redisMock);
    const fromRedis = await coldService.getPlatformStats();
    expect(fromRedis).toEqual(first);
    expect(prismaMock.salon.count).toHaveBeenCalledTimes(1);
  });
});
