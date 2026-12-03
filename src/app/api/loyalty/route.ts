import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/api-auth'
import { checkRateLimit } from '@/lib/rate-limit'
import { z } from 'zod/v4'

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'RECEPTIONIST', 'WAITER', 'BARTENDER'])
    if (response) return response

    const { searchParams } = new URL(request.url)
    const phone = searchParams.get('phone')

    if (!phone) {
      return NextResponse.json({ error: 'Phone parameter is required' }, { status: 400 })
    }

    const rules = await db.loyaltyRule.findMany({
      where: { isActive: true, businessId: session.businessId },
      orderBy: { createdAt: 'desc' },
    })

    const punchCards = await Promise.all(
      rules.map(async (rule) => {
        let loyalty = await db.customerLoyalty.findFirst({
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
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'RECEPTIONIST', 'WAITER', 'BARTENDER'])
    if (response) return response

    const parsed = z.object({
      customerPhone: z.string().trim().min(5).max(30),
      ruleId: z.string().min(1).max(64),
      menuItemId: z.string().min(1).max(64).nullable().optional(),
    }).strict().safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: 'Phone and rule ID are required' }, { status: 400 })
    }

    const { customerPhone, ruleId, menuItemId } = parsed.data
    const rule = await db.loyaltyRule.findFirst({
      where: { id: ruleId, businessId: session.businessId, isActive: true },
    })
    if (!rule) return NextResponse.json({ error: 'Active loyalty rule not found' }, { status: 404 })

    if (rule.menuItemId && menuItemId !== rule.menuItemId) {
      return NextResponse.json({ error: 'This reward requires the linked menu item' }, { status: 400 })
    }
    if (menuItemId) {
      const item = await db.menuItem.findFirst({
        where: { id: menuItemId, businessId: session.businessId, isAvailable: true },
        select: { id: true },
      })
      if (!item) return NextResponse.json({ error: 'Menu item is not available in this venue' }, { status: 404 })
    }

    const operatorId = session.staffId || session.userId || 'unknown'
    const stampAllowed = await checkRateLimit(
      `loyalty-stamp:${session.businessId}:${operatorId}:${customerPhone}`,
      8,
      60 * 1000,
    )
    if (!stampAllowed) {
      return NextResponse.json({ error: 'Too many stamps for this customer. Try again shortly.' }, { status: 429 })
    }

    const existing = await db.customerLoyalty.findFirst({
      where: { businessId: session.businessId, customerPhone, ruleId },
    })

    if (existing?.redeemed) {
      return NextResponse.json({ error: 'This punch card has already been redeemed. Start a new card.' }, { status: 400 })
    }
    if (existing && existing.stampsCount >= rule.requiredStamps) {
      return NextResponse.json({ error: 'This card is complete and ready to redeem' }, { status: 409 })
    }

    let loyalty
    if (existing) {
      const updated = await db.customerLoyalty.updateMany({
        where: {
          id: existing.id,
          businessId: session.businessId,
          customerPhone,
          ruleId,
          redeemed: false,
          stampsCount: { lt: rule.requiredStamps },
        },
        data: { stampsCount: { increment: 1 } },
      })
      if (updated.count !== 1) {
        return NextResponse.json({ error: 'This card changed. Refresh and try again.' }, { status: 409 })
      }
      loyalty = await db.customerLoyalty.findFirst({
        where: { id: existing.id, businessId: session.businessId },
      })
    } else {
      try {
        loyalty = await db.customerLoyalty.create({
          data: { customerPhone, ruleId, businessId: session.businessId, stampsCount: 1 },
        })
      } catch (error) {
        if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
          return NextResponse.json({ error: 'This customer card was just created. Refresh and try again.' }, { status: 409 })
        }
        throw error
      }
    }

    if (!loyalty) return NextResponse.json({ error: 'Unable to update loyalty card' }, { status: 500 })
    return NextResponse.json({
      ...loyalty,
      requiredStamps: rule.requiredStamps,
      rewardItemName: rule.rewardItemName,
      isComplete: loyalty.stampsCount >= rule.requiredStamps,
    })
  } catch (error) {
    console.error('Loyalty stamp error:', error)
    return NextResponse.json({ error: 'Failed to stamp loyalty card' }, { status: 500 })
  }
}
