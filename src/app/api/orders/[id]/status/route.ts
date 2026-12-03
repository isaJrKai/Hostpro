import { createHash } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const token = request.nextUrl.searchParams.get('token')
    if (!token || token.length < 32 || token.length > 128) {
      return NextResponse.json({ error: 'A valid order tracking token is required' }, { status: 401 })
    }

    const { id } = await params
    const trackingTokenHash = createHash('sha256').update(token).digest('hex')
    const order = await db.order.findFirst({
      where: { id, trackingTokenHash },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        type: true,
        totalAmount: true,
        createdAt: true,
        items: {
          select: {
            quantity: true,
            price: true,
            menuItem: { select: { name: true, prepTime: true } },
          },
        },
      },
    })

    if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })

    return NextResponse.json({
      ...order,
      totalAmount: Number(order.totalAmount),
      items: order.items.map((item) => ({
        quantity: item.quantity,
        menuItem: { name: item.menuItem.name, price: Number(item.price), prepTime: item.menuItem.prepTime },
      })),
    })
  } catch (error) {
    console.error('Customer order tracking error:', error)
    return NextResponse.json({ error: 'Failed to load order status' }, { status: 500 })
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'RECEPTIONIST', 'WAITER', 'BARTENDER', 'KITCHEN'])
    if (response) return response

    const { id } = await params
    const parsed = z.object({
      status: z.enum(['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'SERVED', 'COMPLETED', 'CANCELLED']),
    }).strict().safeParse(await request.json())
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid order status' }, { status: 400 })
    }

    const existingOrder = await db.order.findFirst({
      where: { id, businessId: session!.businessId },
      select: { id: true, status: true, bill: { select: { paymentStatus: true } } },
    })
    if (!existingOrder) return NextResponse.json({ error: 'Order not found' }, { status: 404 })

    if (parsed.data.status === 'CANCELLED' && existingOrder.bill?.paymentStatus === 'PAID') {
      return NextResponse.json({
        error: 'A paid order cannot be cancelled. Use the venue refund or void process instead.',
      }, { status: 409 })
    }

    const terminalStatuses = ['COMPLETED', 'CANCELLED']
    if (terminalStatuses.includes(existingOrder.status) && parsed.data.status !== existingOrder.status) {
      return NextResponse.json({ error: 'Completed or cancelled orders cannot be reopened or reclassified' }, { status: 409 })
    }

    const updated = await db.order.updateMany({
      where: {
        id,
        businessId: session!.businessId,
        // Compare-and-swap prevents a concurrent completion/cancellation from being overwritten.
        status: existingOrder.status,
        ...(parsed.data.status === 'CANCELLED'
          ? {
              OR: [
                { bill: { is: null } },
                { bill: { is: { paymentStatus: { not: 'PAID' } } } },
              ],
            }
          : {}),
      },
      data: { status: parsed.data.status },
    })
    if (updated.count !== 1) {
      return NextResponse.json({ error: 'Order is complete or changed. Reload and try again.' }, { status: 409 })
    }
    const order = await db.order.findFirst({
      where: { id, businessId: session!.businessId },
      include: {
        table: { select: { id: true, name: true, location: true } },
        items: { include: { menuItem: { select: { id: true, name: true, price: true } } } },
      },
    })
    if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    return NextResponse.json(order)
  } catch (error) {
    console.error('Error updating order status:', error)
    return NextResponse.json({ error: 'Failed to update order status' }, { status: 500 })
  }
}
