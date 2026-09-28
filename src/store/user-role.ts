import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { WorkspaceRole } from '@/store/auth'

export const ROLE_LABELS: Record<WorkspaceRole, string> = {
  OWNER: 'Owner',
  MANAGER: 'Manager',
  RECEPTIONIST: 'Receptionist',
  BARTENDER: 'Bartender',
  WAITER: 'Waiter',
  KITCHEN: 'Kitchen',
  HOUSEKEEPING: 'Housekeeping',
}

interface UserRoleStore {
  role: WorkspaceRole | null
  setRole: (role: WorkspaceRole | null) => void
}

export const useUserRole = create<UserRoleStore>()(
  persist(
    (set) => ({
      role: null,
      setRole: (role) => set({ role }),
    }),
    { name: 'hostpro-user-role' }
  )
)