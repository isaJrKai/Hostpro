import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAuth, requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'

const createRoomSchema = z.object({
  number: z.string().trim().min(1).max(30),
  floor: z.number().int().min(-2).max(200).default(1),
  typeId: z.string().min(1),
  status: z.enum(['AVAILABLE', 'OCCUPIED', 'MAINTENANCE', 'OUT_OF_SERVICE']).default('AVAILABLE'),
}).strict()

export async function GET(request: NextRequest) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'ADMIN', 'RECEPTIONIST', 'HOUSEKEEPING'])
  if (response) return response

  try {
    const rooms = await db.room.findMany({
      where: { businessId: session.businessId },
      include: { type: true, reservations: { where: { status: { in: ['CONFIRMED', 'CHECKED_IN'] } } } },
      orderBy: [{ floor: 'asc' }, { number: 'asc' }],
    })
    return NextResponse.json(rooms)
  } catch (error) {
    console.error('Error fetching rooms:', error)
    return NextResponse.json({ error: 'Failed to fetch rooms' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'ADMIN', 'RECEPTIONIST'])
  if (response) return response

  try {
    const body: unknown = await request.json()
    const parsed = createRoomSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid room details', details: parsed.error.issues }, { status: 400 })
    }

    const { number, floor, typeId, status } = parsed.data
    const roomType = await db.roomType.findFirst({
      where: { id: typeId, businessId: session.businessId },
      select: { id: true },
    })
    if (!roomType) {
      return NextResponse.json({ error: 'Room type not found' }, { status: 404 })
    }

    const duplicate = await db.room.findFirst({
      where: { businessId: session.businessId, number },
      select: { id: true },
    })
    if (duplicate) {
      return NextResponse.json({ error: 'Room number already exists in this venue' }, { status: 409 })
    }

    const room = await db.room.create({
      data: { number, floor, typeId, status, businessId: session.businessId },
      include: { type: true },
    })
    return NextResponse.json(room, { status: 201 })
  } catch (error) {
    console.error('Error creating room:', error)
    return NextResponse.json({ error: 'Failed to create room' }, { status: 500 })
  }
}
