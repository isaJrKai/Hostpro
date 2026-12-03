import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'


const updateStaffSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().max(200).or(z.literal('')).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  role: z.enum(['MANAGER', 'RECEPTIONIST', 'BARTENDER', 'SERVER', 'CHEF', 'HOUSEKEEPER', 'MAINTENANCE']).optional(),
  department: z.enum(['MANAGEMENT', 'FRONT_DESK', 'BAR', 'RESTAURANT', 'KITCHEN', 'HOUSEKEEPING', 'MAINTENANCE', 'GENERAL']).optional(),
  status: z.enum(['ACTIVE', 'ON_LEAVE', 'INACTIVE']).optional(),
  hireDate: z.string().optional(),
  hourlyRate: z.number().finite().min(0).nullable().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, { message: 'At least one staff field is required' });

const STAFF_FIELDS = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  department: true,
  status: true,
  hireDate: true,
  hourlyRate: true,
  staffCode: true,
  businessId: true,
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const { id } = await params
    const staff = await db.staff.findUnique({
      where: { id, businessId: session.businessId },
      select: STAFF_FIELDS,
    })

    if (!staff) {
      return NextResponse.json({ error: 'Staff member not found' }, { status: 404 })
    }

    return NextResponse.json(staff)
  } catch (error) {
    console.error('Error fetching staff member:', error)
    return NextResponse.json({ error: 'Failed to fetch staff member' }, { status: 500 })
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const { id } = await params
    const parsed = updateStaffSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Invalid staff details', details: parsed.error.issues }, { status: 400 })
    const { name, email, phone, role, department, status, hireDate, hourlyRate } = parsed.data

    const existingStaff = await db.staff.findFirst({ where: { id, businessId: session.businessId } })
    if (!existingStaff) {
      return NextResponse.json({ error: 'Staff member not found' }, { status: 404 })
    }
    if ((existingStaff.role === 'MANAGER' || role === 'MANAGER') && session.role !== 'OWNER') {
      return NextResponse.json({ error: 'Only the venue owner can manage manager-level staff accounts' }, { status: 403 })
    }

    // Check for duplicate email if changed (scoped to business)
    if (email && email !== existingStaff.email) {
      const duplicateEmail = await db.staff.findFirst({
        where: { businessId: session.businessId, email, id: { not: id } },
      })
      if (duplicateEmail) {
        return NextResponse.json({ error: 'A staff member with this email already exists' }, { status: 409 })
      }
    }

    const data = {
      ...(name !== undefined && { name }),
      ...(email !== undefined && { email: email || null }),
      ...(phone !== undefined && { phone }),
      ...(role !== undefined && { role }),
      ...(department !== undefined && { department }),
      ...(status !== undefined && { status }),
      ...(hireDate ? { hireDate: new Date(hireDate) } : {}),
      ...(hourlyRate !== undefined && { hourlyRate }),
    }
    if (hireDate && Number.isNaN(new Date(hireDate).getTime())) {
      return NextResponse.json({ error: 'Hire date is invalid' }, { status: 400 })
    }
    const updated = await db.staff.updateMany({ where: { id, businessId: session.businessId }, data })
    if (updated.count !== 1) return NextResponse.json({ error: 'Staff member changed. Reload and try again.' }, { status: 409 })
    const staff = await db.staff.findFirst({ where: { id, businessId: session.businessId }, select: STAFF_FIELDS })
    if (!staff) return NextResponse.json({ error: 'Staff member not found' }, { status: 404 })

    return NextResponse.json(staff)
  } catch (error) {
    console.error('Error updating staff member:', error)
    return NextResponse.json({ error: 'Failed to update staff member' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const { id } = await params
    const deleted = await db.staff.deleteMany({ where: { id, businessId: session.businessId } })
    if (deleted.count !== 1) return NextResponse.json({ error: 'Staff member not found' }, { status: 404 })
    return NextResponse.json({ message: 'Staff member deleted successfully' })
  } catch (error) {
    console.error('Error deleting staff member:', error)
    return NextResponse.json({ error: 'Failed to delete staff member' }, { status: 500 })
  }
}