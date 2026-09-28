import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/api-auth';

export async function GET(request: NextRequest) {
  const { session, response } = await requireAuth(request);
  if (response) return response;

  try {
    const reservations = await db.tableReservation.findMany({
      where: { businessId: session!.businessId },
      include: {
        table: {
          select: { name: true, capacity: true, location: true },
        },
      },
      orderBy: { date: 'asc' },
    });
    return NextResponse.json(reservations);
  } catch (error) {
    console.error('Error fetching table reservations:', error);
    return NextResponse.json(
      { error: 'Failed to fetch table reservations' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const { session, response } = await requireAuth(request);
  if (response) return response;

  try {
    const body = await request.json();
    const { tableId, guestName, guestPhone, date, time, partySize, notes } = body;

    if (!tableId || !guestName || !date || !time) {
      return NextResponse.json(
        { error: 'Table ID, guest name, date, and time are required' },
        { status: 400 }
      );
    }

    // Verify table exists and belongs to the same business
    const table = await db.diningTable.findFirst({
      where: { id: tableId, businessId: session!.businessId },
    });
    if (!table) {
      return NextResponse.json({ error: 'Table not found' }, { status: 404 });
    }

    const reservation = await db.tableReservation.create({
      data: {
        tableId,
        guestName,
        guestPhone: guestPhone ?? null,
        date: new Date(date),
        time,
        partySize: partySize ?? 2,
        notes: notes ?? null,
        businessId: session!.businessId,
      },
      include: {
        table: {
          select: { name: true, capacity: true, location: true },
        },
      },
    });

    return NextResponse.json(reservation, { status: 201 });
  } catch (error) {
    console.error('Error creating table reservation:', error);
    return NextResponse.json(
      { error: 'Failed to create table reservation' },
      { status: 500 }
    );
  }
}