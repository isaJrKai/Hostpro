import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { z } from 'zod/v4'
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

    const parsedLines = z.array(z.object({
      id: z.string().min(1).max(128),
      countedQty: z.number().finite().min(0),
    }).strict()).max(500).safeParse(lines)
    if (!parsedLines.success) {
      return NextResponse.json({ error: 'Each count line needs a valid ID and a non-negative counted quantity' }, { status: 400 })
    }

    const submittedIds = parsedLines.data.map((line) => line.id)
    if (new Set(submittedIds).size !== submittedIds.length) {
      return NextResponse.json({ error: 'A count line may only be submitted once' }, { status: 400 })
    }

    // Only line IDs belonging to this venue-scoped count may be modified.
    const existingLines = await db.stockCountLine.findMany({
      where: { countId: id },
      select: { id: true, systemQty: true },
    })
    const systemQtyMap = new Map(existingLines.map((line) => [line.id, line.systemQty]))
    if (parsedLines.data.some((line) => !systemQtyMap.has(line.id))) {
      return NextResponse.json({ error: 'One or more count lines do not belong to this stock count' }, { status: 404 })
    }

    const updatedLines = await db.$transaction(async (tx) => {
      for (const line of parsedLines.data) {
        const systemQty = systemQtyMap.get(line.id)!
        const updated = await tx.stockCountLine.updateMany({
          where: { id: line.id, countId: id },
          data: {
            countedQty: line.countedQty,
            variance: line.countedQty - systemQty,
          },
        })
        if (updated.count !== 1) {
          throw new Error('STOCK_COUNT_LINE_SCOPE_CHANGED')
        }
      }

      return tx.stockCountLine.findMany({
        where: { countId: id, id: { in: submittedIds } },
        include: {
          item: {
            select: { id: true, name: true, sku: true, unit: { select: { id: true, name: true, abbreviation: true } } },
          },
        },
        orderBy: { createdAt: 'asc' },
      })
    })

    return NextResponse.json(updatedLines)
  } catch (error) {
    if (error instanceof Error && error.message === 'STOCK_COUNT_LINE_SCOPE_CHANGED') {
      return NextResponse.json({ error: 'A count line changed while saving. Reload the count and try again.' }, { status: 409 })
    }
    return NextResponse.json({ error: 'Failed to update count lines' }, { status: 500 })
  }
}