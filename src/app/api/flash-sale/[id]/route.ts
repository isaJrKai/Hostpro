import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'


const updateFlashSaleSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  discount: z.number().finite().min(1).max(100).optional(),
  categories: z.array(z.string().min(1).max(64)).max(100).optional(),
  sponsorText: z.string().trim().max(500).nullable().optional(),
  startsAt: z.string().min(1).max(40).optional(),
  endsAt: z.string().min(1).max(40).optional(),
  isActive: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, { message: 'At least one flash sale field is required' })

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const { id } = await params
    const parsed = updateFlashSaleSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid flash sale details', details: parsed.error.issues }, { status: 400 })
    const { startsAt, endsAt, categories } = parsed.data
    const startDate = startsAt ? new Date(startsAt) : null
    const endDate = endsAt ? new Date(endsAt) : null
    if ((startsAt && Number.isNaN(startDate!.getTime())) || (endsAt && Number.isNaN(endDate!.getTime())) ||
        (startDate && endDate && endDate <= startDate)) {
      return NextResponse.json({ error: 'Flash sale dates are invalid' }, { status: 400 })
    }
    if (categories?.length) {
      const owned = await db.menuCategory.findMany({
        where: { id: { in: categories }, businessId: session.businessId },
        select: { id: true },
      })
      if (owned.length !== new Set(categories).size) return NextResponse.json({ error: 'One or more categories do not belong to this venue' }, { status: 400 })
    }

    const existing = await db.flashSale.findFirst({ where: { id, businessId: session.businessId } })
    if (!existing) {
      return NextResponse.json({ error: 'Flash sale not found' }, { status: 404 })
    }

    const changed = await db.flashSale.updateMany({
      where: { id, businessId: session.businessId },
      data: {
        ...(parsed.data.title !== undefined && { title: parsed.data.title }),
        ...(parsed.data.discount !== undefined && { discount: parsed.data.discount }),
        ...(categories !== undefined && { categories: JSON.stringify(categories) ?? '[]' }),
        ...(parsed.data.sponsorText !== undefined && { sponsorText: parsed.data.sponsorText }),
        ...(startsAt !== undefined && { startsAt: new Date(startsAt) }),
        ...(endsAt !== undefined && { endsAt: new Date(endsAt) }),
        ...(parsed.data.isActive !== undefined && { isActive: parsed.data.isActive }),
      },
    })
    if (changed.count !== 1) return NextResponse.json({ error: 'Flash sale changed. Reload and try again.' }, { status: 409 })
    const sale = await db.flashSale.findFirst({ where: { id, businessId: session.businessId } })
    if (!sale) return NextResponse.json({ error: 'Flash sale not found' }, { status: 404 })
    return NextResponse.json(sale)
  } catch (error) {
    console.error('Error updating flash sale:', error)
    return NextResponse.json({ error: 'Failed to update flash sale' }, { status: 500 })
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
    const deleted = await db.flashSale.deleteMany({ where: { id, businessId: session.businessId } })
    if (deleted.count !== 1) return NextResponse.json({ error: 'Flash sale not found' }, { status: 404 })
    return NextResponse.json({ message: 'Flash sale deleted' })
  } catch (error) {
    console.error('Error deleting flash sale:', error)
    return NextResponse.json({ error: 'Failed to delete flash sale' }, { status: 500 })
  }
}