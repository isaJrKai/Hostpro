import { NextRequest, NextResponse } from 'next/server'
import { validateSession, type SessionData } from '@/lib/auth'

export const SESSION_COOKIE_NAME = 'hostpro_session'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/** Cookie-authenticated writes must originate from the exact application origin. */
export function hasValidSessionOrigin(request: NextRequest): boolean {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return true
  const origin = request.headers.get('origin')
  if (!origin) return false
  try {
    return new URL(origin).origin === new URL(request.url).origin
  } catch {
    return false
  }
}

export async function resolveRequestSession(request: NextRequest): Promise<{ session: SessionData; token: string } | null> {
  const authorization = request.headers.get('authorization')
  const bearerToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim()

  if (bearerToken) {
    const session = await validateSession(bearerToken)
    if (session) return { session, token: bearerToken }
  }

  const cookieToken = request.cookies.get(SESSION_COOKIE_NAME)?.value
  if (cookieToken && cookieToken !== bearerToken) {
    if (!hasValidSessionOrigin(request)) return null
    const session = await validateSession(cookieToken)
    if (session) return { session, token: cookieToken }
  }

  return null
}

/** Never return the bearer credential to browser JavaScript. */
export function clientSafeSession(session: SessionData): SessionData {
  return { ...session, token: '' }
}

export function withSessionCookie(body: unknown, session: SessionData): NextResponse {
  const response = NextResponse.json(body)
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: session.token,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    expires: new Date(session.expiresAt),
  })
  return response
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    expires: new Date(0),
    maxAge: 0,
  })
}
