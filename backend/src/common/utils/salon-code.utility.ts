/**
 * Shared utilities and reserved keyword definitions for Salon Codes.
 */
export const RESERVED_SALON_CODES: ReadonlySet<string> = new Set([
  'HI',
  'HII',
  'HIII',
  'HELLO',
  'HEY',
  'START',
  'MENU',
  'BOOK',
  'RESTART',
  'RESET',
  'YES',
  'NO',
  'CONFIRM',
  'CANCEL',
  'INFO',
  'SKIP',
  'BACK',
  'TODAY',
  'TOMORROW',
  'MALE',
  'FEMALE',
  'UNISEX',
  'KIDS',
  'SALON',
]);

export class SalonCodeUtility {
  /**
   * Normalizes a raw salon code to uppercase A-Z0-9 characters.
   */
  static normalize(raw: string | null | undefined): string {
    return (raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  /**
   * Checks whether a normalized or raw code matches 3-20 uppercase A-Z0-9 characters.
   */
  static isValidFormat(code: string): boolean {
    return /^[A-Z0-9]{3,20}$/.test(code);
  }

  /**
   * Checks whether a code collides with a reserved WhatsApp bot command keyword.
   */
  static isReserved(code: string): boolean {
    return RESERVED_SALON_CODES.has(SalonCodeUtility.normalize(code));
  }

  /**
   * Parses explicit deep-link/switch commands like `Hi_GLAMO01`, `Hi 1GLAM!`, `Hi #GLAMO01`,
   * or `book_GLAMO01` (requires `_` or `-` for `book` so typed `"book slot"` never matches).
   * Strips benign trailing sentence punctuation (`! . ? ,`) without touching inner characters.
   */
  static parseExplicitCommand(rawText: string | null | undefined): { matched: boolean; code: string } {
    const trimmed = (rawText || '').trim();
    const explicit = trimmed.match(/^(?:hi[_\s-]+|book[_-]+)#?([a-z0-9]{2,20})[!.,?]*$/i);
    if (!explicit) return { matched: false, code: '' };
    return {
      matched: true,
      code: SalonCodeUtility.normalize(explicit[1]),
    };
  }

  /**
   * Parses a standalone salon code message (e.g. `GLAMO01`, `#GLAMO01`, `1GLAM!`).
   * Requires at least one letter so pure-numeric menu selections (`1`, `2`, `1234`) never match,
   * and excludes reserved WhatsApp command keywords (`START`, `MENU`, `HELLO`, etc.).
   */
  static parseStandaloneCode(rawText: string | null | undefined): string | null {
    const cleaned = (rawText || '').trim().replace(/^#/, '').replace(/[!.,?]+$/, '');
    if (!/^(?=.*[a-z])[a-z0-9]{3,20}$/i.test(cleaned)) {
      return null;
    }
    const upper = cleaned.toUpperCase();
    if (RESERVED_SALON_CODES.has(upper)) {
      return null;
    }
    return upper;
  }

  /**
   * Whole-word greeting check so malformed explicit commands like `Hi_@@!` are reported
   * as unknown codes instead of falling back to the generic greeting prompt.
   */
  static isGenericGreeting(rawText: string | null | undefined): boolean {
    const trimmed = (rawText || '').trim();
    if (!trimmed) return true;
    const lower = trimmed.toLowerCase();
    if (lower.startsWith('hi_') || lower.startsWith('hi-') || lower.startsWith('book_') || lower.startsWith('book-')) {
      return false;
    }
    if (RESERVED_SALON_CODES.has(lower.replace(/[!.,?]+$/, '').toUpperCase())) {
      return true;
    }
    return /^(?:hi+|hello|hey)(?:[\s!.,?].*)?$/i.test(trimmed);
  }
}

