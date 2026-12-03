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

const SCRYPT_FORMAT_SEPARATOR = String.fromCharCode(36)

function hashPin(pin: string): string {
  const salt = randomBytes(16).toString('hex')
  const derivedKey = scryptSync(pin, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_COST,
    r: SCRYPT_BLOCK_SIZE,
    p: SCRYPT_PARALLELIZATION,
    maxmem: 64 * 1024 * 1024,
  })
  return [
    'scrypt',
    String(SCRYPT_COST),
    String(SCRYPT_BLOCK_SIZE),
    String(SCRYPT_PARALLELIZATION),
    salt,
    derivedKey.toString('hex'),
  ].join(SCRYPT_FORMAT_SEPARATOR)
}

function verifyPin(pin: string, encodedHash: string): boolean {
  try {
    const parts = encodedHash.split(SCRYPT_FORMAT_SEPARATOR)
    if (parts.length === 6 && parts[0] === 'scrypt') {
      const [, cost, blockSize, parallelization, salt, key] = parts
      if (
        Number(cost) !== SCRYPT_COST ||
        Number(blockSize) !== SCRYPT_BLOCK_SIZE ||
        Number(parallelization) !== SCRYPT_PARALLELIZATION ||
        !/^[a-f0-9]{32}$/.test(salt) ||
        !/^[a-f0-9]{128}$/.test(key)
      ) return false

      const derivedKey = scryptSync(pin, salt, SCRYPT_KEYLEN, {
        N: SCRYPT_COST,
        r: SCRYPT_BLOCK_SIZE,
        p: SCRYPT_PARALLELIZATION,
        maxmem: 64 * 1024 * 1024,
      })
      return timingSafeEqual(Buffer.from(key, 'hex'), derivedKey)
    }

    // Legacy salted SHA-256 hashes remain verifiable for lazy migration.
    const [salt, key] = encodedHash.split(':')
    if (!salt || !/^[a-f0-9]{64}$/.test(key)) return false
    const computed = createHash('sha256').update(salt + ':' + pin).digest('hex')
    return timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(computed, 'hex'))
  } catch {
    return false
  }
}

function needsPinRehash(encodedHash: string): boolean {
  return !encodedHash.startsWith('scrypt' + SCRYPT_FORMAT_SEPARATOR)
}

// ==================== SESSION TOKENS ====================

function generateSessionToken(): string {
  return randomBytes(32).toString('hex')
}

/** Store only a one-way digest of bearer tokens in the database. */
export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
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
      token: hashSessionToken(token),
      userId: user.id,
      businessId: user.businessId,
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
      token: hashSessionToken(token),
      staffId: staff.id,
      businessId: staff.businessId,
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
    const tokenHash = hashSessionToken(token)
    const include = {
      user: { select: { id: true, role: true, name: true, businessId: true, isActive: true } },
      staff: { select: { id: true, role: true, name: true, businessId: true, status: true } },
    } as const

    let session = await db.session.findUnique({ where: { token: tokenHash }, include })

    // Upgrade legacy plaintext session tokens when they are next presented.
    if (!session) {
      const legacySession = await db.session.findUnique({ where: { token }, include })
      if (legacySession) {
        await db.session.updateMany({
          where: { id: legacySession.id, token },
          data: { token: tokenHash },
        })
        session = await db.session.findUnique({ where: { token: tokenHash }, include })
      }
    }

    if (!session) return null
    if (new Date() > session.expiresAt) {
      await db.session.delete({ where: { id: session.id } })
      return null
    }

    if (session.userId && session.user && !session.user.isActive) return null
    if (session.staffId && session.staff && session.staff.status !== 'ACTIVE') return null

    const businessId = session.businessId
    let role: string
    let identity: 'business' | 'staff'
    let userId: string | undefined
    let staffId: string | undefined
    let name: string

    if (session.identity === 'business' && session.user) {
      const membership = await db.businessMembership.findUnique({
        where: { userId_businessId: { userId: session.user.id, businessId } },
        select: { role: true, isActive: true },
      })
      if (!membership?.isActive) return null
      identity = 'business'
      userId = session.user.id
      role = membership.role
      name = session.user.name
    } else if (session.identity === 'staff' && session.staff) {
      if (session.staff.businessId !== businessId) return null
      identity = 'staff'
      staffId = session.staff.id
      role = mapStaffRole(session.staff.role)
      name = session.staff.name
    } else {
      console.error('[validateSession] Orphaned session:', session.id, 'identity:', session.identity)
      return null
    }

    const business = await db.business.findUnique({
      where: { id: businessId },
      select: { name: true, type: true, currency: true, onboardingComplete: true },
    })
    if (!business?.onboardingComplete) return null

    return {
      token,
      identity,
      ...(userId ? { userId } : {}),
      ...(staffId ? { staffId } : {}),
      role,
      name,
      businessId,
      businessName: business.name,
      businessType: business.type,
      currency: business.currency,
      expiresAt: session.expiresAt.toISOString(),
    }
  } catch (error) {
    if (error instanceof Error && (error.message.includes('record not found') || error.message.includes('Unique constraint'))) {
      return null
    }
    console.error('[validateSession] Unexpected error validating token:', error)
    throw error
  }
}

export async function destroySession(token: string): Promise<void> {
  try {
    const tokenHash = hashSessionToken(token)
    await db.session.deleteMany({ where: { token: { in: [tokenHash, token] } } })
  } catch {
    // Session may not exist
  }
}

// ==================== HELPERS ====================

export { hashPassword, verifyPassword, hashPin, verifyPin, needsPinRehash })
    if (parts.length === 6 && parts[0] === 'scrypt') {
      const [, cost, blockSize, parallelization, salt, key] = parts
      if (Number(cost) !== SCRYPT_COST || Number(blockSize) !== SCRYPT_BLOCK_SIZE ||
          Number(parallelization) !== SCRYPT_PARALLELIZATION ||
          !/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{128}$/.test(key)) return false
      const derivedKey = scryptSync(pin, salt, SCRYPT_KEYLEN, {
        N: SCRYPT_COST, r: SCRYPT_BLOCK_SIZE, p: SCRYPT_PARALLELIZATION,
        maxmem: 64 * 1024 * 1024,
      })
      return timingSafeEqual(Buffer.from(key, 'hex'), derivedKey)
    }
    // Legacy salted SHA-256 hashes remain verifiable for lazy migration.
    const [salt, key] = encodedHash.split(':')
    if (!salt || !/^[a-f0-9]{64}$/.test(key)) return false
    const computed = createHash('sha256').update(`${salt}:${pin}`).digest('hex')
    return timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(computed, 'hex'))
  } catch {
    return false
  }
}

function needsPinRehash(encodedHash: string): boolean {
  return !encodedHash.startsWith('scrypt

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
      businessId: user.businessId,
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
      businessId: staff.businessId,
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

    if (session.userId && session.user && !session.user.isActive) return null
    if (session.staffId && session.staff && session.staff.status !== 'ACTIVE') return null

    const businessId = session.businessId
    let role: string
    let identity: 'business' | 'staff'
    let userId: string | undefined
    let staffId: string | undefined
    let name: string

    if (session.identity === 'business' && session.user) {
      const membership = await db.businessMembership.findUnique({
        where: { userId_businessId: { userId: session.user.id, businessId } },
        select: { role: true, isActive: true },
      })
      if (!membership?.isActive) return null
      identity = 'business'
      userId = session.user.id
      role = membership.role
      name = session.user.name
    } else if (session.identity === 'staff' && session.staff) {
      if (session.staff.businessId !== businessId) return null
      identity = 'staff'
      staffId = session.staff.id
      role = mapStaffRole(session.staff.role)
      name = session.staff.name
    } else {
      console.error('[validateSession] Orphaned session:', session.id, 'identity:', session.identity)
      return null
    }

    const business = await db.business.findUnique({
      where: { id: businessId },
      select: { name: true, type: true, currency: true, onboardingComplete: true },
    })
    if (!business?.onboardingComplete) return null

    return {
      token: session.token,
      identity,
      ...(userId ? { userId } : {}),
      ...(staffId ? { staffId } : {}),
      role,
      name,
      businessId,
      businessName: business.name,
      businessType: business.type,
      currency: business.currency,
      expiresAt: session.expiresAt.toISOString(),
    }
  } catch (error) {
    if (error instanceof Error && (error.message.includes('record not found') || error.message.includes('Unique constraint'))) {
      return null
    }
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

export { hashPassword, verifyPassword, hashPin, verifyPin })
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
      businessId: user.businessId,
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
      businessId: staff.businessId,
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

    if (session.userId && session.user && !session.user.isActive) return null
    if (session.staffId && session.staff && session.staff.status !== 'ACTIVE') return null

    const businessId = session.businessId
    let role: string
    let identity: 'business' | 'staff'
    let userId: string | undefined
    let staffId: string | undefined
    let name: string

    if (session.identity === 'business' && session.user) {
      const membership = await db.businessMembership.findUnique({
        where: { userId_businessId: { userId: session.user.id, businessId } },
        select: { role: true, isActive: true },
      })
      if (!membership?.isActive) return null
      identity = 'business'
      userId = session.user.id
      role = membership.role
      name = session.user.name
    } else if (session.identity === 'staff' && session.staff) {
      if (session.staff.businessId !== businessId) return null
      identity = 'staff'
      staffId = session.staff.id
      role = mapStaffRole(session.staff.role)
      name = session.staff.name
    } else {
      console.error('[validateSession] Orphaned session:', session.id, 'identity:', session.identity)
      return null
    }

    const business = await db.business.findUnique({
      where: { id: businessId },
      select: { name: true, type: true, currency: true, onboardingComplete: true },
    })
    if (!business?.onboardingComplete) return null

    return {
      token: session.token,
      identity,
      ...(userId ? { userId } : {}),
      ...(staffId ? { staffId } : {}),
      role,
      name,
      businessId,
      businessName: business.name,
      businessType: business.type,
      currency: business.currency,
      expiresAt: session.expiresAt.toISOString(),
    }
  } catch (error) {
    if (error instanceof Error && (error.message.includes('record not found') || error.message.includes('Unique constraint'))) {
      return null
    }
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