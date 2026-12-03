import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'
import { hashPin } from '@/lib/auth'
import { randomInt } from 'crypto'

function generatePin(): string {
  // Generate a random 4-digit PIN (no ambiguous chars like 0/O, 1/I)
  const chars = '23456789'
  let pin = ''
  for (let i = 0; i < 4; i++) pin += chars[randomInt(chars.length)]
  return pin
}

const DEMO_STAFF = [
  { name: 'Maria Garcia', role: 'SERVER', department: 'RESTAURANT' },
  { name: 'Alex Chen', role: 'BARTENDER', department: 'BAR' },
  { name: 'Carlos Ruiz', role: 'CHEF', department: 'KITCHEN' },
  { name: 'Sarah Kim', role: 'HOUSEKEEPER', department: 'HOUSEKEEPING' },
  { name: 'David Okafor', role: 'RECEPTIONIST', department: 'FRONT_DESK' },
  { name: 'Lisa Wang', role: 'MANAGER', department: 'MANAGEMENT' },
]

export async function POST(request: NextRequest) {
  try {
    // Only allow in development
    if (process.env.NODE_ENV === 'production') {
      return NextResponse.json({ error: 'Staff seeding is disabled in production' }, { status: 403 })
    }

    const { session, response } = await requireRole(request, ['OWNER'])
    if (response) return response

    const existingCount = await db.staff.count({
      where: { businessId: session.businessId },
    })

    if (existingCount > 0) {
      return NextResponse.json({ error: 'Staff already exist' }, { status: 409 })
    }

    const created: Array<{ id: string; name: string; role: string; staffCode: string | null }> = []
    const pinMap: Record<string, string> = {}

    for (let i = 0; i < DEMO_STAFF.length; i++) {
      const s = DEMO_STAFF[i]
      const pin = generatePin()
      const pinHash = hashPin(pin)
      const staffCode = `EMP${String(i + 1).padStart(3, '0')}`

      const staff = await db.staff.create({
        data: {
          name: s.name,
          role: s.role,
          department: s.department,
          status: 'ACTIVE',
          pinHash,
          staffCode,
          businessId: session.businessId,
        },
        select: { id: true, name: true, role: true, staffCode: true },
      })
      created.push(staff)
      pinMap[staff.staffCode!] = pin
    }

    return NextResponse.json({
      success: true,
      message: `Created ${created.length} staff accounts.`,
      staff: created,
      pins: pinMap,
    })
  } catch (error) {
    console.error('Error seeding staff:', error)
    return NextResponse.json({ error: 'Failed to create demo staff' }, { status: 500 })
  }
}