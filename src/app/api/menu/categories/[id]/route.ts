import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/api-auth';
import { z } from 'zod/v4';


const updateMenuCategorySchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  type: z.enum(['FOOD', 'DRINK', 'DESSERT', 'SPECIAL']).optional(),
  sortOrder: z.number().int().min(0).max(10000).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, { message: 'At least one category field is required' })

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER']);
  if (response) return response;

  try {
    const { id } = await params;
    const parsed = updateMenuCategorySchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid menu category', details: parsed.error.issues }, { status: 400 })

    const existingCategory = await db.menuCategory.findFirst({
      where: { id, businessId: session.businessId },
    });
    if (!existingCategory) {
      return NextResponse.json(
        { error: 'Category not found' },
        { status: 404 }
      );
    }

    const updated = await db.menuCategory.updateMany({
      where: { id, businessId: session.businessId },
      data: parsed.data,
    })
    if (updated.count !== 1) return NextResponse.json({ error: 'Menu category changed. Reload and try again.' }, { status: 409 })
    const category = await db.menuCategory.findFirst({ where: { id, businessId: session.businessId } })
    if (!category) return NextResponse.json({ error: 'Category not found' }, { status: 404 })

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
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER']);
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

    const deleted = await db.menuCategory.deleteMany({ where: { id, businessId: session.businessId } })
    if (deleted.count !== 1) return NextResponse.json({ error: 'Category not found or changed' }, { status: 404 })
    return NextResponse.json({ message: 'Category deleted successfully' });
  } catch (error) {
    console.error('Error deleting menu category:', error);
    return NextResponse.json(
      { error: 'Failed to delete menu category' },
      { status: 500 }
    );
  }
}