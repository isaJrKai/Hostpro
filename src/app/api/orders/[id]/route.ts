import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/api-auth';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireAuth(request);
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
    const { session, response } = await requireAuth(request);
    if (response) return response;

    const { id } = await params;
    const body = await request.json();
    const { tableId, type, staffNote } = body;

    const existingOrder = await db.order.findFirst({ where: { id, businessId: session.businessId } });
    if (!existingOrder) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    if (tableId) {
      const table = await db.diningTable.findFirst({ where: { id: tableId, businessId: session.businessId } });
      if (!table) {
        return NextResponse.json({ error: 'Table not found' }, { status: 404 });
      }
    }

    const order = await db.order.update({
      where: { id },
      data: {
        ...(tableId !== undefined && { tableId }),
        ...(type && { type }),
        ...(staffNote !== undefined && { staffNote }),
      },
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
    const { session, response } = await requireAuth(request);
    if (response) return response;

    const { id } = await params;
    const existingOrder = await db.order.findFirst({ where: { id, businessId: session.businessId } });
    if (!existingOrder) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    if (existingOrder.status === 'COMPLETED') {
      return NextResponse.json(
        { error: 'Cannot delete a completed order' },
        { status: 400 }
      );
    }

    // Delete order items (cascade should handle this, but be explicit)
    await db.orderItem.deleteMany({ where: { orderId: id } });
    await db.order.delete({ where: { id } });

    return NextResponse.json({ message: 'Order deleted successfully' });
  } catch (error) {
    console.error('Error deleting order:', error);
    return NextResponse.json(
      { error: 'Failed to delete order' },
      { status: 500 }
    );
  }
}