import { describe, expect, test } from 'bun:test';
import {
  addCalendarDays,
  applyCalendarBuffers,
  generateCalendarFeed,
  normalizeCalendarFeedUrl,
  parseCalendarFeed,
} from './calendar';

describe('calendar feed URL validation', () => {
  test('normalizes webcal and bare public host URLs', () => {
    expect(normalizeCalendarFeedUrl('webcal://calendar.example.com/feed.ics')).toEqual({
      ok: true, url: 'https://calendar.example.com/feed.ics',
    });
    expect(normalizeCalendarFeedUrl('calendar.example.com/feed.ics')).toMatchObject({ ok: true });
  });

  for (const url of [
    'http://localhost/feed.ics',
    'http://127.0.0.1/feed.ics',
    'http://10.1.2.3/feed.ics',
    'http://192.168.1.10/feed.ics',
    'http://169.254.169.254/latest/meta-data',
    'http://[::1]/feed.ics',
    'http://router.local/feed.ics',
    'https://user:pass@calendar.example.com/feed.ics',
    'ftp://calendar.example.com/feed.ics',
    'https://calendar.example.com:8443/feed.ics',
  ]) {
    test('rejects unsafe or unsupported URL ' + url, () => {
      expect(normalizeCalendarFeedUrl(url).ok).toBe(false);
    });
  }
});

describe('calendar feed parser', () => {
  test('parses all-day bookings and preserves exclusive checkout', () => {
    const events = parseCalendarFeed([
      'BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:booking-1',
      'DTSTART;VALUE=DATE:20270110', 'DTEND;VALUE=DATE:20270114',
      'SUMMARY:Reserved', 'END:VEVENT', 'END:VCALENDAR',
    ].join('\r\n'));
    expect(events).toEqual([{
      uid: 'booking-1', summary: 'Reserved',
      startDate: '2027-01-10', endDate: '2027-01-14',
    }]);
  });

  test('handles folded lines, case-insensitive fields and day durations', () => {
    const events = parseCalendarFeed([
      'BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'uid:stay-',
      ' 2', 'dtstart;VALUE=DATE:20270201', 'DURATION:P3D',
      'END:VEVENT', 'END:VCALENDAR',
    ].join('\n'));
    expect(events[0]).toMatchObject({ uid: 'stay-2', startDate: '2027-02-01', endDate: '2027-02-04' });
  });

  test('ignores cancelled events', () => {
    expect(parseCalendarFeed([
      'BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:cancelled',
      'STATUS:CANCELLED', 'END:VEVENT', 'END:VCALENDAR',
    ].join('\n'))).toEqual([]);
  });

  for (const feed of [
    'BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:x\nDTSTART;VALUE=DATE:20270230\nEND:VEVENT\nEND:VCALENDAR',
    'BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:x\nDTSTART;VALUE=DATE:20270201\nRRULE:FREQ=WEEKLY\nEND:VEVENT\nEND:VCALENDAR',
    'BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:x\nDTSTART;VALUE=DATE:20270201',
    '<html>upstream error</html>',
  ]) {
    test('rejects incomplete or unsupported feed snapshots', () => {
      expect(() => parseCalendarFeed(feed)).toThrow();
    });
  }
});

describe('calendar export and buffers', () => {
  test('round-trips events and emits CRLF-terminated lines', () => {
    const event = { uid: 'hostpro-1', summary: 'Blocked, private', startDate: '2027-02-01', endDate: '2027-02-04' };
    const output = generateCalendarFeed([event], 'HostPro; Kampala');
    expect(output.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(parseCalendarFeed(output)[0]).toMatchObject(event);
    expect(output).toContain('X-WR-CALNAME:HostPro\\; Kampala');
  });

  test('merges overlapping buffered ranges while preserving same-day turnover at zero buffer', () => {
    const events = [
      { uid: 'a', summary: 'stay', startDate: '2027-02-01', endDate: '2027-02-05' },
      { uid: 'b', summary: 'stay', startDate: '2027-02-06', endDate: '2027-02-10' },
    ];
    expect(applyCalendarBuffers(events, 0, 0, 'airbnb')).toHaveLength(2);
    expect(applyCalendarBuffers(events, 0, 1, 'airbnb')).toHaveLength(1);
  });

  test('adds and subtracts days across month and year boundaries', () => {
    expect(addCalendarDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addCalendarDays('2027-01-30', 4)).toBe('2027-02-03');
  });
});
