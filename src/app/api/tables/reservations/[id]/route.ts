import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/api-auth';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireAuth(request);
  if (response) return response;

  try {
    const { id } = await params;
    const body = await request.json();
    const { status, guestName, guestPhone, date, time, partySize, notes } = body;

    const existingReservation = await db.tableReservation.findFirst({
      where: { id, businessId: session!.businessId },
    });
    if (!existingReservation) {
      return NextResponse.json(
        { error: 'Table reservation not found' },
        { status: 404 }
      );
    }

    const updateData: Record<string, unknown> = {};
    if (status) updateData.status = status;
    if (guestName) updateData.guestName = guestName;
    if (guestPhone !== undefined) updateData.guestPhone = guestPhone;
    if (date) updateData.date = new Date(date);
    if (time) updateData.time = time;
    if (partySize !== undefined) updateData.partySize = partySize;
    if (notes !== undefined) updateData.notes = notes;

    const reservation = await db.tableReservation.update({
      where: { id },
      data: updateData,
      include: {
        table: {
          select: { name: true, capacity: true, location: true },
        },
      },
    });

    return NextResponse.json(reservation);
  } catch (error) {
    console.error('Error updating table reservation:', error);
    return NextResponse.json(
      { error: 'Failed to update table reservation' },
      { status: 500 }
    );
  }
}