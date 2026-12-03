import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { NAVIGATION_MAP, type BusinessTypeId } from '@/lib/business-types'
import { requireAuth } from '@/lib/api-auth'
import { createVenueForOrganization, createVenueSchema } from '@/lib/venue-management'

export async function GET(request: NextRequest) {
  const { session, response } = await requireAuth(request)
  if (response) return response

  try {
    const business = await db.business.findUnique({
      where: { id: session!.businessId },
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

    if (!business) return NextResponse.json({ onboarded: false }, { status: 404 })

    // Onboarding is queried by staff workspaces; never expose arbitrary KV settings.
    // Only operational configuration is shared with staff sessions.
    const exposedSettings = new Set([
      'navigation', 'businessType', 'defaultTaxRate', 'defaultPrepTime',
      'serviceCharge', 'openTime', 'closeTime', 'tableNumberFormat',
      'defaultOrderType', 'autoPrintKitchen', 'receiptFooter',
      'lowStockAlerts', 'reservationReminders', 'theme',
    ])
    const settings: Record<string, string> = {}
    for (const item of business.settings) {
      if (exposedSettings.has(item.key)) settings[item.key] = item.value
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
    return NextResponse.json({ error: 'Failed to load active venue' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const { session, response } = await requireAuth(request)
  if (response) return response
  if (session!.identity !== 'business' || !session!.userId) {
    return NextResponse.json({ error: 'Only business account owners can add venues' }, { status: 403 })
  }

  try {
    const parsed = createVenueSchema.safeParse(await request.json())
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid venue details', details: parsed.error.issues }, { status: 400 })
    }

    const activeBusiness = await db.business.findUnique({
      where: { id: session!.businessId },
      select: { organizationId: true },
    })
    if (!activeBusiness) return NextResponse.json({ error: 'Business not found' }, { status: 404 })

    const ownerMembership = await db.businessMembership.findFirst({
      where: {
        userId: session!.userId,
        isActive: true,
        role: 'OWNER',
        business: { organizationId: activeBusiness.organizationId },
      },
      select: { id: true },
    })
    if (!ownerMembership) return NextResponse.json({ error: 'Owner access to this organization is required' }, { status: 403 })

    const result = await createVenueForOrganization({
      organizationId: activeBusiness.organizationId,
      userId: session!.userId,
      data: parsed.data,
    })
    return NextResponse.json({ success: true, ...result }, { status: 201 })
  } catch (error) {
    console.error('Venue creation error:', error)
    return NextResponse.json({ error: 'Failed to create venue' }, { status: 500 })
  }
}
