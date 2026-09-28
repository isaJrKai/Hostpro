import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { resolveBusinessContext } from '@/lib/api-auth'

export async function GET(req: NextRequest) {
  const ctx = await resolveBusinessContext(req)
  if (ctx.response) return ctx.response

  const { searchParams } = new URL(req.url)
  const phone = searchParams.get('phone')

  if (!phone) {
    return NextResponse.json({ error: 'Phone parameter is required' }, { status: 400 })
  }

  const allLoyalties = await db.customerLoyalty.findMany({
    where: { customerPhone: phone, rule: { businessId: ctx.businessId! } },
    include: { rule: true },
    orderBy: { updatedAt: 'desc' },
  })

  const totalCards = allLoyalties.length
  const totalStamps = allLoyalties.reduce((sum, l) => sum + l.stampsCount, 0)
  const redeemedCount = allLoyalties.filter((l) => l.redeemed).length
  const activeCards = allLoyalties.filter((l) => !l.redeemed)
  const completCards = activeCards.filter((l) => {
    return l.stampsCount >= l.rule.requiredStamps
  })

  return NextResponse.json({
    phone,
    totalCards,
    totalStamps,
    redeemedCount,
    activeCards: activeCards.length,
    readyToRedeem: completCards.length,
    loyalties: allLoyalties.map((l) => ({
      id: l.id,
      ruleName: l.rule.name,
      stampsCount: l.stampsCount,
      requiredStamps: l.rule.requiredStamps,
      rewardItemName: l.rule.rewardItemName,
      redeemed: l.redeemed,
      isComplete: l.stampsCount >= l.rule.requiredStamps,
      updatedAt: l.updatedAt,
    })),
  })
}