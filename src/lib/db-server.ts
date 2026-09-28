'use server'

import { db } from '@/lib/db'

let _cachedProfile: Record<string, string> | null = null
let _cacheTime = 0
const CACHE_TTL = 30_000

export async function getBusinessProfile(businessId: string): Promise<Record<string, string>> {
  const now = Date.now()
  if (_cachedProfile && now - _cacheTime < CACHE_TTL) return _cachedProfile

  const business = await db.business.findUnique({
    where: { id: businessId },
    select: { name: true, type: true, currency: true, settings: { select: { key: true, value: true } } },
  })
  if (!business) return {}

  const profile: Record<string, string> = {
    name: business.name,
    type: business.type,
    currency: business.currency,
  }
  for (const s of business.settings) {
    profile[s.key] = s.value
  }

  _cachedProfile = profile
  _cacheTime = now
  return profile
}