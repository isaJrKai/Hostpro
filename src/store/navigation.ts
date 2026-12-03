import { create } from 'zustand'

type Page =
  | 'dashboard'
  | 'pos'
  | 'tables'
  | 'kitchen-display'
  | 'menu'
  | 'rooms'
  | 'short-stays'
  | 'staff'
  | 'billing'
  | 'settings'
  | 'reports'
  | 'reservations'
  | 'housekeeping'
  | 'hk-home'
  | 'reception-home'
  | 'promotions'
  | 'flash-sale'
  | 'events'
  | 'loyalty'
  | 'leaderboard'
  | 'feedback'
  | 'delivery'
  | 'customer-display'
  | 'ad-platform'
  | 'waiter-home'
  | 'waiter-orders'
  | 'bartender-home'
  | 'bartender-tabs'
  | 'inventory'
  | 'owner-home'
  | 'manager-home'

interface NavigationState {
  currentPage: Page
  setCurrentPage: (page: Page) => void
}

export const useNavigation = create<NavigationState>((set) => ({
  currentPage: 'dashboard',
  setCurrentPage: (page) => set({ currentPage: page }),
}))

export type { Page }