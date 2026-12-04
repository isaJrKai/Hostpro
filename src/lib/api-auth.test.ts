import { describe, expect, test } from 'bun:test'
import { hasRequiredRole } from './api-auth'

describe('API role inheritance', () => {
  test('ADMIN inherits MANAGER permissions', () => {
    expect(hasRequiredRole('ADMIN', ['OWNER', 'MANAGER'])).toBe(true)
  })

  test('ADMIN does not inherit OWNER-only permissions', () => {
    expect(hasRequiredRole('ADMIN', ['OWNER'])).toBe(false)
  })

  test('staff roles do not inherit business MANAGER permissions', () => {
    expect(hasRequiredRole('RECEPTIONIST', ['OWNER', 'MANAGER'])).toBe(false)
  })

  test('explicitly allowed roles retain their access', () => {
    expect(hasRequiredRole('RECEPTIONIST', ['OWNER', 'MANAGER', 'RECEPTIONIST'])).toBe(true)
  })
})
