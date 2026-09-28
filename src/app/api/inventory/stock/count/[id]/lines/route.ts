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

    const count = await db.stockCount.findFirst({
      where: { id, businessId: session.businessId },
    })

    if (!count) {
      return NextResponse.json({ error: 'Stock count not found' }, { status: 404 })
    }

    if (count.status !== 'IN_PROGRESS') {
      return NextResponse.json(
        { error: 'Lines can only be updated when count status is IN_PROGRESS' },
        { status: 400 }
      )
    }

    const body = await request.json()
    const { lines } = body

    if (!lines || !Array.isArray(lines)) {
      return NextResponse.json({ error: 'lines array is required' }, { status: 400 })
    }

    // Fetch existing lines to get systemQty for variance calculation
    const existingLines = await db.stockCountLine.findMany({
      where: { countId: id },
      select: { id: true, systemQty: true },
    })

    const systemQtyMap = new Map(existingLines.map((l) => [l.id, l.systemQty]))

    const updatedLines = await db.$transaction(
      lines.map((line: { id: string; countedQty: number }) => {
        const countedQty = Number(line.countedQty)
        const systemQty = systemQtyMap.get(line.id) ?? 0

        return db.stockCountLine.update({
          where: { id: line.id },
          data: {
            countedQty,
            variance: countedQty - systemQty,
          },
          include: {
            item: {
              select: { id: true, name: true, sku: true, unit: { select: { id: true, name: true, abbreviation: true } } },
            },
          },
        })
      })
    )

    return NextResponse.json(updatedLines)
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update count lines' }, { status: 500 })
  }
}