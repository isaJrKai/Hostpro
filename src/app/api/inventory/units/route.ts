import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'

const VALID_TYPES = ['WEIGHT', 'VOLUME', 'COUNT', 'PACKAGING'] as const
const createUnitSchema = z.object({
  name: z.string().trim().min(1).max(80),
  abbreviation: z.string().trim().min(1).max(12),
  type: z.enum(VALID_TYPES),
}).strict()

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER'])
    if (response) return response

    const { searchParams } = new URL(request.url)
    const type = searchParams.get('type')

    const where: Record<string, unknown> = { businessId: session.businessId }
    if (type) {
      if (!VALID_TYPES.includes(type as typeof VALID_TYPES[number])) {
        return NextResponse.json({ error: 'Invalid type. Must be one of: ' + VALID_TYPES.join(', ') }, { status: 400 })
      }
      where.type = type
    }

    const units = await db.inventoryUnit.findMany({
      where,
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { items: true } },
      },
    })

    return NextResponse.json(units)
  } catch (error) {
    console.error('Error fetching inventory units:', error)
    return NextResponse.json({ error: 'Failed to fetch inventory units' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER'])
    if (response) return response

    const parsed = createUnitSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid unit details', details: parsed.error.issues }, { status: 400 })
    const { name, abbreviation, type } = parsed.data

    const existing = await db.inventoryUnit.findUnique({
      where: { businessId_abbreviation: { businessId: session.businessId, abbreviation } },
    })
    if (existing) {
      return NextResponse.json({ error: 'A unit with this abbreviation already exists' }, { status: 409 })
    }

    const unit = await db.inventoryUnit.create({
      data: {
        name,
        abbreviation,
        type,
        businessId: session.businessId,
      },
    })

    return NextResponse.json(unit, { status: 201 })
  } catch (error) {
    console.error('Error creating inventory unit:', error)
    return NextResponse.json({ error: 'Failed to create inventory unit' }, { status: 500 })
  }
}