import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'

export async function GET(request: NextRequest) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'ADMIN', 'RECEPTIONIST', 'HOUSEKEEPING'])
  if (response) return response

  try {
    const types = await db.roomType.findMany({
      where: { businessId: session!.businessId },
      orderBy: { name: 'asc' },
    })
    return NextResponse.json(types)
  } catch (error) {
    console.error('Error fetching room types:', error)
    return NextResponse.json({ error: 'Failed to fetch room types' }, { status: 500 })
  }
}