import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod/v4';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/api-auth';

type Context = { params: Promise<{ propertyId: string }> };
const schema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(2_000).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  timezone: z.string().trim().min(3).max(80).optional(),
  maxGuests: z.number().int().min(1).max(100).optional(),
  baseNightlyRate: z.number().finite().min(0).max(100_000_000).optional(),
  cleaningFee: z.number().finite().min(0).max(100_000_000).optional(),
  amenities: z.array(z.string().trim().min(1).max(60)).max(40).optional(),
  isActive: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0);

export async function GET(request: NextRequest, context: Context) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'RECEPTIONIST']);
  if (response) return response;
  const { propertyId } = await context.params;
  const property = await db.shortStayProperty.findFirst({
    where: { id: propertyId, businessId: session!.businessId },
    include: {
      calendarFeeds: { select: { id: true, platform: true, label: true, isActive: true, lastStatus: true, lastSyncedAt: true, nextSyncAt: true, lastError: true, bufferBeforeDays: true, bufferAfterDays: true } },
      _count: { select: { reservations: true, calendarFeeds: true } },
    },
  });
  if (!property) return NextResponse.json({ error: 'Property not found.' }, { status: 404 });
  return NextResponse.json(property);
}

export async function PATCH(request: NextRequest, context: Context) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER']);
  if (response) return response;
  const { propertyId } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid property changes.', details: parsed.error.issues }, { status: 400 });
  if (parsed.data.timezone) {
    try { new Intl.DateTimeFormat('en', { timeZone: parsed.data.timezone }); }
    catch { return NextResponse.json({ error: 'Choose a valid IANA time zone.' }, { status: 400 }); }
  }
  const { amenities, ...rest } = parsed.data;
  try {
    const updated = await db.shortStayProperty.updateMany({
      where: { id: propertyId, businessId: session!.businessId },
      data: { ...rest, ...(amenities ? { amenities: JSON.stringify(amenities) } : {}) },
    });
    if (updated.count !== 1) return NextResponse.json({ error: 'Property not found.' }, { status: 404 });
    const property = await db.shortStayProperty.findFirst({ where: { id: propertyId, businessId: session!.businessId } });
    return NextResponse.json(property);
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
      return NextResponse.json({ error: 'A property with this name already exists.' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Unable to update property.' }, { status: 500 });
  }
}
