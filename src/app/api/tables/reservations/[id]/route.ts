import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/api-auth';
import { z } from 'zod/v4';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'RECEPTIONIST']);
  if (response) return response;

  try {
    const { id } = await params;
    const parsed = z.object({
      status: z.enum(['CONFIRMED', 'CANCELLED', 'COMPLETED', 'NO_SHOW']).optional(),
      guestName: z.string().trim().min(2).max(120).optional(),
      guestPhone: z.string().trim().max(30).nullable().optional(),
      date: z.string().min(1).max(40).optional(),
      time: z.string().trim().min(1).max(20).optional(),
      partySize: z.number().int().min(1).max(40).optional(),
      notes: z.string().max(1000).nullable().optional(),
    }).strict().refine((value) => Object.keys(value).length > 0, { message: 'At least one reservation field is required' })
      .safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid reservation update', details: parsed.error.issues }, { status: 400 })
    const { status, guestName, guestPhone, date, time, partySize, notes } = parsed.data
    if (date && Number.isNaN(new Date(date).getTime())) return NextResponse.json({ error: 'Reservation date is invalid' }, { status: 400 })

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

    const updated = await db.tableReservation.updateMany({
      where: { id, businessId: session.businessId },
      data: updateData,
    })
    if (updated.count !== 1) return NextResponse.json({ error: 'Reservation changed. Reload and try again.' }, { status: 409 })
    const reservation = await db.tableReservation.findFirst({
      where: { id, businessId: session.businessId },
      include: { table: { select: { name: true, capacity: true, location: true } } },
    })
    if (!reservation) return NextResponse.json({ error: 'Table reservation not found' }, { status: 404 })
    return NextResponse.json(reservation);
  } catch (error) {
    console.error('Error updating table reservation:', error);
    return NextResponse.json(
      { error: 'Failed to update table reservation' },
      { status: 500 }
    );
  }
}