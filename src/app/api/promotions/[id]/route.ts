import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'


const updatePromotionSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  image: z.string().max(1_400_000).nullable().optional(),
  type: z.enum(['CUSTOM', 'BOGO', 'PERCENTAGE', 'FIXED']).optional(),
  discountText: z.string().trim().max(120).nullable().optional(),
  startsAt: z.string().min(1).max(40).nullable().optional(),
  endsAt: z.string().min(1).max(40).nullable().optional(),
  isActive: z.boolean().optional(),
  showOnDisplay: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10000).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, { message: 'At least one promotion field is required' })

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const { id } = await params
    const parsed = updatePromotionSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid promotion details', details: parsed.error.issues }, { status: 400 })
    const { startsAt, endsAt } = parsed.data
    const startDate = startsAt ? new Date(startsAt) : null
    const endDate = endsAt ? new Date(endsAt) : null
    if ((startsAt && Number.isNaN(startDate!.getTime())) || (endsAt && Number.isNaN(endDate!.getTime())) || (startDate && endDate && endDate <= startDate)) {
      return NextResponse.json({ error: 'Promotion dates are invalid' }, { status: 400 })
    }

    const existing = await db.promotion.findFirst({ where: { id, businessId: session.businessId } })
    if (!existing) {
      return NextResponse.json({ error: 'Promotion not found' }, { status: 404 })
    }

    const updated = await db.promotion.updateMany({
      where: { id, businessId: session.businessId },
      data: {
        ...(parsed.data.title !== undefined && { title: parsed.data.title }),
        ...(parsed.data.description !== undefined && { description: parsed.data.description }),
        ...(parsed.data.image !== undefined && { image: parsed.data.image }),
        ...(parsed.data.type !== undefined && { type: parsed.data.type }),
        ...(parsed.data.discountText !== undefined && { discountText: parsed.data.discountText }),
        ...(startsAt !== undefined && { startsAt: startDate }),
        ...(endsAt !== undefined && { endsAt: endDate }),
        ...(parsed.data.isActive !== undefined && { isActive: parsed.data.isActive }),
        ...(parsed.data.showOnDisplay !== undefined && { showOnDisplay: parsed.data.showOnDisplay }),
        ...(parsed.data.sortOrder !== undefined && { sortOrder: parsed.data.sortOrder }),
      },
    })
    if (updated.count !== 1) return NextResponse.json({ error: 'Promotion changed. Reload and try again.' }, { status: 409 })
    const promotion = await db.promotion.findFirst({ where: { id, businessId: session.businessId } })
    if (!promotion) return NextResponse.json({ error: 'Promotion not found' }, { status: 404 })
    return NextResponse.json(promotion)
  } catch (error) {
    console.error('Error updating promotion:', error)
    return NextResponse.json({ error: 'Failed to update promotion' }, { status: 500 })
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
    const deleted = await db.promotion.deleteMany({ where: { id, businessId: session.businessId } })
    if (deleted.count !== 1) return NextResponse.json({ error: 'Promotion not found' }, { status: 404 })
    return NextResponse.json({ message: 'Promotion deleted' })
  } catch (error) {
    console.error('Error deleting promotion:', error)
    return NextResponse.json({ error: 'Failed to delete promotion' }, { status: 500 })
  }
}