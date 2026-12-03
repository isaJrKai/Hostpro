import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER'])
    if (response) return response

    const { searchParams } = new URL(request.url)
    const locationId = searchParams.get('locationId')
    const status = searchParams.get('status')
    const limit = parseInt(searchParams.get('limit') || '50', 10)

    if (!locationId) {
      return NextResponse.json({ error: 'locationId is required' }, { status: 400 })
    }

    const location = await db.location.findFirst({
      where: { id: locationId, businessId: session.businessId },
      select: { id: true },
    })
    if (!location) return NextResponse.json({ error: 'Location not found' }, { status: 404 })

    const where: Record<string, unknown> = {
      businessId: session.businessId,
      locationId,
    }

    if (status) {
      where.status = status
    }

    const counts = await db.stockCount.findMany({
      where,
      orderBy: { startedAt: 'desc' },
      take: Number.isFinite(limit) ? Math.max(1, Math.min(limit, 200)) : 50,
      include: {
        _count: {
          select: { lines: true },
        },
      },
    })

    return NextResponse.json(counts)
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch stock counts' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER'])
    if (response) return response

    const body = await request.json()
    const { locationId, notes } = body

    if (!locationId) {
      return NextResponse.json({ error: 'locationId is required' }, { status: 400 })
    }

    const location = await db.location.findFirst({
      where: { id: locationId, businessId: session.businessId },
      select: { id: true },
    })
    if (!location) return NextResponse.json({ error: 'Location not found' }, { status: 404 })

    // Fetch all stock levels at this location for this business
    const stockLevels = await db.stockLevel.findMany({
      where: {
        locationId,
        item: { businessId: session.businessId },
      },
      include: {
        item: true,
      },
    })

    const count = await db.stockCount.create({
      data: {
        businessId: session.businessId,
        locationId,
        status: 'DRAFT',
        startedBy: session.userId || session.staffId || null,
        notes: notes || null,
        lines: {
          create: stockLevels.map((sl) => ({
            itemId: sl.itemId,
            systemQty: sl.quantity,
            countedQty: 0,
            variance: 0,
          })),
        },
      },
      include: {
        lines: {
          include: {
            item: {
              select: { id: true, name: true, sku: true },
            },
          },
        },
      },
    })

    return NextResponse.json(count, { status: 201 })
  } catch (error) {
    return NextResponse.json({ error: 'Failed to create stock count' }, { status: 500 })
  }
}