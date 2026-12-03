import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'

const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).nullable().optional(),
  sortOrder: z.number().int().min(0).max(10000).default(0),
}).strict()

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER'])
    if (response) return response

    const categories = await db.inventoryCategory.findMany({
      where: { businessId: session.businessId },
      orderBy: { sortOrder: 'asc' },
      include: {
        _count: { select: { items: true } },
      },
    })

    return NextResponse.json(categories)
  } catch (error) {
    console.error('Error fetching inventory categories:', error)
    return NextResponse.json({ error: 'Failed to fetch inventory categories' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER'])
    if (response) return response

    const parsed = createCategorySchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid category details', details: parsed.error.issues }, { status: 400 })
    const { name, description, sortOrder } = parsed.data

    const existing = await db.inventoryCategory.findUnique({
      where: { businessId_name: { businessId: session.businessId, name } },
    })
    if (existing) {
      return NextResponse.json({ error: 'A category with this name already exists' }, { status: 409 })
    }

    const category = await db.inventoryCategory.create({
      data: {
        name,
        description: description || null,
        sortOrder,
        businessId: session.businessId,
      },
    })

    return NextResponse.json(category, { status: 201 })
  } catch (error) {
    console.error('Error creating inventory category:', error)
    return NextResponse.json({ error: 'Failed to create inventory category' }, { status: 500 })
  }
}