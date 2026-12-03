import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'


const createAdSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).nullable().optional(),
  image: z.string().max(1_400_000).nullable().optional(),
  linkUrl: z.string().trim().max(2048).nullable().optional(),
  sponsorName: z.string().trim().max(120).nullable().optional(),
  sponsorLogo: z.string().max(1_400_000).nullable().optional(),
  placement: z.enum(['ROTATION', 'BANNER', 'SIDEBAR', 'POPUP']).default('ROTATION'),
  startsAt: z.string().min(1).max(40).nullable().optional(),
  endsAt: z.string().min(1).max(40).nullable().optional(),
}).strict()

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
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
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const parsed = createAdSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid ad details', details: parsed.error.issues }, { status: 400 })
    const { title, description, image, linkUrl, sponsorName, sponsorLogo, placement, startsAt, endsAt } = parsed.data
    const startDate = startsAt ? new Date(startsAt) : null
    const endDate = endsAt ? new Date(endsAt) : null
    if ((startsAt && Number.isNaN(startDate!.getTime())) || (endsAt && Number.isNaN(endDate!.getTime())) || (startDate && endDate && endDate <= startDate)) {
      return NextResponse.json({ error: 'Ad dates are invalid' }, { status: 400 })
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
        startsAt: startDate,
        endsAt: endDate,
      },
    })

    return NextResponse.json(ad, { status: 201 })
  } catch (error) {
    console.error('Ad create error:', error)
    return NextResponse.json({ error: 'Failed to create ad' }, { status: 500 })
  }
}