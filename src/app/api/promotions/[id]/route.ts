import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAuth } from '@/lib/api-auth'

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireAuth(request)
    if (response) return response

    const { id } = await params
    const body = await request.json()
    const { title, description, image, type, discountText, startsAt, endsAt, isActive, showOnDisplay, sortOrder } = body

    const existing = await db.promotion.findFirst({ where: { id, businessId: session.businessId } })
    if (!existing) {
      return NextResponse.json({ error: 'Promotion not found' }, { status: 404 })
    }

    const promotion = await db.promotion.update({
      where: { id },
      data: {
        ...(title !== undefined && { title }),
        ...(description !== undefined && { description }),
        ...(image !== undefined && { image }),
        ...(type !== undefined && { type }),
        ...(discountText !== undefined && { discountText }),
        ...(startsAt !== undefined && { startsAt: startsAt ? new Date(startsAt) : null }),
        ...(endsAt !== undefined && { endsAt: endsAt ? new Date(endsAt) : null }),
        ...(isActive !== undefined && { isActive }),
        ...(showOnDisplay !== undefined && { showOnDisplay }),
        ...(sortOrder !== undefined && { sortOrder }),
      },
    })
    return NextResponse.json(promotion)
  } catch (error) {
    console.error('Error updating promotion:', error)
    return NextResponse.json({ error: 'Failed to update promotion' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireAuth(request)
    if (response) return response

    const { id } = await params
    const existing = await db.promotion.findFirst({ where: { id, businessId: session.businessId } })
    if (!existing) {
      return NextResponse.json({ error: 'Promotion not found' }, { status: 404 })
    }
    await db.promotion.delete({ where: { id } })
    return NextResponse.json({ message: 'Promotion deleted' })
  } catch (error) {
    console.error('Error deleting promotion:', error)
    return NextResponse.json({ error: 'Failed to delete promotion' }, { status: 500 })
  }
}