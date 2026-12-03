import { describe, expect, test } from 'bun:test';
import { decryptFeedUrl, encryptFeedUrl, hashCalendarExportToken, hashCalendarFeedUrl } from './secrets';

const KEY = Buffer.from('01234567890123456789012345678901').toString('base64');

describe('calendar secret storage', () => {
  test('encrypts and decrypts a bearer feed URL without storing the original value', () => {
    const url = 'https://calendar.example.com/private/opaque-feed-token.ics';
    const encrypted = encryptFeedUrl(url, KEY);
    expect(encrypted).not.toContain(url);
    expect(encrypted.startsWith('v1.')).toBe(true);
    expect(decryptFeedUrl(encrypted, KEY)).toBe(url);
  });

  test('rejects tampering and wrong encryption keys', () => {
    const encrypted = encryptFeedUrl('https://calendar.example.com/feed.ics', KEY);
    const parts = encrypted.spltest('.');
    parts[3] = Buffer.from('tampered').toString('base64url');
    expect(() => decryptFeedUrl(parts.join('.'), KEY)).toThrow();
    expect(() => decryptFeedUrl(encrypted, Buffer.from('abcdefghijklmnopqrstuvwxyzABCDEF').toString('base64'))).toThrow();
  });

  test('uses stable one-way hashes for deduplication and lookup', () => {
    expect(hashCalendarFeedUrl('https://calendar.example.com/feed.ics'))
      .toBe(hashCalendarFeedUrl('https://calendar.example.com/feed.ics'));
    expect(hashCalendarExportToken('opaque-token')).not.toBe('opaque-token');
  });

  test('refuses incorrectly sized encryption keys', () => {
    expect(() => encryptFeedUrl('https://calendar.example.com/feed.ics', Buffer.from('tiny').toString('base64'))).toThrow();
  });
});
