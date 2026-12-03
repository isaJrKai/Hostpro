import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'KITCHEN'])
    if (response) return response

    const { searchParams } = new URL(request.url)
    const categoryId = searchParams.get('categoryId')
    const search = searchParams.get('search')
    const includeArchived = searchParams.get('includeArchived') === 'true'
    const locationId = searchParams.get('locationId')

    const where: Record<string, unknown> = { businessId: session.businessId }

    if (!includeArchived || session.role === 'KITCHEN') {
      where.isArchived = false
    }

    if (categoryId) {
      where.categoryId = categoryId
    }

    if (search) {
      where.OR = [
        { name: { contains: search } },
        { sku: { contains: search } },
        { description: { contains: search } },
      ]
    }

    const include: Record<string, unknown> = session.role === 'KITCHEN'
      ? { category: true, unit: true }
      : { category: true, unit: true, supplier: true }

    if (locationId) {
      const location = await db.location.findFirst({
        where: { id: locationId, businessId: session.businessId },
        select: { id: true },
      })
      if (!location) return NextResponse.json({ error: 'Location not found' }, { status: 404 })

      include.stockLevels = {
        where: { locationId },
        select: { id: true, locationId: true, quantity: true },
      }
    }

    const items = await db.inventoryItem.findMany({
      where,
      include,
      orderBy: { name: 'asc' },
    })

    const safeItems = session.role === 'KITCHEN'
      ? items.map(({ costPerUnit: _costPerUnit, sellingPrice: _sellingPrice, supplier: _supplier, ...item }) => item)
      : items
    return NextResponse.json(safeItems)
  } catch (error) {
    console.error('Error fetching inventory items:', error)
    return NextResponse.json({ error: 'Failed to fetch inventory items' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER'])
    if (response) return response

    const body = await request.json()
    const {
      name, description, sku, categoryId, unitId, supplierId,
      costPerUnit, sellingPrice, reorderPoint, reorderQty,
    } = body

    if (!name) {
      return NextResponse.json({ error: 'Name is required' }, { status: 400 })
    }

    // Foreign keys supplied by the client must be owned by the active venue.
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

    // Find the business's primary location for initial stock level
    const primaryLocation = await db.location.findFirst({
      where: { businessId: session.businessId, isPrimary: true },
    })

    const item = await db.inventoryItem.create({
      data: {
        name,
        description: description || null,
        sku: sku || null,
        categoryId: categoryId || null,
        unitId: unitId || null,
        supplierId: supplierId || null,
        costPerUnit: costPerUnit !== undefined ? Number(costPerUnit) : 0,
        sellingPrice: sellingPrice !== undefined ? Number(sellingPrice) : null,
        reorderPoint: reorderPoint !== undefined ? Number(reorderPoint) : 0,
        reorderQty: reorderQty !== undefined ? Number(reorderQty) : 0,
        businessId: session.businessId,
        ...(primaryLocation && {
          stockLevels: {
            create: {
              locationId: primaryLocation.id,
              quantity: 0,
            },
          },
        }),
      },
      include: {
        category: true,
        unit: true,
        supplier: true,
      },
    })

    return NextResponse.json(item, { status: 201 })
  } catch (error) {
    console.error('Error creating inventory item:', error)
    return NextResponse.json({ error: 'Failed to create inventory item' }, { status: 500 })
  }
}