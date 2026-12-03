import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/api-auth';
import { z } from 'zod/v4';


const createMenuCategorySchema = z.object({
  name: z.string().trim().min(1).max(80),
  type: z.enum(['FOOD', 'DRINK', 'DESSERT', 'SPECIAL']).default('FOOD'),
  sortOrder: z.number().int().min(0).max(10000).default(0),
}).strict()

export async function GET(request: NextRequest) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER']);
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
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER']);
  if (response) return response;

  try {
    const parsed = createMenuCategorySchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid menu category', details: parsed.error.issues }, { status: 400 })
    const { name, type, sortOrder } = parsed.data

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