import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-auth'

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireAuth(request)
    if (response) return response

    const ads = await db.ad.findMany({
      where: { businessId: session.businessId },
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json(ads)
  } catch (error) {
    console.error('Ads fetch error:', error)
    return NextResponse.json({ error: 'Failed to fetch ads' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireAuth(request)
    if (response) return response

    const body = await request.json()
    const { title, description, image, linkUrl, sponsorName, sponsorLogo, placement, startsAt, endsAt } = body

    if (!title) {
      return NextResponse.json({ error: 'Title required' }, { status: 400 })
    }

    const ad = await db.ad.create({
      data: {
        businessId: session.businessId,
        title,
        description: description || null,
        image: image || null,
        linkUrl: linkUrl || null,
        sponsorName: sponsorName || null,
        sponsorLogo: sponsorLogo || null,
        placement: placement || 'ROTATION',
        startsAt: startsAt ? new Date(startsAt) : null,
        endsAt: endsAt ? new Date(endsAt) : null,
      },
    })

    return NextResponse.json(ad, { status: 201 })
  } catch (error) {
    console.error('Ad create error:', error)
    return NextResponse.json({ error: 'Failed to create ad' }, { status: 500 })
  }
}