import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/api-auth';

export async function GET(request: NextRequest) {
  // Authenticated staff: their own business's tables.
  // Anonymous customers: must name the venue (?businessId=) and receive
  // only the public floor-plan fields — no other venue can be probed
  // without its id, and no personal data is exposed here.
  if (request.headers.get('authorization')) {
    const { session, response } = await requireAuth(request);
    if (response) return response;

    try {
      const tables = await db.diningTable.findMany({
        where: { businessId: session!.businessId },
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

  const businessId = new URL(request.url).searchParams.get('businessId');
  if (!businessId) {
    return NextResponse.json(
      { error: 'Authentication required — provide a Bearer token or businessId query parameter' },
      { status: 401 }
    );
  }

  try {
    const tables = await db.diningTable.findMany({
      where: { businessId },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, capacity: true, location: true, status: true },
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