import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/api-auth';
import { z } from 'zod/v4';

const updateRoomSchema = z.object({
  number: z.string().trim().min(1).max(30).optional(),
  floor: z.number().int().min(-2).max(200).optional(),
  typeId: z.string().min(1).max(64).optional(),
  status: z.enum(['AVAILABLE', 'OCCUPIED', 'MAINTENANCE', 'OUT_OF_SERVICE']).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, { message: 'At least one room field is required' });

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'ADMIN', 'RECEPTIONIST', 'HOUSEKEEPING'])
  if (response) return response

  try {
    const { id } = await params;
    const room = await db.room.findFirst({
      where: { id, businessId: session!.businessId },
      include: {
        type: true,
        reservations: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
        housekeeping: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    });

    if (!room) {
      return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    }

    return NextResponse.json(room);
  } catch (error) {
    console.error('Error fetching room:', error);
    return NextResponse.json(
      { error: 'Failed to fetch room' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'ADMIN', 'RECEPTIONIST'])
  if (response) return response

  try {
    const { id } = await params;
    const parsed = updateRoomSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid room details', details: parsed.error.issues }, { status: 400 });
    }
    const { number, floor, typeId, status } = parsed.data;

    const existingRoom = await db.room.findFirst({ where: { id, businessId: session!.businessId } });
    if (!existingRoom) {
      return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    }

    if (number && number !== existingRoom.number) {
      const duplicateNumber = await db.room.findFirst({ where: { businessId: session!.businessId, number } });
      if (duplicateNumber) {
        return NextResponse.json(
          { error: 'Room number already exists' },
          { status: 409 }
        );
      }
    }

    if (typeId) {
      const roomType = await db.roomType.findFirst({ where: { id: typeId, businessId: session!.businessId } });
      if (!roomType) {
        return NextResponse.json(
          { error: 'Room type not found' },
          { status: 404 }
        );
      }
    }

    const updated = await db.room.updateMany({
      where: { id, businessId: session!.businessId },
      data: parsed.data,
    });
    if (updated.count !== 1) {
      return NextResponse.json({ error: 'Room changed while you were editing it. Reload and try again.' }, { status: 409 });
    }
    const room = await db.room.findFirst({
      where: { id, businessId: session!.businessId },
      include: { type: true },
    });
    if (!room) return NextResponse.json({ error: 'Room not found' }, { status: 404 });

    return NextResponse.json(room);
  } catch (error) {
    console.error('Error updating room:', error);
    return NextResponse.json(
      { error: 'Failed to update room' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'ADMIN', 'RECEPTIONIST'])
  if (response) return response

  try {
    const { id } = await params;
    const existingRoom = await db.room.findFirst({ where: { id, businessId: session!.businessId } });
    if (!existingRoom) {
      return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    }

    if (existingRoom.status === 'OCCUPIED') {
      return NextResponse.json(
        { error: 'Cannot delete an occupied room' },
        { status: 400 }
      );
    }

    const deleted = await db.room.deleteMany({
      where: { id, businessId: session!.businessId, status: { not: 'OCCUPIED' } },
    });
    if (deleted.count !== 1) {
      const current = await db.room.findFirst({ where: { id, businessId: session!.businessId }, select: { id: true, status: true } });
      if (!current) return NextResponse.json({ error: 'Room not found' }, { status: 404 });
      return NextResponse.json({ error: 'Room changed or became occupied. Reload before deleting it.' }, { status: 409 });
    }
    return NextResponse.json({ message: 'Room deleted successfully' });
  } catch (error) {
    console.error('Error deleting room:', error);
    return NextResponse.json(
      { error: 'Failed to delete room' },
      { status: 500 }
    );
  }
}