import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'


const updateLoyaltyRuleSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  menuItemId: z.string().min(1).max(64).nullable().optional(),
  requiredStamps: z.number().int().min(2).max(100).optional(),
  rewardItemName: z.string().trim().min(1).max(120).optional(),
  rewardItemDesc: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, { message: 'At least one loyalty rule field is required' })

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER'])
    if (response) return response

    const { id } = await params
    const parsed = updateLoyaltyRuleSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid loyalty rule', details: parsed.error.issues }, { status: 400 })
    if (parsed.data.menuItemId) {
      const menuItem = await db.menuItem.findFirst({ where: { id: parsed.data.menuItemId, businessId: session.businessId }, select: { id: true } })
      if (!menuItem) return NextResponse.json({ error: 'Menu item not found in this venue' }, { status: 404 })
    }

    const existing = await db.loyaltyRule.findFirst({ where: { id, businessId: session.businessId } })
    if (!existing) {
      return NextResponse.json({ error: 'Rule not found' }, { status: 404 })
    }

    const updated = await db.loyaltyRule.updateMany({
      where: { id, businessId: session.businessId },
      data: parsed.data,
    })
    if (updated.count !== 1) return NextResponse.json({ error: 'Loyalty rule changed. Reload and try again.' }, { status: 409 })
    const rule = await db.loyaltyRule.findFirst({ where: { id, businessId: session.businessId } })
    if (!rule) return NextResponse.json({ error: 'Rule not found' }, { status: 404 })
    return NextResponse.json(rule)
  } catch (error) {
    console.error('Loyalty rule update error:', error)
    return NextResponse.json({ error: 'Failed to update loyalty rule' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER'])
    if (response) return response

    const { id } = await params
    const deleted = await db.$transaction(async (tx) => {
      const [stampHistory, issuedCards] = await Promise.all([
        tx.loyaltyStamp.count({ where: { ruleId: id, businessId: session.businessId } }),
        tx.customerLoyalty.count({
          where: { ruleId: id, businessId: session.businessId, stampsCount: { gt: 0 } },
        }),
      ])
      if (stampHistory > 0 || issuedCards > 0) return { count: 0, hasHistory: true }

      await tx.customerLoyalty.deleteMany({ where: { ruleId: id, businessId: session.businessId } })
      const result = await tx.loyaltyRule.deleteMany({ where: { id, businessId: session.businessId } })
      return { count: result.count, hasHistory: false }
    })
    if (deleted.hasHistory) {
      return NextResponse.json({
        error: 'This card has earned stamps and its audit history must be preserved. Pause it instead of deleting it.',
      }, { status: 409 })
    }
    if (deleted.count !== 1) return NextResponse.json({ error: 'Rule not found or changed' }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2003') {
      return NextResponse.json({
        error: 'This card has stamp history and cannot be deleted. Pause it to preserve the audit trail.',
      }, { status: 409 })
    }
    console.error('Loyalty rule delete error:', error)
    return NextResponse.json({ error: 'Failed to delete loyalty rule' }, { status: 500 })
  }
}