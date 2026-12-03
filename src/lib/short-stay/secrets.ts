import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';

function readKey(encodedKey: string): Buffer {
  const key = Buffer.from(encodedKey, 'base64');
  if (key.length !== 32) {
    throw new Error('SHORT_STAY_FEED_ENCRYPTION_KEY must be a base64-encoded 32-byte key.');
  }
  return key;
}

/** Encrypt a feed URL before it is persisted; feed URLs are bearer secrets. */
export function encryptFeedUrl(value: string, encodedKey = process.env.SHORT_STAY_FEED_ENCRYPTION_KEY): string {
  if (!encodedKey) throw new Error('Short-stay feed encryption is not configured.');
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, readKey(encodedKey), iv);
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ['v1', iv.toString('base64url'), tag.toString('base64url'), ciphertext.toString('base64url')].join('.');
}

export function decryptFeedUrl(value: string, encodedKey = process.env.SHORT_STAY_FEED_ENCRYPTION_KEY): string {
  if (!encodedKey) throw new Error('Short-stay feed encryption is not configured.');
  const [version, ivValue, tagValue, ciphertextValue, extra] = value.split('.');
  if (version !== 'v1' || !ivValue || !tagValue || !ciphertextValue || extra !== undefined) {
    throw new Error('Stored calendar feed secret has an unsupported format.');
  }
  const iv = Buffer.from(ivValue, 'base64url');
  const tag = Buffer.from(tagValue, 'base64url');
  const ciphertext = Buffer.from(ciphertextValue, 'base64url');
  if (iv.length !== 12 || tag.length !== 16 || ciphertext.length > 2_000) {
    throw new Error('Stored calendar feed secret is invalid.');
  }
  const decipher = createDecipheriv(ALGORITHM, readKey(encodedKey), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

export function hashCalendarFeedUrl(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function hashCalendarExportToken(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
