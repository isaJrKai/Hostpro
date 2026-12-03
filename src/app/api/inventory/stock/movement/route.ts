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
    const rawLimit = Number.parseInt(searchParams.get('limit') || '50', 10)
    const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 200) : 50

    const where: Record<string, unknown> = { businessId: session.businessId }

    if (locationId) {
      const location = await db.location.findFirst({ where: { id: locationId, businessId: session.businessId }, select: { id: true } })
      if (!location) return NextResponse.json({ error: 'Location not found' }, { status: 404 })
      where.locationId = locationId
    }
    if (itemId) {
      const item = await db.inventoryItem.findFirst({ where: { id: itemId, businessId: session.businessId }, select: { id: true } })
      if (!item) return NextResponse.json({ error: 'Item not found' }, { status: 404 })
      where.itemId = itemId
    }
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
        where: { id: { in: uniqueIds }, businessId: session.businessId },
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

    const safeMovements = session.role === 'KITCHEN'
      ? enriched.map(({ supplier: _supplier, unitCost: _unitCost, ...movement }) => movement)
      : enriched
    return NextResponse.json(safeMovements)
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

    const quantityValue = Number(quantity)
    const newQuantityValue = Number(newQuantity)
    const unitCostValue = unitCost === undefined || unitCost === null ? 0 : Number(unitCost)

    if (type === 'ADJUSTMENT') {
      if (newQuantity === undefined || newQuantity === null ||
          !Number.isFinite(newQuantityValue) || newQuantityValue < 0) {
        return NextResponse.json({ error: 'newQuantity must be a finite, non-negative number' }, { status: 400 })
      }
    } else if (!Number.isFinite(quantityValue) || quantityValue <= 0) {
      return NextResponse.json({ error: 'quantity must be a finite number greater than 0' }, { status: 400 })
    }

    if (!Number.isFinite(unitCostValue) || unitCostValue < 0) {
      return NextResponse.json({ error: 'unitCost must be a finite, non-negative number' }, { status: 400 })
    }

    // Verify every client-supplied foreign key belongs to the active venue.
    const [item, location, supplier] = await Promise.all([
      db.inventoryItem.findFirst({ where: { id: itemId, businessId: session.businessId }, select: { id: true } }),
      db.location.findFirst({ where: { id: locationId, businessId: session.businessId }, select: { id: true } }),
      supplierId ? db.supplier.findFirst({ where: { id: supplierId, businessId: session.businessId }, select: { id: true } }) : null,
    ])
    if (!item) return NextResponse.json({ error: 'Item not found' }, { status: 404 })
    if (!location) return NextResponse.json({ error: 'Location not found' }, { status: 404 })
    if (supplierId && !supplier) return NextResponse.json({ error: 'Supplier not found' }, { status: 404 })

    // Stock update and its movement ledger entry commit or roll back together.
    const result = await db.$transaction(async (tx) => {
      await tx.stockLevel.upsert({
        where: { itemId_locationId: { itemId, locationId } },
        create: { itemId, locationId, quantity: 0 },
        update: {},
      })

      let movementQuantity: number
      if (type === 'ADJUSTMENT') {
        movementQuantity = newQuantityValue
        await tx.stockLevel.update({
          where: { itemId_locationId: { itemId, locationId } },
          data: { quantity: newQuantityValue },
        })
      } else if (ADD_TYPES.has(type)) {
        movementQuantity = quantityValue
        await tx.stockLevel.update({
          where: { itemId_locationId: { itemId, locationId } },
          data: { quantity: { increment: quantityValue } },
        })
      } else {
        movementQuantity = quantityValue
        const changed = await tx.stockLevel.updateMany({
          where: { itemId, locationId, quantity: { gte: quantityValue } },
          data: { quantity: { decrement: quantityValue } },
        })
        if (changed.count !== 1) return { kind: 'insufficient' as const }
      }

      const movement = await tx.stockMovement.create({
        data: {
          businessId: session.businessId,
          itemId,
          locationId,
          type,
          quantity: movementQuantity,
          unitCost: unitCostValue,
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
      return { kind: 'created' as const, movement }
    })

    if (result.kind === 'insufficient') {
      return NextResponse.json({ error: 'Insufficient stock for this movement' }, { status: 400 })
    }
    const movement = result.movement

    // Resolve performedBy to name for the response
    let performedByName: string | null = null
    if (movement.performedBy) {
      const [foundUser, foundStaff] = await Promise.all([
        db.user.findFirst({ where: { id: movement.performedBy!, businessId: session.businessId }, select: { name: true } }),
        db.staff.findFirst({ where: { id: movement.performedBy!, businessId: session.businessId }, select: { name: true } }),
      ])
      performedByName = foundUser?.name || foundStaff?.name || movement.performedBy
    }

    return NextResponse.json({ ...movement, performedByName }, { status: 201 })
  } catch (error) {
    console.error('Error creating stock movement:', error)
    return NextResponse.json({ error: 'Failed to create stock movement' }, { status: 500 })
  }
}