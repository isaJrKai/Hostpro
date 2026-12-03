type RateLimitEntry = {
  count: number
  windowStart: number
}

const rateLimitStore = new Map<string, RateLimitEntry>()

export function getClientIp(request: Request): string {
  const forwardedFor = request.headers.get('x-forwarded-for')
  const realIp = request.headers.get('x-real-ip')
  const directIp = request.headers.get('cf-connecting-ip')

  return (directIp || realIp || forwardedFor?.split(',')[0]?.trim() || 'unknown').toLowerCase()
}

export function checkRateLimit(key: string, limit: number, windowMs: number): boolean {
  if (limit <= 0) return true

  const now = Date.now()
  const existing = rateLimitStore.get(key)

  if (!existing || now - existing.windowStart >= windowMs) {
    rateLimitStore.set(key, { count: 1, windowStart: now })
    return true
  }

  if (existing.count >= limit) {
    return false
  }

  existing.count += 1
  rateLimitStore.set(key, existing)
  return true
}

export function formatRateLimitRetryAfter(windowMs: number): number {
  return Math.max(1, Math.ceil(windowMs / 1000))
}
