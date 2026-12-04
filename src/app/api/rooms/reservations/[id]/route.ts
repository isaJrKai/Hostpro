import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/api-auth';
import { z } from 'zod/v4';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'ADMIN', 'RECEPTIONIST'])
  if (response) return response

  try {
    const { id } = await params;
    const parsed = z.object({
      status: z.enum(['CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED']),
    }).strict().safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid reservation status' }, { status: 400 })
    const { status } = parsed.data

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

    const updatedReservation = await db.$transaction(async (tx) => {
      const updated = await tx.roomReservation.updateMany({
        where: { id, businessId: session.businessId },
        data: { status },
      })
      if (updated.count !== 1) return null

      if (status === 'CHECKED_IN' || status === 'CONFIRMED' || status === 'CHECKED_OUT' || status === 'CANCELLED') {
        const otherActive = await tx.roomReservation.findFirst({
          where: {
            roomId: reservation.roomId,
            businessId: session.businessId,
            id: { not: id },
            status: 'CHECKED_IN',
          },
          select: { id: true },
        })
        const newRoomStatus = status === 'CHECKED_IN' || otherActive
          ? 'OCCUPIED'
          : status === 'CONFIRMED'
            ? 'RESERVED'
            : 'AVAILABLE'
        await tx.room.updateMany({
          where: { id: reservation.roomId, businessId: session.businessId },
          data: { status: newRoomStatus },
        })
      }

      return tx.roomReservation.findFirst({
        where: { id, businessId: session.businessId },
        include: { room: { include: { type: true } } },
      })
    })
    if (!updatedReservation) return NextResponse.json({ error: 'Reservation changed. Reload and try again.' }, { status: 409 })

    return NextResponse.json(updatedReservation);
  } catch (error) {
    console.error('Error updating room reservation:', error);
    return NextResponse.json(
      { error: 'Failed to update room reservation' },
      { status: 500 }
    );
  }
}