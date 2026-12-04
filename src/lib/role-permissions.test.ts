import { describe, expect, test } from 'bun:test'
import { canAccessPage, getRoleHome } from './role-permissions'

describe('administrator workspace permissions', () => {
  test('administrator can enter the operations dashboard and permitted modules', () => {
    expect(canAccessPage('ADMIN', 'dashboard')).toBe(true)
    expect(canAccessPage('ADMIN', 'staff')).toBe(true)
    expect(canAccessPage('ADMIN', 'billing')).toBe(true)
  })

  test('administrator does not inherit owner-only settings access', () => {
    expect(canAccessPage('ADMIN', 'settings')).toBe(false)
  })

  test('administrator lands on the dashboard', () => {
    expect(getRoleHome('ADMIN', ['dashboard', 'staff'])).toBe('dashboard')
  })
})
