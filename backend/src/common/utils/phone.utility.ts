/**
 * Canonical phone number helpers shared across WhatsApp routing, session lookup, and salon onboarding.
 */
export class PhoneUtility {
  /**
   * Strips non-digit characters (preserving leading '+') and normalizes to canonical +<digits>.
   * 10-digit Indian mobile numbers are normalized to +91<10-digits>.
   */
  static normalizeToE164(raw: string | null | undefined, defaultCountryCode = '91'): string {
    if (!raw) return '';
    const digits = String(raw).replace(/\D/g, '');
    if (!digits) return '';
    if (digits.length === 10) {
      return `+${defaultCountryCode}${digits}`;
    }
    return `+${digits}`;
  }

  /**
   * Returns digits-only E.164 representation suitable for wa.me/<digits> URLs.
   */
  static toWaMeDigits(raw: string | null | undefined, defaultCountryCode = '91'): string {
    const e164 = PhoneUtility.normalizeToE164(raw, defaultCountryCode);
    return e164.replace(/^\+/, '');
  }

  /**
   * Returns deduplicated phone format variants for backward-compatible DB matching.
   */
  static queryVariants(raw: string | null | undefined, defaultCountryCode = '91'): string[] {
    if (!raw) return [];
    const trimmed = String(raw).trim();
    const cleaned = trimmed.replace(/[^\d+]/g, '');
    const e164 = PhoneUtility.normalizeToE164(raw, defaultCountryCode);
    const digitsOnly = e164.replace(/^\+/, '');
    const last10 = digitsOnly.length > 10 ? digitsOnly.slice(-10) : '';

    return Array.from(
      new Set([trimmed, cleaned, e164, digitsOnly, last10].filter((v) => Boolean(v))),
    );
  }
}

