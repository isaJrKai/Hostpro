import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { verifyPassword, createBusinessSession } from '@/lib/auth'
import { checkRateLimit, formatRateLimitRetryAfter, getClientIp } from '@/lib/rate-limit'
import { z } from 'zod/v4'
import { clientSafeSession, withSessionCookie } from '@/lib/session-cookie'

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(256),
})

export async function POST(request: NextRequest) {
  try {
    const clientIp = getClientIp(request)
    const body = await request.json()
    const parsed = loginSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please enter a valid email and password' },
        { status: 400 }
      )
    }

    const { email, password } = parsed.data
    const normalizedEmail = email.toLowerCase().trim()
    const ipKey = `business-login:ip:${clientIp}`
    const emailKey = `business-login:email:${normalizedEmail}`

    const ipAllowed = await checkRateLimit(ipKey, 10, 15 * 60 * 1000)
    const emailAllowed = await checkRateLimit(emailKey, 5, 15 * 60 * 1000)
    if (!ipAllowed || !emailAllowed) {
      return NextResponse.json(
        {
          error: 'Too many login attempts. Please wait a few minutes and try again.',
          retryAfter: formatRateLimitRetryAfter(15 * 60 * 1000),
        },
        { status: 429 }
      )
    }

    const user = await db.user.findUnique({
      where: { email: normalizedEmail },
      include: { business: { select: { id: true, onboardingComplete: true } } },
    })

    if (!user || !user.isActive) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 })
    }

    if (!user.business?.onboardingComplete) {
      return NextResponse.json({ error: 'Business setup not complete' }, { status: 403 })
    }

    const valid = verifyPassword(password, user.passwordHash)
    if (!valid) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 })
    }

    const session = await createBusinessSession({
      id: user.id,
      role: user.role,
      name: user.name,
      businessId: user.businessId,
    })

    return withSessionCookie({ session: clientSafeSession(session) }, session)
  } catch (error) {
    console.error('Login error:', error)
    return NextResponse.json({ error: 'Login failed' }, { status: 500 })
  }
}
