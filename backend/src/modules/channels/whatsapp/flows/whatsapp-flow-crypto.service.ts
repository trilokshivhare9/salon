import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

export class FlowDecryptionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FlowDecryptionError';
  }
}

export interface FlowEncryptedRequestBody {
  encrypted_aes_key: string;
  encrypted_flow_data: string;
  initial_vector: string;
}

export interface DecryptedFlowPayloadResult {
  decryptedBody: Record<string, any>;
  aesKeyBuffer: Buffer;
  initialVectorBuffer: Buffer;
}

export interface FlowTokenPayload {
  v: 1;
  sid: string;   // salonId
  ph: string;    // normalized customer phone
  pid: string;   // phoneNumberId
  nonce: string; // session key nonce
  iat: number;   // issued at (epoch sec)
  exp: number;   // expires at (epoch sec)
}

@Injectable()
export class WhatsAppFlowCryptoService {
  private readonly logger = new Logger(WhatsAppFlowCryptoService.name);
  private warnedMissingSecret = false;

  constructor(private readonly configService: ConfigService) { }

  private getPrivateKeyPem(): string {
    const raw =
      this.configService.get<string>('whatsapp.flowPrivateKey') ||
      process.env.WHATSAPP_FLOW_PRIVATE_KEY ||
      '';
    return raw.replace(/\\n/g, '\n').trim();
  }

  private getMetaAppSecret(): string {
    return (
      this.configService.get<string>('whatsapp.metaAppSecret') ||
      process.env.META_APP_SECRET ||
      ''
    ).trim();
  }

  private getFlowTokenSecret(): string {
    return (
      this.configService.get<string>('whatsapp.flowTokenSecret') ||
      process.env.WHATSAPP_FLOW_TOKEN_SECRET ||
      this.configService.get<string>('jwt.secret') ||
      process.env.JWT_SECRET ||
      'dev-whatsapp-flow-token-secret'
    ).trim();
  }

  public isConfigured(): boolean {
    return Boolean(this.getPrivateKeyPem());
  }

  /**
   * Verifies Meta's X-Hub-Signature-256 HMAC-SHA256 against the raw HTTP request bytes.
   * When META_APP_SECRET is unset: permits requests in non-production environments (with a single warning),
   * and rejects fail-closed in production.
   */
  public verifySignature(rawBody: Buffer | string | undefined, signatureHeader: string | undefined): boolean {
    const appSecret = this.getMetaAppSecret();
    const nodeEnv = (
      this.configService.get<string>('nodeEnv') ||
      process.env.NODE_ENV ||
      'development'
    ).toLowerCase();

    if (!appSecret) {
      if (nodeEnv === 'production') {
        this.logger.error('[FlowCrypto] META_APP_SECRET is required in production to verify X-Hub-Signature-256.');
        return false;
      }
      if (!this.warnedMissingSecret) {
        this.logger.warn('[FlowCrypto] META_APP_SECRET not set; bypassing HMAC verification in non-production.');
        this.warnedMissingSecret = true;
      }
      return true;
    }

    if (!rawBody || !signatureHeader || !signatureHeader.startsWith('sha256=')) {
      return false;
    }

    const expectedHex = crypto
      .createHmac('sha256', appSecret)
      .update(rawBody)
      .digest('hex');
    const providedHex = signatureHeader.slice('sha256='.length).trim();

    if (expectedHex.length !== providedHex.length) {
      return false;
    }

    try {
      return crypto.timingSafeEqual(
        Buffer.from(expectedHex, 'hex'),
        Buffer.from(providedHex, 'hex'),
      );
    } catch {
      return false;
    }
  }

  /**
   * Decrypts incoming Meta WhatsApp Flow Data Exchange payload (RSA-OAEP-256 + AES-128/256-GCM).
   */
  public decryptRequest(
    body: FlowEncryptedRequestBody,
    privateKeyOverride?: string,
  ): DecryptedFlowPayloadResult {
    const privateKeyPem = (privateKeyOverride || this.getPrivateKeyPem()).trim();
    if (!privateKeyPem) {
      throw new FlowDecryptionError('WHATSAPP_FLOW_PRIVATE_KEY is not configured.');
    }

    if (!body?.encrypted_aes_key || !body?.encrypted_flow_data || !body?.initial_vector) {
      throw new FlowDecryptionError('Incomplete encrypted Flow request payload.');
    }

    try {
      const encryptedAesKey = Buffer.from(body.encrypted_aes_key, 'base64');
      const aesKeyBuffer = crypto.privateDecrypt(
        {
          key: privateKeyPem,
          padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
          oaepHash: 'sha256',
        },
        encryptedAesKey,
      );

      const flowDataBuffer = Buffer.from(body.encrypted_flow_data, 'base64');
      const initialVectorBuffer = Buffer.from(body.initial_vector, 'base64');

      const TAG_LENGTH = 16;
      if (flowDataBuffer.length <= TAG_LENGTH) {
        throw new Error('Encrypted flow data shorter than GCM auth tag.');
      }

      const encryptedFlowBody = flowDataBuffer.subarray(0, -TAG_LENGTH);
      const authTag = flowDataBuffer.subarray(-TAG_LENGTH);

      const algorithm = aesKeyBuffer.length === 32 ? 'aes-256-gcm' : 'aes-128-gcm';
      const decipher = crypto.createDecipheriv(algorithm, aesKeyBuffer, initialVectorBuffer);
      decipher.setAuthTag(authTag);

      const decryptedUtf8 = Buffer.concat([
        decipher.update(encryptedFlowBody),
        decipher.final(),
      ]).toString('utf8');

      return {
        decryptedBody: JSON.parse(decryptedUtf8),
        aesKeyBuffer,
        initialVectorBuffer,
      };
    } catch (err: any) {
      throw new FlowDecryptionError(`Failed to decrypt Meta Flow payload: ${err?.message || err}`);
    }
  }

  /**
   * Encrypts response JSON using the unwrapped AES key and bitwise-inverted initial vector.
   */
  public encryptResponse(
    responsePayload: Record<string, any>,
    aesKeyBuffer: Buffer,
    initialVectorBuffer: Buffer,
  ): string {
    const flippedIv = Buffer.alloc(initialVectorBuffer.length);
    for (let i = 0; i < initialVectorBuffer.length; i++) {
      flippedIv[i] = initialVectorBuffer[i] ^ 0xff;
    }

    const algorithm = aesKeyBuffer.length === 32 ? 'aes-256-gcm' : 'aes-128-gcm';
    const cipher = crypto.createCipheriv(algorithm, aesKeyBuffer, flippedIv);
    const encrypted = Buffer.concat([
      cipher.update(JSON.stringify(responsePayload), 'utf8'),
      cipher.final(),
      cipher.getAuthTag(),
    ]);

    return encrypted.toString('base64');
  }

  /**
   * Generates an opaque HMAC-signed flow_token binding the Flow session to a specific salon + customer.
   */
  public signFlowToken(
    input: { salonId: string; customerPhone: string; phoneNumberId: string; nonce?: string },
    ttlSeconds = 86400,
  ): string {
    const now = Math.floor(Date.now() / 1000);
    const payload: FlowTokenPayload = {
      v: 1,
      sid: input.salonId,
      ph: input.customerPhone,
      pid: input.phoneNumberId || '',
      nonce: input.nonce || crypto.randomBytes(8).toString('hex'),
      iat: now,
      exp: now + ttlSeconds,
    };

    const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', this.getFlowTokenSecret())
      .update(encodedPayload)
      .digest('base64url');

    return `${encodedPayload}.${sig}`;
  }

  /**
   * Verifies signature & expiry of an incoming flow_token. Returns null if invalid/expired.
   */
  public verifyFlowToken(token: string | undefined): FlowTokenPayload | null {
    if (!token || typeof token !== 'string') return null;
    const dotIdx = token.indexOf('.');
    if (dotIdx <= 0) return null;

    const encodedPayload = token.slice(0, dotIdx);
    const providedSig = token.slice(dotIdx + 1);
    if (!encodedPayload || !providedSig) return null;

    const expectedSig = crypto
      .createHmac('sha256', this.getFlowTokenSecret())
      .update(encodedPayload)
      .digest('base64url');

    if (expectedSig.length !== providedSig.length) return null;

    try {
      const ok = crypto.timingSafeEqual(
        Buffer.from(expectedSig, 'utf8'),
        Buffer.from(providedSig, 'utf8'),
      );
      if (!ok) return null;

      const decoded = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as FlowTokenPayload;
      if (!decoded || decoded.v !== 1 || !decoded.sid || !decoded.ph || !decoded.nonce) {
        return null;
      }

      const now = Math.floor(Date.now() / 1000);
      if (typeof decoded.exp !== 'number' || decoded.exp <= now) {
        return null;
      }

      return decoded;
    } catch {
      return null;
    }
  }
}

