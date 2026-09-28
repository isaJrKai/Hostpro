import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/api-auth';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireAuth(request);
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
  const { session, response } = await requireAuth(request);
  if (response) return response;

  try {
    const { id } = await params;
    const body = await request.json();
    const { name, capacity, location, status } = body;

    const existingTable = await db.diningTable.findFirst({
      where: { id, businessId: session!.businessId },
    });
    if (!existingTable) {
      return NextResponse.json({ error: 'Table not found' }, { status: 404 });
    }

    const table = await db.diningTable.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(capacity !== undefined && { capacity }),
        ...(location !== undefined && { location }),
        ...(status && { status }),
      },
    });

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
  const { session, response } = await requireAuth(request);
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

    await db.diningTable.delete({ where: { id } });
    return NextResponse.json({ message: 'Table deleted successfully' });
  } catch (error) {
    console.error('Error deleting dining table:', error);
    return NextResponse.json(
      { error: 'Failed to delete dining table' },
      { status: 500 }
    );
  }
}