import { describe, expect, test } from 'bun:test'
import {
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  clientSafeSession,
  withSessionCookie,
} from './session-cookie'
import type { SessionData } from './auth'

const session: SessionData = {
  token: 'a'.repeat(64),
  identity: 'business',
  userId: 'user_test',
  role: 'OWNER',
  name: 'Test Owner',
  businessId: 'business_test',
  businessName: 'Test Venue',
  businessType: 'RESTAURANT',
  currency: 'UGX',
  expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
}

describe('HttpOnly session cookies', () => {
  test('browser-safe session payloads do not expose the bearer token', () => {
    const safe = clientSafeSession(session)
    expect(safe.token).toBe('')
    expect(JSON.stringify(safe)).not.toContain(session.token)
  })

  test('session responses issue a host-only HttpOnly cookie', () => {
    const response = withSessionCookie({ session: clientSafeSession(session) }, session)
    const cookie = response.cookies.get(SESSION_COOKIE_NAME)
    expect(cookie?.value).toBe(session.token)
    expect(cookie?.httpOnly).toBe(true)
    expect(cookie?.sameSite).toBe('lax')
    expect(cookie?.path).toBe('/')
  })

  test('logout expires the session cookie', () => {
    const response = withSessionCookie({ success: true }, session)
    clearSessionCookie(response)
    const cookie = response.cookies.get(SESSION_COOKIE_NAME)
    expect(cookie?.value).toBe('')
    expect(cookie?.maxAge).toBe(0)
  })
})
