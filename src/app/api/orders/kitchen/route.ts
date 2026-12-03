import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/api-auth';

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'WAITER', 'BARTENDER', 'KITCHEN']);
    if (response) return response;

    const orders = await db.order.findMany({
      where: {
        status: { in: ['PENDING', 'PREPARING', 'READY'] },
        businessId: session.businessId,
      },
      include: {
        table: {
          select: { id: true, name: true, location: true },
        },
        items: {
          include: {
            menuItem: {
              select: { id: true, name: true, price: true, prepTime: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const mapped = orders.map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      tableName: order.table?.name ?? order.type,
      type: order.type,
      status: order.status,
      items: order.items.map((item) => ({
        name: item.menuItem.name,
        quantity: item.quantity,
        notes: item.notes ?? undefined,
      })),
      createdAt: order.createdAt.toISOString(),
    }));

    return NextResponse.json(mapped);
  } catch (error) {
    console.error('Error fetching kitchen orders:', error);
    return NextResponse.json(
      { error: 'Failed to fetch kitchen orders' },
      { status: 500 }
    );
  }
}