import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'KITCHEN'])
    if (response) return response

    const { searchParams } = new URL(request.url)
    const locationId = searchParams.get('locationId')
    const lowStock = searchParams.get('lowStock') === 'true'

    if (!locationId) {
      return NextResponse.json({ error: 'locationId is required' }, { status: 400 })
    }

    // Verify location belongs to business
    const location = await db.location.findFirst({
      where: { id: locationId, businessId: session.businessId },
    })
    if (!location) {
      return NextResponse.json({ error: 'Location not found' }, { status: 404 })
    }

    const where: Record<string, unknown> = {
      locationId,
      item: { businessId: session.businessId, isArchived: false },
    }

    if (lowStock) {
      // Only return items where quantity is at or below reorder point
      where.item = {
        businessId: session.businessId,
        isArchived: false,
        reorderPoint: { gt: 0 },
      }
    }

    const stockLevels = await db.stockLevel.findMany({
      where,
      include: {
        item: {
          include: {
            category: true,
            unit: true,
          },
        },
      },
      orderBy: { item: { name: 'asc' } },
    })

    const enriched = stockLevels
      .map((sl) => {
        const stockValue = Number(sl.quantity) * Number(sl.item.costPerUnit)
        const isLowStock = sl.quantity <= sl.item.reorderPoint && sl.item.reorderPoint > 0

        if (lowStock && !isLowStock) return null

        const itemDetails = {
          id: sl.item.id,
          name: sl.item.name,
          sku: sl.item.sku,
          description: sl.item.description,
          reorderPoint: sl.item.reorderPoint,
          reorderQty: sl.item.reorderQty,
          category: sl.item.category,
          unit: sl.item.unit,
          ...(session.role !== 'KITCHEN' ? {
            costPerUnit: sl.item.costPerUnit,
            sellingPrice: sl.item.sellingPrice,
          } : {}),
        }
        return {
          id: sl.id,
          itemId: sl.itemId,
          locationId: sl.locationId,
          quantity: sl.quantity,
          ...(session.role !== 'KITCHEN' ? { stockValue } : {}),
          isLowStock,
          item: itemDetails,
        }
      })
      .filter(Boolean)

    return NextResponse.json(enriched)
  } catch (error) {
    console.error('Error fetching stock levels:', error)
    return NextResponse.json({ error: 'Failed to fetch stock levels' }, { status: 500 })
  }
}