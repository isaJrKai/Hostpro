import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { checkRateLimit, formatRateLimitRetryAfter, getClientIp } from '@/lib/rate-limit'

export async function GET(request: NextRequest) {
  try {
    const code = request.nextUrl.searchParams.get('code')?.trim().toUpperCase()
    if (!code || !/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
      return NextResponse.json({ error: 'Venue code must be 6 valid characters' }, { status: 400 })
    }

    const ip = getClientIp(request)
    if (!(await checkRateLimit(`venue-lookup-short:${ip}`, 30, 15 * 60 * 1000))) {
      return NextResponse.json(
        { error: 'Too many venue lookups. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(formatRateLimitRetryAfter(15 * 60 * 1000)) } },
      )
    }

    const business = await db.business.findUnique({
      where: { venueCode: code },
      select: { name: true, type: true, onboardingComplete: true },
    })

    if (!business || !business.onboardingComplete) {
      return NextResponse.json({ error: 'Venue not found' }, { status: 404 })
    }

    return NextResponse.json({ name: business.name, type: business.type })
  } catch (error) {
    console.error('Venue lookup error:', error)
    return NextResponse.json({ error: 'Lookup failed' }, { status: 500 })
  }
}
