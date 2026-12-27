import { Injectable, Logger, Optional } from '@nestjs/common';
import { AppointmentStatus, SalonStatus } from '@prisma/client';
import { PrismaService } from '../../../database/prisma.service';
import { RedisService } from '../../../database/redis.service';

export interface FeaturedSalonItem {
  name: string;
  city: string;
  salonCode: string;
}

export interface PublicPlatformStats {
  registeredSalons: number;
  totalCustomers: number;
  totalAppointments: number;
  activeServices: number;
  featuredSalons: FeaturedSalonItem[];
  updatedAt: string;
}

const STATS_CACHE_KEY = 'styleslot:public:platform_stats:v2';
const STATS_CACHE_TTL_SEC = 120; // 2 minutes

@Injectable()
export class PublicStatsService {
  private readonly logger = new Logger(PublicStatsService.name);
  private memoryCache: { data: PublicPlatformStats; exp: number } | null = null;
  private inflightPromise: Promise<PublicPlatformStats> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly redisService?: RedisService,
  ) {}

  async getPlatformStats(): Promise<PublicPlatformStats> {
    if (this.memoryCache && Date.now() < this.memoryCache.exp) {
      return this.memoryCache.data;
    }

    try {
      if (this.redisService?.isReady()) {
        const cached = await this.redisService.client.get(STATS_CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached) as PublicPlatformStats;
          this.memoryCache = {
            data: parsed,
            exp: Date.now() + STATS_CACHE_TTL_SEC * 1000,
          };
          return parsed;
        }
      }
    } catch (err: any) {
      this.logger.warn(`[PublicStats] Redis read fallback: ${err?.message || err}`);
    }

    if (this.inflightPromise) {
      return this.inflightPromise;
    }

    this.inflightPromise = this.computeAndCacheStats().finally(() => {
      this.inflightPromise = null;
    });
    return this.inflightPromise;
  }

  private async computeAndCacheStats(): Promise<PublicPlatformStats> {
    const [registeredSalons, totalCustomers, totalAppointments, activeServices, featuredSalons] =
      await Promise.all([
        this.prisma.salon.count({ where: { status: SalonStatus.ACTIVE } }),
        this.prisma.user.count(),
        this.prisma.appointment.count({
          where: { status: { not: AppointmentStatus.CANCELLED } },
        }),
        this.prisma.service.count({
          where: { status: 'ACTIVE', salon: { status: SalonStatus.ACTIVE } },
        }),
        this.prisma.salon.findMany({
          where: { status: SalonStatus.ACTIVE },
          orderBy: { createdAt: 'desc' },
          take: 8,
          select: {
            name: true,
            city: true,
            salonCode: true,
          },
        }),
      ]);

    const snapshot: PublicPlatformStats = {
      registeredSalons,
      totalCustomers,
      totalAppointments,
      activeServices,
      featuredSalons: featuredSalons.map((s) => ({
        name: s.name,
        city: s.city,
        salonCode: s.salonCode,
      })),
      updatedAt: new Date().toISOString(),
    };

    this.memoryCache = {
      data: snapshot,
      exp: Date.now() + STATS_CACHE_TTL_SEC * 1000,
    };

    try {
      if (this.redisService?.isReady()) {
        await this.redisService.client.set(
          STATS_CACHE_KEY,
          JSON.stringify(snapshot),
          'EX',
          STATS_CACHE_TTL_SEC,
        );
      }
    } catch (err: any) {
      this.logger.warn(`[PublicStats] Redis write fallback: ${err?.message || err}`);
    }

    return snapshot;
  }
}
