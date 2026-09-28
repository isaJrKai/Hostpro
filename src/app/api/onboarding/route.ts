import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { OUTLET_MAP, NAVIGATION_MAP, type BusinessTypeId } from '@/lib/business-types'
import { z } from 'zod/v4'
import { requireAuth } from '@/lib/api-auth'

function generateVenueCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)]
  return code
}

const onboardingSchema = z.object({
  businessType: z.enum(['BAR', 'RESTAURANT', 'HOTEL', 'HOTEL_RESTAURANT', 'HOTEL_RESTAURANT_BAR']),
  businessName: z.string().min(2).max(120),
  currency: z.string().min(1),
  timezone: z.string().min(1),
  language: z.string().min(1),
  logoUrl: z.string().nullable().optional(),
  locationName: z.string().min(2).max(120),
  locationAddress: z.string().max(300).nullable().optional(),
  locationPhone: z.string().max(30).nullable().optional(),
  locationEmail: z.string().email().nullable().optional(),
})

export async function GET() {
  try {
    const business = await db.business.findFirst({
      where: { onboardingComplete: true },
      select: {
        id: true,
        name: true,
        type: true,
        currency: true,
        timezone: true,
        language: true,
        logoUrl: true,
        venueCode: true,
        locations: {
          where: { isPrimary: true },
          select: { id: true, name: true, address: true, phone: true, email: true },
          take: 1,
        },
        settings: { select: { key: true, value: true } },
      },
    })

    if (!business) {
      return NextResponse.json({ onboarded: false })
    }

    const settings: Record<string, string> = {}
    for (const s of business.settings) {
      settings[s.key] = s.value
    }

    const navigation = NAVIGATION_MAP[business.type as BusinessTypeId] ?? NAVIGATION_MAP.BAR

    return NextResponse.json({
      onboarded: true,
      business: {
        id: business.id,
        name: business.name,
        type: business.type,
        currency: business.currency,
        timezone: business.timezone,
        language: business.language,
        logoUrl: business.logoUrl,
        venueCode: business.venueCode,
        primaryLocation: business.locations[0] ?? null,
      },
      navigation,
      settings,
    })
  } catch (error) {
    console.error('Onboarding status check error:', error)
    return NextResponse.json({ error: 'Failed to check onboarding status' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireAuth(request)
    if (response) return response

    const body = await request.json()
    const parsed = onboardingSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.issues },
        { status: 400 },
      )
    }

    const data = parsed.data
    const businessType = data.businessType as BusinessTypeId

    const existingBusiness = await db.business.findFirst({
      where: { onboardingComplete: true },
    })

    if (existingBusiness) {
      return NextResponse.json({ error: 'Business already configured' }, { status: 409 })
    }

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
          logoUrl: data.logoUrl ?? null,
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

      return { business, navigation }
    })

    return NextResponse.json({
      success: true,
      business: {
        id: result.business.id,
        name: result.business.name,
        type: result.business.type,
      },
      navigation: result.navigation,
    })
  } catch (error) {
    console.error('Onboarding completion error:', error)
    return NextResponse.json({ error: 'Failed to complete onboarding' }, { status: 500 })
  }
}