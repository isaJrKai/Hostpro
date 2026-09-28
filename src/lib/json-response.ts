/**
 * JSON response helper that converts Prisma Decimal objects to numbers.
 * Use this instead of NextResponse.json() for routes that return Decimal fields.
 */
import { NextResponse } from 'next/server'

function decimalReplacer(_key: string, value: unknown): unknown {
  if (value && typeof value === 'object' && (value as Record<string, unknown>).constructor?.name === 'Decimal') {
    return Number(value)
  }
  return value
}

export function jsonResponse(data: unknown, init?: ResponseInit) {
  return new NextResponse(JSON.stringify(data, decimalReplacer), {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
}