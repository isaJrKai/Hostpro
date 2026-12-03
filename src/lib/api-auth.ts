import { NextRequest, NextResponse } from 'next/server'
import { resolveRequestSession } from '@/lib/session-cookie'
import { db } from '@/lib/db'

export async function getSession(req: NextRequest) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return null
  return validateSession(token)
}

export async function requireAuth(req: NextRequest) {
  const session = await getSession(req)
  if (!session) {
    return { session: null, response: NextResponse.json({ error: 'Authentication required' }, { status: 401 }) }
  }
  return { session, response: null }
}

export async function requireRole(req: NextRequest, roles: string[]) {
  const { session, response } = await requireAuth(req)
  if (response) return { session: null, response }
  if (!roles.includes(session.role)) {
    return { session: null, response: NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 }) }
  }
  return { session, response: null }
}

/**
 * Resolve the active venue for an authenticated operator or a public customer.
 * Public requests identify a venue by its public code, never by a raw businessId.
 */
function isPublicVenueRoute(path: string, method: string): boolean {
  const verb = method.toUpperCase()
  if (verb === 'POST' && path === '/api/orders') return true
  if (verb === 'GET' && (path === '/api/menu/items' || path === '/api/tables' || path === '/api/flash-sale/active')) return true
  if (verb === 'POST' && /^\/api\/events\/[^/]+\/(rsvp|react)$/.test(path)) return true
  return false
}

export async function resolveVenueContext(req: NextRequest) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (token) {
    const session = await validateSession(token)
    if (!session) {
      return { businessId: null, isPublic: false, session: null, response: NextResponse.json({ error: 'Session expired or invalid' }, { status: 401 }) }
    }
    return { businessId: session.businessId, isPublic: false, session, response: null }
  }

  if (!isPublicVenueRoute(req.nextUrl.pathname, req.method)) {
    return {
      businessId: null,
      isPublic: true,
      session: null,
      response: NextResponse.json({ error: 'Authentication required' }, { status: 401 }),
    }
  }

  const venueCode = new URL(req.url).searchParams.get('venueCode')?.trim().toUpperCase()
  if (!venueCode || venueCode.length !== 6) {
    return { businessId: null, isPublic: true, session: null, response: NextResponse.json({ error: 'A valid venue code is required' }, { status: 400 }) }
  }

  const business = await db.business.findUnique({
    where: { venueCode },
    select: { id: true, onboardingComplete: true },
  })
  if (!business?.onboardingComplete) {
    return { businessId: null, isPublic: true, session: null, response: NextResponse.json({ error: 'Venue not found' }, { status: 404 }) }
  }
  return { businessId: business.id, isPublic: true, session: null, response: null }
}


/**
 * Backward-compatible name for older route modules. Unlike the former helper,
 * this implementation never trusts a caller-supplied businessId; public callers
 * must provide the public venue code and authenticated callers use their session.
 */
export async function resolveBusinessContext(req: NextRequest) {
  return resolveVenueContext(req)
}
