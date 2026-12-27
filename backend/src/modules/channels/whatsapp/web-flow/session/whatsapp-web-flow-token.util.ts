import * as crypto from 'crypto';
import { BadRequestException, GoneException } from '@nestjs/common';
import { WhatsAppWebFlowTokenPayload } from '../whatsapp-web-flow.types';

export const OPAQUE_SESSION_PREFIX = 'bk_';
const OPAQUE_TOKEN_REGEX = /^bk_[A-Za-z0-9_-]{20,64}$/;

/**
 * Generates an unguessable 144-bit cryptographically random opaque token
 * safe for URL paths (`bk_<24 base64url chars>`).
 */
export function generateOpaqueSessionToken(): string {
  return `${OPAQUE_SESSION_PREFIX}${crypto.randomBytes(18).toString('base64url')}`;
}

export function isOpaqueSessionToken(token: string): boolean {
  return OPAQUE_TOKEN_REGEX.test((token || '').trim());
}

/**
 * Hashes raw session tokens with SHA-256 before persistence/caching so leaked
 * DB snapshots or Redis dumps cannot be used to hijack active booking links.
 */
export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update((token || '').trim()).digest('hex');
}

/**
 * Masks tokens before emitting to logs (`bk_9xK2...nB3c`) so full URLs never hit stdout.
 */
export function maskTokenForLogs(token: string): string {
  const clean = (token || '').trim();
  if (clean.length <= 10) return '***';
  return `${clean.slice(0, 7)}...${clean.slice(-4)}`;
}

export function isLegacyEncryptedToken(token: string): boolean {
  const parts = (token || '').trim().split('.');
  return parts.length === 3 && parts.every((p) => p.length > 0);
}

export function deriveLegacyAesKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(secret).digest();
}

export function createLegacyAesToken(
  payload: WhatsAppWebFlowTokenPayload,
  secret: string,
): string {
  const key = deriveLegacyAesKey(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${authTag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

/**
 * Decodes and authenticates a legacy self-contained AES-256-GCM booking token.
 * Retained for 24h backward compatibility with already-dispatched `#wa-book/...` links.
 */
export function decryptLegacyAesToken(
  token: string,
  secret: string,
): WhatsAppWebFlowTokenPayload {
  const raw = (token || '').trim();
  const parts = raw.split('.');
  if (parts.length !== 3 || parts.some((p) => !p)) {
    throw new BadRequestException('Invalid booking session link.');
  }

  let payload: WhatsAppWebFlowTokenPayload;
  try {
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, 'base64url');
    const authTag = Buffer.from(tagB64, 'base64url');
    const ciphertext = Buffer.from(dataB64, 'base64url');

    if (iv.length !== 12 || authTag.length !== 16 || ciphertext.length === 0) {
      throw new Error('Malformed encrypted token parts');
    }

    const decipher = crypto.createDecipheriv('aes-256-gcm', deriveLegacyAesKey(secret), iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    payload = JSON.parse(decrypted);
  } catch {
    throw new BadRequestException('Invalid or tampered booking session link.');
  }

  if (!payload?.nonce || !payload?.salonId || !payload?.customerPhone || !payload?.exp) {
    throw new BadRequestException('Malformed booking session payload.');
  }

  if (Date.now() > payload.exp) {
    throw new GoneException('This booking link has expired after 24 hours. Please tap Book Slot again in WhatsApp.');
  }

  return payload;
}
