/**
 * HostPro short-stay calendar primitives.
 *
 * Adapted from Gribadan/RentTools.io (MIT, Copyright (c) 2026 Gribadan).
 * HostPro-specific hardening: strict feed URL normalization and rejection of
 * local/private literal hosts. DNS resolution and redirect validation MUST
 * still be enforced by the eventual outbound fetcher (see docs).
 */

import { isIP } from 'node:net';

export interface CalendarEvent {
  uid: string;
  summary: string;
  startDate: string; // YYYY-MM-DD; checkout/end is exclusive
  endDate: string;
}

export type UrlValidation =
  | { ok: true; url: string }
  | { ok: false; error: string };

const MAX_URL_LENGTH = 2_000;

function isPrivateIpv4(host: string): boolean {
  const parts = host.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b] = parts;
  return a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 192 && (b === 0 || b === 88 || b === 168)) ||
    (a === 198 && (b === 18 || b === 19 || b === 51)) ||
    (a === 203 && b === 0);
}

function isLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') ||
      host.endsWith('.local') || host.endsWith('.internal') ||
      host.endsWith('.test') || host.endsWith('.invalid')) return true;
  if (isIP(host) === 4) return isPrivateIpv4(host) || host === '255.255.255.255';
  // All IPv6 literals are rejected at this boundary. The outbound fetch layer
  // may allow public IPv6 only after resolving and validating every address.
  if (isIP(host) === 6) return true;
  return !host.includes('.') || host.includes('..');
}

/**
 * Accept only hosted HTTP(S) calendar feeds. This is input validation, not a
 * complete SSRF defence: the fetcher must resolve DNS, reject private/reserved
 * results, pin the chosen address, and revalidate every redirect target.
 */
export function normalizeCalendarFeedUrl(raw: unknown): UrlValidation {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { ok: false, error: 'A calendar feed URL is required.' };
  }
  let value = raw.trim();
  if (value.length > MAX_URL_LENGTH) {
    return { ok: false, error: 'Calendar feed URL is too long.' };
  }
  if (/^webcal:\/\//i.test(value)) value = value.replace(/^webcal:\/\//i, 'https://');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) value = `https://${value}`;

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return { ok: false, error: 'Enter a valid calendar feed URL.' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Calendar feeds must use HTTPS or HTTP.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Calendar feed URLs must not contain credentials.' };
  }
  if (isLocalHostname(parsed.hostname)) {
    return { ok: false, error: 'Calendar feed must use a public internet hostname.' };
  }
  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    return { ok: false, error: 'Calendar feeds may only use standard web ports.' };
  }
  parsed.hash = '';
  return { ok: true, url: parsed.toString() };
}

export function addCalendarDays(date: string, days: number): string {
  if (!isValidDate(date) || !Number.isInteger(days) || Math.abs(days) > 36_500) {
    throw new Error('Invalid calendar date or day offset.');
  }
  const value = new Date(`${date}T12:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function unescapeICalText(value: string): string {
  return value.replace(/\\\\([nN,;\\\\])/g, (_match, escaped: string) => {
    if (escaped === 'n' || escaped === 'N') return '\\n';
    return escaped;
  });
}

function extractICalDate(value: string): string {
  const match = value.match(/^(\d{4})(\d{2})(\d{2})(?:T\d{6}Z?)?$/i);
  if (!match) throw new Error('Invalid or missing iCal event date.');
  const date = `${match[1]}-${match[2]}-${match[3]}`;
  if (!isValidDate(date)) throw new Error('Invalid iCal event date.');
  return date;
}

/**
 * Strict snapshot parser. A malformed or unsupported feed throws so callers
 * cannot accidentally treat a partial parse as authoritative availability.
 * Recurrence is deliberately rejected until expanded with a proven RFC 5545
 * implementation.
 */
export function parseCalendarFeed(input: string): CalendarEvent[] {
  if (typeof input !== 'string' || input.length > 2_000_000) {
    throw new Error('Calendar feed is missing or exceeds the 2 MB limit.');
  }
  const lines = input.replace(/^\uFEFF/, '').replace(/\r?\n[ \t]/g, '')
    .split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines[0]?.toUpperCase() !== 'BEGIN:VCALENDAR' ||
      lines[lines.length - 1]?.toUpperCase() !== 'END:VCALENDAR') {
    throw new Error('Incomplete or invalid calendar feed; existing bookings were preserved.');
  }

  const stack: string[] = [];
  const events: CalendarEvent[] = [];
  const seen = new Set<string>();
  let fields = new Map<string, string>();

  for (const line of lines) {
    const separator = line.indexOf(':');
    if (separator < 1) throw new Error('Invalid calendar content line.');
    const name = line.slice(0, separator).split(';')[0].toUpperCase();
    const value = line.slice(separator + 1);

    if (name === 'BEGIN') {
      const component = value.toUpperCase();
      if (component === 'VCALENDAR' && stack.length !== 0) throw new Error('Nested calendar component.');
      if (component === 'VEVENT') {
        if (stack.join('/') !== 'VCALENDAR') throw new Error('Invalid event nesting.');
        fields = new Map();
      }
      stack.push(component);
      continue;
    }

    if (name === 'END') {
      if (stack.pop() !== value.toUpperCase()) throw new Error('Incomplete calendar component.');
      if (value.toUpperCase() !== 'VEVENT') continue;
      if (fields.get('STATUS')?.toUpperCase() === 'CANCELLED') continue;
      if (['RRULE', 'RDATE', 'RECURRENCE-ID'].some((key) => fields.has(key))) {
        throw new Error('Recurring calendar events are not supported yet; existing bookings were preserved.');
      }
      const uid = fields.get('UID')?.trim() ?? '';
      if (!uid || uid.length > 512 || seen.has(uid)) throw new Error('Calendar event has a missing or duplicate UID.');
      const rawStart = fields.get('DTSTART') ?? '';
      const startDate = extractICalDate(rawStart);
      let endDate: string;
      if (fields.has('DTEND')) {
        endDate = extractICalDate(fields.get('DTEND')!);
      } else if (fields.has('DURATION')) {
        const duration = fields.get('DURATION')!.match(/^P(?:(\d+)W)?(?:(\d+)D)?$/i);
        const days = duration ? Number(duration[1] || 0) * 7 + Number(duration[2] || 0) : 0;
        if (!Number.isSafeInteger(days) || days < 1 || days > 36_500) throw new Error('Unsupported calendar event duration.');
        endDate = addCalendarDays(startDate, days);
      } else if (!rawStart.includes('T')) {
        endDate = addCalendarDays(startDate, 1);
      } else {
        throw new Error('Timed calendar events require an explicit end or duration.');
      }
      if (endDate <= startDate) throw new Error('Calendar event end must be after its start.');
      seen.add(uid);
      events.push({ uid, summary: unescapeICalText(fields.get('SUMMARY') ?? ''), startDate, endDate });
      continue;
    }

    if (stack.join('/') === 'VCALENDAR/VEVENT') fields.set(name, value);
  }
  if (stack.length) throw new Error('Incomplete calendar feed.');
  return events;
}

function escapeICalText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,').replace(/;/g, '\\;');
}

export function generateCalendarFeed(events: CalendarEvent[], name = 'HostPro Availability'): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HostPro//ShortStayCalendar//EN',
    `X-WR-CALNAME:${escapeICalText(name)}`,
    'METHOD:PUBLISH',
  ];
  for (const event of events) {
    if (!event.uid || !isValidDate(event.startDate) || !isValidDate(event.endDate) ||
        event.endDate <= event.startDate) throw new Error('Cannot export an invalid calendar event.');
    const uid = event.uid.replace(/[^a-zA-Z0-9@._-]/g, '_');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTART;VALUE=DATE:${event.startDate.replace(/-/g, '')}`,
      `DTEND;VALUE=DATE:${event.endDate.replace(/-/g, '')}`,
      `SUMMARY:${escapeICalText(event.summary)}`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')}`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

/** iCal end dates are exclusive (the checkout date is not occupied). */
export function applyCalendarBuffers(
  events: CalendarEvent[],
  before: number,
  after: number,
  source: string,
): CalendarEvent[] {
  if (!Number.isInteger(before) || !Number.isInteger(after) ||
      before < 0 || after < 0 || before > 30 || after > 30) {
    throw new Error('Calendar buffers must be whole days between 0 and 30.');
  }
  const ranges = events.map((event) => ({
    startDate: addCalendarDays(event.startDate, -before),
    endDate: after > 0 ? addCalendarDays(event.endDate, after + 1) : event.endDate,
  })).sort((a, b) => a.startDate.localeCompare(b.startDate));

  const merged: { startDate: string; endDate: string }[] = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range.startDate <= last.endDate) {
      if (range.endDate > last.endDate) last.endDate = range.endDate;
    } else {
      merged.push({ ...range });
    }
  }
  return merged.map((range, index) => ({
    uid: `hostpro-${source}-${range.startDate}-${range.endDate}-${index}`,
    summary: `Blocked (${source}${before || after ? ' + buffer' : ''})`,
    ...range,
  }));
}
