import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER'])
    if (response) return response

    const { searchParams } = new URL(request.url)
    const period = searchParams.get('period') || 'month'
    const department = searchParams.get('department') || 'All'

    // Build date filter
    const now = new Date()
    let dateFilter: Date | undefined
    if (period === 'today') {
      dateFilter = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    } else if (period === 'week') {
      const day = now.getDay() || 7
      dateFilter = new Date(now.getFullYear(), now.getMonth(), now.getDate() - day + 1)
    } else if (period === 'month') {
      dateFilter = new Date(now.getFullYear(), now.getMonth(), 1)
    }

    // Fetch staff with kudos and order counts
    const staffWhere: Record<string, unknown> = {
      businessId: session.businessId,
      status: 'ACTIVE',
    }
    if (department !== 'All') {
      staffWhere.department = department
    }

    const staffList = await db.staff.findMany({
      where: staffWhere,
      include: {
        receivedKudos: {
          where: dateFilter ? { createdAt: { gte: dateFilter } } : undefined,
          select: { id: true },
        },
      },
    })

    // Count orders per staff in period (if orders have staffId — they don't currently,
    // so we return 0 and aggregate from movements/kudos as a proxy)
    // For now, ordersProcessed = 0 for all staff (will be connected when order-staff link exists)
    const staff = staffList.map((s) => ({
      id: s.id,
      name: s.name,
      role: s.role,
      department: s.department,
      ordersProcessed: 0,
      revenue: 0,
      rating: 0,
      kudosCount: s.receivedKudos.length,
    }))

    // Sort by kudos (primary), then name
    staff.sort((a, b) => b.kudosCount - a.kudosCount || a.name.localeCompare(b.name))

    const totalKudos = staff.reduce((sum, s) => sum + s.kudosCount, 0)
    const avgRating = 0 // Will be computed from feedback when connected

    return NextResponse.json({
      stats: {
        totalStaff: staff.length,
        ordersThisMonth: 0,
        revenueGenerated: 0,
        avgRating,
      },
      staff,
    })
  } catch (error) {
    console.error('Error fetching leaderboard:', error)
    return NextResponse.json({ error: 'Failed to fetch leaderboard' }, { status: 500 })
  }
}