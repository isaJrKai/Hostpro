import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'

const updateCategorySchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  sortOrder: z.number().int().min(0).max(10000).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, { message: 'At least one category field is required' })

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER'])
    if (response) return response

    const { id } = await params

    const existing = await db.inventoryCategory.findFirst({
      where: { id, businessId: session.businessId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Category not found' }, { status: 404 })
    }

    const parsed = updateCategorySchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid category details', details: parsed.error.issues }, { status: 400 })
    const { name, description, sortOrder } = parsed.data

    if (name && name !== existing.name) {
      const dup = await db.inventoryCategory.findUnique({
        where: { businessId_name: { businessId: session.businessId, name } },
      })
      if (dup) {
        return NextResponse.json({ error: 'A category with this name already exists' }, { status: 409 })
      }
    }

    const updated = await db.inventoryCategory.updateMany({
      where: { id, businessId: session.businessId },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(sortOrder !== undefined ? { sortOrder } : {}),
      },
    })
    if (updated.count !== 1) return NextResponse.json({ error: 'Category changed. Reload and try again.' }, { status: 409 })
    const category = await db.inventoryCategory.findFirst({ where: { id, businessId: session.businessId } })
    if (!category) return NextResponse.json({ error: 'Category not found' }, { status: 404 })

    return NextResponse.json(category)
  } catch (error) {
    console.error('Error updating inventory category:', error)
    return NextResponse.json({ error: 'Failed to update inventory category' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER'])
    if (response) return response

    const { id } = await params

    const existing = await db.inventoryCategory.findFirst({
      where: { id, businessId: session.businessId },
      include: { _count: { select: { items: true } } },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Category not found' }, { status: 404 })
    }

    if (existing._count.items > 0) {
      return NextResponse.json(
        { error: 'Cannot delete category: it has ' + existing._count.items + ' item(s)' },
        { status: 409 }
      )
    }

    const deleted = await db.inventoryCategory.deleteMany({ where: { id, businessId: session.businessId } })
    if (deleted.count !== 1) return NextResponse.json({ error: 'Category not found or changed' }, { status: 404 })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error deleting inventory category:', error)
    return NextResponse.json({ error: 'Failed to delete inventory category' }, { status: 500 })
  }
}