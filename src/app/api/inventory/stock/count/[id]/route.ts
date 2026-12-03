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

    const count = await db.stockCount.findFirst({
      where: { id, businessId: session.businessId },
      include: {
        lines: {
          include: {
            item: {
              select: { id: true, name: true, sku: true, unit: { select: { id: true, name: true, abbreviation: true } } },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    })

    if (!count) {
      return NextResponse.json({ error: 'Stock count not found' }, { status: 404 })
    }

    return NextResponse.json(count)
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch stock count' }, { status: 500 })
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

    const existing = await db.stockCount.findFirst({
      where: { id, businessId: session.businessId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Stock count not found' }, { status: 404 })
    }

    const body = await request.json()
    const { notes, status } = body

    // Validate status transitions
    if (status) {
      const validTransitions: Record<string, string> = {
        'DRAFT': 'IN_PROGRESS',
        'IN_PROGRESS': 'COMPLETED',
      }

      if (!validTransitions[existing.status] || validTransitions[existing.status] !== status) {
        return NextResponse.json(
          { error: `Cannot transition from ${existing.status} to ${status}` },
          { status: 400 }
        )
      }
    }

    // Build update data
    const updateData: Record<string, unknown> = {}
    if (notes !== undefined) {
      updateData.notes = notes || null
    }
    if (status) {
      updateData.status = status
    }

    // If completing the stock count, process adjustments
    // If completing the stock count, process adjustments atomically and only once.
    if (status === 'COMPLETED') {
      updateData.completedAt = new Date()
      updateData.completedBy = session.userId || session.staffId || null

      const lines = await db.stockCountLine.findMany({
        where: {
          countId: id,
          variance: { not: 0 },
          item: { businessId: session.businessId },
        },
        include: { item: true },
      })

      const updatedCount = await db.$transaction(async (tx) => {
        const transitioned = await tx.stockCount.updateMany({
          where: { id, businessId: session.businessId, status: 'IN_PROGRESS' },
          data: updateData as { notes?: string | null; status: string; completedAt: Date; completedBy: string | null },
        })
        if (transitioned.count !== 1) return null

        for (const line of lines) {
          await tx.stockLevel.upsert({
            where: { itemId_locationId: { itemId: line.itemId, locationId: existing.locationId } },
            create: { itemId: line.itemId, locationId: existing.locationId, quantity: line.countedQty },
            update: { quantity: line.countedQty },
          })

          await tx.stockMovement.create({
            data: {
              businessId: session.businessId,
              itemId: line.itemId,
              locationId: existing.locationId,
              type: 'COUNT_ADJUSTMENT',
              quantity: line.countedQty,
              unitCost: line.item.costPerUnit,
              referenceType: 'STOCK_COUNT',
              referenceId: id,
              performedBy: session.userId || session.staffId || null,
              notes: `Stock count adjustment: system=${line.systemQty}, counted=${line.countedQty}, variance=${line.variance}`,
            },
          })
        }

        return tx.stockCount.findFirst({
          where: { id, businessId: session.businessId },
          include: {
            lines: {
              include: { item: { select: { id: true, name: true, sku: true, unit: { select: { id: true, name: true, abbreviation: true } } } } },
              orderBy: { createdAt: 'asc' },
            },
          },
        })
      })

      if (!updatedCount) return NextResponse.json({ error: 'Stock count was already changed or completed' }, { status: 409 })
      return NextResponse.json(updatedCount)
    }

    // Simple update (no status change to COMPLETED)
    const updated = await db.stockCount.updateMany({
      where: { id, businessId: session.businessId, status: existing.status },
      data: updateData,
    })
    if (updated.count !== 1) return NextResponse.json({ error: 'Stock count changed. Reload and try again.' }, { status: 409 })
    const updatedCount = await db.stockCount.findFirst({
      where: { id, businessId: session.businessId },
      include: {
        lines: {
          include: { item: { select: { id: true, name: true, sku: true, unit: { select: { id: true, name: true, abbreviation: true } } } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    })
    return NextResponse.json(updatedCount)
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update stock count' }, { status: 500 })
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

    const existing = await db.stockCount.findFirst({
      where: { id, businessId: session.businessId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Stock count not found' }, { status: 404 })
    }

    if (existing.status !== 'DRAFT') {
      return NextResponse.json(
        { error: 'Only draft stock counts can be deleted' },
        { status: 400 }
      )
    }

    const deleted = await db.stockCount.deleteMany({
      where: { id, businessId: session.businessId, status: 'DRAFT' },
    })
    if (deleted.count !== 1) return NextResponse.json({ error: 'Stock count changed and can no longer be deleted' }, { status: 409 })
    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: 'Failed to delete stock count' }, { status: 500 })
  }
}