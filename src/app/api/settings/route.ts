import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { CURRENCY_OPTIONS, type BusinessTypeId } from '@/lib/business-types'

export async function GET() {
  try {
    const business = await db.business.findFirst({
      where: { onboardingComplete: true },
      select: {
        name: true,
        type: true,
        currency: true,
        timezone: true,
        language: true,
        logoUrl: true,
        venueCode: true,
        settings: { select: { key: true, value: true } },
      },
    })

    if (!business) {
      return NextResponse.json({
        hotelName: 'HostPro',
        tagline: 'East Africa\'s Premier Hotel & Restaurant Management',
        currency: 'KES',
        currencySymbol: 'KSh',
        timezone: 'Africa/Nairobi',
        defaultPrepTime: 20,
      })
    }

    const settings: Record<string, string> = {}
    for (const s of business.settings) {
      settings[s.key] = s.value
    }

    const currencyEntry = CURRENCY_OPTIONS.find((c) => c.value === business.currency)
    const currencySymbol = currencyEntry?.symbol ?? '$'

    return NextResponse.json({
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
    })
  } catch (error) {
    console.error('Settings fetch error:', error)
    return NextResponse.json({ error: 'Failed to load settings' }, { status: 500 })
  }
}