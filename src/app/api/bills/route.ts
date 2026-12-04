import { randomBytes } from 'crypto'
import { format } from 'date-fns'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod/v4'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'

const createBillSchema = z.object({
  orderId: z.string().min(1).max(64),
  guestName: z.string().trim().min(2).max(100),
  discount: z.number().finite().min(0).max(1_000_000).default(0),
}).strict()

const toCents = (value: unknown) => Math.round(Number(value) * 100)
const fromCents = (value: number) => Number((value / 100).toFixed(2))

function getTaxRate(value: string | undefined): number {
  const parsed = Number(value ?? '0.1')
  if (!Number.isFinite(parsed) || parsed < 0) return 0.1
  const normalized = parsed > 1 ? parsed / 100 : parsed
  return normalized <= 1 ? normalized : 0.1
}

export async function GET(request: NextRequest) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'ADMIN', 'RECEPTIONIST'])
  if (response) return response

  try {
    const bills = await db.bill.findMany({
      where: { businessId: session!.businessId },
      include: {
        items: { orderBy: { createdAt: 'asc' } },
        sourceOrder: { select: { id: true, orderNumber: true, type: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    })
    return NextResponse.json(bills)
  } catch (error) {
    console.error('Error fetching bills:', error)
    return NextResponse.json({ error: 'Failed to fetch bills' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN', 'ADMIN', 'RECEPTIONIST'])
  if (response) return response

  try {
    const parsed = createBillSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid bill details', details: parsed.error.issues }, { status: 400 })
    }

    const { orderId, guestName, discount } = parsed.data
    const discountCents = toCents(discount)
    if (discountCents > 0 && !['OWNER', 'MANAGER', 'ADMIN'].includes(session!.role)) {
      return NextResponse.json({ error: 'Only an owner or manager can apply a bill discount' }, { status: 403 })
    }

    const order = await db.order.findFirst({
      where: { id: orderId, businessId: session!.businessId, status: { not: 'CANCELLED' } },
      select: {
        id: true,
        orderNumber: true,
        type: true,
        items: {
          select: {
            quantity: true,
            price: true,
            menuItem: { select: { name: true } },
          },
        },
      },
    })
    if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    if (order.items.length === 0) return NextResponse.json({ error: 'An empty order cannot be billed' }, { status: 400 })

    const existingBill = await db.bill.findUnique({
      where: { sourceOrderId: order.id },
      select: { id: true, billNumber: true },
    })
    if (existingBill) {
      return NextResponse.json({ error: 'This order already has a bill', bill: existingBill }, { status: 409 })
    }

    const taxSetting = await db.systemSetting.findUnique({
      where: { businessId_key: { businessId: session!.businessId, key: 'defaultTaxRate' } },
      select: { value: true },
    })
    const taxRate = getTaxRate(taxSetting?.value)
    const billItems = order.items.map((item) => {
      const unitCents = toCents(item.price)
      return {
        description: item.menuItem.name,
        quantity: item.quantity,
        unitPrice: fromCents(unitCents),
        total: fromCents(unitCents * item.quantity),
        totalCents: unitCents * item.quantity,
      }
    })
    const subtotalCents = billItems.reduce((sum, item) => sum + item.totalCents, 0)
    const taxCents = Math.round(subtotalCents * taxRate)
    if (discountCents > subtotalCents + taxCents) {
      return NextResponse.json({ error: 'Discount cannot exceed the bill total' }, { status: 400 })
    }

    const today = format(new Date(), 'yyyyMMdd')
    const billNumber = `BIL-${today}-${randomBytes(4).toString('hex').toUpperCase()}`
    const bill = await db.bill.create({
      data: {
        businessId: session!.businessId,
        sourceOrderId: order.id,
        billNumber,
        type: order.type === 'BAR' ? 'BAR' : 'RESTAURANT',
        guestName,
        subtotal: fromCents(subtotalCents),
        taxRate,
        taxAmount: fromCents(taxCents),
        discount: fromCents(discountCents),
        totalAmount: fromCents(subtotalCents + taxCents - discountCents),
        items: {
          create: billItems.map(({ totalCents: _totalCents, ...item }) => item),
        },
      },
      include: {
        items: { orderBy: { createdAt: 'asc' } },
        sourceOrder: { select: { id: true, orderNumber: true, type: true } },
      },
    })

    return NextResponse.json(bill, { status: 201 })
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
      return NextResponse.json({ error: 'This order already has a bill' }, { status: 409 })
    }
    console.error('Error creating bill:', error)
    return NextResponse.json({ error: 'Failed to create bill' }, { status: 500 })
  }
}
