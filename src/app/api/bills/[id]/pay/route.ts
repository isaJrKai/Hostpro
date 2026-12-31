import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod/v4'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'

const paymentSchema = z.object({
  paymentMethod: z.enum(['CASH', 'ROOM_CHARGE']),
  paymentReference: z.string().trim().max(100).optional(),
}).strict()

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'RECEPTIONIST'])
  if (response) return response

  try {
    const { id } = await params
    const parsed = paymentSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid payment details. Card and mobile-money payments must be confirmed by the payment provider, not entered manually.', details: parsed.error.issues }, { status: 400 })
    }

    const { paymentMethod, paymentReference } = parsed.data
    if (paymentMethod === 'ROOM_CHARGE' && !paymentReference) {
      return NextResponse.json({ error: 'Enter the room folio reference' }, { status: 400 })
    }

    const existing = await db.bill.findFirst({
      where: { id, businessId: session!.businessId },
      select: { id: true, paymentStatus: true },
    })
    if (!existing) return NextResponse.json({ error: 'Bill not found' }, { status: 404 })
    if (existing.paymentStatus === 'PAID') {
      return NextResponse.json({ error: 'Bill is already paid' }, { status: 409 })
    }

    const updated = await db.bill.updateMany({
      where: {
        id,
        businessId: session!.businessId,
        paymentStatus: { in: ['UNPAID', 'PARTIAL'] },
      },
      data: {
        paymentMethod,
        paymentReference: paymentReference || null,
        paymentStatus: 'PAID',
        paidAt: new Date(),
        paidBy: session!.userId ?? session!.staffId ?? null,
      },
    })
    if (updated.count !== 1) {
      return NextResponse.json({ error: 'This bill has already been paid or changed' }, { status: 409 })
    }

    const bill = await db.bill.findFirst({
      where: { id, businessId: session!.businessId },
      include: { items: { orderBy: { createdAt: 'asc' } } },
    })
    return NextResponse.json(bill)
  } catch (error) {
    console.error('Error recording bill payment:', error)
    return NextResponse.json({ error: 'Failed to record payment' }, { status: 500 })
  }
}
