import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/api-auth'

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

    const body = await request.json()
    const { customerPhone, ruleId, menuItemId } = body

    if (!customerPhone || !ruleId) {
      return NextResponse.json({ error: 'Phone and rule ID are required' }, { status: 400 })
    }

    const rule = await db.loyaltyRule.findFirst({ where: { id: ruleId, businessId: session.businessId } })
    if (!rule) {
      return NextResponse.json({ error: 'Rule not found' }, { status: 404 })
    }

    let loyalty = await db.customerLoyalty.findFirst({
      where: { businessId: session.businessId, customerPhone, ruleId },
    })

    if (loyalty) {
      if (loyalty.redeemed) {
        return NextResponse.json({ error: 'This punch card has already been redeemed. Start a new one.' }, { status: 400 })
      }
      loyalty = await db.customerLoyalty.update({
        where: { id: loyalty.id },
        data: { stampsCount: { increment: 1 } },
      })
    } else {
      loyalty = await db.customerLoyalty.create({
        data: { customerPhone, ruleId, businessId: session.businessId, stampsCount: 1 },
      })
    }

    const isComplete = loyalty.stampsCount >= rule.requiredStamps

    return NextResponse.json({
      ...loyalty,
      requiredStamps: rule.requiredStamps,
      rewardItemName: rule.rewardItemName,
      isComplete,
    })
  } catch (error) {
    console.error('Loyalty stamp error:', error)
    return NextResponse.json({ error: 'Failed to stamp loyalty card' }, { status: 500 })
  }
}