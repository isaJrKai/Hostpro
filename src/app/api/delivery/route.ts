import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-auth'

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireAuth(request)
    if (response) return response

    const orders = await db.order.findMany({
      where: { type: 'DELIVERY', businessId: session.businessId },
      include: {
        items: { include: { menuItem: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json(orders)
  } catch (error) {
    console.error('Delivery fetch error:', error)
    return NextResponse.json({ error: 'Failed to fetch deliveries' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireAuth(request)
    if (response) return response

    const body = await request.json()
    const { deliveryName, deliveryPhone, deliveryAddress, items, staffNote } = body

    if (!deliveryName || !deliveryPhone || !deliveryAddress) {
      return NextResponse.json({ error: 'Customer name, phone, and address required' }, { status: 400 })
    }

    // Get last order number
    const lastOrder = await db.order.findFirst({ where: { businessId: session.businessId }, orderBy: { createdAt: 'desc' }, select: { orderNumber: true } })
    const nextNum = lastOrder ? parseInt(lastOrder.orderNumber.replace('ORD-', '')) + 1 : 1
    const orderNumber = `ORD-${String(nextNum).padStart(4, '0')}`

    let totalAmount = 0
    const orderItems = items.map((item: { menuItemId: string; quantity: number; price: number; notes?: string }) => {
      totalAmount += item.price * item.quantity
      return {
        menuItemId: item.menuItemId,
        quantity: item.quantity,
        price: item.price,
        notes: item.notes || null,
      }
    })

    const order = await db.order.create({
      data: {
        orderNumber,
        type: 'DELIVERY',
        status: 'PENDING',
        businessId: session.businessId,
        deliveryName,
        deliveryPhone,
        deliveryAddress,
        deliveryStatus: 'PENDING',
        staffNote: staffNote || null,
        totalAmount,
        items: { create: orderItems },
      },
      include: { items: { include: { menuItem: true } } },
    })

    return NextResponse.json(order, { status: 201 })
  } catch (error) {
    console.error('Delivery create error:', error)
    return NextResponse.json({ error: 'Failed to create delivery' }, { status: 500 })
  }
}