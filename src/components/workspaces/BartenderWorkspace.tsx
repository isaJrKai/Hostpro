'use client'

import React, { useMemo } from 'react'
import dynamic from 'next/dynamic'
import { useNavigation, type Page } from '@/store/navigation'
import { useAuth } from '@/store/auth'
import { useQuery } from '@tanstack/react-query'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { MobileWorkspaceLayout } from '@/components/workspaces/MobileWorkspaceLayout'
import { Wine, ShoppingCart, Receipt, Clock, AlertCircle, DollarSign } from 'lucide-react'
import { timeAgo, formatCurrency } from '@/lib/format'

const POSPage = dynamic(() => import('@/components/pages/POSPage'), { ssr: false })
const BillingPage = dynamic(() => import('@/components/pages/BillingPage'), { ssr: false })

// ─── Types ────────────────────────────────────────────────────────────────────

interface OrderItem {
  id: string
  quantity: number
  price: number
  menuItem: { name: string }
}

interface BarOrder {
  id: string
  orderNumber: string
  type: string
  status: string
  totalAmount: number
  createdAt: string
  items: OrderItem[]
}

interface Bill {
  id: string
  paymentStatus: string
  totalAmount: number
  createdAt: string
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getGreeting(): string {
  const h = new Date().getHours()
  if (h >= 5 && h < 12) return 'Good morning'
  if (h >= 12 && h < 17) return 'Good afternoon'
  return 'Good evening'
}

function isToday(dateStr: string): boolean {
  const d = new Date(dateStr)
  const now = new Date()
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  )
}

const STATUS_STYLES: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400 border-amber-200 dark:border-amber-800/40',
  PREPARING: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400 border-blue-200 dark:border-blue-800/40',
  READY: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 border-green-200 dark:border-green-800/40',
  SERVED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/40',
}

function getStatusStyle(status: string): string {
  return STATUS_STYLES[status] ?? 'bg-muted text-muted-foreground'
}

// ─── Tabs Config ──────────────────────────────────────────────────────────────

const tabs: { page: Page; label: string; icon: React.ElementType }[] = [
  { page: 'bartender-home', label: 'Home', icon: Wine },
  { page: 'pos', label: 'POS', icon: ShoppingCart },
  { page: 'bartender-tabs', label: 'Tabs', icon: Receipt },
  { page: 'billing', label: 'Payments', icon: DollarSign },
]

// ─── Sub-Components ───────────────────────────────────────────────────────────

interface StatCardProps {
  label: string
  value: string | number
  icon: React.ElementType
  iconColor: string
  loading: boolean
}

function StatCard({ label, value, icon: Icon, iconColor, loading }: StatCardProps) {
  return (
    <Card className="gap-0 py-4">
      <CardContent className="p-4 flex items-center gap-3">
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${iconColor}`}>
          <Icon className="h-5 w-5 text-white" />
        </div>
        <div className="min-w-0 flex-1">
          {loading ? (
            <>
              <Skeleton className="h-4 w-16 mb-1" />
              <Skeleton className="h-6 w-10" />
            </>
          ) : (
            <>
              <p className="text-xs text-muted-foreground truncate">{label}</p>
              <p className="text-lg font-bold leading-tight">{value}</p>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

interface HomeViewProps {
  name: string
  openTabs: number
  pendingDrinks: number
  todayRevenue: number
  currency: string
  loading: boolean
  onNewTab: () => void
  onViewTabs: () => void
  onPayments: () => void
}

function HomeView({
  name,
  openTabs,
  pendingDrinks,
  todayRevenue,
  currency,
  loading,
  onNewTab,
  onViewTabs,
  onPayments,
}: HomeViewProps) {
  return (
    <div className="space-y-6 p-4">
      {/* Greeting */}
      <div>
        <h2 className="text-lg font-semibold">
          {getGreeting()}, {name}
        </h2>
        <p className="text-sm text-muted-foreground">
          Here&apos;s your bar station overview
        </p>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-3 gap-3">
        <StatCard
          label="Open Tabs"
          value={openTabs}
          icon={Receipt}
          iconColor="bg-amber-500"
          loading={loading}
        />
        <StatCard
          label="Pending Drinks"
          value={pendingDrinks}
          icon={Clock}
          iconColor="bg-blue-500"
          loading={loading}
        />
        <StatCard
          label="Today's Revenue"
          value={formatCurrency(todayRevenue, currency)}
          icon={DollarSign}
          iconColor="bg-emerald-500"
          loading={loading}
        />
      </div>

      {/* Quick Actions */}
      <div className="space-y-2">
        <h3 className="text-sm font-medium text-muted-foreground">Quick Actions</h3>
        <div className="grid grid-cols-3 gap-3">
          <button
            onClick={onNewTab}
            className="flex flex-col items-center gap-2 rounded-xl border bg-card p-4 transition-colors hover:bg-accent active:scale-[0.97]"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/30">
              <Wine className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <span className="text-xs font-medium">New Tab</span>
          </button>
          <button
            onClick={onViewTabs}
            className="flex flex-col items-center gap-2 rounded-xl border bg-card p-4 transition-colors hover:bg-accent active:scale-[0.97]"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/30">
              <Receipt className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            </div>
            <span className="text-xs font-medium">View Tabs</span>
          </button>
          <button
            onClick={onPayments}
            className="flex flex-col items-center gap-2 rounded-xl border bg-card p-4 transition-colors hover:bg-accent active:scale-[0.97]"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-900/30">
              <DollarSign className="h-5 w-5 text-rose-600 dark:text-rose-400" />
            </div>
            <span className="text-xs font-medium">Payments</span>
          </button>
        </div>
      </div>

      {/* Pending Drinks Alert */}
      {!loading && pendingDrinks > 0 && (
        <Card className="gap-0 py-3 border-amber-200 dark:border-amber-800/40 bg-amber-50/50 dark:bg-amber-950/20">
          <CardContent className="p-4 flex items-center gap-3">
            <AlertCircle className="h-5 w-5 text-amber-500 shrink-0" />
            <p className="text-sm text-amber-800 dark:text-amber-300">
              <span className="font-semibold">{pendingDrinks}</span>{' '}
              {pendingDrinks === 1 ? 'drink' : 'drinks'} waiting to be prepared or picked up
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

interface TabsViewProps {
  orders: BarOrder[]
  loading: boolean
  currency: string
}

function TabsView({ orders, loading, currency }: TabsViewProps) {
  if (loading) {
    return (
      <div className="p-4 space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i} className="gap-0 py-3">
            <CardContent className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <div className="flex items-center justify-between">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-4 w-14" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    )
  }

  if (orders.length === 0) {
    return (
      <div className="p-4">
        <EmptyState
          icon={Wine}
          title="No open tabs"
          description="There are no active bar tabs right now. Start a new tab from the POS."
        />
      </div>
    )
  }

  return (
    <div className="p-4 space-y-3">
      <p className="text-sm text-muted-foreground px-1">
        {orders.length} active {orders.length === 1 ? 'tab' : 'tabs'}
      </p>
      <div className="max-h-[calc(100dvh-14rem)] overflow-y-auto space-y-3">
        {orders.map((order) => {
          const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0)
          return (
            <Card key={order.id} className="gap-0 py-3">
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">{order.orderNumber}</p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <Clock className="h-3 w-3 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground">{timeAgo(order.createdAt)}</span>
                    </div>
                  </div>
                  <Badge variant="outline" className={getStatusStyle(order.status)}>
                    {order.status}
                  </Badge>
                </div>
                <div className="flex items-center justify-between mt-3 pt-3 border-t">
                  <span className="text-xs text-muted-foreground">
                    {itemCount} {itemCount === 1 ? 'item' : 'items'}
                  </span>
                  <span className="text-sm font-semibold">
                    {formatCurrency(order.totalAmount, currency)}
                  </span>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function BartenderWorkspace() {
  const { session } = useAuth()
  const { currentPage, setCurrentPage } = useNavigation()

  // Fetch all BAR orders
  const { data: allOrders, isLoading: ordersLoading, isError: ordersError } = useQuery<BarOrder[]>({
    queryKey: ['bartender-bar-orders'],
    queryFn: async () => {
      const res = await fetch('/api/orders?type=BAR', {
        headers: { Authorization: `Bearer ${session?.token}` },
      })
      if (!res.ok) throw new Error('Failed to fetch orders')
      return res.json()
    },
    enabled: !!session?.token,
    refetchInterval: 30_000,
  })

  // Fetch bills for today's revenue calculation
  const { data: allBills, isLoading: billsLoading, isError: billsError } = useQuery<Bill[]>({
    queryKey: ['bartender-paid-bills'],
    queryFn: async () => {
      const res = await fetch('/api/bills?paymentStatus=PAID', {
        headers: { Authorization: `Bearer ${session?.token}` },
      })
      if (!res.ok) throw new Error('Failed to fetch bills')
      return res.json()
    },
    enabled: !!session?.token,
    refetchInterval: 60_000,
  })

  // Derived data
  const activeBarOrders = useMemo(
    () => allOrders?.filter((o) => !['COMPLETED', 'CANCELLED'].includes(o.status)) ?? [],
    [allOrders],
  )

  const pendingDrinksCount = useMemo(
    () => allOrders?.filter((o) => ['PENDING', 'PREPARING'].includes(o.status)).length ?? 0,
    [allOrders],
  )

  const todayRevenue = useMemo(
    () =>
      allBills
        ?.filter((b) => b.paymentStatus === 'PAID' && isToday(b.createdAt))
        .reduce((sum, b) => sum + b.totalAmount, 0) ?? 0,
    [allBills],
  )

  const currency = session?.currency ?? 'USD'

  // Guard: no session
  if (!session) return null

  return (
    <MobileWorkspaceLayout tabs={tabs} title="Bar Station">
      {/* ── Home ───────────────────────────────────────── */}
      {currentPage === 'bartender-home' && (
        <>
          {(ordersError || billsError) && (
            <div className="p-4">
              <Card className="gap-0 py-3 border-destructive/50 bg-destructive/5">
                <CardContent className="p-4 flex items-center gap-3">
                  <AlertCircle className="h-5 w-5 text-destructive shrink-0" />
                  <p className="text-sm text-destructive">
                    Unable to load station data. Please try again.
                  </p>
                </CardContent>
              </Card>
            </div>
          )}
          <HomeView
            name={session.name}
            openTabs={activeBarOrders.length}
            pendingDrinks={pendingDrinksCount}
            todayRevenue={todayRevenue}
            currency={currency}
            loading={ordersLoading || billsLoading}
            onNewTab={() => setCurrentPage('pos')}
            onViewTabs={() => setCurrentPage('bartender-tabs')}
            onPayments={() => setCurrentPage('billing')}
          />
        </>
      )}

      {/* ── POS ────────────────────────────────────────── */}
      {currentPage === 'pos' && <POSPage />}

      {/* ── Tabs ───────────────────────────────────────── */}
      {currentPage === 'bartender-tabs' && (
        <TabsView
          orders={activeBarOrders}
          loading={ordersLoading}
          currency={currency}
        />
      )}

      {/* ── Payments ───────────────────────────────────── */}
      {currentPage === 'billing' && <BillingPage />}
    </MobileWorkspaceLayout>
  )
}