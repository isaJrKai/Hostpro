import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-auth'

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireAuth(request)
    if (response) return response

    const body = await request.json()
    const { customerPhone, ruleId } = body

    if (!customerPhone || !ruleId) {
      return NextResponse.json({ error: 'Phone and rule ID are required' }, { status: 400 })
    }

    const rule = await db.loyaltyRule.findFirst({ where: { id: ruleId, businessId: session.businessId } })
    if (!rule) {
      return NextResponse.json({ error: 'Rule not found' }, { status: 404 })
    }

    const loyalty = await db.customerLoyalty.findFirst({
      where: { customerPhone, ruleId },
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

    const updated = await db.customerLoyalty.update({
      where: { id: loyalty.id },
      data: { redeemed: true },
    })

    return NextResponse.json({
      ...updated,
      rewardItemName: rule.rewardItemName,
    })
  } catch (error) {
    console.error('Loyalty redeem error:', error)
    return NextResponse.json({ error: 'Failed to redeem loyalty reward' }, { status: 500 })
  }
}