import { describe, expect, it } from 'vitest';
import {
  bulkImportPayloadSchema,
  serviceDetailInsightsSchema,
  serviceFormSchema,
  serviceStatsSummarySchema,
} from '@/features/services/schemas';
import {
  formatCategoryIcon,
  guessCategoryIcon,
  normalizeTargetGender,
} from '@/features/services/utils/category-icons';
import {
  buildCategoryOverviews,
  buildDefaultServiceDescription,
  computeServicesKpis,
  filterServices,
  getMissingDefaultCategories,
  groupServicesByCategory,
  normalizeServiceCategory,
  normalizeServiceRecord,
  suggestCategoryForServiceName,
} from '@/features/services/utils/service-filters';
import { resolveServiceVisual } from '@/features/services/utils/service-visuals';
import {
  computeServiceBookingStatsMap,
  computeServiceDetailInsights,
} from '@/features/services/utils/service-analytics';

describe('services validation, normalization, filters, and icons', () => {
  it('enforces backend CreateServiceDto rules (price >= 1, duration >= 30 and multiple of 15)', () => {
    expect(
      serviceFormSchema.safeParse({
        name: "Men's Haircut",
        price: 350,
        durationMinutes: 45,
        category: 'Hair Styling',
        targetGender: 'MALE',
      }).success,
    ).toBe(true);

    // Reject ₹0 free service
    expect(
      serviceFormSchema.safeParse({
        name: 'Free Trial',
        price: 0,
        durationMinutes: 30,
        category: 'Hair',
      }).success,
    ).toBe(false);

    // Reject < 30m or non-15m step durations
    expect(
      serviceFormSchema.safeParse({
        name: 'Quick Trim',
        price: 150,
        durationMinutes: 15,
        category: 'Hair',
      }).success,
    ).toBe(false);
    expect(
      serviceFormSchema.safeParse({
        name: 'Haircut',
        price: 200,
        durationMinutes: 40,
        category: 'Hair',
      }).success,
    ).toBe(false);
  });

  it('validates AI bulk import rows before sending to server', () => {
    expect(
      bulkImportPayloadSchema.safeParse({
        services: [
          {
            name: 'Hydra Facial',
            category: 'Skin Care',
            price: 1200,
            durationMinutes: 60,
            targetGender: 'FEMALE',
          },
        ],
      }).success,
    ).toBe(true);

    expect(
      bulkImportPayloadSchema.safeParse({
        services: [
          {
            name: 'Unpriced Facial',
            category: 'Skin Care',
            price: 0,
            durationMinutes: 45,
            targetGender: 'FEMALE',
          },
        ],
      }).success,
    ).toBe(false);
  });

  it('normalizes raw service payload, computes KPIs, and filters accurately', () => {
    const svc1 = normalizeServiceRecord({
      id: 'sv-1',
      name: "Men's Haircut",
      price: '250',
      durationMinutes: 30,
      category: 'Hair Styling',
      targetGender: 'MALE',
      status: 'ACTIVE',
      stylists: [{ stylist: { id: 'st-1', name: 'Vishnu' } }],
    });
    const svc2 = normalizeServiceRecord({
      id: 'sv-2',
      name: 'Bridal Glow Facial',
      price: 1800,
      durationMinutes: 60,
      category: 'Skin Care',
      targetGender: 'FEMALE',
      status: 'INACTIVE',
      stylists: [],
    });

    const kpis = computeServicesKpis([svc1, svc2], 2);
    expect(kpis).toEqual({
      total: 2,
      active: 1,
      paused: 1,
      categoriesCount: 2,
      unassignedCount: 1,
    });

    expect(
      filterServices([svc1, svc2], {
        searchQuery: 'vishnu',
        category: 'ALL',
        gender: 'MALE',
        statusFilter: 'ACTIVE',
      }).map((s) => s.id),
    ).toEqual(['sv-1']);

    expect(
      filterServices([svc1, svc2], {
        searchQuery: '',
        category: 'ALL',
        gender: 'ALL',
        statusFilter: 'UNASSIGNED',
      }).map((s) => s.id),
    ).toEqual(['sv-2']);
  });

  it('guesses icons and normalizes gender aliases cleanly', () => {
    expect(guessCategoryIcon('Beard & Shave')).toBe('🧔');
    expect(guessCategoryIcon('Hair Color')).toBe('🎨');
    expect(normalizeTargetGender('ladies')).toBe('FEMALE');
    expect(normalizeTargetGender('gents')).toBe('MALE');
    expect(normalizeTargetGender('children')).toBe('KIDS');
  });

  it('assigns distinct multi-color emoji visual themes and computes service booking insights', () => {
    const colorVis = resolveServiceVisual('Hair Coloring', 'Full Foil', 'scissors');
    const permVis = resolveServiceVisual('Hair And Reformation', 'Full Perm', 'scissors');
    const emojiMappedVis = resolveServiceVisual('Hair Treatments', 'Relaxer', '💆');
    const makeupMappedVis = resolveServiceVisual('Hair And Makeup', 'Senior Stylist', '💄');
    const autoColorVis = resolveServiceVisual('Hair Color', 'Balayage');
    expect(colorVis.tone).toBe('rose');
    expect(permVis.tone).toBe('violet');
    expect(colorVis.customEmoji).toBe('💇');
    expect(emojiMappedVis.customEmoji).toBe('💆');
    expect(makeupMappedVis.customEmoji).toBe('💄');
    expect(autoColorVis.customEmoji).toBe('🎨');

    const svc = normalizeServiceRecord({
      id: 'sv-1',
      name: 'Full Perm',
      price: 90,
      durationMinutes: 90,
      category: 'Hair And Reformation',
      targetGender: 'UNISEX',
      stylists: [{ stylist: { id: 'st-1', name: 'Vishnu' } }],
    });

    const insights = computeServiceDetailInsights(
      svc,
      [
        {
          id: 'bk-1',
          status: 'COMPLETED',
          source: 'WHATSAPP',
          startAt: '2026-12-20T12:00:00.000Z',
          price: 90,
          serviceId: 'sv-1',
          stylist: { id: 'st-1', name: 'Vishnu' },
          customer: { id: 'c1', name: 'Rohan' },
        },
        {
          id: 'bk-2',
          status: 'CONFIRMED',
          source: 'QUICK_BOOK',
          startAt: '2026-12-26T15:00:00.000Z',
          price: 90,
          serviceId: 'sv-1',
          stylist: { id: 'st-1', name: 'Vishnu' },
          customer: { id: 'c2', name: 'Vikram' },
        },
      ],
      [
        { id: 'st-1', name: 'Vishnu', status: 'ACTIVE' },
        { id: 'st-2', name: 'Aman', status: 'ACTIVE' },
      ],
      new Date('2026-12-26T10:00:00.000Z'),
    );

    expect(insights.totalBookings).toBe(2);
    expect(insights.completedBookings).toBe(1);
    expect(insights.upcomingBookings).toBe(1);
    expect(insights.totalRevenue).toBe(90);
    expect(insights.floorCoveragePct).toBe(50);
    expect(insights.stylistPerformance[0].bookings).toBe(2);
  });

  it('builds enriched category overviews with price ranges, empty states, and menu share', () => {
    const c1 = normalizeServiceCategory({ id: 'cat-1', name: 'Hair Coloring', sortOrder: 1 });
    const c2 = normalizeServiceCategory({ id: 'cat-2', name: 'Bridal', sortOrder: 2 });

    const s1 = normalizeServiceRecord({
      id: 's1',
      name: 'Color Retouch',
      price: 50,
      durationMinutes: 45,
      category: 'Hair Coloring',
      categoryId: 'cat-1',
      status: 'ACTIVE',
    });
    const s2 = normalizeServiceRecord({
      id: 's2',
      name: 'Full Foil',
      price: 140,
      durationMinutes: 90,
      category: 'Hair Coloring',
      categoryId: 'cat-1',
      status: 'INACTIVE',
    });

    const overviews = buildCategoryOverviews([c1, c2], [s1, s2]);
    expect(overviews).toHaveLength(2);
    expect(overviews[0].services).toHaveLength(2);
    expect(overviews[0].activeCount).toBe(1);
    expect(overviews[0].pausedCount).toBe(1);
    expect(overviews[0].minPrice).toBe(50);
    expect(overviews[0].maxPrice).toBe(140);
    expect(overviews[0].menuSharePct).toBe(100);
    expect(overviews[1].services).toHaveLength(0);
    expect(overviews[1].minPrice).toBeNull();
  });

  it('identifies missing default starter categories including Hair Spa & Nail Art', () => {
    const missingFromEmpty = getMissingDefaultCategories([]);
    expect(missingFromEmpty.map((d) => d.name)).toContain('Hair Spa & Massage');
    expect(missingFromEmpty.map((d) => d.name)).toContain('Nail Art & Extensions');
    expect(missingFromEmpty.map((d) => d.name)).toContain('Haircut & Styling');

    const missingAfterPartial = getMissingDefaultCategories([
      'haircut & styling',
      'HAIR COLOR',
    ]);
    expect(missingAfterPartial.map((d) => d.name)).not.toContain(
      'Haircut & Styling',
    );
    expect(missingAfterPartial.map((d) => d.name)).toContain('Hair Spa & Massage');
    expect(formatCategoryIcon('palette', 'Hair Color')).toBe('🎨');
    expect(formatCategoryIcon('droplets', 'Facial & Cleanup')).toBe('🧴');
  });

  it('groups filtered services by category and computes top-booked hero badges', () => {
    const c1 = normalizeServiceCategory({
      id: 'cat-1',
      name: 'Hair Treatments',
      sortOrder: 1,
    });
    const c2 = normalizeServiceCategory({
      id: 'cat-2',
      name: 'Hair Coloring',
      sortOrder: 2,
    });

    const s1 = normalizeServiceRecord({
      id: 's1',
      name: 'Keratin Care',
      price: 2500,
      durationMinutes: 90,
      category: 'Hair Treatments',
      categoryId: 'cat-1',
    });
    const s2 = normalizeServiceRecord({
      id: 's2',
      name: 'Global Color',
      price: 1800,
      durationMinutes: 60,
      category: 'Hair Coloring',
      categoryId: 'cat-2',
    });
    const s3 = normalizeServiceRecord({
      id: 's3',
      name: 'Root Touchup',
      price: 900,
      durationMinutes: 45,
      category: 'Hair Coloring',
      categoryId: 'cat-2',
    });

    const grouped = groupServicesByCategory([s2, s1, s3], [c2, c1]);
    expect(grouped.map((g) => g.name)).toEqual([
      'Hair Treatments',
      'Hair Coloring',
    ]);
    expect(grouped[1].minPrice).toBe(900);
    expect(grouped[1].maxPrice).toBe(1800);

    const stats = computeServiceBookingStatsMap(
      [s1, s2, s3],
      [
        {
          id: 'a1',
          status: 'COMPLETED',
          price: 2500,
          serviceId: 's1',
        },
        {
          id: 'a2',
          status: 'CONFIRMED',
          price: 2500,
          serviceId: 's1',
        },
        {
          id: 'a3',
          status: 'COMPLETED',
          price: 1800,
          serviceId: 's2',
        },
        {
          id: 'a4',
          status: 'CANCELLED',
          price: 900,
          serviceId: 's3',
        },
      ],
      1,
    );

    expect(stats.countsByServiceId.s1.bookings).toBe(2);
    expect(stats.countsByServiceId.s2.bookings).toBe(1);
    expect(stats.countsByServiceId.s3.bookings).toBe(0);
    expect(stats.topServiceIds.has('s1')).toBe(true);
    expect(stats.topServiceIds.has('s2')).toBe(false);
  });

  it('validates backend service summary & insights payloads with Zod', () => {
    const summaryRes = serviceStatsSummarySchema.safeParse({
      countsByServiceId: {
        'svc-1': { bookings: 3, completedRevenue: 900 },
      },
      topServiceIds: ['svc-1'],
    });
    expect(summaryRes.success).toBe(true);

    const insightsRes = serviceDetailInsightsSchema.safeParse({
      totalBookings: 1,
      completedBookings: 0,
      activeBookings: 1,
      cancelledBookings: 1,
      totalRevenue: 0,
      completionRatePct: 0,
      assignedStylistsCount: 1,
      totalActiveStylists: 1,
      floorCoveragePct: 100,
      trendSeries: [
        {
          key: '2026-12',
          label: 'Dec',
          fullLabel: 'Dec 2026',
          bookings: 1,
          completedBookings: 0,
          activeBookings: 1,
          revenue: 0,
        },
      ],
      stylistPerformance: [
        {
          id: 'st-1',
          name: 'Trilok',
          bookings: 1,
          revenue: 0,
          sharePct: 100,
          isAssigned: true,
        },
      ],
      channelSplit: [
        { channel: 'WhatsApp', bookings: 1, sharePct: 100 },
        { channel: 'Walk-In', bookings: 0, sharePct: 0 },
        { channel: 'Quick Book', bookings: 0, sharePct: 0 },
      ],
      recentBookings: [
        {
          id: 'bk-1',
          clientName: 'Trilok',
          stylistName: 'Trilok',
          startAt: '2026-12-27T09:45:00.000Z',
          status: 'SEATED_IN_CHAIR',
          source: 'WHATSAPP',
          linePrice: 400,
          visitTotalPrice: 400,
          lineCount: 2,
        },
      ],
    });
    expect(insightsRes.success).toBe(true);
  });

  it('builds concrete market-matched descriptions across common salon services', () => {
    expect(
      buildDefaultServiceDescription("Men's Haircut", 'Haircut & Styling', 'MALE'),
    ).toContain('hair wash');
    expect(
      buildDefaultServiceDescription('Hair Spa', 'Hair Treatments', 'FEMALE'),
    ).toContain('steam');
    expect(
      buildDefaultServiceDescription('Beard Shaping', 'Beard & Shave', 'MALE'),
    ).toContain('beard shaping');
    expect(
      buildDefaultServiceDescription('Rica Waxing', 'Waxing & Threading', 'FEMALE'),
    ).toContain('wax');

    const sampleCats = [
      normalizeServiceCategory({ id: 'c1', name: 'Haircut & Styling' }),
      normalizeServiceCategory({ id: 'c2', name: 'Beard & Shave' }),
      normalizeServiceCategory({ id: 'c3', name: 'Facial & Skin' }),
    ];
    expect(suggestCategoryForServiceName('Royal Beard Trim', sampleCats)?.id).toBe('c2');
    expect(suggestCategoryForServiceName('O3+ Glow Facial', sampleCats)?.id).toBe('c3');
  });
});
