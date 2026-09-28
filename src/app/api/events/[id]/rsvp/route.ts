import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { resolveBusinessContext } from '@/lib/api-auth'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await resolveBusinessContext(request)
    if (ctx.response) return ctx.response

    const { id } = await params
    const body = await request.json()
    const { name, phone } = body

    if (!name) {
      return NextResponse.json({ error: 'Name is required' }, { status: 400 })
    }

    const existing = await db.event.findFirst({ where: { id, businessId: ctx.businessId! } })
    if (!existing) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 })
    }

    const rsvp = await db.eventRsvp.create({
      data: {
        eventId: id,
        name,
        phone: phone ?? null,
      },
    })
    return NextResponse.json(rsvp, { status: 201 })
  } catch (error) {
    console.error('Error creating RSVP:', error)
    return NextResponse.json({ error: 'Failed to create RSVP' }, { status: 500 })
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await resolveBusinessContext(request)
    if (ctx.response) return ctx.response

    const { id } = await params
    const rsvps = await db.eventRsvp.findMany({
      where: { eventId: id },
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json(rsvps)
  } catch (error) {
    console.error('Error fetching RSVPs:', error)
    return NextResponse.json({ error: 'Failed to fetch RSVPs' }, { status: 500 })
  }
}