import { describe, expect, test } from 'bun:test';
import { isPublicCalendarIPv4 } from './fetch';

describe('calendar fetch address policy', () => {
  for (const address of ['8.8.8.8', '1.1.1.1', '185.199.108.153']) {
    test('allows public IPv4 address ' + address, () => {
      expect(isPublicCalendarIPv4(address)).toBe(true);
    });
  }

  for (const address of [
    '0.0.0.0', '10.0.0.1', '100.64.0.1', '127.0.0.1',
    '169.254.169.254', '172.16.0.1', '172.31.255.254',
    '192.0.2.10', '192.168.1.1', '198.18.0.1',
    '198.51.100.4', '203.0.113.9', '224.0.0.1',
    '240.0.0.1', '255.255.255.255', '::1', 'not-an-ip',
  ]) {
    test('rejects non-public or invalid address ' + address, () => {
      expect(isPublicCalendarIPv4(address)).toBe(false);
    });
  }
});
