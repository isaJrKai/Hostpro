import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/api-auth';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireAuth(request)
  if (response) return response

  try {
    const { id } = await params;
    const body = await request.json();
    const { status } = body;

    if (!status) {
      return NextResponse.json(
        { error: 'Status is required' },
        { status: 400 }
      );
    }

    const validStatuses = ['CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED'];
    if (!validStatuses.includes(status)) {
      return NextResponse.json(
        { error: 'Invalid status. Must be CONFIRMED, CHECKED_IN, CHECKED_OUT, or CANCELLED' },
        { status: 400 }
      );
    }

    const reservation = await db.roomReservation.findFirst({
      where: { id, businessId: session!.businessId },
      include: { room: true },
    });
    if (!reservation) {
      return NextResponse.json(
        { error: 'Reservation not found' },
        { status: 404 }
      );
    }

    // Update room status based on reservation status
    const roomUpdates: Record<string, string | null> = {};
    if (status === 'CHECKED_IN') {
      roomUpdates.status = 'OCCUPIED';
    } else if (status === 'CHECKED_OUT' || status === 'CANCELLED') {
      roomUpdates.status = 'AVAILABLE';
    }

    const updatedReservation = await db.roomReservation.update({
      where: { id },
      data: { status },
      include: {
        room: {
          include: { type: true },
        },
      },
    });

    // Update room status if needed
    if (Object.keys(roomUpdates).length > 0) {
      await db.room.update({
        where: { id: reservation.roomId },
        data: roomUpdates,
      });
    }

    return NextResponse.json(updatedReservation);
  } catch (error) {
    console.error('Error updating room reservation:', error);
    return NextResponse.json(
      { error: 'Failed to update room reservation' },
      { status: 500 }
    );
  }
}