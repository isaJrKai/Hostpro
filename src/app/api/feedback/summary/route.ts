import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET() {
  try {
    const allFeedback = await db.customerFeedback.findMany({
      orderBy: { createdAt: 'desc' },
    })

    const total = allFeedback.length
    const sumRating = allFeedback.reduce((acc, f) => acc + f.rating, 0)
    const average = total > 0 ? Number((sumRating / total).toFixed(2)) : 0

    const countPerRating = { 1: 0, 2: 0, 3: 0 }
    for (const f of allFeedback) {
      if (f.rating >= 1 && f.rating <= 3) {
        countPerRating[f.rating as 1 | 2 | 3]++
      }
    }

    const recent = allFeedback.slice(0, 20)

    return NextResponse.json({
      total,
      average,
      countPerRating,
      recent,
    })
  } catch (error) {
    console.error('Error fetching feedback summary:', error)
    return NextResponse.json({ error: 'Failed to fetch feedback summary' }, { status: 500 })
  }
}