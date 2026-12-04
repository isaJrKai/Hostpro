import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const { searchParams } = new URL(request.url)
    const ratingFilter = searchParams.get('rating')
    const categoryFilter = searchParams.get('category')

    const where: Record<string, unknown> = { businessId: session.businessId }
    if (ratingFilter) {
      const rating = Number(ratingFilter)
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) return NextResponse.json({ error: 'Rating filter must be between 1 and 5' }, { status: 400 })
      where.rating = rating
    }
    if (categoryFilter && categoryFilter !== 'all') {
      if (categoryFilter.length > 80) return NextResponse.json({ error: 'Category filter is too long' }, { status: 400 })
      where.category = categoryFilter
    }

    const feedback = await db.customerFeedback.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
    })

    // Compute stats
    const totalReviews = feedback.length
    const sumRating = feedback.reduce((sum, f) => sum + f.rating, 0)
    const averageRating = totalReviews > 0 ? sumRating / totalReviews : 0

    // Rating distribution
    const dist: Record<number, number> = {}
    for (let i = 1; i <= 5; i++) dist[i] = 0
    for (const f of feedback) {
      if (dist[f.rating] !== undefined) dist[f.rating]++
    }
    const ratingDistribution = Object.entries(dist).map(([stars, count]) => ({
      stars: parseInt(stars),
      count,
    }))

    // NPS: promoters (4-5) minus detractors (1-2), as percentage
    const promoters = feedback.filter((f) => f.rating >= 4).length
    const detractors = feedback.filter((f) => f.rating <= 2).length
    const npsScore = totalReviews > 0
      ? Math.round(((promoters - detractors) / totalReviews) * 100)
      : 0

    // Response rate: feedback with comments / total
    const withComment = feedback.filter((f) => f.comment && f.comment.trim().length > 0).length
    const responseRate = totalReviews > 0 ? (withComment / totalReviews) * 100 : 0

    return NextResponse.json({
      stats: {
        averageRating,
        totalReviews,
        responseRate,
        npsScore,
      },
      ratingDistribution,
      feedback,
    })
  } catch (error) {
    console.error('Error fetching feedback:', error)
    return NextResponse.json({ error: 'Failed to fetch feedback' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'RECEPTIONIST'])
    if (response) return response

    const parsed = z.object({
      rating: z.number().int().min(1).max(5),
      category: z.string().trim().min(1).max(80),
      comment: z.string().trim().min(5).max(2000),
      customerName: z.string().trim().max(120).nullable().optional(),
    }).strict().safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid feedback details', details: parsed.error.issues }, { status: 400 })
    const { rating, category, comment, customerName } = parsed.data

    const feedback = await db.customerFeedback.create({
      data: {
        businessId: session.businessId,
        customerName: customerName || null,
        rating,
        category,
        comment,
      },
    })

    return NextResponse.json(feedback, { status: 201 })
  } catch (error) {
    console.error('Error creating feedback:', error)
    return NextResponse.json({ error: 'Failed to create feedback' }, { status: 500 })
  }
}