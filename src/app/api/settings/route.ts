import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { CURRENCY_OPTIONS, type BusinessTypeId } from '@/lib/business-types'
import { requireRole } from '@/lib/api-auth'

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER'])
    if (response) return response

    const business = await db.business.findUnique({
      where: { id: session.businessId },
      select: {
        name: true,
        type: true,
        currency: true,
        timezone: true,
        language: true,
        logoUrl: true,
        venueCode: true,
        locations: {
          where: { isPrimary: true },
          take: 1,
          select: { address: true, phone: true, email: true },
        },
        settings: { select: { key: true, value: true } },
      },
    })

    if (!business) {
      return NextResponse.json({ error: 'Business not found' }, { status: 404 })
    }

    const settings: Record<string, string> = {}
    for (const item of business.settings) settings[item.key] = item.value

    const currencyEntry = CURRENCY_OPTIONS.find((item) => item.value === business.currency)
    const primaryLocation = business.locations[0]

    return NextResponse.json({
      hotelName: business.name,
      tagline: `${business.name} - Management System`,
      hotelAddress: primaryLocation?.address ?? '',
      hotelPhone: primaryLocation?.phone ?? '',
      hotelEmail: primaryLocation?.email ?? '',
      hotelLogo: business.logoUrl ?? '',
      currency: business.currency,
      currencySymbol: currencyEntry?.symbol ?? business.currency,
      timezone: business.timezone,
      language: business.language,
      venueCode: business.venueCode,
      businessType: business.type as BusinessTypeId,
      defaultPrepTime: Number(settings.defaultPrepTime ?? 15),
      defaultTaxRate: Number(settings.defaultTaxRate ?? 0.1),
      serviceCharge: Number(settings.serviceCharge ?? 0),
      openTime: settings.openTime ?? '07:00',
      closeTime: settings.closeTime ?? '23:00',
      tableNumberFormat: settings.tableNumberFormat ?? 'T-{number}',
      defaultOrderType: settings.defaultOrderType ?? 'DINE_IN',
      autoPrintKitchen: settings.autoPrintKitchen !== 'false',
      receiptFooter: settings.receiptFooter ?? 'Thank you for dining with us!',
      lowStockAlerts: settings.lowStockAlerts !== 'false',
      reservationReminders: settings.reservationReminders !== 'false',
      theme: settings.theme ?? 'system',
    })
  } catch (error) {
    console.error('Settings fetch error:', error)
    return NextResponse.json({ error: 'Failed to load settings' }, { status: 500 })
  }
}
