import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'


const createFlashSaleSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  discount: z.number().finite().min(1).max(100),
  categories: z.array(z.string().min(1).max(64)).max(100).default([]),
  sponsorText: z.string().trim().max(500).nullable().optional(),
  startsAt: z.string().min(1).max(40),
  endsAt: z.string().min(1).max(40),
}).strict()

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const { searchParams } = new URL(request.url)
    const activeOnly = searchParams.get('active') === 'true'

    const where: Record<string, unknown> = { businessId: session.businessId }
    if (activeOnly) where.isActive = true

    const sales = await db.flashSale.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json(sales)
  } catch (error) {
    console.error('Error fetching flash sales:', error)
    return NextResponse.json({ error: 'Failed to fetch flash sales' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const parsed = createFlashSaleSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid flash sale details', details: parsed.error.issues }, { status: 400 })
    const { title, discount, categories, sponsorText, startsAt, endsAt } = parsed.data
    const startDate = new Date(startsAt)
    const endDate = new Date(endsAt)
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
      return NextResponse.json({ error: 'Flash sale dates are invalid' }, { status: 400 })
    }
    if (categories.length) {
      const owned = await db.menuCategory.findMany({
        where: { id: { in: categories }, businessId: session.businessId },
        select: { id: true },
      })
      if (owned.length !== new Set(categories).size) return NextResponse.json({ error: 'One or more categories do not belong to this venue' }, { status: 400 })
    }

    // Deactivate any currently active flash sale and create new one atomically
    const sale = await db.$transaction(async (tx) => {
      await tx.flashSale.updateMany({ where: { isActive: true, businessId: session.businessId }, data: { isActive: false } })
      return tx.flashSale.create({
        data: {
          businessId: session.businessId,
          title: title || 'Flash Sale!',
          discount,
          categories: JSON.stringify(categories || []),
          sponsorText: sponsorText ?? null,
          startsAt: startDate,
          endsAt: endDate,
          isActive: true,
        },
      })
    })
    return NextResponse.json(sale, { status: 201 })
  } catch (error) {
    console.error('Error creating flash sale:', error)
    return NextResponse.json({ error: 'Failed to create flash sale' }, { status: 500 })
  }
}