import { db } from '@/lib/db'
import { NextResponse } from 'next/server'

function generateCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)]
  return code
}

// GET /api/venue/[code] — Customer venue lookup
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params
  if (!code || code.length !== 6) {
    return NextResponse.json({ error: 'Invalid venue code' }, { status: 400 })
  }

  const business = await db.business.findUnique({
    where: { venueCode: code.toUpperCase() },
    include: {
      locations: { take: 1 },
    },
  })

  if (!business || !business.onboardingComplete) {
    return NextResponse.json({ error: 'Venue not found' }, { status: 404 })
  }

  // Ensure venue code exists
  if (!business.venueCode) {
    const newCode = generateCode()
    await db.business.update({ where: { id: business.id }, data: { venueCode: newCode } })
    business.venueCode = newCode
  }

  return NextResponse.json({
    id: business.id,
    name: business.name,
    type: business.type,
    code: business.venueCode,
    currency: business.currency,
    logoUrl: business.logoUrl,
    address: business.locations[0]?.address || null,
    phone: business.locations[0]?.phone || null,
  })
}