import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const { searchParams } = new URL(request.url)
    const activeOnly = searchParams.get('active') === 'true'

    const where: Record<string, unknown> = { businessId: session.businessId }
    if (activeOnly) where.isActive = true

    const sales = await db.flashSale.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json(sales)
  } catch (error) {
    console.error('Error fetching flash sales:', error)
    return NextResponse.json({ error: 'Failed to fetch flash sales' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const body = await request.json()
    const { title, discount, categories, sponsorText, startsAt, endsAt } = body

    if (!discount || !startsAt || !endsAt) {
      return NextResponse.json({ error: 'Discount, start time, and end time are required' }, { status: 400 })
    }

    // Deactivate any currently active flash sale and create new one atomically
    const sale = await db.$transaction(async (tx) => {
      await tx.flashSale.updateMany({ where: { isActive: true, businessId: session.businessId }, data: { isActive: false } })
      return tx.flashSale.create({
        data: {
          businessId: session.businessId,
          title: title || 'Flash Sale!',
          discount: parseFloat(discount),
          categories: JSON.stringify(categories || []),
          sponsorText: sponsorText ?? null,
          startsAt: new Date(startsAt),
          endsAt: new Date(endsAt),
          isActive: true,
        },
      })
    })
    return NextResponse.json(sale, { status: 201 })
  } catch (error) {
    console.error('Error creating flash sale:', error)
    return NextResponse.json({ error: 'Failed to create flash sale' }, { status: 500 })
  }
}