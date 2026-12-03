import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod/v4';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/api-auth';

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const schema = z.object({
  propertyId: z.string().min(1).max(64),
  guestName: z.string().trim().min(2).max(120),
  guestEmail: z.string().trim().email().max(200).nullable().optional(),
  guestPhone: z.string().trim().max(30).nullable().optional(),
  checkIn: z.string().regex(datePattern),
  checkOut: z.string().regex(datePattern),
  adults: z.number().int().min(1).max(20).default(1),
  children: z.number().int().min(0).max(20).default(0),
  nightlyRate: z.number().finite().min(0).max(100_000_000).optional(),
  notes: z.string().trim().max(1_000).nullable().optional(),
}).strict();

function parseDateOnly(value: string): Date | null {
  if (!datePattern.test(value)) return null;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

export async function GET(request: NextRequest) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'RECEPTIONIST']);
  if (response) return response;
  const propertyId = request.nextUrl.searchParams.get('propertyId') || undefined;
  const status = request.nextUrl.searchParams.get('status') || undefined;
  if (status && !['CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED', 'NO_SHOW'].includes(status)) {
    return NextResponse.json({ error: 'Invalid reservation status.' }, { status: 400 });
  }
  try {
    const reservations = await db.shortStayReservation.findMany({
      where: {
        businessId: session!.businessId,
        ...(propertyId ? { propertyId } : {}),
        ...(status ? { status } : {}),
      },
      include: { property: { select: { id: true, name: true, timezone: true } } },
      orderBy: [{ checkIn: 'asc' }, { createdAt: 'desc' }],
      take: 500,
    });
    return NextResponse.json(reservations);
  } catch {
    return NextResponse.json({ error: 'Unable to load short-stay reservations.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'RECEPTIONIST']);
  if (response) return response;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid reservation details.', details: parsed.error.issues }, { status: 400 });

  const input = parsed.data;
  const checkIn = parseDateOnly(input.checkIn);
  const checkOut = parseDateOnly(input.checkOut);
  if (!checkIn || !checkOut || checkOut <= checkIn) {
    return NextResponse.json({ error: 'Check-out must be after check-in.' }, { status: 400 });
  }
  const nights = Math.round((checkOut.getTime() - checkIn.getTime()) / 86_400_000);
  if (nights < 1 || nights > 365) return NextResponse.json({ error: 'A stay must be between 1 and 365 nights.' }, { status: 400 });

  try {
    const property = await db.shortStayProperty.findFirst({
      where: { id: input.propertyId, businessId: session!.businessId, isActive: true },
    });
    if (!property) return NextResponse.json({ error: 'Property not found or inactive.' }, { status: 404 });
    if (input.adults + input.children > property.maxGuests) {
      return NextResponse.json({ error: 'Guest count exceeds this property’s capacity.' }, { status: 400 });
    }

    const nightlyRate = input.nightlyRate ?? Number(property.baseNightlyRate);
    const cleaningFee = Number(property.cleaningFee);
    const totalCents = nights * Math.round(nightlyRate * 100) + Math.round(cleaningFee * 100);
    const lockKey = session!.businessId + ':' + property.id;

    const reservation = await db.$transaction(async (tx) => {
      // This lock is also taken during calendar snapshot replacement. The
      // database trigger is a second line of defence for direct DB writers.
      await tx.$queryRaw`SELECT 1 AS "locked" FROM (SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))) AS lock_result`;

      const overlap = await tx.shortStayReservation.findFirst({
        where: {
          businessId: session!.businessId,
          propertyId: property.id,
          status: { in: ['CONFIRMED', 'CHECKED_IN'] },
          checkIn: { lt: checkOut },
          checkOut: { gt: checkIn },
        },
        select: { id: true },
      });
      if (overlap) return null;

      const importedBlock = await tx.shortStayCalendarEvent.findFirst({
        where: {
          businessId: session!.businessId,
          propertyId: property.id,
          startDate: { lt: checkOut },
          endDate: { gt: checkIn },
          feed: { isActive: true },
        },
        select: { id: true },
      });
      if (importedBlock) return null;

      return tx.shortStayReservation.create({
        data: {
          businessId: session!.businessId,
          propertyId: property.id,
          guestName: input.guestName,
          guestEmail: input.guestEmail ?? null,
          guestPhone: input.guestPhone ?? null,
          checkIn,
          checkOut,
          adults: input.adults,
          children: input.children,
          nightlyRate,
          cleaningFee,
          totalAmount: totalCents / 100,
          notes: input.notes ?? null,
          status: 'CONFIRMED',
          source: 'HOSTPRO',
        },
        include: { property: { select: { id: true, name: true, timezone: true } } },
      });
    }, { isolationLevel: 'ReadCommitted', maxWait: 5_000, timeout: 15_000 });

    if (!reservation) {
      return NextResponse.json({ error: 'Those dates are unavailable. Check the property calendar before confirming.' }, { status: 409 });
    }
    return NextResponse.json(reservation, { status: 201 });
  } catch (error) {
    const databaseCode = error && typeof error === 'object' && 'code' in error ? String(error.code) : 'UNKNOWN';
    console.error('Short-stay reservation transaction failed', { databaseCode });
    if (databaseCode === 'P2004' || databaseCode === 'P2034') {
      return NextResponse.json({ error: 'Those dates overlap an existing reservation or imported calendar block.' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Unable to create short-stay reservation.' }, { status: 500 });
  }
}
