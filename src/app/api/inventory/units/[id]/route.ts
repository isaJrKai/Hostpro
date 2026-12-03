import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'

const updateUnitSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  abbreviation: z.string().trim().min(1).max(12).optional(),
  type: z.enum(['WEIGHT', 'VOLUME', 'COUNT', 'PACKAGING']).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, { message: 'At least one unit field is required' })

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

    const parsed = updateUnitSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid unit details', details: parsed.error.issues }, { status: 400 })
    const { name, abbreviation, type } = parsed.data

    if (abbreviation && abbreviation !== existing.abbreviation) {
      const dup = await db.inventoryUnit.findUnique({
        where: { businessId_abbreviation: { businessId: session.businessId, abbreviation } },
      })
      if (dup) {
        return NextResponse.json({ error: 'A unit with this abbreviation already exists' }, { status: 409 })
      }
    }

    const updated = await db.inventoryUnit.updateMany({
      where: { id, businessId: session.businessId },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(abbreviation !== undefined ? { abbreviation } : {}),
        ...(type !== undefined ? { type } : {}),
      },
    })
    if (updated.count !== 1) return NextResponse.json({ error: 'Unit changed. Reload and try again.' }, { status: 409 })
    const unit = await db.inventoryUnit.findFirst({ where: { id, businessId: session.businessId } })
    if (!unit) return NextResponse.json({ error: 'Unit not found' }, { status: 404 })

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

    const deleted = await db.inventoryUnit.deleteMany({ where: { id, businessId: session.businessId } })
    if (deleted.count !== 1) return NextResponse.json({ error: 'Unit not found or changed' }, { status: 404 })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error deleting inventory unit:', error)
    return NextResponse.json({ error: 'Failed to delete inventory unit' }, { status: 500 })
  }
}