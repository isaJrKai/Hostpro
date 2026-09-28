import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { resolveBusinessContext } from '@/lib/api-auth'

export async function GET(request: NextRequest) {
  try {
    const ctx = await resolveBusinessContext(request)
    if (ctx.response) return ctx.response

    const now = new Date()
    const active = await db.flashSale.findFirst({
      where: {
        isActive: true,
        businessId: ctx.businessId!,
        startsAt: { lte: now },
        endsAt: { gte: now },
      },
      orderBy: { createdAt: 'desc' },
    })

    if (!active) {
      return NextResponse.json({ active: false })
    }

    let parsedCategories: string[] = []
    try {
      parsedCategories = JSON.parse(active.categories)
    } catch {
      parsedCategories = []
    }

    return NextResponse.json({
      active: true,
      ...active,
      categories: parsedCategories,
    })
  } catch (error) {
    console.error('Error fetching active flash sale:', error)
    return NextResponse.json({ active: false })
  }
}