import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod/v4'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'

const updateBillSchema = z.object({
  guestName: z.string().trim().min(2).max(100).optional(),
  discount: z.number().finite().min(0).max(1_000_000).optional(),
}).strict()

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'ADMIN', 'RECEPTIONIST'])
  if (response) return response

  try {
    const { id } = await params
    const bill = await db.bill.findFirst({
      where: { id, businessId: session!.businessId },
      include: {
        items: { orderBy: { createdAt: 'asc' } },
        sourceOrder: { select: { id: true, orderNumber: true, type: true } },
      },
    })
    if (!bill) return NextResponse.json({ error: 'Bill not found' }, { status: 404 })
    return NextResponse.json(bill)
  } catch (error) {
    console.error('Error fetching bill:', error)
    return NextResponse.json({ error: 'Failed to fetch bill' }, { status: 500 })
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'ADMIN', 'RECEPTIONIST'])
  if (response) return response

  try {
    const { id } = await params
    const parsed = updateBillSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid bill update', details: parsed.error.issues }, { status: 400 })
    }

    const existing = await db.bill.findFirst({
      where: { id, businessId: session!.businessId },
      select: { id: true, guestName: true, subtotal: true, taxRate: true, discount: true, paymentStatus: true },
    })
    if (!existing) return NextResponse.json({ error: 'Bill not found' }, { status: 404 })
    if (existing.paymentStatus !== 'UNPAID') {
      return NextResponse.json({ error: 'Only unpaid bills can be edited' }, { status: 409 })
    }
    if (parsed.data.discount !== undefined && !['OWNER', 'MANAGER', 'ADMIN'].includes(session!.role)) {
      return NextResponse.json({ error: 'Only an owner or manager can change a bill discount' }, { status: 403 })
    }

    const subtotalCents = Math.round(Number(existing.subtotal) * 100)
    const taxCents = Math.round(subtotalCents * existing.taxRate)
    const discountCents = parsed.data.discount === undefined
      ? Math.round(Number(existing.discount) * 100)
      : Math.round(parsed.data.discount * 100)
    if (discountCents > subtotalCents + taxCents) {
      return NextResponse.json({ error: 'Discount cannot exceed the bill total' }, { status: 400 })
    }

    const updated = await db.bill.updateMany({
      where: { id, businessId: session!.businessId, paymentStatus: 'UNPAID' },
      data: {
        ...(parsed.data.guestName ? { guestName: parsed.data.guestName } : {}),
        discount: discountCents / 100,
        taxAmount: taxCents / 100,
        totalAmount: (subtotalCents + taxCents - discountCents) / 100,
      },
    })
    if (updated.count !== 1) {
      return NextResponse.json({ error: 'Bill changed while you were editing it. Reload and try again.' }, { status: 409 })
    }

    const bill = await db.bill.findFirst({
      where: { id, businessId: session!.businessId },
      include: { items: { orderBy: { createdAt: 'asc' } } },
    })
    return NextResponse.json(bill)
  } catch (error) {
    console.error('Error updating bill:', error)
    return NextResponse.json({ error: 'Failed to update bill' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'ADMIN'])
  if (response) return response

  try {
    const { id } = await params
    const deleted = await db.bill.deleteMany({
      where: { id, businessId: session!.businessId, paymentStatus: 'UNPAID' },
    })
    if (deleted.count !== 1) {
      const existing = await db.bill.findFirst({
        where: { id, businessId: session!.businessId },
        select: { paymentStatus: true },
      })
      if (!existing) return NextResponse.json({ error: 'Bill not found' }, { status: 404 })
      return NextResponse.json({ error: 'Only unpaid bills can be deleted' }, { status: 409 })
    }
    return NextResponse.json({ message: 'Bill deleted successfully' })
  } catch (error) {
    console.error('Error deleting bill:', error)
    return NextResponse.json({ error: 'Failed to delete bill' }, { status: 500 })
  }
}
