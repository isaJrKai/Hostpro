import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/api-auth';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireAuth(request);
  if (response) return response;

  try {
    const { id } = await params;
    const body = await request.json();
    const { paymentMethod } = body;

    if (!paymentMethod) {
      return NextResponse.json(
        { error: 'Payment method is required' },
        { status: 400 }
      );
    }

    const validMethods = ['CASH', 'CARD', 'MOBILE', 'ROOM_CHARGE'];
    if (!validMethods.includes(paymentMethod)) {
      return NextResponse.json(
        { error: `Invalid payment method. Must be one of: ${validMethods.join(', ')}` },
        { status: 400 }
      );
    }

    const existingBill = await db.bill.findFirst({ where: { id, businessId: session.businessId } });
    if (!existingBill) {
      return NextResponse.json({ error: 'Bill not found' }, { status: 404 });
    }

    if (existingBill.paymentStatus === 'PAID') {
      return NextResponse.json(
        { error: 'Bill is already paid' },
        { status: 400 }
      );
    }

    const bill = await db.bill.update({
      where: { id },
      data: {
        paymentMethod,
        paymentStatus: 'PAID',
      },
      include: {
        items: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    return NextResponse.json(bill);
  } catch (error) {
    console.error('Error paying bill:', error);
    return NextResponse.json(
      { error: 'Failed to pay bill' },
      { status: 500 }
    );
  }
}