import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/api-auth';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireAuth(request)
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
  const { session, response } = await requireAuth(request)
  if (response) return response

  try {
    const { id } = await params;
    const body = await request.json();
    const { number, floor, typeId, status } = body;

    const existingRoom = await db.room.findFirst({ where: { id, businessId: session!.businessId } });
    if (!existingRoom) {
      return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    }

    if (number && number !== existingRoom.number) {
      // Room numbers are unique per business (not globally), so the
      // duplicate check is scoped to this business.
      const duplicateNumber = await db.room.findFirst({
        where: { number, businessId: session!.businessId },
      });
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

    const room = await db.room.update({
      where: { id },
      data: {
        ...(number && { number }),
        ...(floor !== undefined && { floor }),
        ...(typeId && { typeId }),
        ...(status && { status }),
      },
      include: { type: true },
    });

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
  const { session, response } = await requireAuth(request)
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

    await db.room.delete({ where: { id } });
    return NextResponse.json({ message: 'Room deleted successfully' });
  } catch (error) {
    console.error('Error deleting room:', error);
    return NextResponse.json(
      { error: 'Failed to delete room' },
      { status: 500 }
    );
  }
}