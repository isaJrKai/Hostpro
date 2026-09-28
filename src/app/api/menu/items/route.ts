import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth, resolveBusinessId } from '@/lib/api-auth';

export async function GET(request: NextRequest) {
  const { businessId, response } = await resolveBusinessId(request);
  if (response) return response;

  try {
    const { searchParams } = new URL(request.url);
    const categoryId = searchParams.get('categoryId');

    const where: Record<string, string> = { businessId };
    if (categoryId) {
      where.categoryId = categoryId;
    }

    const items = await db.menuItem.findMany({
      where,
      include: {
        category: {
          select: { id: true, name: true, type: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(items);
  } catch (error) {
    console.error('Error fetching menu items:', error);
    return NextResponse.json(
      { error: 'Failed to fetch menu items' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const { session, response } = await requireAuth(request);
  if (response) return response;

  try {
    const body = await request.json();
    const { name, description, price, categoryId, isAvailable, image, prepTime } = body;

    if (!name || price === undefined || !categoryId) {
      return NextResponse.json(
        { error: 'Name, price, and category ID are required' },
        { status: 400 }
      );
    }

    // Verify category exists and belongs to the same business
    const category = await db.menuCategory.findFirst({
      where: { id: categoryId, businessId: session.businessId },
    });
    if (!category) {
      return NextResponse.json({ error: 'Category not found' }, { status: 404 });
    }

    const item = await db.menuItem.create({
      data: {
        name,
        description: description ?? null,
        price: parseFloat(price),
        categoryId,
        businessId: session.businessId,
        isAvailable: isAvailable !== undefined ? isAvailable : true,
        image: image ?? null,
        prepTime: prepTime ?? 15,
      },
      include: {
        category: {
          select: { id: true, name: true, type: true },
        },
      },
    });

    return NextResponse.json(item, { status: 201 });
  } catch (error) {
    console.error('Error creating menu item:', error);
    return NextResponse.json(
      { error: 'Failed to create menu item' },
      { status: 500 }
    );
  }
}