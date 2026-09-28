import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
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
    const { deliveryStatus, riderName, riderPhone, status } = body

    const order = await db.order.findFirst({ where: { id, businessId: session.businessId } })
    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    }

    const updateData: Record<string, unknown> = {}
    if (deliveryStatus) updateData.deliveryStatus = deliveryStatus
    if (riderName !== undefined) updateData.riderName = riderName || null
    if (riderPhone !== undefined) updateData.riderPhone = riderPhone || null
    if (status) updateData.status = status

    const updated = await db.order.update({
      where: { id },
      data: updateData,
      include: { items: { include: { menuItem: true } } },
    })

    return NextResponse.json(updated)
  } catch (error) {
    console.error('Delivery update error:', error)
    return NextResponse.json({ error: 'Failed to update delivery' }, { status: 500 })
  }
}