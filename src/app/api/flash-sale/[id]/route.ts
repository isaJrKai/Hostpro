import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const { id } = await params
    const body = await request.json()

    const existing = await db.flashSale.findFirst({ where: { id, businessId: session.businessId } })
    if (!existing) {
      return NextResponse.json({ error: 'Flash sale not found' }, { status: 404 })
    }

    const sale = await db.flashSale.update({
      where: { id },
      data: {
        ...(body.title !== undefined && { title: body.title }),
        ...(body.discount !== undefined && { discount: parseFloat(body.discount) }),
        ...(body.categories !== undefined && { categories: JSON.stringify(body.categories) }),
        ...(body.sponsorText !== undefined && { sponsorText: body.sponsorText }),
        ...(body.startsAt !== undefined && { startsAt: new Date(body.startsAt) }),
        ...(body.endsAt !== undefined && { endsAt: new Date(body.endsAt) }),
        ...(body.isActive !== undefined && { isActive: body.isActive }),
      },
    })
    return NextResponse.json(sale)
  } catch (error) {
    console.error('Error updating flash sale:', error)
    return NextResponse.json({ error: 'Failed to update flash sale' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const { id } = await params
    const existing = await db.flashSale.findFirst({ where: { id, businessId: session.businessId } })
    if (!existing) {
      return NextResponse.json({ error: 'Flash sale not found' }, { status: 404 })
    }
    await db.flashSale.delete({ where: { id } })
    return NextResponse.json({ message: 'Flash sale deleted' })
  } catch (error) {
    console.error('Error deleting flash sale:', error)
    return NextResponse.json({ error: 'Failed to delete flash sale' }, { status: 500 })
  }
}