import { describe, expect, it } from 'bun:test';
import {
  addCalendarDays,
  applyCalendarBuffers,
  generateCalendarFeed,
  normalizeCalendarFeedUrl,
  parseCalendarFeed,
} from './calendar';

describe('calendar feed URL validation', () => {
  it('normalizes webcal and bare public host URLs', () => {
    expect(normalizeCalendarFeedUrl('webcal://calendar.example.com/feed.ics')).toEqual({
      ok: true, url: 'https://calendar.example.com/feed.ics',
    });
    expect(normalizeCalendarFeedUrl('calendar.example.com/feed.ics')).toMatchObject({ ok: true });
  });

  it.each([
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
  ])('rejects unsafe or unsupported URL %s', (url) => {
    expect(normalizeCalendarFeedUrl(url).ok).toBe(false);
  });
});

describe('calendar feed parser', () => {
  it('parses all-day bookings and preserves exclusive checkout', () => {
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

  it('handles folded lines, case-insensitive fields and day durations', () => {
    const events = parseCalendarFeed([
      'BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'uid:stay-',
      ' 2', 'dtstart;VALUE=DATE:20270201', 'DURATION:P3D',
      'END:VEVENT', 'END:VCALENDAR',
    ].join('\n'));
    expect(events[0]).toMatchObject({ uid: 'stay-2', startDate: '2027-02-01', endDate: '2027-02-04' });
  });

  it('ignores cancelled events', () => {
    expect(parseCalendarFeed([
      'BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:cancelled',
      'STATUS:CANCELLED', 'END:VEVENT', 'END:VCALENDAR',
    ].join('\n'))).toEqual([]);
  });

  it.each([
    'BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:x\nDTSTART;VALUE=DATE:20270230\nEND:VEVENT\nEND:VCALENDAR',
    'BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:x\nDTSTART;VALUE=DATE:20270201\nRRULE:FREQ=WEEKLY\nEND:VEVENT\nEND:VCALENDAR',
    'BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:x\nDTSTART;VALUE=DATE:20270201',
    '<html>upstream error</html>',
  ])('rejects incomplete or unsupported feed snapshots', (feed) => {
    expect(() => parseCalendarFeed(feed)).toThrow();
  });
});

describe('calendar export and buffers', () => {
  it('round-trips events and emits CRLF-terminated lines', () => {
    const event = { uid: 'hostpro-1', summary: 'Blocked, private', startDate: '2027-02-01', endDate: '2027-02-04' };
    const output = generateCalendarFeed([event], 'HostPro; Kampala');
    expect(output.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(parseCalendarFeed(output)[0]).toMatchObject(event);
    expect(output).toContain('X-WR-CALNAME:HostPro\\; Kampala');
  });

  it('merges overlapping buffered ranges while preserving same-day turnover at zero buffer', () => {
    const events = [
      { uid: 'a', summary: 'stay', startDate: '2027-02-01', endDate: '2027-02-05' },
      { uid: 'b', summary: 'stay', startDate: '2027-02-06', endDate: '2027-02-10' },
    ];
    expect(applyCalendarBuffers(events, 0, 0, 'airbnb')).toHaveLength(2);
    expect(applyCalendarBuffers(events, 0, 1, 'airbnb')).toHaveLength(1);
  });

  it('adds and subtracts days across month and year boundaries', () => {
    expect(addCalendarDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addCalendarDays('2027-01-30', 4)).toBe('2027-02-03');
  });
});
