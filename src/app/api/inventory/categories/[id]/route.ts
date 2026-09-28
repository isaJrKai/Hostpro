import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'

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

    const body = await request.json()
    const { name, description, sortOrder } = body

    if (name && name !== existing.name) {
      const dup = await db.inventoryCategory.findUnique({
        where: { businessId_name: { businessId: session.businessId, name } },
      })
      if (dup) {
        return NextResponse.json({ error: 'A category with this name already exists' }, { status: 409 })
      }
    }

    const category = await db.inventoryCategory.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(description !== undefined && { description: description || null }),
        ...(sortOrder !== undefined && { sortOrder: Number(sortOrder) }),
      },
    })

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

    await db.inventoryCategory.delete({ where: { id } })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error deleting inventory category:', error)
    return NextResponse.json({ error: 'Failed to delete inventory category' }, { status: 500 })
  }
}