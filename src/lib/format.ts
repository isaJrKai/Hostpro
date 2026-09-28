'use client'

import { useQuery } from '@tanstack/react-query'

// ─── Currency Formatting ────────────────────────────────────────────────────

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  KES: 'KSh',
  UGX: 'USh',
  TZS: 'TSh',
  RWF: 'FRw',
  BRL: 'R$',
  JPY: '¥',
  CNY: '¥',
  INR: '₹',
  ZAR: 'R',
  NGN: '₦',
  GHS: '₵',
  AED: 'د.إ',
  SAR: '﷼',
}

/**
 * Format a number as currency with smart zero handling.
 * Shows "$0" for zero, "$1,234.56" for non-zero.
 */
export function formatCurrency(
  amount: number,
  currencyCode: string = 'USD',
  currencySymbol?: string,
): string {
  const sym = currencySymbol ?? CURRENCY_SYMBOLS[currencyCode] ?? '$'

  if (amount === 0) return `${sym}0`

  // Use Intl for proper formatting
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `${sym}${amount.toFixed(2)}`
  }
}

/**
 * Hook to get currency settings from the API.
 * Returns the currency symbol and code for use in components.
 */
export function useCurrency() {
  const { data: settings } = useQuery<Record<string, string>>({
    queryKey: ['currency-settings'],
    queryFn: () => fetch('/api/settings').then((r) => {
      if (!r.ok) throw new Error('Settings fetch failed')
      return r.json()
    }),
    staleTime: 60_000,
  })

  const currencyCode = (settings?.currency as string) ?? 'USD'
  const currencySymbol = (settings?.currencySymbol as string) ?? '$'

  return {
    currencyCode,
    currencySymbol,
    format: (amount: number) => formatCurrency(amount, currencyCode, currencySymbol),
  }
}

// ─── Number Formatting ──────────────────────────────────────────────────────

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('en-US').format(n)
}

export function formatPercent(n: number, decimals: number = 1): string {
  return `${n.toFixed(decimals)}%`
}

// ─── Date/Time Formatting ───────────────────────────────────────────────────

export function formatDateTime(date: string | Date): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(date))
}

export function formatDate(date: string | Date): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(date))
}

export function formatTime(date: string | Date): string {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(date))
}

// ─── Relative Time ──────────────────────────────────────────────────────────

export function timeAgo(date: string | Date): string {
  const now = Date.now()
  const then = new Date(date).getTime()
  const diffMs = now - then
  const diffMin = Math.floor(diffMs / 60000)
  const diffHr = Math.floor(diffMin / 60)
  const diffDay = Math.floor(diffHr / 24)

  if (diffMin < 1) return 'just now'
  if (diffMin < 60) return `${diffMin}m ago`
  if (diffHr < 24) return `${diffHr}h ago`
  if (diffDay < 7) return `${diffDay}d ago`
  return formatDate(date)
}