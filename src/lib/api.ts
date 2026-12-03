import { useAuth } from '@/store/auth'

/**
 * Get Authorization header for authenticated API requests.
 * Returns null if no session exists.
 */
export function getAuthHeaders(): Record<string, string> | null {
  const session = useAuth.getState().session
  if (!session) return null
  return session.token ? { Authorization: `Bearer ${session.token}` } : {}
}

/**
 * Make an authenticated fetch request.
 * Automatically includes the Authorization header.
 */
export async function authFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const headers = getAuthHeaders()
  if (!headers) {
    throw new Error('Not authenticated')
  }

  return fetch(url, {
    ...options,
    headers: {
      ...headers,
      ...options.headers,
    },
  })
}