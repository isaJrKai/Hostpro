import { randomInt } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { hashPassword, createBusinessSession } from '@/lib/auth'
import { z } from 'zod/v4'
import { OUTLET_MAP, NAVIGATION_MAP, type BusinessTypeId } from '@/lib/business-types'
import { checkRateLimit, formatRateLimitRetryAfter, getClientIp } from '@/lib/rate-limit'
import { clientSafeSession, withSessionCookie } from '@/lib/session-cookie'

function generateVenueCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 6; i++) code += chars[randomInt(chars.length)]
  return code
}

const registerSchema = z.object({
  businessName: z.string().min(2).max(120),
  businessType: z.enum(['BAR', 'RESTAURANT', 'HOTEL', 'SHORT_STAY', 'HOTEL_RESTAURANT', 'HOTEL_RESTAURANT_BAR']),
  ownerName: z.string().min(2).max(100),
  ownerEmail: z.string().email().max(200),
  ownerPassword: z.string().min(10).max(128),
  currency: z.string().min(1),
  timezone: z.string().min(1),
  language: z.string().min(1),
  locationName: z.string().min(2).max(120),
  locationAddress: z.string().max(300).nullable().optional(),
  locationPhone: z.string().max(30).nullable().optional(),
  locationEmail: z.string().email().nullable().optional(),
})

export async function POST(request: NextRequest) {
  try {
    const clientIp = getClientIp(request)
    if (!(await checkRateLimit(`business-register:${clientIp}`, 5, 60 * 60 * 1000))) {
      return NextResponse.json(
        { error: 'Too many registration attempts. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(formatRateLimitRetryAfter(60 * 60 * 1000)) } },
      )
    }
    const body = await request.json()
    const parsed = registerSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.issues },
        { status: 400 }
      )
    }

    const data = parsed.data
    const businessType = data.businessType as BusinessTypeId

    // Check if email already exists
    const normalizedOwnerEmail = data.ownerEmail.toLowerCase().trim()
    const existingUser = await db.user.findUnique({ where: { email: normalizedOwnerEmail } })
    if (existingUser) {
      return NextResponse.json({ error: 'An account with this email already exists' }, { status: 409 })
    }

    const passwordHash = hashPassword(data.ownerPassword)

    const result = await db.$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: { name: data.businessName },
      })

      const business = await tx.business.create({
        data: {
          organizationId: organization.id,
          name: data.businessName,
          type: businessType,
          currency: data.currency,
          timezone: data.timezone,
          language: data.language,
          onboardingComplete: true,
          venueCode: generateVenueCode(),
          locations: {
            create: {
              name: data.locationName,
              address: data.locationAddress,
              phone: data.locationPhone,
              email: data.locationEmail,
              isPrimary: true,
              outlets: {
                create: OUTLET_MAP[businessType].map((outlet) => ({
                  name: outlet.name,
                  type: outlet.type,
                })),
              },
            },
          },
        },
      })

      // Create the owner user
      const user = await tx.user.create({
        data: {
          email: normalizedOwnerEmail,
          passwordHash,
          name: data.ownerName,
          role: 'OWNER',
          businessId: business.id,
        },
      })

      await tx.businessMembership.create({
        data: { userId: user.id, businessId: business.id, role: 'OWNER', isActive: true },
      })

      // Save navigation config
      const navigation = NAVIGATION_MAP[businessType]
      const navigationJson = JSON.stringify(navigation)

      await tx.systemSetting.createMany({
        data: [
          { businessId: business.id, key: 'navigation', value: navigationJson },
          { businessId: business.id, key: 'businessType', value: businessType },
          { businessId: business.id, key: 'defaultTaxRate', value: '0.1' },
          { businessId: business.id, key: 'defaultPrepTime', value: '15' },
        ],
      })

      return { business, user }
    })

    // Create session for the new owner
    const session = await createBusinessSession({
      id: result.user.id,
      role: result.user.role,
      name: result.user.name,
      businessId: result.business.id,
    })

    return withSessionCookie({
      success: true,
      session: clientSafeSession(session),
      business: {
        id: result.business.id,
        name: result.business.name,
        type: result.business.type,
        venueCode: result.business.venueCode,
      },
    }, session)
  } catch (error) {
    console.error('Registration error:', error)
    return NextResponse.json({ error: 'Registration failed' }, { status: 500 })
  }
}