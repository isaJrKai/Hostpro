import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'RECEPTIONIST', 'WAITER', 'BARTENDER'])
    if (response) return response

    const parsed = z.object({
      customerPhone: z.string().trim().min(5).max(30),
      ruleId: z.string().min(1).max(64),
    }).strict().safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Phone and rule ID are required' }, { status: 400 })
    const { customerPhone, ruleId } = parsed.data

    const rule = await db.loyaltyRule.findFirst({ where: { id: ruleId, businessId: session.businessId } })
    if (!rule) {
      return NextResponse.json({ error: 'Rule not found' }, { status: 404 })
    }

    const loyalty = await db.customerLoyalty.findFirst({
      where: { customerPhone, ruleId, businessId: session.businessId },
    })

    if (!loyalty) {
      return NextResponse.json({ error: 'No punch card found for this customer and rule' }, { status: 404 })
    }

    if (loyalty.redeemed) {
      return NextResponse.json({ error: 'Already redeemed' }, { status: 400 })
    }

    if (loyalty.stampsCount < rule.requiredStamps) {
      return NextResponse.json({ error: 'Not enough stamps to redeem' }, { status: 400 })
    }

    const updated = await db.customerLoyalty.updateMany({
      where: {
        id: loyalty.id,
        businessId: session.businessId,
        ruleId,
        customerPhone,
        redeemed: false,
        stampsCount: { gte: rule.requiredStamps },
      },
      data: { redeemed: true },
    })
    if (updated.count !== 1) return NextResponse.json({ error: 'This reward was already redeemed or the card changed' }, { status: 409 })
    const redeemedCard = await db.customerLoyalty.findFirst({
      where: { id: loyalty.id, businessId: session.businessId },
    })
    if (!redeemedCard) return NextResponse.json({ error: 'Loyalty card not found' }, { status: 404 })

    return NextResponse.json({
      ...redeemedCard,
      rewardItemName: rule.rewardItemName,
    })
  } catch (error) {
    console.error('Loyalty redeem error:', error)
    return NextResponse.json({ error: 'Failed to redeem loyalty reward' }, { status: 500 })
  }
}