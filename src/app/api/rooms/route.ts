import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAuth } from '@/lib/api-auth'

export async function GET(request: NextRequest) {
  const { session, response } = await requireAuth(request)
  if (response) return response

  try {
    const rooms = await db.room.findMany({
      where: { businessId: session!.businessId },
      include: { type: true, reservations: { where: { status: { in: ['CONFIRMED', 'CHECKED_IN'] } } } },
      orderBy: [{ floor: 'asc' }, { number: 'asc' }],
    })
    return NextResponse.json(rooms)
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch rooms' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const { session, response } = await requireAuth(req)
  if (response) return response

  try {
    const body = await req.json()
    const room = await db.room.create({
      data: { ...body, businessId: session!.businessId },
    })
    return NextResponse.json(room, { status: 201 })
  } catch (error) {
    return NextResponse.json({ error: 'Failed to create room' }, { status: 500 })
  }
}