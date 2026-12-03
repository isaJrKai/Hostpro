import { NextRequest, NextResponse } from 'next/server'
import { destroySession } from '@/lib/auth'
import { clearSessionCookie, resolveRequestSession } from '@/lib/session-cookie'

export async function POST(request: NextRequest) {
  try {
    const resolved = await resolveRequestSession(request)
    if (resolved) await destroySession(resolved.token)

    const response = NextResponse.json({ success: true })
    clearSessionCookie(response)
    return response
  } catch (error) {
    console.error('Logout error:', error)
    const response = NextResponse.json({ error: 'Logout failed' }, { status: 500 })
    clearSessionCookie(response)
    return response
  }
}
