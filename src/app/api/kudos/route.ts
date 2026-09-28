import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-auth'

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireAuth(request)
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
    const { session, response } = await requireAuth(request)
    if (response) return response

    const body = await request.json()
    const { staffId, customerName, orderId, message } = body

    if (!staffId) {
      return NextResponse.json({ error: 'Staff ID is required' }, { status: 400 })
    }

    const staff = await db.staff.findFirst({ where: { id: staffId, businessId: session.businessId } })
    if (!staff) {
      return NextResponse.json({ error: 'Staff member not found' }, { status: 404 })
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