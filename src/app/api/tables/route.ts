import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth, resolveBusinessId } from '@/lib/api-auth';

export async function GET(request: NextRequest) {
  const { businessId, response } = await resolveBusinessId(request);
  if (response) return response;

  try {
    const tables = await db.diningTable.findMany({
      where: { businessId },
      orderBy: { name: 'asc' },
    });
    return NextResponse.json(tables);
  } catch (error) {
    console.error('Error fetching dining tables:', error);
    return NextResponse.json(
      { error: 'Failed to fetch dining tables' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const { session, response } = await requireAuth(request);
  if (response) return response;

  try {
    const body = await request.json();
    const { name, capacity, location, status } = body;

    if (!name) {
      return NextResponse.json(
        { error: 'Table name is required' },
        { status: 400 }
      );
    }

    const table = await db.diningTable.create({
      data: {
        name,
        capacity: capacity ?? 4,
        location: location ?? null,
        status: status ?? 'AVAILABLE',
        businessId: session!.businessId,
      },
    });

    return NextResponse.json(table, { status: 201 });
  } catch (error) {
    console.error('Error creating dining table:', error);
    return NextResponse.json(
      { error: 'Failed to create dining table' },
      { status: 500 }
    );
  }
}