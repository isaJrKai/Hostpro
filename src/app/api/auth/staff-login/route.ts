import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { verifyPin, createStaffSession } from '@/lib/auth'
import { z } from 'zod/v4'

const staffLoginSchema = z.object({
  venueCode: z.string().length(6),
  identifier: z.string().min(1), // staffCode or phone
  pin: z.string().length(4).or(z.string().length(6)),
})

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const parsed = staffLoginSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please check your venue code, staff ID, and PIN' },
        { status: 400 }
      )
    }

    const { venueCode, identifier, pin } = parsed.data

    // Find business by venue code
    const business = await db.business.findUnique({
      where: { venueCode: venueCode.toUpperCase() },
      select: { id: true, name: true, type: true, currency: true, onboardingComplete: true },
    })

    if (!business || !business.onboardingComplete) {
      return NextResponse.json({ error: 'Invalid venue code' }, { status: 401 })
    }

    // Find staff by staffCode or phone within this business
    const staff = await db.staff.findFirst({
      where: {
        businessId: business.id,
        status: 'ACTIVE',
        OR: [
          { staffCode: identifier.toUpperCase() },
          { phone: identifier },
        ],
      },
    })

    if (!staff || !staff.pinHash) {
      return NextResponse.json({ error: 'Staff not found or PIN not set' }, { status: 401 })
    }

    const valid = verifyPin(pin, staff.pinHash)
    if (!valid) {
      return NextResponse.json({ error: 'Invalid PIN' }, { status: 401 })
    }

    const session = await createStaffSession({
      id: staff.id,
      role: staff.role,
      name: staff.name,
      businessId: staff.businessId || business.id,
    })

    return NextResponse.json({ session })
  } catch (error) {
    console.error('Staff login error:', error)
    return NextResponse.json({ error: 'Login failed' }, { status: 500 })
  }
}