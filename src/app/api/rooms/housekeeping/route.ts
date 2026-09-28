import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/api-auth';

export async function GET(request: NextRequest) {
  const { session, response } = await requireAuth(request)
  if (response) return response

  try {
    const tasks = await db.housekeepingTask.findMany({
      where: { businessId: session!.businessId },
      include: {
        room: {
          select: { number: true, floor: true, status: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json(tasks);
  } catch (error) {
    console.error('Error fetching housekeeping tasks:', error);
    return NextResponse.json(
      { error: 'Failed to fetch housekeeping tasks' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const { session, response } = await requireAuth(request)
  if (response) return response

  try {
    const body = await request.json();
    const { roomId, type, priority, assignedTo, notes, scheduledAt } = body;

    if (!roomId) {
      return NextResponse.json(
        { error: 'Room ID is required' },
        { status: 400 }
      );
    }

    // Verify room exists and belongs to this business
    const room = await db.room.findFirst({ where: { id: roomId, businessId: session!.businessId } });
    if (!room) {
      return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    }

    const task = await db.housekeepingTask.create({
      data: {
        roomId,
        type: type ?? 'CLEANING',
        priority: priority ?? 'NORMAL',
        assignedTo: assignedTo ?? null,
        notes: notes ?? null,
        scheduledAt: scheduledAt ? new Date(scheduledAt) : new Date(),
        businessId: session!.businessId,
      },
      include: {
        room: {
          select: { number: true, floor: true, status: true },
        },
      },
    });

    return NextResponse.json(task, { status: 201 });
  } catch (error) {
    console.error('Error creating housekeeping task:', error);
    return NextResponse.json(
      { error: 'Failed to create housekeeping task' },
      { status: 500 }
    );
  }
}