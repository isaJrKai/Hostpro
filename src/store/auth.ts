import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'MANAGER' | 'RECEPTIONIST' | 'BARTENDER' | 'WAITER' | 'KITCHEN' | 'HOUSEKEEPING'

export const WORKSPACE_LABELS: Record<WorkspaceRole, string> = {
  OWNER: 'Business Overview',
  ADMIN: 'Administrator Workspace',
  MANAGER: 'Operations Hub',
  RECEPTIONIST: 'Front Desk',
  WAITER: 'Waiter Station',
  BARTENDER: 'Bar Station',
  KITCHEN: 'Kitchen',
  HOUSEKEEPING: 'Housekeeping',
}

export interface AuthSession {
  token: string
  identity: 'business' | 'staff'
  userId?: string
  staffId?: string
  role: WorkspaceRole
  name: string
  businessId: string
  businessName: string
  businessType: string
  currency: string
  expiresAt: string
}

interface AuthState {
  session: AuthSession | null
  isLoading: boolean
  isInitialized: boolean
  setSession: (session: AuthSession | null) => void
  setLoading: (loading: boolean) => void
  setInitialized: () => void
  logout: () => void
}

export const useAuth = create<AuthState>()(
  persist(
    (set, get) => ({
      session: null,
      isLoading: true,
      isInitialized: false,
      setSession: (session) => set({ session, isLoading: false, isInitialized: true }),
      setLoading: (isLoading) => set({ isLoading }),
      setInitialized: () => set({ isInitialized: true, isLoading: false }),
      logout: () => {
        const token = get().session?.token
        fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'same-origin',
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        }).catch(() => {})
        set({ session: null, isLoading: false, isInitialized: true })
      },
    }),
    {
      name: 'hostpro-auth',
      partialize: (state) => ({
        session: state.session ? { ...state.session, token: '' } : null,
      }),
    }
  )
)

/** Type-safe access to the persist API (not included in the store type by default) */
type PersistApi = {
  hasHydrated: () => boolean
  onFinishHydration: (fn: () => void) => () => void
}
export function getAuthPersist(): PersistApi | null {
  return (useAuth as unknown as { persist?: PersistApi }).persist ?? null
}