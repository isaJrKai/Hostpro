import { NextRequest } from 'next/server'
import { describe, expect, test } from 'bun:test'
import {
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  clientSafeSession,
  hasValidSessionOrigin,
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

  test('same-origin browser writes are accepted', () => {
    const request = new NextRequest('https://hostpro.example/api/orders', {
      method: 'POST',
      headers: { origin: 'https://hostpro.example' },
    })
    expect(hasValidSessionOrigin(request)).toBe(true)
  })

  test('cross-origin browser writes are rejected even when same-site', () => {
    const request = new NextRequest('https://hostpro.example/api/orders', {
      method: 'POST',
      headers: { origin: 'https://another-preview.vercel.app' },
    })
    expect(hasValidSessionOrigin(request)).toBe(false)
  })

  test('cookie-authenticated writes without an Origin header are rejected', () => {
    const request = new NextRequest('https://hostpro.example/api/orders', { method: 'POST' })
    expect(hasValidSessionOrigin(request)).toBe(false)
  })

  test('safe reads do not require an Origin header', () => {
    const request = new NextRequest('https://hostpro.example/api/orders', { method: 'GET' })
    expect(hasValidSessionOrigin(request)).toBe(true)
  })

  test('logout expires the session cookie', () => {
    const response = withSessionCookie({ success: true }, session)
    clearSessionCookie(response)
    const cookie = response.cookies.get(SESSION_COOKIE_NAME)
    expect(cookie?.value).toBe('')
    expect(cookie?.maxAge).toBe(0)
  })
})
