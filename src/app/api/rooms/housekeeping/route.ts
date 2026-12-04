import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/api-auth';
import { z } from 'zod/v4';

export async function GET(request: NextRequest) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'RECEPTIONIST', 'HOUSEKEEPING'])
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
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'RECEPTIONIST', 'HOUSEKEEPING'])
  if (response) return response

  try {
    const parsed = z.object({
      roomId: z.string().min(1).max(64),
      type: z.enum(['CLEANING', 'MAINTENANCE', 'INSPECTION', 'TURNDOWN']).default('CLEANING'),
      priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).default('NORMAL'),
      assignedTo: z.string().trim().max(100).nullable().optional(),
      notes: z.string().max(1000).nullable().optional(),
      scheduledAt: z.string().min(1).max(40).optional(),
    }).strict().safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid housekeeping task', details: parsed.error.issues }, { status: 400 })
    const { roomId, type, priority, assignedTo, notes, scheduledAt } = parsed.data
    if (scheduledAt && Number.isNaN(new Date(scheduledAt).getTime())) return NextResponse.json({ error: 'Scheduled date is invalid' }, { status: 400 })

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