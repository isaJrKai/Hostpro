import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'


const updateEventSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().max(2000).nullable().optional(),
  date: z.string().min(1).max(40).optional(),
  time: z.string().trim().min(1).max(30).optional(),
  coverCharge: z.number().finite().min(0).optional(),
  image: z.string().max(1_400_000).nullable().optional(),
  isSponsored: z.boolean().optional(),
  sponsorName: z.string().max(120).nullable().optional(),
  sponsorLogo: z.string().max(1_400_000).nullable().optional(),
  isActive: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, { message: 'At least one event field is required' })

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const { id } = await params
    const parsed = updateEventSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid event details', details: parsed.error.issues }, { status: 400 })
    if (parsed.data.date && Number.isNaN(new Date(parsed.data.date).getTime())) return NextResponse.json({ error: 'Event date is invalid' }, { status: 400 })
    const { title, description, date, time, coverCharge, image, isSponsored, sponsorName, sponsorLogo, isActive } = parsed.data

    const existing = await db.event.findFirst({ where: { id, businessId: session.businessId } })
    if (!existing) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 })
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

    const updated = await db.event.updateMany({
      where: { id, businessId: session.businessId },
      data: {
        ...(title !== undefined && { title }),
        ...(description !== undefined && { description }),
        ...(date !== undefined && { date: new Date(date) }),
        ...(time !== undefined && { time }),
        ...(coverCharge !== undefined && { coverCharge }),
        ...(image !== undefined && { image }),
        ...(isSponsored !== undefined && { isSponsored }),
        ...(sponsorName !== undefined && { sponsorName }),
        ...(sponsorLogo !== undefined && { sponsorLogo }),
        ...(isActive !== undefined && { isActive }),
      },
    })
    if (updated.count !== 1) return NextResponse.json({ error: 'Event changed. Reload and try again.' }, { status: 409 })
    const event = await db.event.findFirst({ where: { id, businessId: session.businessId } })
    if (!event) return NextResponse.json({ error: 'Event not found' }, { status: 404 })
    return NextResponse.json(event)
  } catch (error) {
    console.error('Error updating event:', error)
    return NextResponse.json({ error: 'Failed to update event' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const { id } = await params
    const deleted = await db.event.deleteMany({ where: { id, businessId: session.businessId } })
    if (deleted.count !== 1) return NextResponse.json({ error: 'Event not found' }, { status: 404 })
    return NextResponse.json({ message: 'Event deleted' })
  } catch (error) {
    console.error('Error deleting event:', error)
    return NextResponse.json({ error: 'Failed to delete event' }, { status: 500 })
  }
}