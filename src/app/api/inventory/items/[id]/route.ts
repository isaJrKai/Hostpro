import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER'])
    if (response) return response

    const { id } = await params

    const item = await db.inventoryItem.findFirst({
      where: { id, businessId: session.businessId },
      include: {
        category: true,
        unit: true,
        supplier: true,
        stockLevels: {
          include: {
            item: { select: { name: true, sku: true, costPerUnit: true } },
          },
        },
      },
    })

    if (!item) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 })
    }

    return NextResponse.json(item)
  } catch (error) {
    console.error('Error fetching inventory item:', error)
    return NextResponse.json({ error: 'Failed to fetch inventory item' }, { status: 500 })
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER'])
    if (response) return response

    const { id } = await params

    const existing = await db.inventoryItem.findFirst({
      where: { id, businessId: session.businessId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 })
    }

    const body = await request.json()
    const {
      name, description, sku, categoryId, unitId, supplierId,
      costPerUnit, sellingPrice, reorderPoint, reorderQty,
    } = body

    const [category, unit, supplier] = await Promise.all([
      categoryId ? db.inventoryCategory.findFirst({ where: { id: categoryId, businessId: session.businessId }, select: { id: true } }) : null,
      unitId ? db.inventoryUnit.findFirst({ where: { id: unitId, businessId: session.businessId }, select: { id: true } }) : null,
      supplierId ? db.supplier.findFirst({ where: { id: supplierId, businessId: session.businessId }, select: { id: true } }) : null,
    ])
    if ((categoryId && !category) || (unitId && !unit) || (supplierId && !supplier)) {
      return NextResponse.json({ error: 'One or more inventory references do not belong to this venue' }, { status: 400 })
    }

    const numericValues = [costPerUnit, sellingPrice, reorderPoint, reorderQty]
      .filter((value) => value !== undefined && value !== null)
      .map(Number)
    if (numericValues.some((value) => !Number.isFinite(value) || value < 0)) {
      return NextResponse.json({ error: 'Inventory quantities and prices must be finite, non-negative numbers' }, { status: 400 })
    }

    const updated = await db.inventoryItem.updateMany({
      where: { id, businessId: session.businessId },
      data: {
        ...(name && { name }),
        ...(description !== undefined && { description: description || null }),
        ...(sku !== undefined && { sku: sku || null }),
        ...(categoryId !== undefined && { categoryId: categoryId || null }),
        ...(unitId !== undefined && { unitId: unitId || null }),
        ...(supplierId !== undefined && { supplierId: supplierId || null }),
        ...(costPerUnit !== undefined && { costPerUnit: Number(costPerUnit) }),
        ...(sellingPrice !== undefined && { sellingPrice: sellingPrice !== null ? Number(sellingPrice) : null }),
        ...(reorderPoint !== undefined && { reorderPoint: Number(reorderPoint) }),
        ...(reorderQty !== undefined && { reorderQty: Number(reorderQty) }),
      },
    })
    if (updated.count !== 1) return NextResponse.json({ error: 'Inventory item changed. Reload and try again.' }, { status: 409 })
    const item = await db.inventoryItem.findFirst({
      where: { id, businessId: session.businessId },
      include: { category: true, unit: true, supplier: true },
    })
    if (!item) return NextResponse.json({ error: 'Item not found' }, { status: 404 })

    return NextResponse.json(item)
  } catch (error) {
    console.error('Error updating inventory item:', error)
    return NextResponse.json({ error: 'Failed to update inventory item' }, { status: 500 })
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

    const existing = await db.inventoryItem.findFirst({
      where: { id, businessId: session.businessId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 })
    }

    const updated = await db.inventoryItem.updateMany({
      where: { id, businessId: session.businessId },
      data: { isArchived: true },
    })
    if (updated.count !== 1) return NextResponse.json({ error: 'Inventory item changed. Reload and try again.' }, { status: 409 })
    const item = await db.inventoryItem.findFirst({ where: { id, businessId: session.businessId } })
    if (!item) return NextResponse.json({ error: 'Item not found' }, { status: 404 })

    return NextResponse.json(item)
  } catch (error) {
    console.error('Error archiving inventory item:', error)
    return NextResponse.json({ error: 'Failed to archive inventory item' }, { status: 500 })
  }
}