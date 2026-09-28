import { NextRequest, NextResponse } from 'next/server'
import { validateSession } from '@/lib/auth'

/**
 * Extract and validate session from request headers.
 * Returns session data or null if not authenticated.
 */
export async function getSession(req: NextRequest) {
  const token = req.headers.get('authorization')?.replace('Bearer ', '')
  if (!token) return null
  return validateSession(token)
}

/**
 * Require authentication. Returns session or sends 401 response.
 */
export async function requireAuth(req: NextRequest) {
  const session = await getSession(req)
  if (!session) {
    return { session: null, response: NextResponse.json({ error: 'Authentication required' }, { status: 401 }) }
  }
  return { session, response: null }
}

/**
 * Require a specific role. Returns session or sends 403 response.
 */
export async function requireRole(req: NextRequest, roles: string[]) {
  const { session, response } = await requireAuth(req)
  if (response) return { session: null, response }
  if (!roles.includes(session.role)) {
    return { session: null, response: NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 }) }
  }
  return { session, response: null }
}

/**
 * Get the business ID from a session, ensuring it matches.
 */
export function getBusinessId(session: { businessId: string }): string {
  return session.businessId
}

/**
 * Resolve business context from a public (unauthenticated) request.
 * Expects a `businessId` query parameter.
 * Returns { businessId, response: null } on success, or { businessId: null, response } on failure.
 */
export async function resolveBusinessContext(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const businessId = searchParams.get('businessId')
  if (!businessId) {
    return { businessId: null, response: NextResponse.json({ error: 'businessId query parameter is required' }, { status: 400 }) }
  }
  return { businessId, response: null }
}

/**
 * Dual-auth: Accept either a Bearer token (staff/business) OR a ?businessId= param (customer).
 * Returns { businessId, response: null } on success.
 * Used for endpoints that both authenticated staff and public customers can access.
 */
export async function resolveBusinessId(req: NextRequest): Promise<{ businessId: string | null; response: NextResponse | null }> {
  // 1. Try Bearer token
  const token = req.headers.get('authorization')?.replace('Bearer ', '')
  if (token) {
    try {
      const session = await validateSession(token)
      if (session) return { businessId: session.businessId, response: null }
    } catch {
      // fall through to query param
    }
  }

  // 2. Fall back to ?businessId= query param
  const { searchParams } = new URL(req.url)
  const businessId = searchParams.get('businessId')
  if (businessId) return { businessId, response: null }

  return { businessId: null, response: NextResponse.json({ error: 'Authentication required — provide a Bearer token or businessId query parameter' }, { status: 401 }) }
}