import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { format } from 'date-fns';
import { requireAuth, resolveBusinessId } from '@/lib/api-auth';

export async function GET(request: NextRequest) {
  try {
    const { businessId, response } = await resolveBusinessId(request);
    if (response) return response;

    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type');
    const status = searchParams.get('status');

    const limitParam = searchParams.get('limit');
    const take = limitParam ? parseInt(limitParam, 10) : undefined;

    const where: Record<string, unknown> = { businessId };
    if (type) where.type = type;
    if (status) where.status = status;

    const orders = await db.order.findMany({
      where,
      take,
      include: {
        table: {
          select: { id: true, name: true, location: true },
        },
        items: {
          include: {
            menuItem: {
              select: { id: true, name: true, price: true, prepTime: true, image: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(orders);
  } catch (error) {
    console.error('Error fetching orders:', error);
    return NextResponse.json(
      { error: 'Failed to fetch orders' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { businessId, response: bidResponse } = await resolveBusinessId(request);
    if (bidResponse) return bidResponse;

    const body = await request.json();
    const { tableId, type, items, staffNote } = body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: 'At least one order item is required' },
        { status: 400 }
      );
    }

    if (!type) {
      return NextResponse.json(
        { error: 'Order type is required' },
        { status: 400 }
      );
    }

    // Validate table if provided
    if (tableId) {
      const table = await db.diningTable.findFirst({ where: { id: tableId, businessId } });
      if (!table) {
        return NextResponse.json({ error: 'Table not found' }, { status: 404 });
      }
    }

    // Validate all menu items and calculate total
    const menuItemIds = items.map((item: { menuItemId: string }) => item.menuItemId);
    const menuItems = await db.menuItem.findMany({
      where: { id: { in: menuItemIds }, businessId },
    });

    const menuItemMap = new Map(menuItems.map((mi) => [mi.id, mi]));
    let totalAmount = 0;

    for (const item of items) {
      const menuItem = menuItemMap.get(item.menuItemId);
      if (!menuItem) {
        return NextResponse.json(
          { error: `Menu item with ID ${item.menuItemId} not found` },
          { status: 404 }
        );
      }
      if (!menuItem.isAvailable) {
        return NextResponse.json(
          { error: `Menu item "${menuItem.name}" is not available` },
          { status: 400 }
        );
      }
      totalAmount += Number(menuItem.price) * (item.quantity || 1);
    }

    // Generate unique order number
    const today = format(new Date(), 'yyyyMMdd');
    const orderCount = await db.order.count({
      where: {
        orderNumber: { startsWith: `ORD-${today}` },
        businessId,
      },
    });
    const orderNumber = `ORD-${today}-${String(orderCount + 1).padStart(4, '0')}`;

    // Create order with items in a transaction
    const order = await db.$transaction(async (tx) => {
      const createdOrder = await tx.order.create({
        data: {
          orderNumber,
          tableId: tableId ?? null,
          type,
          staffNote: staffNote ?? null,
          totalAmount,
          businessId,
          items: {
            create: items.map((item: { menuItemId: string; quantity: number; notes?: string }) => {
              const menuItem = menuItemMap.get(item.menuItemId)!;
              return {
                menuItemId: item.menuItemId,
                quantity: item.quantity || 1,
                price: menuItem.price,
                notes: item.notes ?? null,
              };
            }),
          },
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

      return createdOrder;
    });

    return NextResponse.json(order, { status: 201 });
  } catch (error) {
    console.error('Error creating order:', error);
    return NextResponse.json(
      { error: 'Failed to create order' },
      { status: 500 }
    );
  }
}