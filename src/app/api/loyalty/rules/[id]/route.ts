import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-auth'

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session, response } = await requireAuth(request)
    if (response) return response

    const { id } = await params
    const body = await request.json()
    const { name, description, menuItemId, requiredStamps, rewardItemName, rewardItemDesc, isActive } = body

    const existing = await db.loyaltyRule.findFirst({ where: { id, businessId: session.businessId } })
    if (!existing) {
      return NextResponse.json({ error: 'Rule not found' }, { status: 404 })
    }

    const rule = await db.loyaltyRule.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(menuItemId !== undefined && { menuItemId }),
        ...(requiredStamps !== undefined && { requiredStamps }),
        ...(rewardItemName !== undefined && { rewardItemName }),
        ...(rewardItemDesc !== undefined && { rewardItemDesc }),
        ...(isActive !== undefined && { isActive }),
      },
    })
    return NextResponse.json(rule)
  } catch (error) {
    console.error('Loyalty rule update error:', error)
    return NextResponse.json({ error: 'Failed to update loyalty rule' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session, response } = await requireAuth(request)
    if (response) return response

    const { id } = await params
    const existing = await db.loyaltyRule.findFirst({ where: { id, businessId: session.businessId } })
    if (!existing) {
      return NextResponse.json({ error: 'Rule not found' }, { status: 404 })
    }
    await db.customerLoyalty.deleteMany({ where: { ruleId: id } })
    await db.loyaltyRule.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Loyalty rule delete error:', error)
    return NextResponse.json({ error: 'Failed to delete loyalty rule' }, { status: 500 })
  }
}