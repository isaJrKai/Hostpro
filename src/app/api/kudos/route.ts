import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'RECEPTIONIST', 'WAITER', 'BARTENDER'])
    if (response) return response

    const kudos = await db.kudos.findMany({
      where: { businessId: session.businessId },
      orderBy: { createdAt: 'desc' },
      include: { staff: { select: { id: true, name: true, nickname: true } } },
    })
    return NextResponse.json(kudos)
  } catch (error) {
    console.error('Kudos fetch error:', error)
    return NextResponse.json({ error: 'Failed to fetch kudos' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'RECEPTIONIST', 'WAITER', 'BARTENDER'])
    if (response) return response

    const parsed = z.object({
      staffId: z.string().min(1).max(64),
      customerName: z.string().trim().max(120).nullable().optional(),
      orderId: z.string().min(1).max(64).nullable().optional(),
      message: z.string().trim().max(500).nullable().optional(),
    }).strict().safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid kudos details', details: parsed.error.issues }, { status: 400 })
    const { staffId, customerName, orderId, message } = parsed.data

    const staff = await db.staff.findFirst({ where: { id: staffId, businessId: session.businessId } })
    if (!staff) {
      return NextResponse.json({ error: 'Staff member not found' }, { status: 404 })
    }

    if (orderId) {
      const order = await db.order.findFirst({
        where: { id: orderId, businessId: session.businessId },
        select: { id: true },
      })
      if (!order) return NextResponse.json({ error: 'Order not found in this venue' }, { status: 404 })
    }

    const kudos = await db.kudos.create({
      data: {
        businessId: session.businessId,
        staffId,
        customerName: customerName || null,
        orderId: orderId || null,
        message: message || null,
      },
      include: { staff: { select: { id: true, name: true, nickname: true } } },
    })

    return NextResponse.json(kudos, { status: 201 })
  } catch (error) {
    console.error('Kudos create error:', error)
    return NextResponse.json({ error: 'Failed to create kudos' }, { status: 500 })
  }
}