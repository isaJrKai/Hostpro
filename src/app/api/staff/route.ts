import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { hashPin } from '@/lib/auth'
import { requireRole } from '@/lib/api-auth'

function generateStaffCode(): string {
  const chars = '0123456789'
  let code = ''
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)]
  return 'EMP' + code
}

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const staff = await db.staff.findMany({
      where: { businessId: session.businessId },
      orderBy: { name: 'asc' },
      select: {
        id: true, name: true, email: true, phone: true, role: true,
        department: true, status: true, hireDate: true, hourlyRate: true,
        staffCode: true, businessId: true,
        // Never return pinHash
      },
    })
    return NextResponse.json(staff)
  } catch (error) {
    console.error('Error fetching staff:', error)
    return NextResponse.json({ error: 'Failed to fetch staff' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER', 'MANAGER', 'ADMIN'])
    if (response) return response

    const body = await request.json()
    const { name, email, phone, role, department, status, hireDate, hourlyRate, pin } = body

    if (!name) {
      return NextResponse.json({ error: 'Name is required' }, { status: 400 })
    }

    // Validate role
    const validRoles = ['MANAGER', 'RECEPTIONIST', 'BARTENDER', 'SERVER', 'CHEF', 'HOUSEKEEPER', 'MAINTENANCE']
    if (role && !validRoles.includes(role)) {
      return NextResponse.json({ error: 'Invalid role' }, { status: 400 })
    }

    // Validate PIN if provided
    let pinHash: string | undefined
    if (pin) {
      if (!/^\d{4,6}$/.test(pin)) {
        return NextResponse.json({ error: 'PIN must be 4-6 digits' }, { status: 400 })
      }
      pinHash = hashPin(pin)
    }

    // Check for duplicate staff code (unique per business, not globally:
    // another business's EMP0001 does not block this business's code)
    let staffCode = generateStaffCode()
    let codeExists = await db.staff.findFirst({
      where: { staffCode, businessId: session.businessId },
    })
    while (codeExists) {
      staffCode = generateStaffCode()
      codeExists = await db.staff.findFirst({
        where: { staffCode, businessId: session.businessId },
      })
    }

    // Check for duplicate email within business
    if (email) {
      const existingStaff = await db.staff.findFirst({
        where: { businessId: session.businessId, email },
      })
      if (existingStaff) {
        return NextResponse.json({ error: 'A staff member with this email already exists' }, { status: 409 })
      }
    }

    const staff = await db.staff.create({
      data: {
        name,
        email: email || null,
        phone: phone || null,
        role: role || 'STAFF',
        department: department || 'GENERAL',
        status: status || 'ACTIVE',
        hireDate: hireDate ? new Date(hireDate) : new Date(),
        hourlyRate: hourlyRate !== undefined ? parseFloat(hourlyRate) : null,
        pinHash: pinHash || null,
        staffCode,
        businessId: session.businessId,
      },
      select: {
        id: true, name: true, email: true, phone: true, role: true,
        department: true, status: true, hireDate: true, hourlyRate: true,
        staffCode: true, businessId: true,
      },
    })

    return NextResponse.json(staff, { status: 201 })
  } catch (error) {
    console.error('Error creating staff:', error)
    return NextResponse.json({ error: 'Failed to create staff member' }, { status: 500 })
  }
}