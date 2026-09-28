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
    const { name, description, price, categoryId, isAvailable, image, prepTime } = body;

    const existingItem = await db.menuItem.findFirst({
      where: { id, businessId: session.businessId },
    });
    if (!existingItem) {
      return NextResponse.json(
        { error: 'Menu item not found' },
        { status: 404 }
      );
    }

    if (categoryId) {
      const category = await db.menuCategory.findFirst({
        where: { id: categoryId, businessId: session.businessId },
      });
      if (!category) {
        return NextResponse.json(
          { error: 'Category not found' },
          { status: 404 }
        );
      }
    }

    const item = await db.menuItem.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(description !== undefined && { description }),
        ...(price !== undefined && { price: parseFloat(price) }),
        ...(categoryId && { categoryId }),
        ...(isAvailable !== undefined && { isAvailable }),
        ...(image !== undefined && { image }),
        ...(prepTime !== undefined && { prepTime }),
      },
      include: {
        category: {
          select: { id: true, name: true, type: true },
        },
      },
    });

    return NextResponse.json(item);
  } catch (error) {
    console.error('Error updating menu item:', error);
    return NextResponse.json(
      { error: 'Failed to update menu item' },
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
    const existingItem = await db.menuItem.findFirst({
      where: { id, businessId: session.businessId },
      include: {
        _count: { select: { orderItems: true } },
      },
    });

    if (!existingItem) {
      return NextResponse.json(
        { error: 'Menu item not found' },
        { status: 404 }
      );
    }

    if (existingItem._count.orderItems > 0) {
      return NextResponse.json(
        { error: 'Cannot delete menu item that is referenced by existing orders' },
        { status: 400 }
      );
    }

    await db.menuItem.delete({ where: { id } });
    return NextResponse.json({ message: 'Menu item deleted successfully' });
  } catch (error) {
    console.error('Error deleting menu item:', error);
    return NextResponse.json(
      { error: 'Failed to delete menu item' },
      { status: 500 }
    );
  }
}