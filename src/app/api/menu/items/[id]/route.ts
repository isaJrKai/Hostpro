import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/api-auth';
import { z } from 'zod/v4';


const updateMenuItemSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  price: z.coerce.number().finite().min(0).optional(),
  categoryId: z.string().min(1).max(64).optional(),
  isAvailable: z.boolean().optional(),
  image: z.string().max(2_000_000).nullable().optional(),
  prepTime: z.number().int().min(0).max(1440).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, { message: 'At least one menu item field is required' })

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER']);
  if (response) return response;

  try {
    const { id } = await params;
    const parsed = updateMenuItemSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid menu item details', details: parsed.error.issues }, { status: 400 })
    const { name, description, price, categoryId, isAvailable, image, prepTime } = parsed.data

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

    const updated = await db.menuItem.updateMany({
      where: { id, businessId: session.businessId },
      data: {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(price !== undefined && { price }),
        ...(categoryId !== undefined && { categoryId }),
        ...(isAvailable !== undefined && { isAvailable }),
        ...(image !== undefined && { image }),
        ...(prepTime !== undefined && { prepTime }),
      },
    })
    if (updated.count !== 1) return NextResponse.json({ error: 'Menu item changed. Reload and try again.' }, { status: 409 })
    const item = await db.menuItem.findFirst({
      where: { id, businessId: session.businessId },
      include: { category: { select: { id: true, name: true, type: true } } },
    })
    if (!item) return NextResponse.json({ error: 'Menu item not found' }, { status: 404 })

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
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER']);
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

    const archived = await db.menuItem.updateMany({
      where: { id, businessId: session.businessId, orderItems: { none: {} } },
      data: { isAvailable: false },
    })
    if (archived.count !== 1) return NextResponse.json({ error: 'Menu item has order history and cannot be deleted; mark it unavailable instead' }, { status: 409 })
    return NextResponse.json({ message: 'Menu item marked unavailable' });
  } catch (error) {
    console.error('Error deleting menu item:', error);
    return NextResponse.json(
      { error: 'Failed to delete menu item' },
      { status: 500 }
    );
  }
}