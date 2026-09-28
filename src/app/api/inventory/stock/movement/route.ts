import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'

const VALID_TYPES = ['RECEIPT', 'TRANSFER_IN', 'TRANSFER_OUT', 'WASTE', 'ADJUSTMENT', 'USAGE', 'COUNT_ADJUSTMENT']

// Types that increase stock
const ADD_TYPES = new Set(['RECEIPT', 'TRANSFER_IN', 'COUNT_ADJUSTMENT'])
// Types that decrease stock
const SUBTRACT_TYPES = new Set(['TRANSFER_OUT', 'WASTE', 'USAGE'])
// ADJUSTMENT sets stock to a specific quantity

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'KITCHEN'])
    if (response) return response

    const { searchParams } = new URL(request.url)
    const locationId = searchParams.get('locationId')
    const itemId = searchParams.get('itemId')
    const type = searchParams.get('type')
    const from = searchParams.get('from')
    const to = searchParams.get('to')
    const limit = parseInt(searchParams.get('limit') || '50', 10)

    const where: Record<string, unknown> = { businessId: session.businessId }

    if (locationId) where.locationId = locationId
    if (itemId) where.itemId = itemId
    if (type) {
      if (!VALID_TYPES.includes(type)) {
        return NextResponse.json({ error: 'Invalid type. Must be one of: ' + VALID_TYPES.join(', ') }, { status: 400 })
      }
      where.type = type
    }

    if (from || to) {
      where.createdAt = {} as Record<string, Date>
      if (from) (where.createdAt as Record<string, Date>).gte = new Date(from)
      if (to) (where.createdAt as Record<string, Date>).lte = new Date(to)
    }

    const movements = await db.stockMovement.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 200),
      include: {
        item: {
          select: { id: true, name: true, sku: true },
        },
        supplier: {
          select: { id: true, name: true },
        },
      },
    })

    // Resolve performedBy IDs to names
    const performedByValues = movements.map((m) => m.performedBy).filter(Boolean) as string[]
    const uniqueIds = [...new Set(performedByValues)]
    const nameMap = new Map<string, string>()

    if (uniqueIds.length > 0) {
      const users = await db.user.findMany({
        where: { id: { in: uniqueIds } },
        select: { id: true, name: true },
      })
      for (const u of users) nameMap.set(u.id, u.name)

      const staffMembers = await db.staff.findMany({
        where: { id: { in: uniqueIds } },
        select: { id: true, name: true },
      })
      for (const s of staffMembers) nameMap.set(s.id, s.name)
    }

    const enriched = movements.map((m) => ({
      ...m,
      performedByName: m.performedBy ? (nameMap.get(m.performedBy) || m.performedBy) : null,
    }))

    return NextResponse.json(enriched)
  } catch (error) {
    console.error('Error fetching stock movements:', error)
    return NextResponse.json({ error: 'Failed to fetch stock movements' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER'])
    if (response) return response

    const body = await request.json()
    const {
      itemId, locationId, type, quantity, newQuantity,
      unitCost, referenceType, referenceId, supplierId, notes,
    } = body

    // Validate required fields
    if (!itemId || !locationId || !type) {
      return NextResponse.json({ error: 'itemId, locationId, and type are required' }, { status: 400 })
    }

    if (!VALID_TYPES.includes(type)) {
      return NextResponse.json({ error: 'Invalid type. Must be one of: ' + VALID_TYPES.join(', ') }, { status: 400 })
    }

    if (type === 'ADJUSTMENT') {
      if (newQuantity === undefined || newQuantity === null) {
        return NextResponse.json({ error: 'newQuantity is required for ADJUSTMENT type' }, { status: 400 })
      }
      if (Number(newQuantity) < 0) {
        return NextResponse.json({ error: 'newQuantity must be non-negative' }, { status: 400 })
      }
    } else {
      if (!quantity || Number(quantity) <= 0) {
        return NextResponse.json({ error: 'quantity must be greater than 0' }, { status: 400 })
      }
    }

    // Verify item belongs to business
    const item = await db.inventoryItem.findFirst({
      where: { id: itemId, businessId: session.businessId },
    })
    if (!item) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 })
    }

    // Find or create StockLevel
    let stockLevel = await db.stockLevel.findUnique({
      where: { itemId_locationId: { itemId, locationId } },
    })

    if (!stockLevel) {
      stockLevel = await db.stockLevel.create({
        data: { itemId, locationId, quantity: 0 },
      })
    }

    // Calculate new quantity
    let updatedQuantity: number
    if (type === 'ADJUSTMENT') {
      updatedQuantity = Number(newQuantity)
    } else if (ADD_TYPES.has(type)) {
      updatedQuantity = stockLevel.quantity + Number(quantity)
    } else {
      // SUBTRACT_TYPES
      updatedQuantity = stockLevel.quantity - Number(quantity)
      if (updatedQuantity < 0) {
        return NextResponse.json(
          { error: 'Insufficient stock. Current quantity: ' + stockLevel.quantity },
          { status: 400 }
        )
      }
    }

    // Update stock level and create movement in a transaction
    const movement = await db.$transaction(async (tx) => {
      await tx.stockLevel.update({
        where: { itemId_locationId: { itemId, locationId } },
        data: { quantity: updatedQuantity },
      })

      return tx.stockMovement.create({
        data: {
          businessId: session.businessId,
          itemId,
          locationId,
          type,
          quantity: type === 'ADJUSTMENT' ? updatedQuantity : Number(quantity),
          unitCost: unitCost !== undefined ? Number(unitCost) : 0,
          referenceType: referenceType || null,
          referenceId: referenceId || null,
          supplierId: supplierId || null,
          performedBy: session.userId || session.staffId || null,
          notes: notes || null,
        },
        include: {
          item: { select: { id: true, name: true, sku: true } },
          supplier: { select: { id: true, name: true } },
        },
      })
    })

    // Resolve performedBy to name for the response
    let performedByName: string | null = null
    if (movement.performedBy) {
      const [foundUser, foundStaff] = await Promise.all([
        db.user.findUnique({ where: { id: movement.performedBy! }, select: { name: true } }),
        db.staff.findUnique({ where: { id: movement.performedBy! }, select: { name: true } }),
      ])
      performedByName = foundUser?.name || foundStaff?.name || movement.performedBy
    }

    return NextResponse.json({ ...movement, performedByName }, { status: 201 })
  } catch (error) {
    console.error('Error creating stock movement:', error)
    return NextResponse.json({ error: 'Failed to create stock movement' }, { status: 500 })
  }
}