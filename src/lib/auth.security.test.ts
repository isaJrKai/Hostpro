import { createHash } from 'crypto'
import { describe, expect, test } from 'bun:test'
import { hashPin, hashSessionToken, needsPinRehash, verifyPin } from './auth'

describe('staff PIN hashing', () => {
  test('new PIN hashes use scrypt and verify correctly', () => {
    const pin = '739152'
    const encoded = hashPin(pin)
    expect(encoded.startsWith('scrypt$16384$8$1$')).toBe(true)
    expect(encoded).not.toContain(pin)
    expect(verifyPin(pin, encoded)).toBe(true)
    expect(verifyPin('739153', encoded)).toBe(false)
    expect(needsPinRehash(encoded)).toBe(false)
  })

  test('legacy salted SHA-256 hashes remain verifiable for lazy upgrade', () => {
    const pin = '1234'
    const salt = 'legacy-test-salt'
    const digest = createHash('sha256').update(`${salt}:${pin}`).digest('hex')
    const legacy = `${salt}:${digest}`
    expect(verifyPin(pin, legacy)).toBe(true)
    expect(verifyPin('9999', legacy)).toBe(false)
    expect(needsPinRehash(legacy)).toBe(true)
  })
})

test('session bearer tokens are persisted as one-way deterministic digests', () => {
  const token = 'a'.repeat(64)
  const digest = hashSessionToken(token)
  expect(digest).toBe(createHash('sha256').update(token).digest('hex'))
  expect(digest).not.toBe(token)
  expect(hashSessionToken(token)).toBe(digest)
})
