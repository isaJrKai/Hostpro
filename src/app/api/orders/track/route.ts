import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

/**
 * Public order tracking by unguessable token.
 *
 * Customers poll this endpoint with the token they received when placing
 * their order. It returns that order's status and items only — never other
 * customers' orders, delivery names, phones or addresses.
 */
export async function GET(request: NextRequest) {
  try {
    const token = new URL(request.url).searchParams.get('token');

    if (!token || token.length < 8 || token.length > 64) {
      return NextResponse.json(
        { error: 'A valid tracking token is required' },
        { status: 400 }
      );
    }

    const order = await db.order.findUnique({
      where: { trackingToken: token },
      select: {
        orderNumber: true,
        status: true,
        type: true,
        totalAmount: true,
        createdAt: true,
        items: {
          select: {
            quantity: true,
            price: true,
            menuItem: { select: { name: true } },
          },
        },
      },
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    return NextResponse.json({
      orderNumber: order.orderNumber,
      status: order.status,
      type: order.type,
      totalAmount: order.totalAmount,
      createdAt: order.createdAt,
      items: order.items.map((i) => ({
        name: i.menuItem.name,
        quantity: i.quantity,
        price: i.price,
      })),
    });
  } catch (error) {
    console.error('Error tracking order:', error);
    return NextResponse.json(
      { error: 'Failed to track order' },
      { status: 500 }
    );
  }
}
