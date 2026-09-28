import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/api-auth';
import { format } from 'date-fns';

export async function GET(request: NextRequest) {
  const { session, response } = await requireAuth(request);
  if (response) return response;

  try {
    const bills = await db.bill.findMany({
      where: { businessId: session.businessId },
      include: {
        items: {
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(bills);
  } catch (error) {
    console.error('Error fetching bills:', error);
    return NextResponse.json(
      { error: 'Failed to fetch bills' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const { session, response } = await requireAuth(request);
  if (response) return response;

  try {
    const body = await request.json();
    const { type, guestName, items, discount, taxRate } = body;

    if (!type || !guestName || !items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: 'Type, guest name, and at least one item are required' },
        { status: 400 }
      );
    }

    // Calculate subtotal
    let subtotal = 0;
    const billItems = items.map((item: { description: string; quantity: number; unitPrice: number }) => {
      const itemTotal = item.quantity * item.unitPrice;
      subtotal += itemTotal;
      return {
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        total: itemTotal,
      };
    });

    const effectiveTaxRate = taxRate !== undefined ? parseFloat(taxRate) : 0.1;
    const effectiveDiscount = discount !== undefined ? parseFloat(discount) : 0;
    const taxAmount = subtotal * effectiveTaxRate;
    const totalAmount = subtotal + taxAmount - effectiveDiscount;

    // Generate unique bill number
    const today = format(new Date(), 'yyyyMMdd');
    const billCount = await db.bill.count({
      where: {
        businessId: session.businessId,
        billNumber: { startsWith: `BIL-${today}` },
      },
    });
    const billNumber = `BIL-${today}-${String(billCount + 1).padStart(4, '0')}`;

    const bill = await db.bill.create({
      data: {
        businessId: session.businessId,
        billNumber,
        type,
        guestName,
        subtotal,
        taxRate: effectiveTaxRate,
        taxAmount,
        discount: effectiveDiscount,
        totalAmount,
        items: {
          create: billItems,
        },
      },
      include: {
        items: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    return NextResponse.json(bill, { status: 201 });
  } catch (error) {
    console.error('Error creating bill:', error);
    return NextResponse.json(
      { error: 'Failed to create bill' },
      { status: 500 }
    );
  }
}