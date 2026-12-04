import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/api-auth';
import { z } from 'zod/v4';

export async function GET(request: NextRequest) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'RECEPTIONIST']);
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
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'RECEPTIONIST']);
  if (response) return response;

  try {
    const parsed = z.object({
      tableId: z.string().min(1).max(64),
      guestName: z.string().trim().min(2).max(120),
      guestPhone: z.string().trim().max(30).nullable().optional(),
      date: z.string().min(1).max(40),
      time: z.string().trim().min(1).max(20),
      partySize: z.number().int().min(1).max(40).default(2),
      notes: z.string().max(1000).nullable().optional(),
    }).strict().safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid table reservation', details: parsed.error.issues }, { status: 400 })
    const { tableId, guestName, guestPhone, date, time, partySize, notes } = parsed.data
    if (Number.isNaN(new Date(date).getTime())) return NextResponse.json({ error: 'Reservation date is invalid' }, { status: 400 })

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