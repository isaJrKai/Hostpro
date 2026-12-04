type DateParts = { year: number; month: number; day: number }

function safeTimeZone(timeZone: string | null | undefined): string {
  if (!timeZone) return 'UTC'
  try {
    new Intl.DateTimeFormat('en-US', { timeZone })
    return timeZone
  } catch {
    return 'UTC'
  }
}

function getParts(date: Date, timeZone: string): DateParts {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
  }
}

function toDateKey({ year, month, day }: DateParts): string {
  return [String(year).padStart(4, '0'), String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-')
}

/** Returns a YYYY-MM-DD calendar date in the business's configured timezone. */
export function getBusinessDateKey(date: Date, timeZone: string): string {
  return toDateKey(getParts(date, safeTimeZone(timeZone)))
}

function localMidnightToUtc(parts: DateParts, timeZone: string): Date {
  const targetUtc = Date.UTC(parts.year, parts.month - 1, parts.day)
  let candidate = targetUtc

  // Resolve the offset using Intl so daylight-saving transitions are respected.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const formatted = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(candidate))
    const values = Object.fromEntries(formatted.map((part) => [part.type, part.value]))
    const observedUtc = Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day),
      Number(values.hour) % 24,
      Number(values.minute),
      Number(values.second),
    )
    const adjustment = targetUtc - observedUtc
    candidate += adjustment
    if (adjustment === 0) break
  }

  return new Date(candidate)
}

/** Half-open UTC interval [start, end) for one local business calendar day. */
export function getBusinessDayBoundsForDate(dateKey: string, timeZone: string): { start: Date; end: Date } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey)
  if (!match) throw new RangeError('Date must use YYYY-MM-DD format')

  const parts = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) }
  const validDate = new Date(Date.UTC(parts.year, parts.month - 1, parts.day))
  if (
    validDate.getUTCFullYear() !== parts.year ||
    validDate.getUTCMonth() + 1 !== parts.month ||
    validDate.getUTCDate() !== parts.day
  ) {
    throw new RangeError('Date is not a valid calendar date')
  }

  const nextDate = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1))
  const nextParts = {
    year: nextDate.getUTCFullYear(),
    month: nextDate.getUTCMonth() + 1,
    day: nextDate.getUTCDate(),
  }
  const zone = safeTimeZone(timeZone)
  return {
    start: localMidnightToUtc(parts, zone),
    end: localMidnightToUtc(nextParts, zone),
  }
}

export function getBusinessDayBounds(date: Date, timeZone: string): { start: Date; end: Date } {
  return getBusinessDayBoundsForDate(getBusinessDateKey(date, timeZone), timeZone)
}
