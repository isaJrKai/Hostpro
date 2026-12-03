import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { hashPassword } from '@/lib/auth'
import { requireRole } from '@/lib/api-auth'
import { z } from 'zod/v4'
import { checkRateLimit, formatRateLimitRetryAfter } from '@/lib/rate-limit'

const inviteSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().trim().email().max(200).transform((value) => value.toLowerCase()),
  password: z.string().min(10).max(128),
  role: z.enum(['MANAGER', 'ADMIN']),
})

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireRole(request, ['OWNER'])
    if (response) return response
    if (!(await checkRateLimit(`invite:${session.userId}`, 10, 60 * 60 * 1000))) {
      return NextResponse.json(
        { error: 'Too many invitations. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(formatRateLimitRetryAfter(60 * 60 * 1000)) } },
      )
    }

    const body = await request.json().catch(() => null)
    const parsed = inviteSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Validation failed', details: parsed.error.issues }, { status: 400 })
    }

    const { name, email, password, role } = parsed.data

    const existingUser = await db.user.findUnique({ where: { email } })
    if (existingUser) {
      return NextResponse.json({ error: 'An account with this email already exists' }, { status: 409 })
    }

    const passwordHash = hashPassword(password)

    const user = await db.user.create({
      data: {
        email,
        passwordHash,
        name,
        role,
        businessId: session.businessId,
        businessMemberships: {
          create: {
            businessId: session.businessId,
            role,
            isActive: true,
          },
        },
      },
      select: { id: true, name: true, email: true, role: true, createdAt: true },
    })

    return NextResponse.json(user, { status: 201 })
  } catch (error) {
    console.error('Error inviting user:', error)
    return NextResponse.json({ error: 'Failed to create user' }, { status: 500 })
  }
}