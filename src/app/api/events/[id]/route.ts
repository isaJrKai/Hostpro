import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAuth } from '@/lib/api-auth'

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireAuth(request)
    if (response) return response

    const { id } = await params
    const body = await request.json()
    const { title, description, date, time, coverCharge, image, isSponsored, sponsorName, sponsorLogo, isActive } = body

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

    const event = await db.event.update({
      where: { id },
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
    const { session, response } = await requireAuth(request)
    if (response) return response

    const { id } = await params
    const existing = await db.event.findFirst({ where: { id, businessId: session.businessId } })
    if (!existing) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 })
    }
    await db.event.delete({ where: { id } })
    return NextResponse.json({ message: 'Event deleted' })
  } catch (error) {
    console.error('Error deleting event:', error)
    return NextResponse.json({ error: 'Failed to delete event' }, { status: 500 })
  }
}