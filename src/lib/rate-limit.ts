import { db } from '@/lib/db'

let checksUntilCleanup = 0

export function getClientIp(request: Request): string {
  const directIp = request.headers.get('cf-connecting-ip')
  const realIp = request.headers.get('x-real-ip')
  const forwardedFor = request.headers.get('x-forwarded-for')
  return (directIp || realIp || forwardedFor?.split(',')[0]?.trim() || 'unknown').toLowerCase()
}

/** Shared fixed-window limiter backed by an atomic PostgreSQL upsert. */
export async function checkRateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  if (limit <= 0) return true
  if (!key.trim() || !Number.isSafeInteger(limit) || !Number.isSafeInteger(windowMs) || windowMs <= 0) {
    throw new Error('Invalid rate-limit configuration')
  }

  const rows = await db.$queryRaw<Array<{ count: number }>>`
    INSERT INTO "RateLimitBucket" ("key", "count", "windowStartedAt", "expiresAt")
    VALUES (${key}, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP + (${windowMs} * INTERVAL '1 millisecond'))
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN "RateLimitBucket"."windowStartedAt" <= CURRENT_TIMESTAMP - (${windowMs} * INTERVAL '1 millisecond')
          THEN 1 ELSE "RateLimitBucket"."count" + 1
      END,
      "windowStartedAt" = CASE
        WHEN "RateLimitBucket"."windowStartedAt" <= CURRENT_TIMESTAMP - (${windowMs} * INTERVAL '1 millisecond')
          THEN CURRENT_TIMESTAMP ELSE "RateLimitBucket"."windowStartedAt"
      END,
      "expiresAt" = CASE
        WHEN "RateLimitBucket"."windowStartedAt" <= CURRENT_TIMESTAMP - (${windowMs} * INTERVAL '1 millisecond')
          THEN CURRENT_TIMESTAMP + (${windowMs} * INTERVAL '1 millisecond')
        ELSE "RateLimitBucket"."expiresAt"
      END
    RETURNING "count"
  `

  const allowed = Number(rows[0]?.count ?? limit + 1) <= limit
  checksUntilCleanup += 1
  if (checksUntilCleanup >= 500) {
    checksUntilCleanup = 0
    await db.rateLimitBucket.deleteMany({ where: { expiresAt: { lt: new Date() } } }).catch((error) => {
      console.error('[rate-limit] Expired bucket cleanup failed:', error)
    })
  }
  return allowed
}

export function formatRateLimitRetryAfter(windowMs: number): number {
  return Math.max(1, Math.ceil(windowMs / 1000))
}
