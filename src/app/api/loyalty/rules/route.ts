import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-auth'

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireAuth(request)
    if (response) return response

    const rules = await db.loyaltyRule.findMany({
      where: { businessId: session.businessId },
      orderBy: { createdAt: 'desc' },
      include: { customerLoyalty: true },
    })
    return NextResponse.json(rules)
  } catch (error) {
    console.error('Loyalty rules fetch error:', error)
    return NextResponse.json({ error: 'Failed to fetch loyalty rules' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireAuth(request)
    if (response) return response

    const body = await request.json()
    const { name, description, menuItemId, requiredStamps, rewardItemName, rewardItemDesc } = body

    if (!name || !rewardItemName) {
      return NextResponse.json({ error: 'Name and reward item name are required' }, { status: 400 })
    }

    const rule = await db.loyaltyRule.create({
      data: {
        businessId: session.businessId,
        name,
        description: description || null,
        menuItemId: menuItemId || null,
        requiredStamps: requiredStamps || 8,
        rewardItemName,
        rewardItemDesc: rewardItemDesc || null,
      },
    })
    return NextResponse.json(rule, { status: 201 })
  } catch (error) {
    console.error('Loyalty rule create error:', error)
    return NextResponse.json({ error: 'Failed to create loyalty rule' }, { status: 500 })
  }
}