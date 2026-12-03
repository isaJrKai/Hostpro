'use client'

import { useEffect, useCallback } from 'react'
import dynamic from 'next/dynamic'
import { SidebarProvider, Sidebar, SidebarInset, SidebarTrigger } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/layout/AppSidebar'
import { useNavigation, type Page } from '@/store/navigation'
import { useAuth, type WorkspaceRole } from '@/store/auth'
import { useAppConfig } from '@/store/app-config'
import { canAccessPage, getRoleHome } from '@/lib/role-permissions'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { ArrowLeft, LogOut } from 'lucide-react'
import { apiFetch } from '@/lib/api-client'
import { VenueSwitcher } from '@/components/workspaces/VenueSwitcher'
import { useState } from 'react'

const DashboardPage = dynamic(() => import('@/components/pages/DashboardPage'), { ssr: false })
const POSPage = dynamic(() => import('@/components/pages/POSPage'), { ssr: false })
const TablesPage = dynamic(() => import('@/components/pages/TablesPage'), { ssr: false })
const MenuPage = dynamic(() => import('@/components/pages/MenuPage'), { ssr: false })
const RoomsPage = dynamic(() => import('@/components/pages/RoomsPage'), { ssr: false })
const ShortStaysPage = dynamic(() => import('@/components/pages/ShortStaysPage'), { ssr: false })
const StaffPage = dynamic(() => import('@/components/pages/StaffPage'), { ssr: false })
const BillingPage = dynamic(() => import('@/components/pages/BillingPage'), { ssr: false })
const ReportsPage = dynamic(() => import('@/components/pages/ReportsPage'), { ssr: false })
const ReservationsPage = dynamic(() => import('@/components/pages/ReservationsPage'), { ssr: false })
const HousekeepingPage = dynamic(() => import('@/components/pages/HousekeepingPage'), { ssr: false })
const SettingsPage = dynamic(() => import('@/components/pages/SettingsPage'), { ssr: false })
const PromotionsPage = dynamic(() => import('@/components/pages/PromotionsPage'), { ssr: false })
const KitchenDisplayPage = dynamic(() => import('@/components/pages/KitchenDisplayPage'), { ssr: false })
const CustomerDisplayPage = dynamic(() => import('@/components/pages/CustomerDisplayPage'), { ssr: false })
const EventsPage = dynamic(() => import('@/components/pages/EventsPage'), { ssr: false })
const LoyaltyPage = dynamic(() => import('@/components/pages/LoyaltyPage'), { ssr: false })
const FlashSalePage = dynamic(() => import('@/components/pages/FlashSalePage'), { ssr: false })
const LeaderboardPage = dynamic(() => import('@/components/pages/LeaderboardPage'), { ssr: false })
const FeedbackPage = dynamic(() => import('@/components/pages/FeedbackPage'), { ssr: false })
const DeliveryPage = dynamic(() => import('@/components/pages/DeliveryPage'), { ssr: false })
const AdPlatformPage = dynamic(() => import('@/components/pages/AdPlatformPage'), { ssr: false })
const InventoryPage = dynamic(() => import('@/components/pages/InventoryPage'), { ssr: false })

const pageLabels: Record<string, string> = {
  dashboard: 'Dashboard',
  pos: 'POS / Orders',
  tables: 'Tables',
  menu: 'Menu Management',
  rooms: 'Room Management',
  'short-stays': 'Short-stay Properties',
  staff: 'Staff Management',
  billing: 'Billing & Payments',
  reports: 'Reports & Analytics',
  reservations: 'Reservations',
  housekeeping: 'Housekeeping',
  settings: 'Settings',
  promotions: 'Promotions',
  'kitchen-display': 'Kitchen Display',
  'customer-display': 'Customer Display',
  events: 'Events',
  loyalty: 'Loyalty Program',
  'flash-sale': 'Flash Sale',
  leaderboard: 'Staff Leaderboard',
  feedback: 'Customer Feedback',
  delivery: 'Delivery',
  'ad-platform': 'Ad Platform',
  inventory: 'Inventory',
}

interface SidebarWorkspaceProps {
  role: WorkspaceRole
}

export function SidebarWorkspace({ role }: SidebarWorkspaceProps) {
  const { currentPage, setCurrentPage } = useNavigation()
  const { isLoaded, isOnboarded, setConfig, navigation } = useAppConfig()
  const { session, logout } = useAuth()
  const workspaceHome = getRoleHome(role, navigation.map((item) => item.page))

  // Fetch app config (navigation, business info)
  const fetchConfig = useCallback(async () => {
    try {
      const res = await apiFetch('/api/onboarding')
      if (!res.ok) return
      const data = await res.json()
      if (data.onboarded && data.business && data.navigation) {
        setConfig({ business: data.business, navigation: data.navigation })
      }
    } catch { /* ignore */ }
  }, [setConfig])

  useEffect(() => {
    if (session) fetchConfig()
  }, [session?.businessId, fetchConfig])

  // Role guard
  useEffect(() => {
    if (navigation.length > 0 && !canAccessPage(role, currentPage)) {
      const available = navigation.map((n) => n.page)
      setCurrentPage(getRoleHome(role, available))
    }
  }, [role, currentPage, navigation, setCurrentPage])

  if (!isLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Skeleton className="h-8 w-48" />
      </div>
    )
  }

  if (currentPage === 'customer-display') return <CustomerDisplayPage />
  if (currentPage === 'kitchen-display') return <KitchenDisplayPage />

  function renderPage(page: Page) {
    switch (page) {
      case 'dashboard': return <DashboardPage />
      case 'pos': return <POSPage />
      case 'tables': return <TablesPage />
      case 'menu': return <MenuPage />
      case 'rooms': return <RoomsPage />
      case 'short-stays': return <ShortStaysPage />
      case 'staff': return <StaffPage />
      case 'billing': return <BillingPage />
      case 'reports': return <ReportsPage />
      case 'reservations': return <ReservationsPage />
      case 'housekeeping': return <HousekeepingPage />
      case 'settings': return <SettingsPage />
      case 'promotions': return <PromotionsPage />
      case 'events': return <EventsPage />
      case 'loyalty': return <LoyaltyPage />
      case 'flash-sale': return <FlashSalePage />
      case 'leaderboard': return <LeaderboardPage />
      case 'feedback': return <FeedbackPage />
      case 'delivery': return <DeliveryPage />
      case 'ad-platform': return <AdPlatformPage />
      case 'inventory': return <InventoryPage />
      default: return <DashboardPage />
    }
  }

  return (
    <SidebarProvider>
      <Sidebar variant="inset" collapsible="icon">
        <AppSidebar />
      </Sidebar>
      <SidebarInset className="min-h-screen flex flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 h-4" />
          {currentPage !== workspaceHome && (
            <button
              type="button"
              onClick={() => setCurrentPage(workspaceHome)}
              aria-label="Back to workspace home"
              className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back</span>
            </button>
          )}
          <h1 className="text-base sm:text-lg font-semibold truncate">
            {pageLabels[currentPage] || 'Dashboard'}
          </h1>
          <VenueSwitcher />
          <div className="ml-auto flex items-center gap-2 shrink-0">
            {session && (
              <span className="text-xs text-muted-foreground hidden sm:inline">
                {session.name}
              </span>
            )}
            <button
              onClick={logout}
              className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-accent transition-colors text-muted-foreground hover:text-foreground"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>
        <main className="flex-1 overflow-auto p-3 sm:p-4 md:p-6">
          {renderPage(currentPage)}
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}