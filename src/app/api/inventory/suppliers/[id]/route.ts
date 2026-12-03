import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'

const updateSupplierSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  contactName: z.string().trim().max(120).nullable().optional(),
  email: z.string().trim().email().max(200).nullable().optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  isActive: z.boolean().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, { message: 'At least one supplier field is required' })

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER'])
    if (response) return response

    const { id } = await params

    const existing = await db.supplier.findFirst({
      where: { id, businessId: session.businessId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Supplier not found' }, { status: 404 })
    }

    const parsed = updateSupplierSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid supplier details', details: parsed.error.issues }, { status: 400 })

    const supplierUpdate = await db.supplier.updateMany({
      where: { id, businessId: session.businessId },
      data: parsed.data,
    })
    if (supplierUpdate.count !== 1) return NextResponse.json({ error: 'Supplier changed. Reload and try again.' }, { status: 409 })
    const supplier = await db.supplier.findFirst({ where: { id, businessId: session.businessId } })
    if (!supplier) return NextResponse.json({ error: 'Supplier not found' }, { status: 404 })

    return NextResponse.json(supplier)
  } catch (error) {
    console.error('Error updating supplier:', error)
    return NextResponse.json({ error: 'Failed to update supplier' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER'])
    if (response) return response

    const { id } = await params

    const existing = await db.supplier.findFirst({
      where: { id, businessId: session.businessId },
      include: {
        _count: { select: { items: true, movements: true } },
      },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Supplier not found' }, { status: 404 })
    }

    // If supplier has items or movements, soft delete
    if (existing._count.items > 0 || existing._count.movements > 0) {
      const updated = await db.supplier.updateMany({
        where: { id, businessId: session.businessId },
        data: { isActive: false },
      })
      if (updated.count !== 1) return NextResponse.json({ error: 'Supplier changed. Reload and try again.' }, { status: 409 })
      const supplier = await db.supplier.findFirst({ where: { id, businessId: session.businessId } })
      return NextResponse.json(supplier)
    }

    // No references — hard delete
    const deleted = await db.supplier.deleteMany({ where: { id, businessId: session.businessId } })
    if (deleted.count !== 1) return NextResponse.json({ error: 'Supplier not found or changed' }, { status: 404 })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error deleting supplier:', error)
    return NextResponse.json({ error: 'Failed to delete supplier' }, { status: 500 })
  }
}