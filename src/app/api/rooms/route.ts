import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireAuth } from '@/lib/api-auth'

// Explicit allow-list for room creation. Previously the whole request body
// was spread into Prisma's create(), letting any caller set any field and
// pass nested relation writes (e.g. attaching another business's room type).
const createRoomSchema = z.object({
  number: z.string().min(1).max(20),
  floor: z.number().int().min(0).max(200).optional(),
  typeId: z.string().min(1),
  status: z.enum(['AVAILABLE', 'OCCUPIED', 'MAINTENANCE', 'OUT_OF_SERVICE']).optional(),
})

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
    const parsed = createRoomSchema.safeParse(await req.json())
    if (!parsed.success) {
      const first = parsed.error.issues[0]
      return NextResponse.json(
        { error: `Invalid room data: ${first?.path?.join('.') ?? ''} ${first?.message ?? 'failed validation'}` },
        { status: 400 }
      )
    }

    const { number, floor, typeId, status } = parsed.data

    // The room type must belong to THIS business, not someone else's.
    const roomType = await db.roomType.findFirst({
      where: { id: typeId, businessId: session!.businessId },
    })
    if (!roomType) {
      return NextResponse.json(
        { error: 'Room type not found for this business' },
        { status: 400 }
      )
    }

    const room = await db.room.create({
      data: {
        number,
        floor: floor ?? 1,
        typeId,
        status: status ?? 'AVAILABLE',
        businessId: session!.businessId,
      },
    })
    return NextResponse.json(room, { status: 201 })
  } catch (error) {
    return NextResponse.json({ error: 'Failed to create room' }, { status: 500 })
  }
}
