import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/api-auth';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireAuth(request);
  if (response) return response;

  try {
    const { id } = await params;
    const body = await request.json();
    const { name, type, sortOrder } = body;

    const existingCategory = await db.menuCategory.findFirst({
      where: { id, businessId: session.businessId },
    });
    if (!existingCategory) {
      return NextResponse.json(
        { error: 'Category not found' },
        { status: 404 }
      );
    }

    const category = await db.menuCategory.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(type && { type }),
        ...(sortOrder !== undefined && { sortOrder }),
      },
    });

    return NextResponse.json(category);
  } catch (error) {
    console.error('Error updating menu category:', error);
    return NextResponse.json(
      { error: 'Failed to update menu category' },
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
    const existingCategory = await db.menuCategory.findFirst({
      where: { id, businessId: session.businessId },
      include: {
        _count: { select: { items: true } },
      },
    });

    if (!existingCategory) {
      return NextResponse.json(
        { error: 'Category not found' },
        { status: 404 }
      );
    }

    if (existingCategory._count.items > 0) {
      return NextResponse.json(
        { error: 'Cannot delete category with existing menu items. Remove or reassign items first.' },
        { status: 400 }
      );
    }

    await db.menuCategory.delete({ where: { id } });
    return NextResponse.json({ message: 'Category deleted successfully' });
  } catch (error) {
    console.error('Error deleting menu category:', error);
    return NextResponse.json(
      { error: 'Failed to delete menu category' },
      { status: 500 }
    );
  }
}