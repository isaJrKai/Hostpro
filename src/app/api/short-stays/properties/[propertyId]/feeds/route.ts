import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod/v4';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/api-auth';
import { normalizeCalendarFeedUrl } from '@/lib/short-stay/calendar';
import { encryptFeedUrl, hashCalendarFeedUrl } from '@/lib/short-stay/secrets';

type Context = { params: Promise<{ propertyId: string }> };
const schema = z.object({
  platform: z.enum(['AIRBNB', 'BOOKING_COM', 'VRBO', 'OTHER']).default('OTHER'),
  label: z.string().trim().min(2).max(80),
  url: z.string().trim().min(8).max(2_000),
  bufferBeforeDays: z.number().int().min(0).max(30).default(0),
  bufferAfterDays: z.number().int().min(0).max(30).default(0),
  syncIntervalMinutes: z.number().int().min(10).max(1_440).default(15),
}).strict();

export async function GET(request: NextRequest, context: Context) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'RECEPTIONIST']);
  if (response) return response;
  const { propertyId } = await context.params;
  const property = await db.shortStayProperty.findFirst({
    where: { id: propertyId, businessId: session!.businessId },
    select: { id: true },
  });
  if (!property) return NextResponse.json({ error: 'Property not found.' }, { status: 404 });
  const feeds = await db.shortStayCalendarFeed.findMany({
    where: { propertyId, businessId: session!.businessId },
    select: { id: true, platform: true, label: true, bufferBeforeDays: true, bufferAfterDays: true, syncIntervalMinutes: true, isActive: true, lastStatus: true, lastError: true, lastAttemptAt: true, lastSyncedAt: true, nextSyncAt: true, _count: { select: { events: true } } },
    orderBy: { createdAt: 'asc' },
  });
  return NextResponse.json(feeds);
}

export async function POST(request: NextRequest, context: Context) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER']);
  if (response) return response;
  const { propertyId } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid calendar feed details.', details: parsed.error.issues }, { status: 400 });

  const normalized = normalizeCalendarFeedUrl(parsed.data.url);
  if (!normalized.ok) return NextResponse.json({ error: normalized.error }, { status: 400 });
  const feedUrl = new URL(normalized.url);
  if (feedUrl.protocol !== 'https:' || (feedUrl.port && feedUrl.port !== '443')) {
    return NextResponse.json({ error: 'Calendar feeds must use standard HTTPS.' }, { status: 400 });
  }
  if (!process.env.SHORT_STAY_FEED_ENCRYPTION_KEY) {
    return NextResponse.json({ error: 'Calendar feed encryption is not configured on this deployment.' }, { status: 503 });
  }

  const property = await db.shortStayProperty.findFirst({
    where: { id: propertyId, businessId: session!.businessId },
    select: { id: true },
  });
  if (!property) return NextResponse.json({ error: 'Property not found.' }, { status: 404 });

  try {
    const feed = await db.shortStayCalendarFeed.create({
      data: {
        propertyId,
        businessId: session!.businessId,
        platform: parsed.data.platform,
        label: parsed.data.label,
        urlCiphertext: encryptFeedUrl(normalized.url),
        urlHash: hashCalendarFeedUrl(normalized.url),
        bufferBeforeDays: parsed.data.bufferBeforeDays,
        bufferAfterDays: parsed.data.bufferAfterDays,
        syncIntervalMinutes: parsed.data.syncIntervalMinutes,
      },
      select: { id: true, platform: true, label: true, lastStatus: true, nextSyncAt: true },
    });
    return NextResponse.json(feed, { status: 201 });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
      return NextResponse.json({ error: 'This calendar feed is already connected to the property.' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Unable to save calendar feed.' }, { status: 500 });
  }
}
