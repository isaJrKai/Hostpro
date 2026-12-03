import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'


const createPromotionSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).nullable().optional(),
  image: z.string().max(1_400_000).nullable().optional(),
  type: z.enum(['CUSTOM', 'BOGO', 'PERCENTAGE', 'FIXED']).default('CUSTOM'),
  discountText: z.string().trim().max(120).nullable().optional(),
  startsAt: z.string().min(1).max(40).nullable().optional(),
  endsAt: z.string().min(1).max(40).nullable().optional(),
  isActive: z.boolean().optional(),
  showOnDisplay: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10000).optional(),
}).strict()

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const { searchParams } = new URL(request.url)
    const activeOnly = searchParams.get('active') === 'true'
    const displayOnly = searchParams.get('display') === 'true'

    const where: Record<string, unknown> = { businessId: session.businessId }
    if (activeOnly) where.isActive = true
    if (displayOnly) where.showOnDisplay = true

    const promotions = await db.promotion.findMany({
      where,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    })
    return NextResponse.json(promotions)
  } catch (error) {
    console.error('Error fetching promotions:', error)
    return NextResponse.json({ error: 'Failed to fetch promotions' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const parsed = createPromotionSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid promotion details', details: parsed.error.issues }, { status: 400 })
    const { title, description, image, type, discountText, startsAt, endsAt, isActive, showOnDisplay, sortOrder } = parsed.data
    const startDate = startsAt ? new Date(startsAt) : null
    const endDate = endsAt ? new Date(endsAt) : null
    if ((startsAt && Number.isNaN(startDate!.getTime())) || (endsAt && Number.isNaN(endDate!.getTime())) || (startDate && endDate && endDate <= startDate)) {
      return NextResponse.json({ error: 'Promotion dates are invalid' }, { status: 400 })
    }

    const promotion = await db.promotion.create({
      data: {
        businessId: session.businessId,
        title,
        description: description ?? null,
        image: image ?? null,
        type: type ?? 'CUSTOM',
        discountText: discountText ?? null,
        startsAt: startDate,
        endsAt: endDate,
        isActive: isActive !== undefined ? isActive : true,
        showOnDisplay: showOnDisplay !== undefined ? showOnDisplay : true,
        sortOrder: sortOrder ?? 0,
      },
    })
    return NextResponse.json(promotion, { status: 201 })
  } catch (error) {
    console.error('Error creating promotion:', error)
    return NextResponse.json({ error: 'Failed to create promotion' }, { status: 500 })
  }
}