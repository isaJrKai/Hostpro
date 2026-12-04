import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/api-auth';
import { z } from 'zod/v4';
import { differenceInDays } from 'date-fns';
import { getBusinessDayBoundsForDate } from '@/lib/business-time';

export async function GET(request: NextRequest) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'ADMIN', 'RECEPTIONIST'])
  if (response) return response

  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status')
    const date = searchParams.get('date')
    const allowedStatuses = ['CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED', 'NO_SHOW']
    if (status && !allowedStatuses.includes(status)) return NextResponse.json({ error: 'Invalid reservation status' }, { status: 400 })

    const where: Record<string, unknown> = { businessId: session!.businessId }
    if (status) where.status = status
    if (date) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return NextResponse.json({ error: 'Date must use YYYY-MM-DD format' }, { status: 400 })
      }
      // RoomReservation checkIn/checkOut are date-only form values stored at UTC midnight.
      // `date` is already the business-local calendar label, so compare that label to UTC date bounds.
      let bounds: { start: Date; end: Date }
      try {
        bounds = getBusinessDayBoundsForDate(date, 'UTC')
      } catch {
        return NextResponse.json({ error: 'Date is not a valid calendar date' }, { status: 400 })
      }
      where.OR = [
        { checkIn: { gte: bounds.start, lt: bounds.end } },
        { checkOut: { gte: bounds.start, lt: bounds.end } },
      ]
    }

    const reservations = await db.roomReservation.findMany({
      where,
      include: {
        room: {
          include: { type: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(reservations);
  } catch (error) {
    console.error('Error fetching room reservations:', error);
    return NextResponse.json(
      { error: 'Failed to fetch room reservations' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'ADMIN', 'RECEPTIONIST'])
  if (response) return response

  try {
    const parsed = z.object({
      guestName: z.string().trim().min(2).max(120),
      guestEmail: z.string().trim().email().max(200).nullable().optional(),
      guestPhone: z.string().trim().max(30).nullable().optional(),
      roomId: z.string().min(1).max(64),
      checkIn: z.string().min(1).max(40),
      checkOut: z.string().min(1).max(40),
      adults: z.number().int().min(1).max(20).default(1),
      children: z.number().int().min(0).max(20).default(0),
      notes: z.string().max(1000).nullable().optional(),
    }).strict().safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid reservation details', details: parsed.error.issues }, { status: 400 })
    const { guestName, guestEmail, guestPhone, roomId, checkIn, checkOut, adults, children, notes } = parsed.data

    // Verify room exists and belongs to this business
    const room = await db.room.findFirst({
      where: { id: roomId, businessId: session!.businessId },
      include: { type: true },
    });
    if (!room) {
      return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    }

    // Check date validity
    const checkInDate = new Date(checkIn);
    const checkOutDate = new Date(checkOut);
    if (Number.isNaN(checkInDate.getTime()) || Number.isNaN(checkOutDate.getTime()) || checkOutDate <= checkInDate) {
      return NextResponse.json(
        { error: 'Check-out date must be after check-in date' },
        { status: 400 }
      );
    }

    // Calculate total amount (days * roomType.basePrice)
    const days = differenceInDays(checkOutDate, checkInDate);
    if (days <= 0) {
      return NextResponse.json(
        { error: 'Reservation must be at least 1 day' },
        { status: 400 }
      );
    }
    const totalAmount = days * Number(room.type.basePrice);
    const lockKey = 'room:' + session!.businessId + ':' + roomId;

    // Serialize overlap-check + insert for this room. This closes the race
    // where two receptionists could both pass a preflight query concurrently.
    const reservation = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 AS "locked" FROM (SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))) AS lock_result`;
      const overlapping = await tx.roomReservation.findFirst({
        where: {
          roomId,
          businessId: session!.businessId,
          status: { in: ['CONFIRMED', 'CHECKED_IN'] },
          checkIn: { lt: checkOutDate },
          checkOut: { gt: checkInDate },
        },
        select: { id: true },
      });
      if (overlapping) return null;

      return tx.roomReservation.create({
        data: {
          guestName,
          guestEmail: guestEmail ?? null,
          guestPhone: guestPhone ?? null,
          roomId,
          checkIn: checkInDate,
          checkOut: checkOutDate,
          adults: adults ?? 1,
          children: children ?? 0,
          notes: notes ?? null,
          totalAmount,
          businessId: session!.businessId,
        },
        include: { room: { include: { type: true } } },
      });
    }, { isolationLevel: 'ReadCommitted', maxWait: 5_000, timeout: 15_000 });

    if (!reservation) {
      return NextResponse.json({ error: 'This room is already reserved for part of those dates' }, { status: 409 });
    }
    return NextResponse.json(reservation, { status: 201 });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && String(error.code) === 'P2034') {
      return NextResponse.json(
        { error: 'This room reservation changed concurrently. Refresh the calendar and try again.' },
        { status: 409 }
      );
    }
    console.error('Error creating room reservation:', error);
    return NextResponse.json(
      { error: 'Failed to create room reservation' },
      { status: 500 }
    );
  }
}