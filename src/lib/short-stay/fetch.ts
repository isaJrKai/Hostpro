import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import * as https from 'node:https';
import type { IncomingHttpHeaders } from 'node:http';
import { normalizeCalendarFeedUrl } from './calendar';

const MAX_BYTES = 2_000_000;
const TIMEOUT_MS = 12_000;
const MAX_REDIRECTS = 2;
const REDIRECT_CODES = new Set([301, 302, 303, 307, 308]);
const ALLOWED_CONTENT_TYPES = new Set([
  'text/calendar',
  'application/ics',
  'text/plain',
  'application/octet-stream',
]);

function ipv4Parts(address: string): number[] | null {
  if (isIP(address) !== 4) return null;
  const parts = address.split('.').map(Number);
  return parts.length === 4 && parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)
    ? parts
    : null;
}

/** Conservative deny-list: only globally routable IPv4 addresses are usable. */
export function isPublicCalendarIPv4(address: string): boolean {
  const parts = ipv4Parts(address);
  if (!parts) return false;
  const [a, b, c, d] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && (b === 0 || b === 2 || b === 168)) return false;
  if (a === 192 && b === 88 && c === 99) return false;
  if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  if (a === 255 && b === 255 && c === 255 && d === 255) return false;
  return true;
}

async function resolvePinnedPublicIPv4(hostname: string): Promise<string> {
  if (isIP(hostname) === 4) {
    if (!isPublicCalendarIPv4(hostname)) throw new Error('Calendar host does not resolve to a public address.');
    return hostname;
  }
  if (isIP(hostname) === 6) throw new Error('IPv6 calendar hosts are not supported by the secure fetcher.');
  const answers = await dnsLookup(hostname, { all: true, verbatim: true });
  const ipv4 = answers.filter((answer) => answer.family === 4);
  if (!ipv4.length || ipv4.some((answer) => !isPublicCalendarIPv4(answer.address))) {
    throw new Error('Calendar host does not resolve exclusively to public IPv4 addresses.');
  }
  return ipv4[0].address;
}

interface FetchResult {
  status: number;
  headers: IncomingHttpHeaders;
  body: string;
}

function requestPinned(url: URL, address: string): Promise<FetchResult> {
  return new Promise((resolve, reject) => {
    const pinnedLookup = (
      _hostname: string,
      _options: unknown,
      callback: (error: NodeJS.ErrnoException | null, address: string, family: number) => void,
    ) => callback(null, address, 4);

    const request = https.request({
      protocol: 'https:',
      hostname: url.hostname,
      port: 443,
      path: url.pathname + url.search,
      method: 'GET',
      agent: false,
      servername: url.hostname,
      rejectUnauthorized: true,
      lookup: pinnedLookup as never,
      headers: {
        Accept: 'text/calendar, application/ics, text/plain;q=0.8, application/octet-stream;q=0.5',
        'Accept-Encoding': 'identity',
        'User-Agent': 'HostPro-Calendar-Sync/1.0',
        Connection: 'close',
      },
    }, (response) => {
      const status = response.statusCode ?? 0;
      if (REDIRECT_CODES.has(status)) {
        response.resume();
        resolve({ status, headers: response.headers, body: '' });
        return;
      }
      if (status !== 200) {
        response.resume();
        reject(new Error('Calendar provider returned an unsuccessful response.'));
        return;
      }
      const rawType = String(response.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
      if (!ALLOWED_CONTENT_TYPES.has(rawType)) {
        response.resume();
        reject(new Error('Calendar provider returned an unsupported content type.'));
        return;
      }
      const contentLength = Number(response.headers['content-length'] ?? 0);
      if (contentLength > MAX_BYTES) {
        response.destroy(new Error('Calendar feed exceeds the 2 MB limit.'));
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      response.on('data', (chunk: Buffer | string) => {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        size += bytes.length;
        if (size > MAX_BYTES) {
          response.destroy(new Error('Calendar feed exceeds the 2 MB limit.'));
          return;
        }
        chunks.push(bytes);
      });
      response.on('end', () => resolve({
        status,
        headers: response.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      }));
      response.on('error', reject);
    });

    request.setTimeout(TIMEOUT_MS, () => request.destroy(new Error('Calendar provider timed out.')));
    request.on('error', reject);
    request.end();
  });
}

/**
 * Fetches only HTTPS calendars. DNS is resolved and validated per hop, then
 * pinned into the TLS connection. Automatic redirects, cookies and compression
 * are disabled so a redirect or compressed body cannot bypass the checks.
 */
export async function fetchCalendarFeed(rawUrl: string): Promise<{ body: string; etag?: string; lastModified?: string }> {
  const initial = normalizeCalendarFeedUrl(rawUrl);
  if (!initial.ok) throw new Error('Calendar feed URL is invalid.');
  let current = new URL(initial.url);

  for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect += 1) {
    if (current.protocol !== 'https:' || current.port && current.port !== '443') {
      throw new Error('Calendar feeds and redirects must use standard HTTPS.');
    }
    const address = await resolvePinnedPublicIPv4(current.hostname);
    const result = await requestPinned(current, address);

    if (REDIRECT_CODES.has(result.status)) {
      const location = result.headers.location;
      if (!location || redirect === MAX_REDIRECTS) {
        throw new Error('Calendar provider redirect limit was exceeded.');
      }
      let next: URL;
      try {
        next = new URL(location, current);
      } catch {
        throw new Error('Calendar provider returned an invalid redirect.');
      }
      const validated = normalizeCalendarFeedUrl(next.toString());
      if (!validated.ok) throw new Error('Calendar provider redirected to an unsafe host.');
      current = new URL(validated.url);
      continue;
    }

    return {
      body: result.body,
      ...(result.headers.etag ? { etag: String(result.headers.etag).slice(0, 500) } : {}),
      ...(result.headers['last-modified'] ? { lastModified: String(result.headers['last-modified']).slice(0, 100) } : {}),
    };
  }

  throw new Error('Calendar provider redirect limit was exceeded.');
}
