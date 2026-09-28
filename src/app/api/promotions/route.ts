import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAuth } from '@/lib/api-auth'

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireAuth(request)
    if (response) return response

    const { searchParams } = new URL(request.url)
    const activeOnly = searchParams.get('active') === 'true'
    const displayOnly = searchParams.get('display') === 'true'

    const where: Record<string, unknown> = { businessId: session.businessId }
    if (activeOnly) where.isActive = true
    if (displayOnly) where.showOnDisplay = true

    const promotions = await db.promotion.findMany({
      where,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    })
    return NextResponse.json(promotions)
  } catch (error) {
    console.error('Error fetching promotions:', error)
    return NextResponse.json({ error: 'Failed to fetch promotions' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireAuth(request)
    if (response) return response

    const body = await request.json()
    const { title, description, image, type, discountText, startsAt, endsAt, isActive, showOnDisplay, sortOrder } = body

    if (!title) {
      return NextResponse.json({ error: 'Title is required' }, { status: 400 })
    }

    const promotion = await db.promotion.create({
      data: {
        businessId: session.businessId,
        title,
        description: description ?? null,
        image: image ?? null,
        type: type ?? 'CUSTOM',
        discountText: discountText ?? null,
        startsAt: startsAt ? new Date(startsAt) : null,
        endsAt: endsAt ? new Date(endsAt) : null,
        isActive: isActive !== undefined ? isActive : true,
        showOnDisplay: showOnDisplay !== undefined ? showOnDisplay : true,
        sortOrder: sortOrder ?? 0,
      },
    })
    return NextResponse.json(promotion, { status: 201 })
  } catch (error) {
    console.error('Error creating promotion:', error)
    return NextResponse.json({ error: 'Failed to create promotion' }, { status: 500 })
  }
}