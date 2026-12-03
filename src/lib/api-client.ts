'use client'

import { useAuth } from '@/store/auth'

/**
 * Client-side fetch wrapper that automatically injects the Authorization header
 * from the Zustand auth store. Use this instead of raw fetch() for all
 * authenticated API calls from client components.
 */
export function apiFetch(url: string, init?: RequestInit): Promise<Response> {
  const token = useAuth.getState().session?.token
  const headers = new Headers(init?.headers)
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (token?.trim()) {
    headers.set('Authorization', `Bearer ${token}`)
  }
  return fetch(url, { ...init, headers, credentials: init?.credentials ?? 'same-origin' })
}

/**
 * Convenience: GET with auth, returns parsed JSON.
 */
export async function apiGet<T = unknown>(url: string): Promise<T> {
  const res = await apiFetch(url)
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error((body as { error?: string }).error || `Request failed: ${res.status}`)
  }
  return res.json() as Promise<T>
}

/**
 * Convenience: POST with auth, returns parsed JSON.
 */
export async function apiPost<T = unknown>(url: string, body?: unknown): Promise<T> {
  const res = await apiFetch(url, { method: 'POST', body: body ? JSON.stringify(body) : undefined })
  if (!res.ok) {
    const resp = await res.json().catch(() => ({}))
    throw new Error((resp as { error?: string }).error || `Request failed: ${res.status}`)
  }
  return res.json() as Promise<T>
}

/**
 * Convenience: PUT with auth, returns parsed JSON.
 */
export async function apiPut<T = unknown>(url: string, body?: unknown): Promise<T> {
  const res = await apiFetch(url, { method: 'PUT', body: body ? JSON.stringify(body) : undefined })
  if (!res.ok) {
    const resp = await res.json().catch(() => ({}))
    throw new Error((resp as { error?: string }).error || `Request failed: ${res.status}`)
  }
  return res.json() as Promise<T>
}

/**
 * Convenience: DELETE with auth, returns parsed JSON.
 */
export async function apiDelete<T = unknown>(url: string): Promise<T> {
  const res = await apiFetch(url, { method: 'DELETE' })
  if (!res.ok) {
    const resp = await res.json().catch(() => ({}))
    throw new Error((resp as { error?: string }).error || `Request failed: ${res.status}`)
  }
  return res.json() as Promise<T>
}