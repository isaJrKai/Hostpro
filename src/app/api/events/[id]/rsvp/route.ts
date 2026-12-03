import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { resolveBusinessContext } from '@/lib/api-auth'
import { checkRateLimit, formatRateLimitRetryAfter, getClientIp } from '@/lib/rate-limit'
import { z } from 'zod/v4'

const rsvpSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().max(30).regex(/^[+\d\s().-]*$/).optional().nullable(),
}).strict()

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await resolveBusinessContext(request)
    if (ctx.response) return ctx.response

    const { id } = await params
    const parsed = rsvpSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: 'Enter a valid name and phone number', details: parsed.error.issues }, { status: 400 })
    }

    const existing = await db.event.findFirst({
      where: { id, businessId: ctx.businessId!, isActive: true },
      select: { id: true },
    })
    if (!existing) return NextResponse.json({ error: 'Event not found' }, { status: 404 })

    const ip = getClientIp(request)
    if (!(await checkRateLimit(`event-rsvp:${ctx.businessId}:${id}:${ip}`, 5, 15 * 60 * 1000))) {
      return NextResponse.json(
        { error: 'Too many RSVP attempts. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(formatRateLimitRetryAfter(15 * 60 * 1000)) } },
      )
    }

    const rsvp = await db.eventRsvp.create({
      data: {
        eventId: id,
        name: parsed.data.name,
        phone: parsed.data.phone?.trim() || null,
      },
      select: { id: true, name: true, createdAt: true },
    })
    return NextResponse.json({ success: true, rsvp }, { status: 201 })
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
    if (!ctx.session || !['OWNER', 'MANAGER', 'ADMIN'].includes(ctx.session.role)) {
      return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 })
    }

    const { id } = await params
    const event = await db.event.findFirst({
      where: { id, businessId: ctx.businessId! },
      select: { id: true },
    })
    if (!event) return NextResponse.json({ error: 'Event not found' }, { status: 404 })

    const rsvps = await db.eventRsvp.findMany({
      where: { eventId: id, event: { businessId: ctx.businessId! } },
      select: { id: true, name: true, phone: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    })
    return NextResponse.json(rsvps)
  } catch (error) {
    console.error('Error fetching RSVPs:', error)
    return NextResponse.json({ error: 'Failed to fetch RSVPs' }, { status: 500 })
  }
}
