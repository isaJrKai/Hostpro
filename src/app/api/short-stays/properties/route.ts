import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod/v4';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/api-auth';

const schema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(2_000).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  timezone: z.string().trim().min(3).max(80).default('UTC'),
  maxGuests: z.number().int().min(1).max(100).default(2),
  baseNightlyRate: z.number().finite().min(0).max(100_000_000).default(0),
  cleaningFee: z.number().finite().min(0).max(100_000_000).default(0),
  amenities: z.array(z.string().trim().min(1).max(60)).max(40).default([]),
}).strict();

function validTimeZone(timezone: string): boolean {
  try { new Intl.DateTimeFormat('en', { timeZone: timezone }); return true; }
  catch { return false; }
}

export async function GET(request: NextRequest) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'RECEPTIONIST']);
  if (response) return response;
  try {
    const properties = await db.shortStayProperty.findMany({
      where: { businessId: session!.businessId },
      include: {
        _count: { select: { reservations: true, calendarFeeds: true } },
        calendarFeeds: {
          select: { id: true, platform: true, label: true, isActive: true, lastStatus: true, lastSyncedAt: true, nextSyncAt: true, lastError: true },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json(properties);
  } catch {
    return NextResponse.json({ error: 'Unable to load short-stay properties.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER']);
  if (response) return response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid property details.', details: parsed.error.issues }, { status: 400 });
  if (!validTimeZone(parsed.data.timezone)) return NextResponse.json({ error: 'Choose a valid IANA time zone.' }, { status: 400 });

  try {
    const property = await db.shortStayProperty.create({
      data: {
        ...parsed.data,
        description: parsed.data.description ?? null,
        address: parsed.data.address ?? null,
        amenities: JSON.stringify(parsed.data.amenities),
        businessId: session!.businessId,
      },
    });
    return NextResponse.json(property, { status: 201 });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
      return NextResponse.json({ error: 'A property with this name already exists.' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Unable to create property.' }, { status: 500 });
  }
}
