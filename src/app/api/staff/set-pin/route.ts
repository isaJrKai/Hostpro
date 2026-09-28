import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { hashPin } from '@/lib/auth'
import { requireRole } from '@/lib/api-auth'

export async function PUT(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const body = await request.json()
    const { staffId, pin } = body

    if (!staffId || !pin) {
      return NextResponse.json({ error: 'Staff ID and PIN are required' }, { status: 400 })
    }

    if (!/^\d{4,6}$/.test(pin)) {
      return NextResponse.json({ error: 'PIN must be 4-6 digits' }, { status: 400 })
    }

    // Verify staff belongs to this business
    const staff = await db.staff.findFirst({
      where: { id: staffId, businessId: session.businessId },
    })

    if (!staff) {
      return NextResponse.json({ error: 'Staff member not found' }, { status: 404 })
    }

    const pinHash = hashPin(pin)

    await db.staff.update({
      where: { id: staffId },
      data: { pinHash },
    })

    return NextResponse.json({ success: true, staffCode: staff.staffCode })
  } catch (error) {
    console.error('Error setting PIN:', error)
    return NextResponse.json({ error: 'Failed to set PIN' }, { status: 500 })
  }
}