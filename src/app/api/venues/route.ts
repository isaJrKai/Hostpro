import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAuth } from '@/lib/api-auth'
import { createVenueForOrganization, createVenueSchema } from '@/lib/venue-management'

export async function GET(request: NextRequest) {
  const { session, response } = await requireAuth(request)
  if (response) return response

  try {
    if (session!.identity === 'staff') {
      const active = await db.business.findUnique({
        where: { id: session!.businessId },
        select: { id: true, name: true, type: true, currency: true, venueCode: true },
      })
      return NextResponse.json({
        activeBusinessId: session!.businessId,
        venues: active ? [{ ...active, membershipRole: session!.role }] : [],
        canCreateVenue: false,
      })
    }

    const memberships = await db.businessMembership.findMany({
      where: { userId: session!.userId, isActive: true },
      orderBy: { createdAt: 'asc' },
      select: {
        role: true,
        business: {
          select: {
            id: true,
            name: true,
            type: true,
            currency: true,
            venueCode: true,
            logoUrl: true,
            locations: {
              where: { isPrimary: true },
              take: 1,
              select: { id: true, name: true },
            },
          },
        },
      },
    })

    return NextResponse.json({
      activeBusinessId: session!.businessId,
      venues: memberships.map(({ role, business }) => ({ ...business, membershipRole: role })),
      canCreateVenue: memberships.some(({ role }) => role === 'OWNER'),
    })
  } catch (error) {
    console.error('Venue list error:', error)
    return NextResponse.json({ error: 'Failed to load venues' }, { status: 500 })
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

    const organizationOwner = await db.businessMembership.findFirst({
      where: {
        userId: session!.userId,
        isActive: true,
        role: 'OWNER',
        business: { organizationId: activeBusiness.organizationId },
      },
      select: { id: true },
    })
    if (!organizationOwner) {
      return NextResponse.json({ error: 'Owner access to this organization is required' }, { status: 403 })
    }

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
