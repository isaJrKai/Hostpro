import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { verifyPin, hashPin, needsPinRehash, createStaffSession } from '@/lib/auth'
import { checkRateLimit, formatRateLimitRetryAfter, getClientIp } from '@/lib/rate-limit'
import { z } from 'zod/v4'
import { clientSafeSession, withSessionCookie } from '@/lib/session-cookie'

const staffLoginSchema = z.object({
  venueCode: z.string().trim().length(6),
  identifier: z.string().trim().min(1).max(64),
  pin: z.string().trim().regex(/^(?:\d{4}|\d{6})$/),
})

export async function POST(request: NextRequest) {
  try {
    const clientIp = getClientIp(request)
    const body = await request.json()
    const parsed = staffLoginSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please check your venue code, staff ID, and PIN' },
        { status: 400 }
      )
    }

    const { venueCode, identifier, pin } = parsed.data
    const normalizedVenueCode = venueCode.toUpperCase()
    const normalizedIdentifier = identifier.trim().toUpperCase()

    const ipKey = `staff-login:ip:${clientIp}`
    const identityKey = `staff-login:business:${normalizedVenueCode}:${normalizedIdentifier}`

    const ipAllowed = await checkRateLimit(ipKey, 20, 15 * 60 * 1000)
    const identityAllowed = await checkRateLimit(identityKey, 8, 15 * 60 * 1000)
    if (!ipAllowed || !identityAllowed) {
      return NextResponse.json(
        {
          error: 'Too many staff login attempts. Please wait a few minutes and try again.',
          retryAfter: formatRateLimitRetryAfter(15 * 60 * 1000),
        },
        { status: 429 }
      )
    }

    // Find business by venue code
    const business = await db.business.findUnique({
      where: { venueCode: normalizedVenueCode },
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
        OR: [{ staffCode: normalizedIdentifier }, { phone: identifier }],
      },
    })

    if (!staff || !staff.pinHash) {
      return NextResponse.json({ error: 'Staff not found or PIN not set' }, { status: 401 })
    }

    const valid = verifyPin(pin, staff.pinHash)
    if (!valid) {
      return NextResponse.json({ error: 'Invalid PIN' }, { status: 401 })
    }

    if (needsPinRehash(staff.pinHash)) {
      await db.staff.updateMany({
        where: { id: staff.id, pinHash: staff.pinHash },
        data: { pinHash: hashPin(pin) },
      })
    }

    const session = await createStaffSession({
      id: staff.id,
      role: staff.role,
      name: staff.name,
      businessId: staff.businessId || business.id,
    })

    return withSessionCookie({ session: clientSafeSession(session) }, session)
  } catch (error) {
    console.error('Staff login error:', error)
    return NextResponse.json({ error: 'Login failed' }, { status: 500 })
  }
}
