import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/api-auth'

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
    const body = await request.json()
    const { name, email, phone, role, department, status, hireDate, hourlyRate } = body

    const existingStaff = await db.staff.findUnique({ where: { id } })
    if (!existingStaff || existingStaff.businessId !== session.businessId) {
      return NextResponse.json({ error: 'Staff member not found' }, { status: 404 })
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

    const staff = await db.staff.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(email !== undefined && { email }),
        ...(phone !== undefined && { phone }),
        ...(role && { role }),
        ...(department && { department }),
        ...(status && { status }),
        ...(hireDate && { hireDate: new Date(hireDate) }),
        ...(hourlyRate !== undefined && { hourlyRate: typeof hourlyRate === 'number' ? hourlyRate : parseFloat(hourlyRate) }),
      },
      select: STAFF_FIELDS,
    })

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
    const existingStaff = await db.staff.findUnique({ where: { id } })
    if (!existingStaff || existingStaff.businessId !== session.businessId) {
      return NextResponse.json({ error: 'Staff member not found' }, { status: 404 })
    }

    await db.staff.delete({ where: { id } })
    return NextResponse.json({ message: 'Staff member deleted successfully' })
  } catch (error) {
    console.error('Error deleting staff member:', error)
    return NextResponse.json({ error: 'Failed to delete staff member' }, { status: 500 })
  }
}