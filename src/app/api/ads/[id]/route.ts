import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'


const updateAdSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  image: z.string().max(1_400_000).nullable().optional(),
  linkUrl: z.string().trim().max(2048).nullable().optional(),
  sponsorName: z.string().trim().max(120).nullable().optional(),
  sponsorLogo: z.string().max(1_400_000).nullable().optional(),
  placement: z.enum(['ROTATION', 'BANNER', 'SIDEBAR', 'POPUP']).optional(),
  isActive: z.boolean().optional(),
  startsAt: z.string().min(1).max(40).nullable().optional(),
  endsAt: z.string().min(1).max(40).nullable().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, { message: 'At least one ad field is required' })

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const { id } = await params
    const parsed = updateAdSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid ad details', details: parsed.error.issues }, { status: 400 })
    const { startsAt, endsAt } = parsed.data
    const startDate = startsAt ? new Date(startsAt) : null
    const endDate = endsAt ? new Date(endsAt) : null
    if ((startsAt && Number.isNaN(startDate!.getTime())) || (endsAt && Number.isNaN(endDate!.getTime())) || (startDate && endDate && endDate <= startDate)) {
      return NextResponse.json({ error: 'Ad dates are invalid' }, { status: 400 })
    }

    const ad = await db.ad.findFirst({ where: { id, businessId: session.businessId } })
    if (!ad) {
      return NextResponse.json({ error: 'Ad not found' }, { status: 404 })
    }

    const changed = await db.ad.updateMany({
      where: { id, businessId: session.businessId },
      data: {
        ...(parsed.data.title !== undefined && { title: parsed.data.title }),
        ...(parsed.data.description !== undefined && { description: parsed.data.description }),
        ...(parsed.data.image !== undefined && { image: parsed.data.image }),
        ...(parsed.data.linkUrl !== undefined && { linkUrl: parsed.data.linkUrl }),
        ...(parsed.data.sponsorName !== undefined && { sponsorName: parsed.data.sponsorName }),
        ...(parsed.data.sponsorLogo !== undefined && { sponsorLogo: parsed.data.sponsorLogo }),
        ...(parsed.data.placement !== undefined && { placement: parsed.data.placement }),
        ...(parsed.data.isActive !== undefined && { isActive: parsed.data.isActive }),
        ...(startsAt !== undefined && { startsAt: startDate }),
        ...(endsAt !== undefined && { endsAt: endDate }),
      },
    })
    if (changed.count !== 1) return NextResponse.json({ error: 'Ad changed. Reload and try again.' }, { status: 409 })
    const updated = await db.ad.findFirst({ where: { id, businessId: session.businessId } })
    if (!updated) return NextResponse.json({ error: 'Ad not found' }, { status: 404 })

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
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const { id } = await params
    const deleted = await db.ad.deleteMany({ where: { id, businessId: session.businessId } })
    if (deleted.count !== 1) return NextResponse.json({ error: 'Ad not found' }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Ad delete error:', error)
    return NextResponse.json({ error: 'Failed to delete ad' }, { status: 500 })
  }
}