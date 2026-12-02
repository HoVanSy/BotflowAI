import { createHash, randomBytes } from 'node:crypto';

const API_KEY_PREFIX = 'bf_live_';
const API_KEY_PATTERN = /^bf_live_[A-Za-z0-9_-]{43}$/;

export function createApiKeySecret(): string {
  return `${API_KEY_PREFIX}${randomBytes(32).toString('base64url')}`;
}

export function hashApiKeySecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

export function isApiKeySecretFormat(secret: string): boolean {
  return API_KEY_PATTERN.test(secret);
}
