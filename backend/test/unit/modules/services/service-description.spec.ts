import { ConfigService } from '@nestjs/config';
import { ServiceGender } from '@prisma/client';
import { ServicesAiScannerService } from '../../../../src/modules/salon-admin/services/ai-scanner/services-ai-scanner.service';
import { buildMarketServiceDescription } from '../../../../src/modules/salon-admin/services/ai-scanner/service-description-catalog';

describe('ServicesAiScannerService description suggestions', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('produces concrete plain-English service steps across common salon services', () => {
    expect(
      buildMarketServiceDescription({
        name: "Women's Haircut",
        category: 'Haircut & Styling',
        targetGender: ServiceGender.FEMALE,
      }),
    ).toContain('Hair wash');

    expect(
      buildMarketServiceDescription({
        name: 'Beard Styling',
        category: 'Beard & Shave',
        targetGender: ServiceGender.MALE,
      }),
    ).toContain('beard shaping');

    expect(
      buildMarketServiceDescription({
        name: 'O3+ Glow Facial',
        category: 'Facial & Skin',
        targetGender: ServiceGender.UNISEX,
      }),
    ).toContain('scrub');

    expect(
      buildMarketServiceDescription({
        name: 'Root Touch-Up',
        category: 'Hair Coloring',
        targetGender: ServiceGender.FEMALE,
      }),
    ).toContain('grey coverage');

    expect(
      buildMarketServiceDescription({
        name: 'Keratin Treatment',
        category: 'Hair Treatments',
        targetGender: ServiceGender.UNISEX,
      }),
    ).toContain('Frizz-control');
  });

  it('falls back cleanly to market catalog when GEMINI_API_KEY is missing', async () => {
    const configService = {
      get: jest.fn().mockReturnValue(undefined),
    } as unknown as ConfigService;
    const prevEnv = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    try {
      const service = new ServicesAiScannerService(configService);
      const res = await service.suggestServiceDescription({
        name: 'Hair Spa',
        category: 'Hair Treatments',
        targetGender: ServiceGender.FEMALE,
        durationMinutes: 60,
      });

      expect(res.source).toBe('template');
      expect(res.description).toContain('steam');
      expect(res.description.length).toBeGreaterThan(20);
    } finally {
      if (prevEnv !== undefined) process.env.GEMINI_API_KEY = prevEnv;
    }
  });

  it('returns cached Gemini output on repeat calls and falls back on fetch failure', async () => {
    const configService = {
      get: jest.fn().mockReturnValue('fake-gemini-key'),
    } as unknown as ConfigService;
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    description: 'Deep hair wash, precision cut, and neat blow-dry set.',
                  }),
                },
              ],
            },
          },
        ],
      }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const service = new ServicesAiScannerService(configService);
    const first = await service.suggestServiceDescription({
      name: 'Precision Cut',
      category: 'Haircut & Styling',
      targetGender: ServiceGender.UNISEX,
      durationMinutes: 30,
    });
    expect(first).toEqual({
      description: 'Deep hair wash, precision cut, and neat blow-dry set.',
      source: 'ai',
    });

    // Second call with exact same parameters must hit 24h in-memory cache
    const second = await service.suggestServiceDescription({
      name: 'Precision Cut',
      category: 'Haircut & Styling',
      targetGender: ServiceGender.UNISEX,
      durationMinutes: 30,
    });
    expect(second).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Simulate network failure on a new service -> returns template cleanly, never throws
    global.fetch = jest.fn().mockRejectedValue(new Error('Network down')) as unknown as typeof fetch;
    const fallbackRes = await service.suggestServiceDescription({
      name: 'Pedicure Spa',
      category: 'Nails & Pedicure',
      targetGender: ServiceGender.FEMALE,
      durationMinutes: 45,
    });
    expect(fallbackRes.source).toBe('template');
    expect(fallbackRes.description.toLowerCase()).toContain('foot');
  });
});
