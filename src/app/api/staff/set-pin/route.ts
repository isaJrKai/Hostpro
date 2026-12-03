import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { hashPin } from '@/lib/auth'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'

export async function PUT(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const parsed = z.object({
      staffId: z.string().min(1).max(64),
      pin: z.string().regex(/^[0-9]{6}$/),
    }).strict().safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: 'Staff ID and a new 6-digit PIN are required' }, { status: 400 })
    }
    const { staffId, pin } = parsed.data
    // Verify staff belongs to this business
    const staff = await db.staff.findFirst({
      where: { id: staffId, businessId: session.businessId },
    })

    if (!staff) {
      return NextResponse.json({ error: 'Staff member not found' }, { status: 404 })
    }

    if (staff.role === 'MANAGER' && session.role !== 'OWNER') {
      return NextResponse.json({ error: 'Only the venue owner can reset a manager PIN' }, { status: 403 })
    }

    const pinHash = hashPin(pin)

    const updated = await db.$transaction(async (tx) => {
      const changed = await tx.staff.updateMany({
        where: { id: staffId, businessId: session.businessId },
        data: { pinHash },
      })
      if (changed.count !== 1) return 0
      // A PIN reset invalidates existing sessions for that staff account.
      await tx.session.deleteMany({ where: { staffId, businessId: session.businessId } })
      return changed.count
    })
    if (updated !== 1) return NextResponse.json({ error: 'Staff member changed. Reload and try again.' }, { status: 409 })

    return NextResponse.json({ success: true, staffCode: staff.staffCode })
  } catch (error) {
    console.error('Error setting PIN:', error)
    return NextResponse.json({ error: 'Failed to set PIN' }, { status: 500 })
  }
}