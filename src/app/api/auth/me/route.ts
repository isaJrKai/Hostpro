import { NextRequest, NextResponse } from 'next/server'
import { clientSafeSession, resolveRequestSession, withSessionCookie } from '@/lib/session-cookie'

export async function GET(request: NextRequest) {
  try {
    const resolved = await resolveRequestSession(request)
    if (!resolved) {
      return NextResponse.json({ error: 'Session expired or invalid' }, { status: 401 })
    }

    return withSessionCookie({ session: clientSafeSession(resolved.session) }, resolved.session)
  } catch (error) {
    console.error('Session validation error:', error)
    return NextResponse.json({ error: 'Session validation failed' }, { status: 500 })
  }
}
