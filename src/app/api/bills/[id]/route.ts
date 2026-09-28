import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/api-auth';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireAuth(request);
  if (response) return response;

  try {
    const { id } = await params;
    const bill = await db.bill.findFirst({
      where: { id, businessId: session.businessId },
      include: {
        items: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!bill) {
      return NextResponse.json({ error: 'Bill not found' }, { status: 404 });
    }

    return NextResponse.json(bill);
  } catch (error) {
    console.error('Error fetching bill:', error);
    return NextResponse.json(
      { error: 'Failed to fetch bill' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireAuth(request);
  if (response) return response;

  try {
    const { id } = await params;
    const body = await request.json();
    const { type, guestName, discount, taxRate } = body;

    const existingBill = await db.bill.findFirst({
      where: { id, businessId: session.businessId },
      include: { items: true },
    });
    if (!existingBill) {
      return NextResponse.json({ error: 'Bill not found' }, { status: 404 });
    }

    // Recalculate if discount or taxRate changed
    const updateData: Record<string, unknown> = {};
    if (type) updateData.type = type;
    if (guestName) updateData.guestName = guestName;

    const newDiscount = discount !== undefined ? parseFloat(discount) : Number(existingBill.discount);
    const newTaxRate = taxRate !== undefined ? parseFloat(taxRate) : existingBill.taxRate;

    if (discount !== undefined) updateData.discount = newDiscount;
    if (taxRate !== undefined) updateData.taxRate = newTaxRate;

    // Recalculate tax and total (convert Decimal fields to number for arithmetic)
    const subtotal = Number(existingBill.subtotal);
    const taxAmount = subtotal * newTaxRate;
    const totalAmount = subtotal + taxAmount - newDiscount;
    updateData.taxAmount = taxAmount;
    updateData.totalAmount = totalAmount;

    const bill = await db.bill.update({
      where: { id },
      data: updateData,
      include: {
        items: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    return NextResponse.json(bill);
  } catch (error) {
    console.error('Error updating bill:', error);
    return NextResponse.json(
      { error: 'Failed to update bill' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireAuth(request);
  if (response) return response;

  try {
    const { id } = await params;
    const existingBill = await db.bill.findFirst({ where: { id, businessId: session.businessId } });
    if (!existingBill) {
      return NextResponse.json({ error: 'Bill not found' }, { status: 404 });
    }

    if (existingBill.paymentStatus === 'PAID') {
      return NextResponse.json(
        { error: 'Cannot delete a paid bill' },
        { status: 400 }
      );
    }

    await db.billItem.deleteMany({ where: { billId: id } });
    await db.bill.delete({ where: { id } });
    return NextResponse.json({ message: 'Bill deleted successfully' });
  } catch (error) {
    console.error('Error deleting bill:', error);
    return NextResponse.json(
      { error: 'Failed to delete bill' },
      { status: 500 }
    );
  }
}