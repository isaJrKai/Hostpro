import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { hashPin } from '@/lib/auth'
import { randomInt } from 'crypto'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'


const createStaffSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(200).or(z.literal('')).optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  role: z.enum(['MANAGER', 'RECEPTIONIST', 'BARTENDER', 'SERVER', 'CHEF', 'HOUSEKEEPER', 'MAINTENANCE']).default('SERVER'),
  department: z.enum(['MANAGEMENT', 'FRONT_DESK', 'BAR', 'RESTAURANT', 'KITCHEN', 'HOUSEKEEPING', 'MAINTENANCE', 'GENERAL']).default('GENERAL'),
  status: z.enum(['ACTIVE', 'ON_LEAVE', 'INACTIVE']).default('ACTIVE'),
  hireDate: z.string().trim().optional(),
  hourlyRate: z.number().finite().min(0).nullable().optional(),
  pin: z.union([z.string().regex(/^\d{6}$/), z.literal('')]).optional(),
}).strict()

function generateStaffCode(): string {
  const chars = '0123456789'
  let code = ''
  for (let i = 0; i < 4; i++) code += chars[randomInt(chars.length)]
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

    const parsed = createStaffSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid staff details', details: parsed.error.issues }, { status: 400 })
    }
    const { name, email, phone, role, department, status, hireDate, hourlyRate, pin } = parsed.data
    if (role === 'MANAGER' && session.role !== 'OWNER') {
      return NextResponse.json({ error: 'Only the venue owner can create manager-level staff accounts' }, { status: 403 })
    }
    if (hireDate && Number.isNaN(new Date(hireDate).getTime())) {
      return NextResponse.json({ error: 'Hire date is invalid' }, { status: 400 })
    }

    // Validate and hash a new six-digit PIN when supplied.
    let pinHash: string | undefined
    if (pin) pinHash = hashPin(pin)

    // Check for duplicate staff code
    let staffCode = generateStaffCode()
    let codeExists = await db.staff.findFirst({ where: { businessId: session!.businessId, staffCode } })
    while (codeExists) {
      staffCode = generateStaffCode()
      codeExists = await db.staff.findFirst({ where: { businessId: session!.businessId, staffCode } })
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
        role,
        department,
        status,
        hireDate: hireDate ? new Date(hireDate) : new Date(),
        hourlyRate: hourlyRate ?? null,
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