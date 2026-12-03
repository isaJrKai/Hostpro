import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/api-auth'
import { checkRateLimit } from '@/lib/rate-limit'

const loyaltyRoles = ['OWNER', 'MANAGER', 'RECEPTIONIST', 'WAITER', 'BARTENDER']

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, loyaltyRoles)
    if (response) return response

    const operatorId = session.staffId || session.userId || 'unknown'
    const allowed = await checkRateLimit(
      `loyalty-eligible-orders:${session.businessId}:${operatorId}`,
      30,
      60 * 1000,
    )
    if (!allowed) {
      return NextResponse.json({ error: 'Too many order lookups. Try again shortly.' }, { status: 429 })
    }

    const orders = await db.order.findMany({
      where: {
        businessId: session.businessId,
        status: 'COMPLETED',
        bill: { is: { businessId: session.businessId, paymentStatus: 'PAID' } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        orderNumber: true,
        createdAt: true,
        items: {
          select: {
            menuItemId: true,
            quantity: true,
            menuItem: { select: { name: true } },
          },
        },
        bill: { select: { billNumber: true, totalAmount: true, paidAt: true } },
        loyaltyStamps: {
          where: { businessId: session.businessId },
          select: { ruleId: true },
        },
      },
    })

    return NextResponse.json(orders.map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      createdAt: order.createdAt,
      items: order.items.map((item) => ({
        menuItemId: item.menuItemId,
        name: item.menuItem.name,
        quantity: item.quantity,
      })),
      bill: order.bill ? {
        billNumber: order.bill.billNumber,
        totalAmount: Number(order.bill.totalAmount),
        paidAt: order.bill.paidAt,
      } : null,
      stampedRuleIds: order.loyaltyStamps.map((stamp) => stamp.ruleId),
    })))
  } catch (error) {
    console.error('Loyalty eligible-order lookup error:', error)
    return NextResponse.json({ error: 'Failed to load eligible orders' }, { status: 500 })
  }
}
