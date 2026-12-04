import type { Page } from '@/store/navigation'
import type { WorkspaceRole } from '@/store/auth'

/**
 * Experience Separation — Each role sees ONLY their relevant pages.
 * This is the foundation of a commercial hospitality platform.
 */

// Pages each role is ALLOWED to see
const ROLE_ALLOWED_PAGES: Record<WorkspaceRole, Page[]> = {
  WAITER: ['pos', 'tables', 'kitchen-display', 'menu'],
  BARTENDER: ['pos', 'tables', 'menu'],
  KITCHEN: ['kitchen-display', 'menu', 'inventory'],
  HOUSEKEEPING: ['rooms', 'housekeeping'],
  RECEPTIONIST: ['rooms', 'short-stays', 'reservations', 'billing', 'housekeeping'],
  ADMIN: [
    'dashboard', 'pos', 'tables', 'kitchen-display', 'menu',
    'rooms', 'short-stays', 'reservations', 'housekeeping',
    'staff', 'billing', 'inventory',
    'reports', 'leaderboard', 'feedback',
    'promotions', 'events', 'loyalty', 'flash-sale', 'delivery', 'ad-platform',
    'customer-display',
  ],
  MANAGER: [
    'dashboard', 'pos', 'tables', 'kitchen-display', 'menu',
    'rooms', 'short-stays', 'reservations', 'housekeeping',
    'staff', 'billing', 'inventory',
    'reports', 'leaderboard', 'feedback',
    'promotions', 'events', 'loyalty', 'flash-sale', 'delivery', 'ad-platform',
    'customer-display',
  ],
  OWNER: [
    'dashboard', 'owner-home',
    'pos', 'tables', 'kitchen-display', 'menu',
    'rooms', 'reservations', 'housekeeping',
    'staff', 'billing', 'inventory', 'settings',
    'reports', 'leaderboard', 'feedback',
    'promotions', 'events', 'loyalty', 'flash-sale', 'delivery', 'ad-platform',
    'customer-display',
  ],
}

// The landing page each role sees when they log in
export const ROLE_HOME_PAGE: Record<WorkspaceRole, Page> = {
  WAITER: 'tables',
  BARTENDER: 'pos',
  KITCHEN: 'kitchen-display',
  HOUSEKEEPING: 'housekeeping',
  RECEPTIONIST: 'reservations',
  ADMIN: 'dashboard',
  MANAGER: 'dashboard',
  OWNER: 'dashboard',
}

// Quick action labels per role (shown in workspace header)
export const ROLE_WORKSPACE_LABEL: Record<WorkspaceRole, string> = {
  WAITER: 'Waiter Station',
  BARTENDER: 'Bar Station',
  KITCHEN: 'Kitchen',
  HOUSEKEEPING: 'Housekeeping',
  RECEPTIONIST: 'Front Desk',
  ADMIN: 'Administrator Workspace',
  MANAGER: 'Operations Hub',
  OWNER: 'Business Overview',
}

/**
 * Filter navigation items by role permission.
 * Only returns items the current role is allowed to access.
 */
export function filterNavByRole(
  role: WorkspaceRole,
  allNav: { page: Page; label: string; group: string }[]
): { page: Page; label: string; group: string }[] {
  const allowed = new Set(ROLE_ALLOWED_PAGES[role])
  return allNav.filter((item) => allowed.has(item.page))
}

/**
 * Check if a role can access a specific page.
 */
export function canAccessPage(role: WorkspaceRole, page: Page): boolean {
  return ROLE_ALLOWED_PAGES[role].includes(page)
}

/**
 * Get the safe home page for a role, falling back if the page doesn't
 * exist in the business type's navigation.
 */
export function getRoleHome(
  role: WorkspaceRole,
  availablePages: Page[]
): Page {
  const preferred = ROLE_HOME_PAGE[role]
  if (availablePages.includes(preferred)) return preferred
  // Fallback to first allowed page that exists
  const allowed = ROLE_ALLOWED_PAGES[role]
  return availablePages.find((p) => allowed.includes(p)) || 'dashboard'
}