import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { checkRateLimit, formatRateLimitRetryAfter, getClientIp } from '@/lib/rate-limit'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code: rawCode } = await params
    const code = rawCode?.trim().toUpperCase()
    if (!code || !/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
      return NextResponse.json({ error: 'Invalid venue code' }, { status: 400 })
    }

    const ip = getClientIp(request)
    if (!(await checkRateLimit(`venue-lookup-full:${ip}`, 30, 15 * 60 * 1000))) {
      return NextResponse.json(
        { error: 'Too many venue lookups. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(formatRateLimitRetryAfter(15 * 60 * 1000)) } },
      )
    }

    const business = await db.business.findUnique({
      where: { venueCode: code },
      select: {
        id: true,
        name: true,
        type: true,
        venueCode: true,
        currency: true,
        logoUrl: true,
        onboardingComplete: true,
        locations: {
          where: { isPrimary: true },
          take: 1,
          select: { address: true, phone: true },
        },
      },
    })

    if (!business || !business.onboardingComplete || !business.venueCode) {
      return NextResponse.json({ error: 'Venue not found' }, { status: 404 })
    }

    return NextResponse.json({
      id: business.id,
      name: business.name,
      type: business.type,
      code: business.venueCode,
      currency: business.currency,
      logoUrl: business.logoUrl,
      address: business.locations[0]?.address ?? null,
      phone: business.locations[0]?.phone ?? null,
    })
  } catch (error) {
    console.error('Venue lookup error:', error)
    return NextResponse.json({ error: 'Failed to load venue' }, { status: 500 })
  }
}
