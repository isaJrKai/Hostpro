import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER'])
    if (response) return response

    const where = { businessId: session.businessId }
    const [total, averageResult, groupedRatings, recent] = await Promise.all([
      db.customerFeedback.count({ where }),
      db.customerFeedback.aggregate({ where, _avg: { rating: true } }),
      db.customerFeedback.groupBy({
        by: ['rating'],
        where,
        _count: { rating: true },
      }),
      db.customerFeedback.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: {
          id: true,
          customerName: true,
          rating: true,
          category: true,
          comment: true,
          createdAt: true,
        },
      }),
    ])

    const countPerRating: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
    for (const item of groupedRatings) {
      if (item.rating >= 1 && item.rating <= 5) {
        countPerRating[item.rating] = item._count.rating
      }
    }

    return NextResponse.json({
      total,
      average: Number((averageResult._avg.rating ?? 0).toFixed(2)),
      countPerRating,
      recent,
    })
  } catch (error) {
    console.error('Error fetching feedback summary:', error)
    return NextResponse.json({ error: 'Failed to fetch feedback summary' }, { status: 500 })
  }
}
