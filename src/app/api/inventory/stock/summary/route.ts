import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'KITCHEN'])
    if (response) return response

    const { searchParams } = new URL(request.url)
    const locationId = searchParams.get('locationId')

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

    // Total active non-archived items
    const totalItems = await db.inventoryItem.count({
      where: { businessId: session.businessId, isArchived: false },
    })

    // Get all stock levels for the location with item details
    const stockLevels = await db.stockLevel.findMany({
      where: {
        locationId,
        item: { businessId: session.businessId, isArchived: false },
      },
      include: {
        item: {
          include: {
            category: true,
            unit: true,
          },
        },
      },
    })

    // Calculate totals
    let totalStockValue = 0
    const lowStockItems: Array<{
      id: string
      name: string
      category: { id: string; name: string } | null
      quantity: number
      reorderPoint: number
      unit: { id: string; name: string; abbreviation: string } | null
    }> = []

    const categoryMap = new Map<string, { category: string; itemCount: number; totalValue: number }>()

    for (const sl of stockLevels) {
      const value = Number(sl.quantity) * Number(sl.item.costPerUnit)
      totalStockValue += value

      const isLow = sl.quantity <= sl.item.reorderPoint && sl.item.reorderPoint > 0
      if (isLow) {
        lowStockItems.push({
          id: sl.item.id,
          name: sl.item.name,
          category: sl.item.category ? { id: sl.item.category.id, name: sl.item.category.name } : null,
          quantity: sl.quantity,
          reorderPoint: sl.item.reorderPoint,
          unit: sl.item.unit
            ? { id: sl.item.unit.id, name: sl.item.unit.name, abbreviation: sl.item.unit.abbreviation }
            : null,
        })
      }

      // Category breakdown
      const catName = sl.item.category?.name || 'Uncategorized'
      const existing = categoryMap.get(catName)
      if (existing) {
        existing.itemCount += 1
        existing.totalValue += value
      } else {
        categoryMap.set(catName, { category: catName, itemCount: 1, totalValue: value })
      }
    }

    // Recent 10 movements for this location
    const recentMovements = await db.stockMovement.findMany({
      where: { businessId: session.businessId, locationId },
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: {
        item: { select: { id: true, name: true, sku: true } },
        supplier: { select: { id: true, name: true } },
      },
    })

    // Resolve performedBy IDs to names in recent movements
    const performedByValues = recentMovements.map((m) => m.performedBy).filter(Boolean) as string[]
    const uniqueIds = [...new Set(performedByValues)]
    const nameMap = new Map<string, string>()

    if (uniqueIds.length > 0) {
      const users = await db.user.findMany({
        where: { id: { in: uniqueIds }, businessId: session.businessId },
        select: { id: true, name: true },
      })
      for (const u of users) nameMap.set(u.id, u.name)

      const staffMembers = await db.staff.findMany({
        where: { id: { in: uniqueIds }, businessId: session.businessId },
        select: { id: true, name: true },
      })
      for (const s of staffMembers) nameMap.set(s.id, s.name)
    }

    const enrichedMovements = recentMovements.map((m) => ({
      ...m,
      performedByName: m.performedBy ? (nameMap.get(m.performedBy) || m.performedBy) : null,
    }))

    // Movement summary for last 30 days
    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

    const movementsLast30 = await db.stockMovement.groupBy({
      by: ['type'],
      where: {
        businessId: session.businessId,
        locationId,
        createdAt: { gte: thirtyDaysAgo },
      },
      _count: true,
    })

    const movementSummary: { receipts: number; waste: number; adjustments: number } = {
      receipts: 0,
      waste: 0,
      adjustments: 0,
    }

    for (const m of movementsLast30) {
      if (m.type === 'RECEIPT' || m.type === 'TRANSFER_IN') {
        movementSummary.receipts += m._count
      }
      if (m.type === 'WASTE' || m.type === 'USAGE' || m.type === 'TRANSFER_OUT') {
        movementSummary.waste += m._count
      }
      if (m.type === 'ADJUSTMENT' || m.type === 'COUNT_ADJUSTMENT') {
        movementSummary.adjustments += m._count
      }
    }

    const itemsByCategory = Array.from(categoryMap.values())
    if (session.role === 'KITCHEN') {
      return NextResponse.json({
        totalItems,
        lowStockCount: lowStockItems.length,
        lowStockItems,
        recentMovements: enrichedMovements.map(({ supplier: _supplier, unitCost: _unitCost, ...movement }) => movement),
        itemsByCategory: itemsByCategory.map(({ totalValue: _totalValue, ...category }) => category),
        movementSummary,
      })
    }
    return NextResponse.json({
      totalItems,
      totalStockValue,
      lowStockCount: lowStockItems.length,
      lowStockItems,
      recentMovements: enrichedMovements,
      itemsByCategory,
      movementSummary,
    })
  } catch (error) {
    console.error('Error fetching stock summary:', error)
    return NextResponse.json({ error: 'Failed to fetch stock summary' }, { status: 500 })
  }
}