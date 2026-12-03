'use client'

import { useNavigation, type Page } from '@/store/navigation'
import { useAppConfig } from '@/store/app-config'
import { useAuth, type WorkspaceRole } from '@/store/auth'
import { filterNavByRole, ROLE_WORKSPACE_LABEL } from '@/lib/role-permissions'
import { useTheme } from 'next-themes'
import { useSidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarHeader, SidebarFooter } from '@/components/ui/sidebar'
import { Button } from '@/components/ui/button'
import {
  LayoutDashboard,
  ShoppingCart,
  Grid3X3,
  UtensilsCrossed,
  BedDouble,
  Home,
  Users,
  Receipt,
  BarChart3,
  CalendarDays,
  Sparkles,
  Settings,
  Tag,
  Zap,
  PartyPopper,
  Heart,
  Trophy,
  MessageSquare,
  Truck,
  Monitor,
  Megaphone,
  Wine,
  ChefHat,
  Moon,
  Sun,
  Package,
} from 'lucide-react'
import { useMemo } from 'react'
import type { NavItemDef } from '@/lib/business-types'

const ICON_MAP: Record<string, React.ElementType> = {
  dashboard: LayoutDashboard,
  pos: ShoppingCart,
  tables: Grid3X3,
  'kitchen-display': ChefHat,
  menu: UtensilsCrossed,
  rooms: BedDouble,
  'short-stays': Home,
  staff: Users,
  billing: Receipt,
  settings: Settings,
  promotions: Tag,
  'flash-sale': Zap,
  events: PartyPopper,
  loyalty: Heart,
  'ad-platform': Megaphone,
  reservations: CalendarDays,
  housekeeping: Sparkles,
  delivery: Truck,
  reports: BarChart3,
  leaderboard: Trophy,
  feedback: MessageSquare,
  'customer-display': Monitor,
  inventory: Package,
}

function groupNavigation(items: NavItemDef[]) {
  const groups: { group: string; items: NavItemDef[] }[] = []
  const groupMap = new Map<string, NavItemDef[]>()

  for (const item of items) {
    const existing = groupMap.get(item.group)
    if (existing) {
      existing.push(item)
    } else {
      groupMap.set(item.group, [item])
    }
  }

  for (const [group, items] of groupMap) {
    groups.push({ group, items })
  }

  return groups
}

export function AppSidebar() {
  const { currentPage, setCurrentPage } = useNavigation()
  const { state } = useSidebar()
  const { navigation, business, isOnboarded } = useAppConfig()
  const { setTheme, resolvedTheme } = useTheme()
  const { session } = useAuth()
  const role = session?.role as WorkspaceRole | undefined

  const navGroups = useMemo(() => {
    if (isOnboarded && navigation.length > 0) {
      const filtered = role ? filterNavByRole(role, navigation) : navigation
      return groupNavigation(filtered)
    }
    return null
  }, [isOnboarded, navigation, role])

  return (
    <>
      <SidebarHeader className="border-b border-border px-4 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Wine className="h-5 w-5" />
          </div>
          {state !== 'collapsed' && (
            <div className="flex-1 min-w-0">
              <h2 className="text-lg font-bold tracking-tight">
                {business?.name || 'HostPro'}
              </h2>
              {role ? (
                <p className="text-xs text-amber-600 font-medium truncate max-w-[140px]">
                  {ROLE_WORKSPACE_LABEL[role]}
                </p>
              ) : business ? (
                <p className="text-xs text-muted-foreground truncate max-w-[140px]">
                  {business.type.replace(/_/g, ' ')}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">Bar &middot; Restaurant &middot; Hotel</p>
              )}
            </div>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0"
            onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
          >
            <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
            <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
            <span className="sr-only">Toggle theme</span>
          </Button>
        </div>
      </SidebarHeader>
      <SidebarContent>
        {(navGroups ?? FALLBACK_NAV).map((group) => (
          <SidebarGroup key={group.group}>
            <SidebarGroupLabel className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {group.group}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const Icon = ICON_MAP[item.page] ?? LayoutDashboard
                  const isActive = currentPage === item.page
                  return (
                    <SidebarMenuItem key={item.page}>
                      <SidebarMenuButton
                        isActive={isActive}
                        onClick={() => setCurrentPage(item.page as Page)}
                        className={isActive ? 'bg-sidebar-accent text-sidebar-accent-foreground hover:bg-sidebar-accent' : ''}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="border-t border-border p-4">
        {state !== 'collapsed' && (
          <p className="text-xs text-muted-foreground text-center">
            &copy; {new Date().getFullYear()} HostPro
          </p>
        )}
      </SidebarFooter>
    </>
  )
}

const FALLBACK_NAV = [
  {
    group: 'Main',
    items: [
      { page: 'dashboard', label: 'Dashboard', group: 'Main' },
      { page: 'pos', label: 'POS / Orders', group: 'Main' },
      { page: 'tables', label: 'Tables', group: 'Main' },
    ],
  },
  {
    group: 'Management',
    items: [
      { page: 'menu', label: 'Menu', group: 'Management' },
      { page: 'rooms', label: 'Rooms', group: 'Management' },
      { page: 'staff', label: 'Staff', group: 'Management' },
      { page: 'billing', label: 'Billing', group: 'Management' },
      { page: 'settings', label: 'Settings', group: 'Management' },
    ],
  },
]