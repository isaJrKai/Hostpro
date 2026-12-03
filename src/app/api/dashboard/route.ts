import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { startOfDay, endOfDay } from 'date-fns'
import { requireRole } from '@/lib/api-auth'

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const now = new Date()
    const todayStart = startOfDay(now).toISOString()
    const todayEnd = endOfDay(now).toISOString()

    const [
      totalRooms,
      occupiedRooms,
      availableRooms,
      maintenanceRooms,
      reservedRooms,
      todayOrders,
      allBills,
      checkedInReservations,
      recentOrders,
      pendingOrders,
      preparingOrders,
      readyOrders,
      completedOrders,
      cancelledOrders,
    ] = await Promise.all([
      db.room.count({ where: { businessId: session.businessId } }),
      db.room.count({ where: { businessId: session.businessId, status: 'OCCUPIED' } }),
      db.room.count({ where: { businessId: session.businessId, status: 'AVAILABLE' } }),
      db.room.count({ where: { businessId: session.businessId, status: 'MAINTENANCE' } }),
      db.room.count({ where: { businessId: session.businessId, status: 'RESERVED' } }),
      db.order.count({ where: { businessId: session.businessId, createdAt: { gte: todayStart, lte: todayEnd } } }),
      db.bill.findMany({ where: { businessId: session.businessId, paymentStatus: 'PAID', updatedAt: { gte: todayStart, lte: todayEnd } } }),
      db.roomReservation.count({ where: { businessId: session.businessId, status: 'CHECKED_IN' } }),
      db.order.findMany({
        where: { businessId: session.businessId },
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: { table: true, items: { include: { menuItem: true } } },
      }),
      db.order.count({ where: { businessId: session.businessId, status: 'PENDING' } }),
      db.order.count({ where: { businessId: session.businessId, status: 'PREPARING' } }),
      db.order.count({ where: { businessId: session.businessId, status: 'READY' } }),
      db.order.count({ where: { businessId: session.businessId, status: 'COMPLETED' } }),
      db.order.count({ where: { businessId: session.businessId, status: 'CANCELLED' } }),
    ])

    const todayRevenue = allBills.reduce((sum, b) => sum + Number(b.totalAmount), 0)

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