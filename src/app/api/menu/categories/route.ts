import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/api-auth';

export async function GET(request: NextRequest) {
  const { session, response } = await requireAuth(request);
  if (response) return response;

  try {
    const categories = await db.menuCategory.findMany({
      where: { businessId: session.businessId },
      include: {
        _count: {
          select: { items: true },
        },
      },
      orderBy: { sortOrder: 'asc' },
    });
    return NextResponse.json(categories);
  } catch (error) {
    console.error('Error fetching menu categories:', error);
    return NextResponse.json(
      { error: 'Failed to fetch menu categories' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const { session, response } = await requireAuth(request);
  if (response) return response;

  try {
    const body = await request.json();
    const { name, type, sortOrder } = body;

    if (!name) {
      return NextResponse.json(
        { error: 'Category name is required' },
        { status: 400 }
      );
    }

    const category = await db.menuCategory.create({
      data: {
        name,
        type: type ?? 'FOOD',
        sortOrder: sortOrder ?? 0,
        businessId: session.businessId,
      },
    });

    return NextResponse.json(category, { status: 201 });
  } catch (error) {
    console.error('Error creating menu category:', error);
    return NextResponse.json(
      { error: 'Failed to create menu category' },
      { status: 500 }
    );
  }
}