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

    const existing = await db.inventoryUnit.findFirst({
      where: { id, businessId: session.businessId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Unit not found' }, { status: 404 })
    }

    const body = await request.json()
    const { name, abbreviation, type } = body

    if (abbreviation && abbreviation !== existing.abbreviation) {
      const dup = await db.inventoryUnit.findUnique({
        where: { businessId_abbreviation: { businessId: session.businessId, abbreviation } },
      })
      if (dup) {
        return NextResponse.json({ error: 'A unit with this abbreviation already exists' }, { status: 409 })
      }
    }

    const unit = await db.inventoryUnit.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(abbreviation && { abbreviation }),
        ...(type && { type }),
      },
    })

    return NextResponse.json(unit)
  } catch (error) {
    console.error('Error updating inventory unit:', error)
    return NextResponse.json({ error: 'Failed to update inventory unit' }, { status: 500 })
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

    const existing = await db.inventoryUnit.findFirst({
      where: { id, businessId: session.businessId },
      include: { _count: { select: { items: true } } },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Unit not found' }, { status: 404 })
    }

    if (existing._count.items > 0) {
      return NextResponse.json(
        { error: 'Cannot delete unit: it is used by ' + existing._count.items + ' item(s)' },
        { status: 409 }
      )
    }

    await db.inventoryUnit.delete({ where: { id } })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error deleting inventory unit:', error)
    return NextResponse.json({ error: 'Failed to delete inventory unit' }, { status: 500 })
  }
}