import { describe, expect, test } from 'bun:test'
import { getBusinessDateKey, getBusinessDayBoundsForDate } from './business-time'

describe('business timezone calendar boundaries', () => {
  test('business date follows the configured timezone rather than UTC', () => {
    expect(getBusinessDateKey(new Date('2026-12-04T21:30:00.000Z'), 'Africa/Kampala')).toBe('2026-12-05')
  })

  test('Kampala business day maps to the correct half-open UTC interval', () => {
    const bounds = getBusinessDayBoundsForDate('2026-12-05', 'Africa/Kampala')
    expect(bounds.start.toISOString()).toBe('2026-12-04T21:00:00.000Z')
    expect(bounds.end.toISOString()).toBe('2026-12-05T21:00:00.000Z')
  })

  test('day length follows daylight-saving transitions', () => {
    const bounds = getBusinessDayBoundsForDate('2026-03-08', 'America/New_York')
    expect(bounds.start.toISOString()).toBe('2026-03-08T05:00:00.000Z')
    expect(bounds.end.toISOString()).toBe('2026-03-09T04:00:00.000Z')
  })

  test('business-local date keys can be matched to date-only UTC storage', () => {
    const businessDate = getBusinessDateKey(new Date('2026-12-04T23:30:00.000Z'), 'America/Los_Angeles')
    expect(businessDate).toBe('2026-12-04')
    const storedDateBounds = getBusinessDayBoundsForDate(businessDate, 'UTC')
    expect(storedDateBounds.start.toISOString()).toBe('2026-12-04T00:00:00.000Z')
    expect(storedDateBounds.end.toISOString()).toBe('2026-12-05T00:00:00.000Z')
  })

  test('rejects impossible calendar dates', () => {
    expect(() => getBusinessDayBoundsForDate('2026-02-30', 'UTC')).toThrow()
  })
})
