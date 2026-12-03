import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { resolveBusinessContext } from '@/lib/api-auth'
import { checkRateLimit, formatRateLimitRetryAfter, getClientIp } from '@/lib/rate-limit'

export async function GET(request: NextRequest) {
  try {
    const ctx = await resolveBusinessContext(request)
    if (ctx.response) return ctx.response

    const ip = getClientIp(request)
    if (!(await checkRateLimit(`public-flash-sale:${ctx.businessId}:${ip}`, 60, 15 * 60 * 1000))) {
      return NextResponse.json(
        { error: 'Too many requests. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(formatRateLimitRetryAfter(15 * 60 * 1000)) } },
      )
    }

    const now = new Date()
    const active = await db.flashSale.findFirst({
      where: {
        isActive: true,
        businessId: ctx.businessId!,
        startsAt: { lte: now },
        endsAt: { gte: now },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        discount: true,
        categories: true,
        sponsorText: true,
        startsAt: true,
        endsAt: true,
      },
    })

    if (!active) return NextResponse.json({ active: false })

    let parsedCategories: string[] = []
    try {
      const value: unknown = JSON.parse(active.categories)
      if (Array.isArray(value) && value.every((item) => typeof item === 'string')) parsedCategories = value
    } catch {
      parsedCategories = []
    }

    return NextResponse.json({
      active: true,
      id: active.id,
      title: active.title,
      discount: active.discount,
      categories: parsedCategories,
      sponsorText: active.sponsorText,
      startsAt: active.startsAt,
      endsAt: active.endsAt,
    })
  } catch (error) {
    console.error('Error fetching active flash sale:', error)
    return NextResponse.json({ error: 'Failed to load active promotion' }, { status: 500 })
  }
}
