import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'


const eventFields = {
  title: z.string().trim().min(1).max(120),
  description: z.string().max(2000).nullable().optional(),
  date: z.string().min(1).max(40),
  time: z.string().trim().min(1).max(30),
  coverCharge: z.number().finite().min(0).optional(),
  image: z.string().max(1_400_000).nullable().optional(),
  isSponsored: z.boolean().optional(),
  sponsorName: z.string().max(120).nullable().optional(),
  sponsorLogo: z.string().max(1_400_000).nullable().optional(),
  isActive: z.boolean().optional(),
}
const createEventSchema = z.object(eventFields).strict()

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const events = await db.event.findMany({
      where: { businessId: session.businessId },
      orderBy: { date: 'asc' },
      include: {
        _count: { select: { rsvps: true } },
      },
    })
    const result = events.map((e) => ({
      ...e,
      rsvpCount: e._count.rsvps,
    }))
    return NextResponse.json(result)
  } catch (error) {
    console.error('Error fetching events:', error)
    return NextResponse.json({ error: 'Failed to fetch events' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const parsed = createEventSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid event details', details: parsed.error.issues }, { status: 400 })
    if (Number.isNaN(new Date(parsed.data.date).getTime())) return NextResponse.json({ error: 'Event date is invalid' }, { status: 400 })
    const { title, description, date, time, coverCharge, image, isSponsored, sponsorName, sponsorLogo, isActive } = parsed.data

    // Validate base64 image size (max 1MB)
    if (image) {
      const base64Data = image.split(',')[1]
      if (base64Data) {
        const byteLength = Buffer.byteLength(base64Data, 'base64')
        if (byteLength > 1_000_000) {
          return NextResponse.json({ error: 'Image too large (max 1MB)' }, { status: 400 })
        }
      }
    }

    const event = await db.event.create({
      data: {
        businessId: session.businessId,
        title,
        description: description ?? null,
        date: new Date(date),
        time,
        coverCharge: coverCharge ?? 0,
        image: image ?? null,
        isSponsored: isSponsored ?? false,
        sponsorName: sponsorName ?? null,
        sponsorLogo: sponsorLogo ?? null,
        isActive: isActive !== undefined ? isActive : true,
      },
    })
    return NextResponse.json(event, { status: 201 })
  } catch (error) {
    console.error('Error creating event:', error)
    return NextResponse.json({ error: 'Failed to create event' }, { status: 500 })
  }
}