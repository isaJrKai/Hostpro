import { randomBytes } from 'crypto'
import { format } from 'date-fns'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'

const createDeliverySchema = z.object({
  deliveryName: z.string().trim().min(2).max(120),
  deliveryPhone: z.string().trim().min(5).max(30),
  deliveryAddress: z.string().trim().min(5).max(500),
  items: z.array(z.object({
    menuItemId: z.string().min(1).max(64),
    quantity: z.number().int().min(1).max(50),
    notes: z.string().trim().max(250).optional(),
  }).strict()).min(1).max(50),
  staffNote: z.string().trim().max(500).nullable().optional(),
}).strict()

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'RECEPTIONIST', 'WAITER', 'BARTENDER'])
    if (response) return response

    const orders = await db.order.findMany({
      where: { type: 'DELIVERY', businessId: session.businessId },
      select: {
        id: true, orderNumber: true, deliveryName: true, deliveryPhone: true,
        deliveryAddress: true, riderName: true, riderPhone: true,
        deliveryStatus: true, createdAt: true, updatedAt: true, totalAmount: true,
        items: { select: { id: true, quantity: true, price: true, notes: true, menuItem: { select: { id: true, name: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    })
    return NextResponse.json(orders.map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      customerName: order.deliveryName ?? 'Customer',
      customerPhone: order.deliveryPhone ?? '',
      address: order.deliveryAddress ?? '',
      riderName: order.riderName,
      riderPhone: order.riderPhone,
      status: order.deliveryStatus ?? 'PENDING',
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      amount: Number(order.totalAmount),
      items: order.items.map((item) => ({
        id: item.id, name: item.menuItem.name, quantity: item.quantity,
        price: Number(item.price), notes: item.notes,
      })),
    })))
  } catch (error) {
    console.error('Delivery fetch error:', error)
    return NextResponse.json({ error: 'Failed to fetch deliveries' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'RECEPTIONIST', 'WAITER', 'BARTENDER'])
    if (response) return response

    const parsed = createDeliverySchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid delivery details', details: parsed.error.issues }, { status: 400 })
    const { deliveryName, deliveryPhone, deliveryAddress, items, staffNote } = parsed.data

    const itemIds = [...new Set(items.map((item) => item.menuItemId))]
    const menuItems = await db.menuItem.findMany({
      where: { id: { in: itemIds }, businessId: session.businessId, isAvailable: true },
      select: { id: true, name: true, price: true, isAvailable: true },
    })
    const menuById = new Map(menuItems.map((item) => [item.id, item]))
    if (menuById.size !== itemIds.length) {
      return NextResponse.json({ error: 'One or more menu items are unavailable in this venue' }, { status: 400 })
    }

    const totalCents = items.reduce((sum, line) => {
      const menuItem = menuById.get(line.menuItemId)!
      return sum + Math.round(Number(menuItem.price) * 100) * line.quantity
    }, 0)
    if (!Number.isSafeInteger(totalCents) || totalCents <= 0) {
      return NextResponse.json({ error: 'Delivery total is invalid' }, { status: 400 })
    }

    const today = format(new Date(), 'yyyyMMdd')
    const orderNumber = `ORD-${today}-${randomBytes(3).toString('hex').toUpperCase()}`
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
        staffNote: staffNote ?? null,
        totalAmount: totalCents / 100,
        items: {
          create: items.map((line) => ({
            menuItemId: line.menuItemId,
            quantity: line.quantity,
            price: menuById.get(line.menuItemId)!.price,
            notes: line.notes ?? null,
          })),
        },
      },
      select: { id: true, orderNumber: true, totalAmount: true, deliveryStatus: true, createdAt: true },
    })

    return NextResponse.json({
      ...order,
      customerName: deliveryName,
      customerPhone: deliveryPhone,
      address: deliveryAddress,
      riderName: null,
      riderPhone: null,
      status: order.deliveryStatus,
      amount: Number(order.totalAmount),
    }, { status: 201 })
  } catch (error) {
    console.error('Delivery create error:', error)
    return NextResponse.json({ error: 'Failed to create delivery' }, { status: 500 })
  }
}
