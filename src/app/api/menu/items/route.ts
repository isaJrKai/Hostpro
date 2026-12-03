import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole, resolveVenueContext } from '@/lib/api-auth'
import { z } from 'zod/v4'

export async function GET(request: NextRequest) {
  const context = await resolveVenueContext(request)
  if (context.response) return context.response

  try {
    const categoryId = new URL(request.url).searchParams.get('categoryId')
    const where = {
      businessId: context.businessId!,
      ...(categoryId ? { categoryId } : {}),
      ...(context.isPublic ? { isAvailable: true } : {}),
    }

    if (context.isPublic) {
      const items = await db.menuItem.findMany({
        where,
        select: {
          id: true,
          name: true,
          description: true,
          price: true,
          isAvailable: true,
          image: true,
          prepTime: true,
          category: { select: { id: true, name: true, type: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      })
      return NextResponse.json(items)
    }

    const items = await db.menuItem.findMany({
      where,
      include: { category: { select: { id: true, name: true, type: true } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    })
    return NextResponse.json(items)
  } catch (error) {
    console.error('Error fetching menu items:', error)
    return NextResponse.json({ error: 'Failed to fetch menu items' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
  if (response) return response

  try {
    const schema = z.object({
      name: z.string().trim().min(1).max(120),
      description: z.string().trim().max(2000).nullable().optional(),
      price: z.coerce.number().finite().min(0),
      categoryId: z.string().min(1).max(64),
      isAvailable: z.boolean().optional(),
      image: z.string().max(2_000_000).nullable().optional(),
      prepTime: z.number().int().min(0).max(1440).optional(),
    }).strict()
    const body: unknown = await request.json()
    const parsed = schema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid menu item details', details: parsed.error.issues }, { status: 400 })
    }
    const { name, description, price, categoryId, isAvailable, image, prepTime } = parsed.data

    const category = await db.menuCategory.findFirst({
      where: { id: categoryId, businessId: session!.businessId },
      select: { id: true },
    })
    if (!category) return NextResponse.json({ error: 'Category not found' }, { status: 404 })

    const item = await db.menuItem.create({
      data: {
        name,
        description: description ?? null,
        price,
        categoryId,
        businessId: session!.businessId,
        isAvailable: isAvailable ?? true,
        image: image ?? null,
        prepTime: prepTime ?? 15,
      },
      include: { category: { select: { id: true, name: true, type: true } } },
    })
    return NextResponse.json(item, { status: 201 })
  } catch (error) {
    console.error('Error creating menu item:', error)
    return NextResponse.json({ error: 'Failed to create menu item' }, { status: 500 })
  }
}
