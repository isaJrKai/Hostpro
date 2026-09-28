import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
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

    const ad = await db.ad.findFirst({ where: { id, businessId: session.businessId } })
    if (!ad) {
      return NextResponse.json({ error: 'Ad not found' }, { status: 404 })
    }

    const updated = await db.ad.update({
      where: { id },
      data: {
        ...(body.title !== undefined && { title: body.title }),
        ...(body.description !== undefined && { description: body.description || null }),
        ...(body.image !== undefined && { image: body.image || null }),
        ...(body.linkUrl !== undefined && { linkUrl: body.linkUrl || null }),
        ...(body.sponsorName !== undefined && { sponsorName: body.sponsorName || null }),
        ...(body.sponsorLogo !== undefined && { sponsorLogo: body.sponsorLogo || null }),
        ...(body.placement !== undefined && { placement: body.placement }),
        ...(body.isActive !== undefined && { isActive: body.isActive }),
        ...(body.startsAt !== undefined && { startsAt: body.startsAt ? new Date(body.startsAt) : null }),
        ...(body.endsAt !== undefined && { endsAt: body.endsAt ? new Date(body.endsAt) : null }),
      },
    })

    return NextResponse.json(updated)
  } catch (error) {
    console.error('Ad update error:', error)
    return NextResponse.json({ error: 'Failed to update ad' }, { status: 500 })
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
    const existing = await db.ad.findFirst({ where: { id, businessId: session.businessId } })
    if (!existing) {
      return NextResponse.json({ error: 'Ad not found' }, { status: 404 })
    }
    await db.ad.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Ad delete error:', error)
    return NextResponse.json({ error: 'Failed to delete ad' }, { status: 500 })
  }
}