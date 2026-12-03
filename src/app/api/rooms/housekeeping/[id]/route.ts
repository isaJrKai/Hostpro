import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/api-auth';
import { z } from 'zod/v4';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'RECEPTIONIST', 'HOUSEKEEPING'])
  if (response) return response

  try {
    const { id } = await params;
    const parsed = z.object({
      status: z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']).optional(),
      priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional(),
      assignedTo: z.string().trim().max(100).nullable().optional(),
      notes: z.string().max(1000).nullable().optional(),
    }).strict().refine((value) => Object.keys(value).length > 0, { message: 'At least one task field is required' })
      .safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid housekeeping task update', details: parsed.error.issues }, { status: 400 })
    const { status, priority, assignedTo, notes } = parsed.data

    const existingTask = await db.housekeepingTask.findFirst({ where: { id, businessId: session!.businessId } });
    if (!existingTask) {
      return NextResponse.json(
        { error: 'Housekeeping task not found' },
        { status: 404 }
      );
    }

    const updateData: Record<string, unknown> = {};
    if (status) updateData.status = status;
    if (priority) updateData.priority = priority;
    if (assignedTo !== undefined) updateData.assignedTo = assignedTo;
    if (notes !== undefined) updateData.notes = notes;

    // If status is COMPLETED, set completedAt
    if (status === 'COMPLETED') {
      updateData.completedAt = new Date();
    }

    const updated = await db.housekeepingTask.updateMany({
      where: { id, businessId: session.businessId },
      data: {
        ...updateData,
        ...(status === 'COMPLETED' ? { completedAt: new Date() } : status ? { completedAt: null } : {}),
      },
    })
    if (updated.count !== 1) return NextResponse.json({ error: 'Task changed. Reload and try again.' }, { status: 409 })
    const task = await db.housekeepingTask.findFirst({
      where: { id, businessId: session.businessId },
      include: { room: { select: { number: true, floor: true, status: true } } },
    })
    if (!task) return NextResponse.json({ error: 'Housekeeping task not found' }, { status: 404 })

    return NextResponse.json(task);
  } catch (error) {
    console.error('Error updating housekeeping task:', error);
    return NextResponse.json(
      { error: 'Failed to update housekeeping task' },
      { status: 500 }
    );
  }
}