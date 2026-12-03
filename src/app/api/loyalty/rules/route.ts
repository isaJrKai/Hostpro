import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'


const createLoyaltyRuleSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).nullable().optional(),
  menuItemId: z.string().min(1).max(64).nullable().optional(),
  requiredStamps: z.number().int().min(2).max(100).default(8),
  rewardItemName: z.string().trim().min(1).max(120),
  rewardItemDesc: z.string().trim().max(500).nullable().optional(),
}).strict()

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER'])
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
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER'])
    if (response) return response

    const parsed = createLoyaltyRuleSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid loyalty rule', details: parsed.error.issues }, { status: 400 })
    const { name, description, menuItemId, requiredStamps, rewardItemName, rewardItemDesc } = parsed.data
    if (menuItemId) {
      const menuItem = await db.menuItem.findFirst({ where: { id: menuItemId, businessId: session.businessId }, select: { id: true } })
      if (!menuItem) return NextResponse.json({ error: 'Menu item not found in this venue' }, { status: 404 })
    }

    const rule = await db.loyaltyRule.create({
      data: {
        businessId: session.businessId,
        name,
        description: description || null,
        menuItemId: menuItemId || null,
        requiredStamps,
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