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
    const { status, priority, assignedTo, notes } = body;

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

    const task = await db.housekeepingTask.update({
      where: { id },
      data: updateData,
      include: {
        room: {
          select: { number: true, floor: true, status: true },
        },
      },
    });

    return NextResponse.json(task);
  } catch (error) {
    console.error('Error updating housekeeping task:', error);
    return NextResponse.json(
      { error: 'Failed to update housekeeping task' },
      { status: 500 }
    );
  }
}