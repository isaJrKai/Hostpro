import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod/v4'
import { db } from '@/lib/db'
import { requireAuth } from '@/lib/api-auth'
import { hashSessionToken, validateSession } from '@/lib/auth'
import { clientSafeSession, withSessionCookie } from '@/lib/session-cookie'

export async function POST(request: NextRequest) {
  const { session, response } = await requireAuth(request)
  if (response) return response
  if (session!.identity !== 'business' || !session!.userId) {
    return NextResponse.json({ error: 'Staff accounts cannot switch business venues' }, { status: 403 })
  }

  try {
    const parsed = z.object({ businessId: z.string().min(1).max(64) }).strict().safeParse(await request.json())
    if (!parsed.success) return NextResponse.json({ error: 'A valid venue is required' }, { status: 400 })

    const membership = await db.businessMembership.findUnique({
      where: {
        userId_businessId: {
          userId: session!.userId,
          businessId: parsed.data.businessId,
        },
      },
      select: { isActive: true },
    })
    if (!membership?.isActive) {
      return NextResponse.json({ error: 'You do not have access to that venue' }, { status: 403 })
    }

    const updated = await db.session.updateMany({
      where: {
        token: hashSessionToken(session!.token),
        userId: session!.userId,
        expiresAt: { gt: new Date() },
      },
      data: { businessId: parsed.data.businessId },
    })
    if (updated.count !== 1) {
      return NextResponse.json({ error: 'Session expired. Please sign in again.' }, { status: 401 })
    }

    const nextSession = await validateSession(session!.token)
    if (!nextSession) return NextResponse.json({ error: 'Unable to activate that venue' }, { status: 403 })
    return withSessionCookie({ session: clientSafeSession(nextSession) }, nextSession)
  } catch (error) {
    console.error('Venue switch error:', error)
    return NextResponse.json({ error: 'Failed to switch venue' }, { status: 500 })
  }
}
