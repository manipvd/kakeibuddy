import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';

const PREFIX = 'enc:v1';
const IV_BYTES = 12;
const KEY_BYTES = 32;

/**
 * Infrastructure-level field encryption for customer PII (email, phone, notes).
 * AES-256-GCM with a deterministic IV derived from HMAC(key, plaintext), so a given
 * value always produces the same ciphertext — exact-match lookups (booking-time
 * customer resolution, exact email/phone search) still work on stored ciphertext,
 * while substring search cannot. Stored as `enc:v1:<iv>:<tag>:<data>` base64url.
 * The key comes from PII_ENCRYPTION_KEY (64 hex chars). In development a missing
 * key falls back to an ephemeral one; in production the service refuses to boot.
 * Values without the envelope prefix are returned as-is, so pre-encryption rows
 * keep working until they are rewritten.
 */
@Injectable()
export class PiiService {
  private readonly logger = new Logger(PiiService.name);
  private readonly key: Buffer;

  constructor(keyHex: string | undefined, nodeEnv: string) {
    if (keyHex) {
      const key = Buffer.from(keyHex, 'hex');
      if (key.length !== KEY_BYTES) {
        throw new Error('PII_ENCRYPTION_KEY must be 32 bytes encoded as 64 hex characters');
      }
      this.key = key;
      return;
    }
    if (nodeEnv === 'production') {
      throw new Error('PII_ENCRYPTION_KEY is required in production');
    }
    this.key = randomBytes(KEY_BYTES);
    this.logger.warn(
      'PII_ENCRYPTION_KEY is not set — using an ephemeral key. PII written now cannot be decrypted after a restart.',
    );
  }

  encrypt(plaintext: string): string {
    const iv = createHmac('sha256', this.key)
      .update(`${PREFIX}:iv:${plaintext}`)
      .digest()
      .subarray(0, IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    return [PREFIX, iv, cipher.getAuthTag(), data]
      .map((part) => (Buffer.isBuffer(part) ? part.toString('base64url') : part))
      .join(':');
  }

  decrypt(stored: string): string {
    if (!this.isEncrypted(stored)) return stored;
    const [iv, tag, data] = stored.slice(PREFIX.length + 1).split(':');
    if (!iv || !tag || !data) return stored;
    const decipher = createDecipheriv('aes-256-gcm', this.key, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(data, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }

  encryptOrNull(value: string | null | undefined): string | null {
    return value == null ? null : this.encrypt(value);
  }

  decryptOrNull(value: string | null | undefined): string | null {
    return value == null ? null : this.decrypt(value);
  }

  isEncrypted(stored: string): boolean {
    return stored.startsWith(`${PREFIX}:`);
  }
}
