import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/api-auth';
import { z } from 'zod/v4';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'ADMIN', 'RECEPTIONIST', 'WAITER', 'BARTENDER']);
  if (response) return response;

  try {
    const { id } = await params;
    const table = await db.diningTable.findFirst({
      where: { id, businessId: session!.businessId },
      include: {
        orders: {
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        reservations: {
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
      },
    });

    if (!table) {
      return NextResponse.json({ error: 'Table not found' }, { status: 404 });
    }

    return NextResponse.json(table);
  } catch (error) {
    console.error('Error fetching dining table:', error);
    return NextResponse.json(
      { error: 'Failed to fetch dining table' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'ADMIN', 'RECEPTIONIST', 'WAITER', 'BARTENDER']);
  if (response) return response;

  try {
    const { id } = await params;
    const parsed = z.object({
      name: z.string().trim().min(1).max(40).optional(),
      capacity: z.number().int().min(1).max(40).optional(),
      location: z.string().trim().max(120).nullable().optional(),
      status: z.enum(['AVAILABLE', 'OCCUPIED', 'RESERVED', 'MAINTENANCE']).optional(),
    }).strict().refine((value) => Object.keys(value).length > 0, { message: 'At least one table field is required' })
      .safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid table details', details: parsed.error.issues }, { status: 400 })
    const { name, capacity, location, status } = parsed.data

    const existingTable = await db.diningTable.findFirst({
      where: { id, businessId: session!.businessId },
    });
    if (!existingTable) {
      return NextResponse.json({ error: 'Table not found' }, { status: 404 });
    }

    const updated = await db.diningTable.updateMany({
      where: { id, businessId: session.businessId },
      data: {
        ...(name !== undefined && { name }),
        ...(capacity !== undefined && { capacity }),
        ...(location !== undefined && { location }),
        ...(status !== undefined && { status }),
      },
    })
    if (updated.count !== 1) return NextResponse.json({ error: 'Table changed. Reload and try again.' }, { status: 409 })
    const table = await db.diningTable.findFirst({ where: { id, businessId: session.businessId } })
    if (!table) return NextResponse.json({ error: 'Table not found' }, { status: 404 })
    return NextResponse.json(table);
  } catch (error) {
    console.error('Error updating dining table:', error);
    return NextResponse.json(
      { error: 'Failed to update dining table' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'ADMIN', 'ADMIN']);
  if (response) return response;

  try {
    const { id } = await params;
    const existingTable = await db.diningTable.findFirst({
      where: { id, businessId: session!.businessId },
    });
    if (!existingTable) {
      return NextResponse.json({ error: 'Table not found' }, { status: 404 });
    }

    if (existingTable.status === 'OCCUPIED') {
      return NextResponse.json(
        { error: 'Cannot delete an occupied table' },
        { status: 400 }
      );
    }

    const deleted = await db.diningTable.deleteMany({
      where: { id, businessId: session.businessId, status: { not: 'OCCUPIED' } },
    })
    if (deleted.count !== 1) return NextResponse.json({ error: 'Table not found, occupied, or changed' }, { status: 409 })
    return NextResponse.json({ message: 'Table deleted successfully' });
  } catch (error) {
    console.error('Error deleting dining table:', error);
    return NextResponse.json(
      { error: 'Failed to delete dining table' },
      { status: 500 }
    );
  }
}