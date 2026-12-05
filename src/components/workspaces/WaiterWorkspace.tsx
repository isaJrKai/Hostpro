'use client'

import dynamic from 'next/dynamic'
import { useNavigation, type Page } from '@/store/navigation'
import { useAuth } from '@/store/auth'
import { useQuery } from '@tanstack/react-query'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import {
  UtensilsCrossed,
  Grid3X3,
  ShoppingCart,
  Receipt,
  ClipboardList,
  Clock,
  DollarSign,
  AlertCircle,
  Plus,
} from 'lucide-react'
import { MobileWorkspaceLayout } from '@/components/workspaces/MobileWorkspaceLayout'

const POSPage = dynamic(() => import('@/components/pages/POSPage'), { ssr: false })
const TablesPage = dynamic(() => import('@/components/pages/TablesPage'), { ssr: false })
const BillingPage = dynamic(() => import('@/components/pages/BillingPage'), { ssr: false })

const tabs: { page: Page; label: string; icon: React.ElementType }[] = [
  { page: 'waiter-home', label: 'Home', icon: ClipboardList },
  { page: 'tables', label: 'Tables', icon: Grid3X3 },
  { page: 'pos', label: 'POS', icon: UtensilsCrossed },
  { page: 'waiter-orders', label: 'Orders', icon: ShoppingCart },
  { page: 'billing', label: 'Payments', icon: Receipt },
]

function getGreeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

const STATUS_BADGE_STYLES: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
  PREPARING: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950 dark:text-sky-300 dark:border-sky-800',
  READY: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800',
  SERVED: 'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-950 dark:text-teal-300 dark:border-teal-800',
  COMPLETED: 'bg-gray-100 text-gray-800 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700',
  CANCELLED: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
}

/* ─── Waiter Home ─── */
function WaiterHome() {
  const { session } = useAuth()
  const token = session?.token

  const headers = { Authorization: `Bearer ${token}` }

  const tablesQuery = useQuery({
    queryKey: ['waiter-tables'],
    queryFn: async () => {
      const r = await fetch('/api/tables', { headers })
      if (!r.ok) throw new Error('Failed')
      return r.json()
    },
  })

  const ordersQuery = useQuery({
    queryKey: ['waiter-orders-stats'],
    queryFn: async () => {
      const r = await fetch('/api/orders', { headers })
      if (!r.ok) throw new Error('Failed')
      return r.json()
    },
  })

  const billsQuery = useQuery({
    queryKey: ['waiter-bills-stats'],
    queryFn: async () => {
      const r = await fetch('/api/bills', { headers })
      if (!r.ok) throw new Error('Failed')
      return r.json()
    },
  })

  const tables: Array<{ status: string }> = tablesQuery.data ?? []
  const orders: Array<{ status: string }> = ordersQuery.data ?? []
  const bills: Array<{ paymentStatus: string }> = billsQuery.data ?? []

  const assignedTables = tables.filter((t) => t.status === 'AVAILABLE').length
  const ordersWaiting = orders.filter((o) => o.status === 'PENDING' || o.status === 'PREPARING').length
  const paymentsPending = bills.filter((b) => b.paymentStatus === 'UNPAID').length

  const isLoading = tablesQuery.isLoading || ordersQuery.isLoading || billsQuery.isLoading
  const isError = tablesQuery.isError || ordersQuery.isError || billsQuery.isError

  const { setCurrentPage } = useNavigation()

  const greeting = getGreeting()

  const quickActions = [
    { label: 'Take Order', icon: Plus, page: 'pos' as Page, color: 'bg-primary hover:bg-primary/90 text-primary-foreground' },
    { label: 'View Tables', icon: Grid3X3, page: 'tables' as Page, color: 'bg-sky-600 hover:bg-sky-700 text-white' },
    { label: 'Orders', icon: ShoppingCart, page: 'waiter-orders' as Page, color: 'bg-amber-600 hover:bg-amber-700 text-white' },
    { label: 'Payments', icon: Receipt, page: 'billing' as Page, color: 'bg-purple-600 hover:bg-purple-700 text-white' },
  ]

  return (
    <div className="space-y-6 p-4">
      {/* Greeting */}
      <div>
        <h2 className="text-xl font-bold">
          {greeting}, {session?.name ?? 'Waiter'}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          {session?.businessName ?? 'Your station'} &middot; {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
        </p>
      </div>

      {/* Stat Cards */}
      {isLoading ? (
        <div className="grid grid-cols-3 gap-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} className="py-4">
              <CardContent className="p-4 space-y-2">
                <Skeleton className="h-4 w-16" />
                <Skeleton className="h-8 w-10" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : isError ? (
        <Card className="border-destructive/50">
          <CardContent className="flex items-center gap-3 p-4">
            <AlertCircle className="h-5 w-5 text-destructive shrink-0" />
            <p className="text-sm text-destructive">Failed to load stats. Pull down to retry.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-3 gap-3">
          <Card className="py-4">
            <CardContent className="p-4 space-y-1">
              <div className="flex items-center gap-1.5">
                <Grid3X3 className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">Assigned Tables</span>
              </div>
              <p className="text-2xl font-bold">{assignedTables}</p>
            </CardContent>
          </Card>
          <Card className="py-4">
            <CardContent className="p-4 space-y-1">
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">Orders Waiting</span>
              </div>
              <p className="text-2xl font-bold">{ordersWaiting}</p>
            </CardContent>
          </Card>
          <Card className="py-4">
            <CardContent className="p-4 space-y-1">
              <div className="flex items-center gap-1.5">
                <DollarSign className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">Payments Pending</span>
              </div>
              <p className="text-2xl font-bold">{paymentsPending}</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Quick Actions */}
      <div>
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Quick Actions</h3>
        <div className="grid grid-cols-2 gap-3">
          {quickActions.map((action) => {
            const Icon = action.icon
            return (
              <button
                key={action.page}
                onClick={() => setCurrentPage(action.page)}
                className={`flex items-center justify-center gap-2.5 rounded-xl h-14 font-medium text-sm transition-colors ${action.color}`}
              >
                <Icon className="h-5 w-5" />
                {action.label}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/* ─── Waiter Orders ─── */
function WaiterOrders() {
  const { session } = useAuth()
  const token = session?.token
  const headers = { Authorization: `Bearer ${token}` }

  const { data: orders, isLoading, isError, refetch } = useQuery({
    queryKey: ['waiter-orders-list'],
    queryFn: async () => {
      const r = await fetch('/api/orders', { headers })
      if (!r.ok) throw new Error('Failed')
      return r.json()
    },
    refetchInterval: 15_000,
  })

  if (isLoading) {
    return (
      <div className="p-4 space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-4 space-y-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3 w-40" />
              <div className="flex justify-between">
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="h-4 w-16" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    )
  }

  if (isError) {
    return (
      <div className="p-4">
        <Card className="border-destructive/50">
          <CardContent className="flex items-center gap-3 p-4">
            <AlertCircle className="h-5 w-5 text-destructive shrink-0" />
            <p className="text-sm text-destructive">Failed to load orders.</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  const activeOrders = (orders ?? []).filter(
    (o: { status: string }) => ['PENDING', 'PREPARING', 'READY'].includes(o.status)
  )

  if (activeOrders.length === 0) {
    return (
      <div className="p-4">
        <EmptyState
          icon={ShoppingCart}
          title="No active orders"
          description="There are no pending, preparing, or ready orders right now."
        />
      </div>
    )
  }

  const currency = session?.currency ?? '$'

  return (
    <div className="p-4 space-y-3">
      {activeOrders.map((order: {
        id: string
        orderNumber?: string
        status: string
        total: number
        table: { name: string } | null
        items: unknown[]
        createdAt: string
      }) => {
        const statusStyle = STATUS_BADGE_STYLES[order.status] ?? STATUS_BADGE_STYLES.PENDING
        const itemCount = order.items?.length ?? 0
        const displayName = order.orderNumber ? `#${order.orderNumber}` : `Order ${order.id.slice(0, 8)}`

        return (
          <Card key={order.id}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between">
                <div className="min-w-0">
                  <p className="font-semibold text-sm">{displayName}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {order.table?.name ?? 'No table'} &middot; {itemCount} {itemCount === 1 ? 'item' : 'items'}
                  </p>
                </div>
                <Badge variant="outline" className={statusStyle}>
                  {order.status}
                </Badge>
              </div>
              <div className="flex items-center justify-between mt-3 pt-3 border-t">
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {new Date(order.createdAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                </span>
                <span className="text-sm font-semibold">{currency}{Number(order.total ?? 0).toFixed(2)}</span>
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

/* ─── Main Workspace ─── */
export function WaiterWorkspace() {
  const { currentPage } = useNavigation()

  return (
    <MobileWorkspaceLayout tabs={tabs} title="Waiter Station">
      {currentPage === 'waiter-home' && <WaiterHome />}
      {currentPage === 'tables' && <TablesPage />}
      {currentPage === 'pos' && <POSPage />}
      {currentPage === 'waiter-orders' && <WaiterOrders />}
      {currentPage === 'billing' && <BillingPage />}
    </MobileWorkspaceLayout>
  )
}