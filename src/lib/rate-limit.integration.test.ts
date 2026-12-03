import { randomBytes } from 'crypto'
import { expect, test } from 'bun:test'
import { db } from './db'
import { checkRateLimit } from './rate-limit'

if (process.env.DATABASE_URL) {
  test('shared rate limiter enforces one atomic limit across concurrent requests', async () => {
    const key = `test:shared-rate-limit:${randomBytes(12).toString('hex')}`
    try {
      const attempts = await Promise.all(
        Array.from({ length: 24 }, () => checkRateLimit(key, 5, 60_000))
      )
      expect(attempts.filter(Boolean)).toHaveLength(5)
      expect(attempts.filter((allowed) => !allowed)).toHaveLength(19)
    } finally {
      await db.rateLimitBucket.deleteMany({ where: { key } })
    }
  })
} else {
  test.skip('shared rate limiter integration requires DATABASE_URL', () => {})
}
