import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/api-auth';
import { differenceInDays } from 'date-fns';

export async function GET(request: NextRequest) {
  const { session, response } = await requireAuth(request)
  if (response) return response

  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');

    const where: Record<string, unknown> = { businessId: session!.businessId };
    if (status) {
      where.status = status;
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
  const { session, response } = await requireAuth(request)
  if (response) return response

  try {
    const body = await request.json();
    const { guestName, guestEmail, guestPhone, roomId, checkIn, checkOut, adults, children, notes } = body;

    if (!guestName || !roomId || !checkIn || !checkOut) {
      return NextResponse.json(
        { error: 'Guest name, room ID, check-in, and check-out are required' },
        { status: 400 }
      );
    }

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
    if (checkOutDate <= checkInDate) {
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

    const reservation = await db.roomReservation.create({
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
      include: {
        room: {
          include: { type: true },
        },
      },
    });

    return NextResponse.json(reservation, { status: 201 });
  } catch (error) {
    console.error('Error creating room reservation:', error);
    return NextResponse.json(
      { error: 'Failed to create room reservation' },
      { status: 500 }
    );
  }
}