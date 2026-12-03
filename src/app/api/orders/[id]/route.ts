import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/api-auth';
import { z } from 'zod/v4';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'RECEPTIONIST', 'WAITER', 'BARTENDER', 'KITCHEN']);
    if (response) return response;

    const { id } = await params;
    const order = await db.order.findFirst({
      where: { id, businessId: session.businessId },
      include: {
        table: {
          select: { id: true, name: true, location: true },
        },
        items: {
          include: {
            menuItem: {
              select: { id: true, name: true, price: true },
            },
          },
        },
      },
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    return NextResponse.json(order);
  } catch (error) {
    console.error('Error fetching order:', error);
    return NextResponse.json(
      { error: 'Failed to fetch order' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'RECEPTIONIST', 'WAITER', 'BARTENDER', 'KITCHEN']);
    if (response) return response;

    const { id } = await params;
    const parsed = z.object({
      tableId: z.string().min(1).max(64).nullable().optional(),
      type: z.enum(['DINE_IN', 'TAKEOUT', 'TAKEAWAY', 'BAR', 'ROOM_SERVICE', 'DELIVERY']).optional(),
      staffNote: z.string().trim().max(500).nullable().optional(),
    }).strict().safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid order details', details: parsed.error.issues }, { status: 400 })
    const { tableId, type, staffNote } = parsed.data

    const existingOrder = await db.order.findFirst({
      where: { id, businessId: session.businessId },
      select: { id: true, status: true, bill: { select: { paymentStatus: true } } },
    });
    if (!existingOrder) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }
    if (
      existingOrder.status === 'COMPLETED' ||
      existingOrder.status === 'CANCELLED' ||
      existingOrder.bill?.paymentStatus === 'PAID'
    ) {
      return NextResponse.json({
        error: 'Completed, cancelled or paid orders cannot be edited',
      }, { status: 409 });
    }

    if (tableId) {
      const table = await db.diningTable.findFirst({ where: { id: tableId, businessId: session.businessId } });
      if (!table) {
        return NextResponse.json({ error: 'Table not found' }, { status: 404 });
      }
    }

    const updated = await db.order.updateMany({
      where: {
        id,
        businessId: session.businessId,
        status: existingOrder.status,
        OR: [
          { bill: { is: null } },
          { bill: { is: { paymentStatus: { not: 'PAID' } } } },
        ],
      },
      data: {
        ...(tableId !== undefined && { tableId }),
        ...(type !== undefined && { type }),
        ...(staffNote !== undefined && { staffNote }),
      },
    })
    if (updated.count !== 1) return NextResponse.json({ error: 'Order changed. Reload and try again.' }, { status: 409 })

    const order = await db.order.findFirst({
      where: { id, businessId: session.businessId },
      include: {
        table: { select: { id: true, name: true, location: true } },
        items: { include: { menuItem: { select: { id: true, name: true, price: true } } } },
      },
    })
    if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    return NextResponse.json(order);
  } catch (error) {
    console.error('Error updating order:', error);
    return NextResponse.json(
      { error: 'Failed to update order' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN']);
    if (response) return response;

    const { id } = await params
    const deleted = await db.$transaction(async (tx) => {
      const deletableOrder = {
        id,
        businessId: session.businessId,
        status: { notIn: ['COMPLETED', 'CANCELLED'] },
        OR: [
          { bill: { is: null } },
          { bill: { is: { paymentStatus: { not: 'PAID' } } } },
        ],
      }
      const exists = await tx.order.findFirst({
        where: deletableOrder,
        select: { id: true },
      })
      if (!exists) return 0

      await tx.orderItem.deleteMany({ where: { orderId: id } })
      const result = await tx.order.deleteMany({ where: deletableOrder })
      if (result.count !== 1) throw new Error('ORDER_DELETE_CONFLICT')
      return result.count
    })
    if (deleted !== 1) {
      return NextResponse.json({
        error: 'Order not found or cannot be deleted after completion, cancellation or payment',
      }, { status: 409 })
    }
    return NextResponse.json({ message: 'Order deleted successfully' })
  } catch (error) {
    console.error('Error deleting order:', error);
    return NextResponse.json(
      { error: 'Failed to delete order' },
      { status: 500 }
    );
  }
}