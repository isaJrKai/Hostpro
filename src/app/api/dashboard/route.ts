import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'
import { getBusinessDayBounds } from '@/lib/business-time'

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const business = await db.business.findUnique({
      where: { id: session!.businessId },
      select: { timezone: true },
    })
    const { start: todayStart, end: tomorrowStart } = getBusinessDayBounds(
      new Date(),
      business?.timezone || 'UTC',
    )

    const [
      totalRooms,
      occupiedRooms,
      availableRooms,
      maintenanceRooms,
      reservedRooms,
      todayOrders,
      todayRevenueResult,
      checkedInReservations,
      recentOrders,
      pendingOrders,
      preparingOrders,
      readyOrders,
      completedOrders,
      cancelledOrders,
    ] = await Promise.all([
      db.room.count({ where: { businessId: session!.businessId } }),
      db.room.count({ where: { businessId: session!.businessId, status: 'OCCUPIED' } }),
      db.room.count({ where: { businessId: session!.businessId, status: 'AVAILABLE' } }),
      db.room.count({ where: { businessId: session!.businessId, status: 'MAINTENANCE' } }),
      db.room.count({ where: { businessId: session!.businessId, status: 'RESERVED' } }),
      db.order.count({ where: { businessId: session!.businessId, createdAt: { gte: todayStart, lt: tomorrowStart } } }),
      db.bill.aggregate({
        where: {
          businessId: session!.businessId,
          paymentStatus: 'PAID',
          updatedAt: { gte: todayStart, lt: tomorrowStart },
        },
        _sum: { totalAmount: true },
      }),
      db.roomReservation.count({ where: { businessId: session!.businessId, status: 'CHECKED_IN' } }),
      db.order.findMany({
        where: { businessId: session!.businessId },
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: { table: true, items: { include: { menuItem: true } } },
      }),
      db.order.count({ where: { businessId: session!.businessId, status: 'PENDING' } }),
      db.order.count({ where: { businessId: session!.businessId, status: 'PREPARING' } }),
      db.order.count({ where: { businessId: session!.businessId, status: 'READY' } }),
      db.order.count({ where: { businessId: session!.businessId, status: 'COMPLETED' } }),
      db.order.count({ where: { businessId: session!.businessId, status: 'CANCELLED' } }),
    ])

    const todayRevenue = Number(todayRevenueResult._sum.totalAmount ?? 0)

    const orderStats = {
      pending: pendingOrders,
      preparing: preparingOrders,
      ready: readyOrders,
      completed: completedOrders,
      cancelled: cancelledOrders,
    }

    const roomOccupancy = {
      available: availableRooms,
      occupied: occupiedRooms,
      maintenance: maintenanceRooms,
      reserved: reservedRooms,
    }

    const recentOrdersFormatted = recentOrders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      type: o.type,
      status: o.status,
      totalAmount: o.totalAmount,
      tableName: o.table?.name ?? 'N/A',
      itemCount: o.items.length,
      createdAt: o.createdAt,
    }))

    return NextResponse.json({
      totalRooms,
      occupiedRooms,
      availableRooms,
      maintenanceRooms,
      todayOrders,
      todayRevenue,
      totalGuests: checkedInReservations,
      roomOccupancy,
      orderStats,
      recentOrders: recentOrdersFormatted,
    })
  } catch (error) {
    console.error('Dashboard error:', error)
    return NextResponse.json({ error: 'Failed to load dashboard' }, { status: 500 })
  }
}
