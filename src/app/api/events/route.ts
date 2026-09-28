import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAuth } from '@/lib/api-auth'

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireAuth(request)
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
    const { session, response } = await requireAuth(request)
    if (response) return response

    const body = await request.json()
    const { title, description, date, time, coverCharge, image, isSponsored, sponsorName, sponsorLogo, isActive } = body

    if (!title || !date || !time) {
      return NextResponse.json({ error: 'Title, date, and time are required' }, { status: 400 })
    }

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