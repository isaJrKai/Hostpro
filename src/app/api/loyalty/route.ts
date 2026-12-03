import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/api-auth'
import { checkRateLimit } from '@/lib/rate-limit'
import { z } from 'zod/v4'

const loyaltyRoles = ['OWNER', 'MANAGER', 'RECEPTIONIST', 'WAITER', 'BARTENDER']

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, loyaltyRoles)
    if (response) return response

    const { searchParams } = new URL(request.url)
    const phone = searchParams.get('phone')?.trim()
    if (!phone || phone.length < 5 || phone.length > 30) {
      return NextResponse.json({ error: 'A valid customer phone number is required' }, { status: 400 })
    }

    const rules = await db.loyaltyRule.findMany({
      where: { isActive: true, businessId: session.businessId },
      orderBy: { createdAt: 'desc' },
    })

    const punchCards = await Promise.all(
      rules.map(async (rule) => {
        const loyalty = await db.customerLoyalty.findFirst({
          where: { businessId: session.businessId, customerPhone: phone, ruleId: rule.id },
        })

        return {
          ruleId: rule.id,
          ruleName: rule.name,
          ruleDescription: rule.description,
          requiredStamps: rule.requiredStamps,
          rewardItemName: rule.rewardItemName,
          rewardItemDesc: rule.rewardItemDesc,
          stampsCount: loyalty?.stampsCount ?? 0,
          isComplete: loyalty ? loyalty.stampsCount >= rule.requiredStamps : false,
          redeemed: loyalty?.redeemed ?? false,
          loyaltyId: loyalty?.id ?? null,
        }
      })
    )

    return NextResponse.json({ phone, punchCards })
  } catch (error) {
    console.error('Loyalty fetch error:', error)
    return NextResponse.json({ error: 'Failed to fetch loyalty data' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, loyaltyRoles)
    if (response) return response

    const parsed = z.object({
      customerPhone: z.string().trim().min(5).max(30),
      ruleId: z.string().min(1).max(64),
      orderId: z.string().min(1).max(64),
    }).strict().safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: 'Customer phone, loyalty card and paid order are required' }, { status: 400 })
    }

    const { customerPhone, ruleId, orderId } = parsed.data
    const operatorId = session.staffId || session.userId || 'unknown'
    const stampAllowed = await checkRateLimit(
      `loyalty-stamp:${session.businessId}:${operatorId}:${customerPhone}`,
      8,
      60 * 1000,
    )
    if (!stampAllowed) {
      return NextResponse.json({ error: 'Too many stamps for this customer. Try again shortly.' }, { status: 429 })
    }

    const result = await db.$transaction(async (tx) => {
      const rule = await tx.loyaltyRule.findFirst({
        where: { id: ruleId, businessId: session.businessId, isActive: true },
        select: { id: true, requiredStamps: true, menuItemId: true, rewardItemName: true },
      })
      if (!rule) return { error: 'Active loyalty rule not found', status: 404 as const }

      const order = await tx.order.findFirst({
        where: {
          id: orderId,
          businessId: session.businessId,
          status: 'COMPLETED',
          bill: { is: { businessId: session.businessId, paymentStatus: 'PAID' } },
        },
        select: { id: true, items: { select: { menuItemId: true } } },
      })
      if (!order) {
        return {
          error: 'Choose a completed order with a bill recorded as paid in this venue',
          status: 409 as const,
        }
      }

      if (rule.menuItemId && !order.items.some((item) => item.menuItemId === rule.menuItemId)) {
        return { error: 'This card only earns stamps on an order containing its linked menu item', status: 400 as const }
      }

      const priorStamp = await tx.loyaltyStamp.findFirst({
        where: { businessId: session.businessId, orderId, ruleId },
        select: { id: true },
      })
      if (priorStamp) {
        return { error: 'This order has already earned a stamp on this card', status: 409 as const }
      }

      const loyalty = await tx.customerLoyalty.upsert({
        where: {
          businessId_customerPhone_ruleId: {
            businessId: session.businessId,
            customerPhone,
            ruleId,
          },
        },
        create: {
          businessId: session.businessId,
          customerPhone,
          ruleId,
          stampsCount: 0,
        },
        update: {},
      })

      if (loyalty.redeemed) {
        return { error: 'This punch card has already been redeemed. Start a new card.', status: 409 as const }
      }

      const updated = await tx.customerLoyalty.updateMany({
        where: {
          id: loyalty.id,
          businessId: session.businessId,
          customerPhone,
          ruleId,
          redeemed: false,
          stampsCount: { lt: rule.requiredStamps },
        },
        data: { stampsCount: { increment: 1 } },
      })
      if (updated.count !== 1) {
        return { error: 'This card is complete or changed. Refresh and try again.', status: 409 as const }
      }

      await tx.loyaltyStamp.create({
        data: {
          businessId: session.businessId,
          customerLoyaltyId: loyalty.id,
          ruleId,
          orderId,
          stampedBy: operatorId,
        },
      })

      const updatedCard = await tx.customerLoyalty.findFirst({
        where: { id: loyalty.id, businessId: session.businessId },
      })
      if (!updatedCard) throw new Error('LOYALTY_CARD_DISAPPEARED')

      return {
        loyalty: updatedCard,
        requiredStamps: rule.requiredStamps,
        rewardItemName: rule.rewardItemName,
      }
    })

    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status })
    }

    return NextResponse.json({
      ...result.loyalty,
      requiredStamps: result.requiredStamps,
      rewardItemName: result.rewardItemName,
      isComplete: result.loyalty.stampsCount >= result.requiredStamps,
    })
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
      return NextResponse.json({
        error: 'This order has already earned a stamp on this card, or the card changed concurrently. Refresh before retrying.',
      }, { status: 409 })
    }
    console.error('Loyalty stamp error:', error)
    return NextResponse.json({ error: 'Failed to stamp loyalty card' }, { status: 500 })
  }
}
