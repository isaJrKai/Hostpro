import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'

const deliveryUpdateSchema = z.object({
  status: z.enum(['PENDING', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED']).optional(),
  riderName: z.string().trim().min(2).max(100).nullable().optional(),
  riderPhone: z.string().trim().min(5).max(30).nullable().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, { message: 'At least one delivery field is required' })

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'RECEPTIONIST'])
    if (response) return response

    const { id } = await params
    const parsed = deliveryUpdateSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid delivery update', details: parsed.error.issues }, { status: 400 })

    const updated = await db.order.updateMany({
      where: { id, businessId: session.businessId, type: 'DELIVERY' },
      data: {
        ...(parsed.data.status !== undefined ? { deliveryStatus: parsed.data.status } : {}),
        ...(parsed.data.riderName !== undefined ? { riderName: parsed.data.riderName } : {}),
        ...(parsed.data.riderPhone !== undefined ? { riderPhone: parsed.data.riderPhone } : {}),
      },
    })
    if (updated.count !== 1) return NextResponse.json({ error: 'Delivery not found or changed' }, { status: 404 })

    const order = await db.order.findFirst({
      where: { id, businessId: session.businessId, type: 'DELIVERY' },
      select: {
        id: true, orderNumber: true, deliveryName: true, deliveryPhone: true,
        deliveryAddress: true, riderName: true, riderPhone: true,
        deliveryStatus: true, createdAt: true, updatedAt: true, totalAmount: true,
      },
    })
    if (!order) return NextResponse.json({ error: 'Delivery not found' }, { status: 404 })
    return NextResponse.json({
      ...order,
      customerName: order.deliveryName ?? 'Customer',
      customerPhone: order.deliveryPhone ?? '',
      address: order.deliveryAddress ?? '',
      status: order.deliveryStatus ?? 'PENDING',
      amount: Number(order.totalAmount),
    })
  } catch (error) {
    console.error('Delivery update error:', error)
    return NextResponse.json({ error: 'Failed to update delivery' }, { status: 500 })
  }
}
