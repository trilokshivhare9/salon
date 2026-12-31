import { describe, expect, it } from 'vitest';
import {
  buildGoogleMapsDirectionsUrl,
  buildWhatsAppQrInfo,
  composeAddressString,
  evaluatePasswordStrength,
  isRawGpsCoordinateUrl,
  parseAddressParts,
  validateBookingPolicyInput,
} from '@/features/settings/utils/settings-helpers';

describe('settings-helpers', () => {
  it('parses street, landmark, and 6-digit PIN code cleanly', () => {
    const parsed = parseAddressParts(
      'Shop 4, Orbit Mall, Vijay Nagar - 452010',
      'Indore',
      'Madhya Pradesh',
    );
    expect(parsed.street).toBe('Shop 4');
    expect(parsed.landmark).toBe('Orbit Mall, Vijay Nagar');
    expect(parsed.pincode).toBe('452010');
    expect(parsed.city).toBe('Indore');
    expect(parsed.state).toBe('Madhya Pradesh');
    expect(composeAddressString(parsed.street, parsed.landmark)).toBe(
      'Shop 4, Orbit Mall, Vijay Nagar',
    );
  });

  it('builds shared and dedicated WhatsApp QR link info accurately', () => {
    const shared = buildWhatsAppQrInfo(
      {
        name: 'MP09',
        slug: 'mp09',
        salonCode: 'mp09',
        whatsappMode: 'SHARED',
        whatsappDisplayPhoneNumber: '+91 79998 17743',
      },
      'https://app.styleslot.in',
    );

    expect(shared.isShared).toBe(true);
    expect(shared.salonCode).toBe('MP09');
    expect(shared.targetUrl).toBe('https://wa.me/917999817743?text=Hi_MP09');
    expect(shared.step2Text).toBe('Send "Hi_MP09"');
    expect(shared.bookingUrl).toBe('https://app.styleslot.in/#book/mp09');

    const dedicated = buildWhatsAppQrInfo(
      {
        name: 'Luxe',
        slug: 'luxe',
        salonCode: 'LUX01',
        whatsappMode: 'DEDICATED',
        whatsappDisplayPhoneNumber: '+919988776655',
      },
      'https://app.styleslot.in',
    );
    expect(dedicated.isShared).toBe(false);
    expect(dedicated.targetUrl).toBe('https://wa.me/919988776655?text=Hi');
    expect(dedicated.step2Text).toBe('Send "Hi"');

    // Without originOverride, never points back to admin panel; uses public booking origin
    const defaultOriginInfo = buildWhatsAppQrInfo({
      name: 'Trilok',
      slug: 'trilok',
      salonCode: 'TRILO01',
    });
    expect(defaultOriginInfo.bookingUrl).toMatch(/#book\/trilok$/);
    expect(defaultOriginInfo.bookingUrl).not.toContain(':8082');
  });

  it('validates advance booking and cancellation policy bounds', () => {
    expect(
      validateBookingPolicyInput({ maxAdvanceDays: 7, cancelWindowHours: 2 })
        .valid,
    ).toBe(true);
    expect(
      validateBookingPolicyInput({ maxAdvanceDays: 0, cancelWindowHours: 2 })
        .valid,
    ).toBe(false);
    expect(
      validateBookingPolicyInput({ maxAdvanceDays: 7, cancelWindowHours: 96 })
        .valid,
    ).toBe(false);
  });

  it('evaluates password strength levels properly', () => {
    expect(evaluatePasswordStrength('').score).toBe(0);
    expect(evaluatePasswordStrength('short').minLengthMet).toBe(false);
    expect(evaluatePasswordStrength('abcdefgh').tone).toBe('rose');
    expect(evaluatePasswordStrength('Salon@2026Strong').score).toBe(4);
  });

  it('prefers GPS coordinates when generating Google Maps directions', () => {
    expect(
      buildGoogleMapsDirectionsUrl({
        latitude: 22.7533,
        longitude: 75.8937,
        addressParts: ['Vijay Nagar', 'Indore'],
      }),
    ).toBe('https://www.google.com/maps/dir/?api=1&destination=22.7533,75.8937');
  });

  it('rejects raw GPS coordinate URLs when validating Google Review links', () => {
    expect(isRawGpsCoordinateUrl('https://maps.google.com/?q=22.7196,75.8577')).toBe(
      true,
    );
    expect(isRawGpsCoordinateUrl('https://www.google.com/maps/@22.71,75.85,17z')).toBe(
      true,
    );
    expect(isRawGpsCoordinateUrl('https://g.page/r/CyX_test/review')).toBe(false);
    expect(
      isRawGpsCoordinateUrl('https://search.google.com/local/writereview?placeid=123'),
    ).toBe(false);
  });
});
