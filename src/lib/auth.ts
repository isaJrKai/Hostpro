import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'crypto'
import { db } from './db'

// ==================== PASSWORD HASHING ====================

const SCRYPT_KEYLEN = 64
const SCRYPT_COST = 16384
const SCRYPT_BLOCK_SIZE = 8
const SCRYPT_PARALLELIZATION = 1

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const derivedKey = scryptSync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_COST,
    r: SCRYPT_BLOCK_SIZE,
    p: SCRYPT_PARALLELIZATION,
  })
  return `${salt}:${derivedKey.toString('hex')}`
}

function verifyPassword(password: string, hash: string): boolean {
  const [salt, key] = hash.split(':')
  if (!salt || !key) return false
  try {
    const derivedKey = scryptSync(password, salt, SCRYPT_KEYLEN, {
      N: SCRYPT_COST,
      r: SCRYPT_BLOCK_SIZE,
      p: SCRYPT_PARALLELIZATION,
    })
    return timingSafeEqual(Buffer.from(key, 'hex'), derivedKey)
  } catch {
    return false
  }
}

// ==================== PIN HASHING ====================

function hashPin(pin: string): string {
  const salt = randomBytes(8).toString('hex')
  const hash = createHash('sha256').update(`${salt}:${pin}`).digest('hex')
  return `${salt}:${hash}`
}

function verifyPin(pin: string, hash: string): boolean {
  const [salt, key] = hash.split(':')
  if (!salt || !key) return false
  try {
    const computed = createHash('sha256').update(`${salt}:${pin}`).digest('hex')
    return timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(computed, 'hex'))
  } catch {
    return false
  }
}

// ==================== SESSION TOKENS ====================

function generateSessionToken(): string {
  return randomBytes(32).toString('hex')
}

const SESSION_DURATION_MS = 24 * 60 * 60 * 1000 // 24 hours
const STAFF_SESSION_DURATION_MS = 8 * 60 * 60 * 1000 // 8 hours (staff shifts)

// ==================== ROLE MAPPING ====================

// Map staff database roles to workspace roles
const STAFF_ROLE_MAP: Record<string, string> = {
  SERVER: 'WAITER',
  WAITER: 'WAITER',
  BARTENDER: 'BARTENDER',
  CHEF: 'KITCHEN',
  KITCHEN: 'KITCHEN',
  HOUSEKEEPER: 'HOUSEKEEPING',
  RECEPTIONIST: 'RECEPTIONIST',
  MANAGER: 'MANAGER',
}

export function mapStaffRole(dbRole: string): string {
  return STAFF_ROLE_MAP[dbRole] || 'KITCHEN'
}

// ==================== SESSION MANAGEMENT ====================

export interface SessionData {
  token: string
  identity: 'business' | 'staff'
  userId?: string
  staffId?: string
  role: string
  name: string
  businessId: string
  businessName: string
  businessType: string
  currency: string
  expiresAt: string
}

export async function createBusinessSession(user: { id: string; role: string; name: string; businessId: string }): Promise<SessionData> {
  const business = await db.business.findUnique({
    where: { id: user.businessId },
    select: { name: true, type: true, currency: true },
  })
  if (!business) throw new Error('Business not found')

  const token = generateSessionToken()
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS)

  await db.session.create({
    data: {
      token,
      userId: user.id,
      identity: 'business',
      expiresAt,
    },
  })

  // Update last login
  await db.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  })

  return {
    token,
    identity: 'business',
    userId: user.id,
    role: user.role,
    name: user.name,
    businessId: user.businessId,
    businessName: business.name,
    businessType: business.type,
    currency: business.currency,
    expiresAt: expiresAt.toISOString(),
  }
}

export async function createStaffSession(staff: { id: string; role: string; name: string; businessId: string }): Promise<SessionData> {
  const business = await db.business.findUnique({
    where: { id: staff.businessId },
    select: { name: true, type: true, currency: true },
  })
  if (!business) throw new Error('Business not found')

  const token = generateSessionToken()
  const expiresAt = new Date(Date.now() + STAFF_SESSION_DURATION_MS)
  const role = mapStaffRole(staff.role)

  await db.session.create({
    data: {
      token,
      staffId: staff.id,
      identity: 'staff',
      expiresAt,
    },
  })

  return {
    token,
    identity: 'staff',
    staffId: staff.id,
    role,
    name: staff.name,
    businessId: staff.businessId,
    businessName: business.name,
    businessType: business.type,
    currency: business.currency,
    expiresAt: expiresAt.toISOString(),
  }
}

export async function validateSession(token: string): Promise<SessionData | null> {
  if (!token) return null

  try {
    const session = await db.session.findUnique({
      where: { token },
      include: {
        user: {
          select: { id: true, role: true, name: true, businessId: true, isActive: true },
        },
        staff: {
          select: { id: true, role: true, name: true, businessId: true, status: true },
        },
      },
    })

    if (!session) return null
    if (new Date() > session.expiresAt) {
      await db.session.delete({ where: { id: session.id } })
      return null
    }

    // Check user/staff is still active
    if (session.userId && session.user && !session.user.isActive) return null
    if (session.staffId && session.staff && session.staff.status !== 'ACTIVE') return null

    const businessId = session.user?.businessId || session.staff?.businessId
    if (!businessId) {
      console.error('[validateSession] Session has no businessId:', session.id)
      return null
    }

    const business = await db.business.findUnique({
      where: { id: businessId },
      select: { name: true, type: true, currency: true },
    })
    if (!business) {
      console.error('[validateSession] Business not found for id:', businessId)
      return null
    }

    if (session.identity === 'business' && session.user) {
      return {
        token: session.token,
        identity: 'business',
        userId: session.user.id,
        role: session.user.role,
        name: session.user.name,
        businessId: session.user.businessId,
        businessName: business.name,
        businessType: business.type,
        currency: business.currency,
        expiresAt: session.expiresAt.toISOString(),
      }
    }

    if (session.identity === 'staff' && session.staff) {
      return {
        token: session.token,
        identity: 'staff',
        staffId: session.staff.id,
        role: mapStaffRole(session.staff.role),
        name: session.staff.name,
        businessId: session.staff.businessId,
        businessName: business.name,
        businessType: business.type,
        currency: business.currency,
        expiresAt: session.expiresAt.toISOString(),
      }
    }

    // Session exists but identity/user/staff data is inconsistent
    console.error('[validateSession] Orphaned session:', session.id, 'identity:', session.identity)
    return null
  } catch (error) {
    // Only swallow known-safe errors (expired/missing tokens).
    // Re-throw unexpected errors so callers can handle them properly.
    if (error instanceof Error && (error.message.includes('record not found') || error.message.includes('Unique constraint'))) {
      return null
    }
    // Unexpected error — log with full context and re-throw
    console.error('[validateSession] Unexpected error validating token:', error)
    throw error
  }
}

export async function destroySession(token: string): Promise<void> {
  try {
    await db.session.deleteMany({ where: { token } })
  } catch {
    // Session may not exist
  }
}

// ==================== HELPERS ====================

export { hashPassword, verifyPassword, hashPin, verifyPin }