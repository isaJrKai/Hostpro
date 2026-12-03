import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { resolveBusinessContext } from '@/lib/api-auth'
import { checkRateLimit, formatRateLimitRetryAfter, getClientIp } from '@/lib/rate-limit'

export async function GET(req: NextRequest) {
  const ctx = await resolveBusinessContext(req)
  if (ctx.response) return ctx.response

  const clientIp = getClientIp(req)
  if (!(await checkRateLimit(`loyalty-lookup:${clientIp}`, 20, 60 * 1000))) {
    return NextResponse.json({ error: 'Too many loyalty lookups. Try again shortly.' }, { status: 429, headers: { 'Retry-After': String(formatRateLimitRetryAfter(60 * 1000)) } })
  }

  const { searchParams } = new URL(req.url)
  const phone = searchParams.get('phone')

  if (!phone || phone.length < 5 || phone.length > 30) {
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
      ruleId: l.ruleId,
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