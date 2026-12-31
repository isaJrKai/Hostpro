import { randomInt } from 'crypto'
import { z } from 'zod/v4'
import { db } from '@/lib/db'
import { NAVIGATION_MAP, OUTLET_MAP, type BusinessTypeId } from '@/lib/business-types'

export const createVenueSchema = z.object({
  businessName: z.string().trim().min(2).max(120),
  businessType: z.enum(['BAR', 'RESTAURANT', 'HOTEL', 'SHORT_STAY', 'HOTEL_RESTAURANT', 'HOTEL_RESTAURANT_BAR']),
  currency: z.string().trim().regex(/^[A-Z]{3}$/),
  timezone: z.string().trim().min(1).max(80),
  language: z.string().trim().min(2).max(12),
  logoUrl: z.string().url().nullable().optional(),
  locationName: z.string().trim().min(2).max(120),
  locationAddress: z.string().trim().max(300).nullable().optional(),
  locationPhone: z.string().trim().max(30).nullable().optional(),
  locationEmail: z.string().email().nullable().optional(),
}).strict()

export type CreateVenueInput = z.infer<typeof createVenueSchema>

function generateVenueCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')
}

export async function createVenueForOrganization(input: {
  organizationId: string
  userId: string
  data: CreateVenueInput
}) {
  const businessType = input.data.businessType as BusinessTypeId

  return db.$transaction(async (tx) => {
    let venueCode = generateVenueCode()
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const existing = await tx.business.findUnique({ where: { venueCode }, select: { id: true } })
      if (!existing) break
      venueCode = generateVenueCode()
    }

    const business = await tx.business.create({
      data: {
        organizationId: input.organizationId,
        name: input.data.businessName,
        type: businessType,
        currency: input.data.currency,
        timezone: input.data.timezone,
        language: input.data.language,
        logoUrl: input.data.logoUrl ?? null,
        onboardingComplete: true,
        venueCode,
        locations: {
          create: {
            name: input.data.locationName,
            address: input.data.locationAddress ?? null,
            phone: input.data.locationPhone ?? null,
            email: input.data.locationEmail ?? null,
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

    await tx.businessMembership.create({
      data: {
        userId: input.userId,
        businessId: business.id,
        role: 'OWNER',
        isActive: true,
      },
    })

    await tx.systemSetting.createMany({
      data: [
        { businessId: business.id, key: 'navigation', value: JSON.stringify(NAVIGATION_MAP[businessType]) },
        { businessId: business.id, key: 'businessType', value: businessType },
        { businessId: business.id, key: 'defaultTaxRate', value: '0.1' },
        { businessId: business.id, key: 'defaultPrepTime', value: '15' },
      ],
    })

    return {
      business: {
        id: business.id,
        name: business.name,
        type: business.type,
        currency: business.currency,
        venueCode: business.venueCode,
      },
      navigation: NAVIGATION_MAP[businessType],
    }
  })
}
