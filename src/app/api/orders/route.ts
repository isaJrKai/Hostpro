import { randomBytes, createHash } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { format } from 'date-fns'
import { requireRole, resolveVenueContext } from '@/lib/api-auth'
import { checkRateLimit, formatRateLimitRetryAfter, getClientIp } from '@/lib/rate-limit'
import { z } from 'zod/v4'

const createOrderSchema = z.object({
  tableId: z.string().min(1).max(64).nullable().optional(),
  type: z.enum(['DINE_IN', 'TAKEOUT', 'TAKEAWAY', 'BAR', 'ROOM_SERVICE', 'DELIVERY']),
  items: z.array(z.object({
    menuItemId: z.string().min(1).max(64),
    quantity: z.number().int().min(1).max(50),
    notes: z.string().trim().max(250).optional(),
  }).strict()).min(1).max(50),
  staffNote: z.string().trim().max(500).optional().nullable(),
}).strict()

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'RECEPTIONIST', 'WAITER', 'BARTENDER', 'KITCHEN'])
    if (response) return response

    const { searchParams } = new URL(request.url)
    const type = searchParams.get('type')
    const status = searchParams.get('status')
    const limitParam = searchParams.get('limit')
    const parsedLimit = limitParam ? Number.parseInt(limitParam, 10) : 50
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1) {
      return NextResponse.json({ error: 'Limit must be a positive integer' }, { status: 400 })
    }

    const where: Record<string, unknown> = { businessId: session!.businessId }
    if (type) where.type = type
    if (status) where.status = status

    const orders = await db.order.findMany({
      where,
      take: Math.min(parsedLimit, 100),
      include: {
        table: { select: { id: true, name: true, location: true } },
        items: {
          include: {
            menuItem: { select: { id: true, name: true, price: true, prepTime: true, image: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json(orders)
  } catch (error) {
    console.error('Error fetching orders:', error)
    return NextResponse.json({ error: 'Failed to fetch orders' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const context = await resolveVenueContext(request)
    if (context.response) return context.response
    const businessId = context.businessId!

    if (context.isPublic) {
      const ip = getClientIp(request)
      if (!(await checkRateLimit(`public-order:${ip}`, 20, 15 * 60 * 1000))) {
        return NextResponse.json(
          { error: 'Too many orders from this connection. Please try again later.' },
          { status: 429, headers: { 'Retry-After': String(formatRateLimitRetryAfter(15 * 60 * 1000)) } },
        )
      }
    }

    const body: unknown = await request.json()
    const parsed = createOrderSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid order details', details: parsed.error.issues }, { status: 400 })
    }

    const { tableId, type, items, staffNote } = parsed.data
    if (tableId) {
      const table = await db.diningTable.findFirst({
        where: { id: tableId, businessId },
        select: { id: true, status: true },
      })
      if (!table) return NextResponse.json({ error: 'Table not found' }, { status: 404 })
      if (context.isPublic && table.status !== 'AVAILABLE') {
        return NextResponse.json({ error: 'That table is no longer available' }, { status: 409 })
      }
    }

    const menuItemIds = [...new Set(items.map((item) => item.menuItemId))]
    const menuItems = await db.menuItem.findMany({
      where: {
        id: { in: menuItemIds },
        businessId,
        ...(context.isPublic ? { isAvailable: true } : {}),
      },
    })
    const menuItemMap = new Map(menuItems.map((item) => [item.id, item]))
    if (menuItemMap.size !== menuItemIds.length) {
      return NextResponse.json({ error: 'One or more menu items are unavailable' }, { status: 400 })
    }

    let totalAmount = 0
    for (const item of items) {
      const menuItem = menuItemMap.get(item.menuItemId)!
      if (!menuItem.isAvailable) {
        return NextResponse.json({ error: `Menu item "${menuItem.name}" is not available` }, { status: 400 })
      }
      totalAmount += Number(menuItem.price) * item.quantity
    }
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      return NextResponse.json({ error: 'Order total is invalid' }, { status: 400 })
    }

    const today = format(new Date(), 'yyyyMMdd')
    const orderNumber = `ORD-${today}-${randomBytes(3).toString('hex').toUpperCase()}`
    const rawTrackingToken = context.isPublic ? randomBytes(32).toString('base64url') : null
    const trackingTokenHash = rawTrackingToken
      ? createHash('sha256').update(rawTrackingToken).digest('hex')
      : null

    const order = await db.$transaction(async (tx) => tx.order.create({
      data: {
        orderNumber,
        tableId: tableId ?? null,
        type,
        // Public guests may add item notes, but cannot write internal staff-only notes.
        staffNote: context.isPublic ? null : staffNote ?? null,
        totalAmount,
        businessId,
        ...(trackingTokenHash ? { trackingTokenHash } : {}),
        items: {
          create: items.map((item) => {
            const menuItem = menuItemMap.get(item.menuItemId)!
            return {
              menuItemId: item.menuItemId,
              quantity: item.quantity,
              price: menuItem.price,
              notes: item.notes ?? null,
            }
          }),
        },
      },
      include: {
        table: { select: { id: true, name: true, location: true } },
        items: { include: { menuItem: { select: { id: true, name: true, price: true } } } },
      },
    }))

    const { trackingTokenHash: _storedTokenHash, ...safeOrder } = order
    return NextResponse.json(
      { ...safeOrder, ...(rawTrackingToken ? { trackingToken: rawTrackingToken } : {}) },
      { status: 201 },
    )
  } catch (error) {
    console.error('Error creating order:', error)
    return NextResponse.json({ error: 'Failed to create order' }, { status: 500 })
  }
}
