import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/api-auth'
import { CURRENCY_OPTIONS, type BusinessTypeId } from '@/lib/business-types'

// Public-safe projection of a business record for unauthenticated callers.
// venueCode is public by design (customers use it to reach the venue);
// no other tenants' data is ever returned to anonymous requests.
const BUSINESS_SELECT = {
  name: true,
  type: true,
  currency: true,
  timezone: true,
  language: true,
  logoUrl: true,
  venueCode: true,
  settings: { select: { key: true, value: true } },
} as const

const DEFAULT_RESPONSE = {
  hotelName: 'HostPro',
  tagline: 'East Africa\'s Premier Hotel & Restaurant Management',
  currency: 'KES',
  currencySymbol: 'KSh',
  timezone: 'Africa/Nairobi',
  defaultPrepTime: 20,
}

function businessResponse(
  business: {
    name: string
    type: string
    currency: string
    timezone: string
    language: string
    logoUrl: string | null
    venueCode: string
    settings: { key: string; value: string }[]
  } | null
) {
  if (!business) return DEFAULT_RESPONSE

  const settings: Record<string, string> = {}
  for (const s of business.settings) {
    settings[s.key] = s.value
  }

  const currencyEntry = CURRENCY_OPTIONS.find((c) => c.value === business.currency)
  const currencySymbol = currencyEntry?.symbol ?? '$'

  return {
    hotelName: business.name,
    tagline: `${business.name} - Management System`,
    currency: business.currency,
    currencySymbol,
    timezone: business.timezone,
    language: business.language,
    logoUrl: business.logoUrl,
    venueCode: business.venueCode,
    businessType: business.type as BusinessTypeId,
    defaultPrepTime: Number(settings.defaultPrepTime ?? 15),
    defaultTaxRate: Number(settings.defaultTaxRate ?? 0.1),
  }
}

export async function GET(request: NextRequest) {
  try {
    // 1. Authenticated caller: resolve THEIR business, never the first one.
    const session = await getSession(request)
    if (session) {
      const business = await db.business.findUnique({
        where: { id: session.businessId },
        select: BUSINESS_SELECT,
      })
      return NextResponse.json(businessResponse(business))
    }

    // 2. Anonymous caller naming a venue (?businessId=): that venue only.
    const businessId = new URL(request.url).searchParams.get('businessId')
    if (businessId) {
      const business = await db.business.findUnique({
        where: { id: businessId },
        select: BUSINESS_SELECT,
      })
      if (business) return NextResponse.json(businessResponse(business))
      return NextResponse.json(DEFAULT_RESPONSE)
    }

    // 3. Anonymous caller with no venue: only when exactly one business
    // exists do we return it (single-tenant customer pages rely on this).
    // With two or more businesses no data is returned — the pre-fix leak
    // of "every tenant sees the first business" is closed.
    const businesses = await db.business.findMany({
      where: { onboardingComplete: true },
      select: BUSINESS_SELECT,
    })
    if (businesses.length === 1) {
      return NextResponse.json(businessResponse(businesses[0]))
    }
    return NextResponse.json(DEFAULT_RESPONSE)
  } catch (error) {
    console.error('Settings fetch error:', error)
    return NextResponse.json({ error: 'Failed to load settings' }, { status: 500 })
  }
}
