import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole, resolveVenueContext } from '@/lib/api-auth'
import { z } from 'zod/v4'

export async function GET(request: NextRequest) {
  const context = await resolveVenueContext(request)
  if (context.response) return context.response

  try {
    const tables = await db.diningTable.findMany({
      where: { businessId: context.businessId!, ...(context.isPublic ? { status: 'AVAILABLE' } : {}) },
      select: { id: true, name: true, capacity: true, location: true, status: true },
      orderBy: { name: 'asc' },
      take: 100,
    })
    return NextResponse.json(tables)
  } catch (error) {
    console.error('Error fetching dining tables:', error)
    return NextResponse.json({ error: 'Failed to fetch dining tables' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'ADMIN', 'RECEPTIONIST'])
  if (response) return response

  try {
    const schema = z.object({
      name: z.string().trim().min(1).max(40),
      capacity: z.number().int().min(1).max(40).default(4),
      location: z.string().trim().max(120).nullable().optional(),
    }).strict()
    const body: unknown = await request.json()
    const parsed = schema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid table details', details: parsed.error.issues }, { status: 400 })
    }
    const table = await db.diningTable.create({
      data: { ...parsed.data, location: parsed.data.location ?? null, status: 'AVAILABLE', businessId: session!.businessId },
    })
    return NextResponse.json(table, { status: 201 })
  } catch (error) {
    console.error('Error creating dining table:', error)
    return NextResponse.json({ error: 'Failed to create dining table' }, { status: 500 })
  }
}
