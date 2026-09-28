import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET(request: NextRequest) {
  try {
    const code = request.nextUrl.searchParams.get('code')
    if (!code || code.length !== 6) {
      return NextResponse.json({ error: 'Venue code must be 6 characters' }, { status: 400 })
    }

    const business = await db.business.findUnique({
      where: { venueCode: code.toUpperCase() },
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