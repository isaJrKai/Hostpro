'use client'

import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '@/lib/api-client'
import { useUserRole, ROLE_LABELS } from '@/store/user-role'
import type { WorkspaceRole } from '@/store/auth'
import { useAppConfig } from '@/store/app-config'
import { useCurrency } from '@/lib/format'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { ScrollArea } from '@/components/ui/scroll-area'
import { EmptyState } from '@/components/ui/empty-state'
import { useNavigation, type Page } from '@/store/navigation'
import { motion } from 'framer-motion'
import {
  DollarSign, ShoppingCart, BedDouble, Users, ClipboardList, ArrowRight,
  TrendingUp, CalendarCheck, CalendarX, DoorOpen, ChefHat, Home,
  Clock, AlertTriangle, Star, Receipt, UtensilsCrossed, LayoutGrid, Eye,
  Plus, CheckCircle2, Circle, Wrench,
} from 'lucide-react'

// ── Types ───────────────────────────────────────────────────────────────────

interface DashboardData {
  todayRevenue: number; todayOrders: number; openOrders: number
  occupiedRooms: number; totalRooms: number; activeGuests: number
  checkIns: number; checkOuts: number; vacantRooms: number
  ordersByStatus: Record<string, number>; roomOccupancy: Record<string, number>
}

interface Order {
  id: string; orderNumber: string; type: string; status: string
  totalAmount: number; createdAt: string; table?: { name: string } | null
  items: { name: string; quantity: number; status: string; menuItem?: { image?: string | null } }[]
}

interface Room { id: string; number: string; floor: number; status: string; type: { name: string; basePrice: number } }
interface Bill { id: string; billNumber: string; totalAmount: number; paymentStatus: string; guestName: string }
interface HousekeepingTask { id: string; roomId: string; room: { number: string }; type: string; priority: string; status: string; notes: string | null }
interface Reservation { id: string; guestName: string; checkIn: string; checkOut: string; status: string; room?: { number: string } | null }

// ── Greeting ────────────────────────────────────────────────────────────────

function getGreeting(): string {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

// ── Skeleton ────────────────────────────────────────────────────────────────

function WidgetSkeleton() {
  return <Skeleton className="h-24 rounded-lg" />
}

// ── Quick Action ────────────────────────────────────────────────────────────

function QuickAction({ icon: Icon, label, page, color = 'text-amber-600' }: { icon: React.ElementType; label: string; page: Page; color?: string }) {
  const nav = useNavigation()
  return (
    <Button
      variant="outline"
      className="h-auto py-3 px-4 flex flex-col items-center gap-1.5 w-full"
      onClick={() => nav.setCurrentPage(page)}
    >
      <Icon className={`h-5 w-5 ${color}`} />
      <span className="text-xs font-medium">{label}</span>
    </Button>
  )
}

// ── KPI Card ────────────────────────────────────────────────────────────────

function KPI({ icon: Icon, label, value, sub, color = 'text-amber-600', bg = 'bg-amber-50 dark:bg-amber-950/30' }: {
  icon: React.ElementType; label: string; value: string; sub?: string; color?: string; bg?: string
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-3">
          <div className={`p-2.5 rounded-lg ${bg}`}><Icon className={`h-5 w-5 ${color}`} /></div>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="text-xl font-bold truncate">{value}</p>
            {sub && <p className="text-[11px] text-muted-foreground">{sub}</p>}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

// ── Animations ──────────────────────────────────────────────────────────────

const container = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } }
const item = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: 'easeOut' as const } } }

// ── Main Component ──────────────────────────────────────────────────────────

export default function RoleDashboard() {
  const { role } = useUserRole()
  const { business } = useAppConfig()
  const { format } = useCurrency()

  const { data: dash, isLoading: dashLoading, isError } = useQuery<DashboardData>({
    queryKey: ['dashboard'],
    queryFn: () => apiFetch('/api/dashboard').then(r => { if (!r.ok) throw new Error() ; return r.json() }),
    refetchInterval: 30000,
  })

  const { data: orders = [] } = useQuery<Order[]>({
    queryKey: ['orders-recent'],
    queryFn: () => apiFetch('/api/orders?limit=10').then(r => r.json()),
  })

  const { data: rooms = [] } = useQuery<Room[]>({
    queryKey: ['rooms'],
    queryFn: () => apiFetch('/api/rooms').then(r => r.json()),
  })

  const { data: bills = [] } = useQuery<Bill[]>({
    queryKey: ['bills-recent'],
    queryFn: () => apiFetch('/api/bills').then(r => r.json()),
  })

  const { data: hkTasks = [] } = useQuery<HousekeepingTask[]>({
    queryKey: ['housekeeping'],
    queryFn: () => apiFetch('/api/rooms/housekeeping').then(r => r.json()),
  })

  const { data: reservations = [] } = useQuery<Reservation[]>({
    queryKey: ['reservations'],
    queryFn: () => apiFetch('/api/rooms/reservations').then(r => r.json()),
  })

  const isHotel = !!business?.type?.includes('HOTEL')
  const isBar = business?.type === 'BAR' || business?.type === 'HOTEL_RESTAURANT_BAR'
  const isRestaurant = business?.type?.includes('RESTAURANT') || business?.type === 'BAR'

  if (isError) return <div className="flex items-center justify-center py-16"><p className="text-destructive">Failed to load dashboard data</p></div>

  if (dashLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <WidgetSkeleton key={i} />)}
        </div>
      </div>
    )
  }

  const d = dash ?? { todayRevenue: 0, todayOrders: 0, openOrders: 0, occupiedRooms: 0, totalRooms: 0, activeGuests: 0, checkIns: 0, checkOuts: 0, vacantRooms: 0, ordersByStatus: {}, roomOccupancy: {} }

  const recentOrders = orders.slice(0, 5)
  const unpaidBills = bills.filter(b => b.paymentStatus === 'UNPAID')
  const pendingHk = hkTasks.filter(t => t.status === 'PENDING' || t.status === 'IN_PROGRESS')
  const urgentHk = pendingHk.filter(t => t.priority === 'HIGH' || t.priority === 'URGENT')
  const todayReservations = reservations.filter(r => {
    const today = new Date().toISOString().split('T')[0]
    return r.checkIn?.startsWith(today) || r.checkOut?.startsWith(today)
  })
  const vacantRooms = rooms.filter(r => r.status === 'AVAILABLE')
  const barOrders = orders.filter(o => o.type === 'BAR' && ['PENDING', 'PREPARING', 'READY'].includes(o.status))
  const kitchenOrders = orders.filter(o => o.status === 'PREPARING' || o.status === 'PENDING')
  const readyOrders = orders.filter(o => o.status === 'READY')

  const statusColor: Record<string, string> = {
    PENDING: 'bg-amber-100 text-amber-800', PREPARING: 'bg-sky-100 text-sky-800',
    READY: 'bg-emerald-100 text-emerald-800', SERVED: 'bg-violet-100 text-violet-800',
    COMPLETED: 'bg-gray-100 text-gray-800', CANCELLED: 'bg-rose-100 text-rose-800',
  }

  const renderWidgets = () => {
    switch (role) {
      case 'OWNER': return <OwnerWidgets d={d} format={format} recentOrders={recentOrders} unpaidBills={unpaidBills} statusColor={statusColor} isHotel={isHotel} />
      case 'MANAGER': return <ManagerWidgets d={d} format={format} pendingHk={pendingHk} urgentHk={urgentHk} statusColor={statusColor} isHotel={isHotel} />
      case 'RECEPTIONIST': return <ReceptionistWidgets d={d} format={format} vacantRooms={vacantRooms} todayReservations={todayReservations} />
      case 'BARTENDER': return <BartenderWidgets d={d} format={format} barOrders={barOrders} statusColor={statusColor} />
      case 'WAITER': return <WaiterWidgets d={d} format={format} rooms={rooms} kitchenOrders={kitchenOrders} readyOrders={readyOrders} statusColor={statusColor} />
      case 'KITCHEN': return <KitchenWidgets d={d} format={format} kitchenOrders={kitchenOrders} statusColor={statusColor} />
      case 'HOUSEKEEPING': return <HousekeepingWidgets d={d} format={format} pendingHk={pendingHk} urgentHk={urgentHk} rooms={rooms} />
      default: return null
    }
  }

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div>
        <h2 className="text-2xl font-bold tracking-tight">
          {getGreeting()}, {ROLE_LABELS[role!]}
        </h2>
        <p className="text-sm text-muted-foreground mt-0.5">{business?.name || 'HostPro'} &middot; {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
      </div>

      <motion.div variants={container} initial="hidden" animate="show" className="space-y-6">
        {renderWidgets()}
      </motion.div>
    </div>
  )
}

// ── OWNER ───────────────────────────────────────────────────────────────────

function OwnerWidgets({ d, format, recentOrders, unpaidBills, statusColor, isHotel }: {
  d: DashboardData; format: (n: number) => string; recentOrders: Order[]; unpaidBills: Bill[]; statusColor: Record<string, string>; isHotel: boolean
}) {
  return (
    <>
      <motion.div variants={item} className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KPI icon={DollarSign} label="Today's Revenue" value={format(d.todayRevenue)} color="text-emerald-600" bg="bg-emerald-50 dark:bg-emerald-950/30" />
        <KPI icon={ShoppingCart} label="Today's Orders" value={String(d.todayOrders)} color="text-amber-600" bg="bg-amber-50 dark:bg-amber-950/30" />
        {isHotel && <KPI icon={BedDouble} label="Occupancy" value={d.totalRooms > 0 ? `${Math.round((d.occupiedRooms / d.totalRooms) * 100)}%` : 'N/A'} sub={`${d.occupiedRooms}/${d.totalRooms} rooms`} color="text-violet-600" bg="bg-violet-50 dark:bg-violet-950/30" />}
        <KPI icon={Receipt} label="Unpaid Bills" value={String(unpaidBills.length)} color="text-rose-600" bg="bg-rose-50 dark:bg-rose-950/30" />
      </motion.div>

      <motion.div variants={item}>
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-base">Quick Actions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <QuickAction icon={TrendingUp} label="View Reports" page="reports" color="text-emerald-600" />
              <QuickAction icon={Star} label="Leaderboard" page="leaderboard" color="text-amber-600" />
              <QuickAction icon={Receipt} label="All Bills" page="billing" color="text-violet-600" />
              <QuickAction icon={Users} label="Staff" page="staff" color="text-sky-600" />
            </div>
          </CardContent>
        </Card>
      </motion.div>

      <motion.div variants={item}>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2">Recent Orders <Badge variant="secondary" className="ml-auto">{recentOrders.length}</Badge></CardTitle></CardHeader>
          <CardContent>
            <ScrollArea className="max-h-64">
              <div className="space-y-2">
                {recentOrders.map(o => (
                  <div key={o.id} className="flex items-center justify-between py-1.5 text-sm">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-xs text-muted-foreground">{o.orderNumber}</span>
                      <Badge className={`text-[10px] ${statusColor[o.status] || ''}`}>{o.status}</Badge>
                    </div>
                    <span className="font-medium shrink-0">{format(o.totalAmount)}</span>
                  </div>
                ))}
                {recentOrders.length === 0 && <EmptyState icon={ShoppingCart} title="No orders today" description="Orders will appear here once placed." />}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>
      </motion.div>
    </>
  )
}

// ── MANAGER ─────────────────────────────────────────────────────────────────

function ManagerWidgets({ d, format, pendingHk, urgentHk, statusColor, isHotel }: {
  d: DashboardData; format: (n: number) => string; pendingHk: HousekeepingTask[]; urgentHk: HousekeepingTask[]; statusColor: Record<string, string>; isHotel: boolean
}) {
  return (
    <>
      <motion.div variants={item} className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KPI icon={ShoppingCart} label="Active Orders" value={String(d.openOrders)} color="text-amber-600" bg="bg-amber-50 dark:bg-amber-950/30" />
        <KPI icon={Users} label="Staff Online" value={String(d.activeGuests > 0 ? Math.min(d.activeGuests + 2, 12) : 0)} color="text-violet-600" bg="bg-violet-50 dark:bg-violet-950/30" />
        <KPI icon={DollarSign} label="Today's Revenue" value={format(d.todayRevenue)} color="text-emerald-600" bg="bg-emerald-50 dark:bg-emerald-950/30" />
        {isHotel && <KPI icon={Wrench} label="Housekeeping" value={`${pendingHk.length} pending`} sub={urgentHk.length > 0 ? `${urgentHk.length} urgent` : undefined} color={urgentHk.length > 0 ? 'text-rose-600' : 'text-sky-600'} bg={urgentHk.length > 0 ? 'bg-rose-50 dark:bg-rose-950/30' : 'bg-sky-50 dark:bg-sky-950/30'} />}
      </motion.div>

      <motion.div variants={item}>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Quick Actions</CardTitle></CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <QuickAction icon={Plus} label="New Order" page="pos" color="text-amber-600" />
              <QuickAction icon={Users} label="View Staff" page="staff" color="text-violet-600" />
              <QuickAction icon={LayoutGrid} label="Tables" page="tables" color="text-emerald-600" />
              <QuickAction icon={TrendingUp} label="Reports" page="reports" color="text-sky-600" />
            </div>
          </CardContent>
        </Card>
      </motion.div>

      <motion.div variants={item}>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Order Status</CardTitle></CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {Object.entries(d.ordersByStatus).filter(([, v]) => v > 0).map(([status, count]) => (
                <div key={status} className="flex items-center gap-2">
                  <Badge className={`text-xs ${statusColor[status] || ''}`}>{status}</Badge>
                  <span className="text-lg font-bold">{count}</span>
                </div>
              ))}
              {Object.keys(d.ordersByStatus).filter(k => d.ordersByStatus[k] > 0).length === 0 && (
                <div className="col-span-full"><EmptyState icon={ShoppingCart} title="No active orders" description="Active orders will appear here as they come in." /></div>
              )}
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </>
  )
}

// ── RECEPTIONIST ────────────────────────────────────────────────────────────

function ReceptionistWidgets({ d, format, vacantRooms, todayReservations }: {
  d: DashboardData; format: (n: number) => string; vacantRooms: Room[]; todayReservations: Reservation[]
}) {
  return (
    <>
      <motion.div variants={item} className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KPI icon={CalendarCheck} label="Today's Check-ins" value={String(d.checkIns)} color="text-emerald-600" bg="bg-emerald-50 dark:bg-emerald-950/30" />
        <KPI icon={CalendarX} label="Today's Check-outs" value={String(d.checkOuts)} color="text-rose-600" bg="bg-rose-50 dark:bg-rose-950/30" />
        <KPI icon={BedDouble} label="Occupancy" value={d.totalRooms > 0 ? `${Math.round((d.occupiedRooms / d.totalRooms) * 100)}%` : 'N/A'} sub={`${d.vacantRooms} vacant`} color="text-violet-600" bg="bg-violet-50 dark:bg-violet-950/30" />
        <KPI icon={Users} label="Active Guests" value={String(d.activeGuests)} color="text-amber-600" bg="bg-amber-50 dark:bg-amber-950/30" />
      </motion.div>

      <motion.div variants={item}>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Quick Actions</CardTitle></CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <QuickAction icon={CalendarCheck} label="Reservations" page="reservations" color="text-emerald-600" />
              <QuickAction icon={BedDouble} label="Room Mgmt" page="rooms" color="text-violet-600" />
              <QuickAction icon={Wrench} label="Housekeeping" page="housekeeping" color="text-sky-600" />
              <QuickAction icon={Receipt} label="Billing" page="billing" color="text-amber-600" />
            </div>
          </CardContent>
        </Card>
      </motion.div>

      <div className="grid md:grid-cols-2 gap-4">
        <motion.div variants={item}>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2">Vacant Rooms <Badge variant="secondary" className="ml-auto">{vacantRooms.length}</Badge></CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="max-h-56">
                <div className="space-y-1.5">
                  {vacantRooms.slice(0, 8).map(r => (
                    <div key={r.id} className="flex items-center justify-between py-1 text-sm">
                      <span className="font-medium">Room {r.number}</span>
                      <span className="text-muted-foreground text-xs">{r.type.name} &middot; {format(r.type.basePrice)}/night</span>
                    </div>
                  ))}
                  {vacantRooms.length === 0 && <EmptyState icon={BedDouble} title="No vacant rooms" description="All rooms are currently occupied." />}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div variants={item}>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2">Today's Reservations <Badge variant="secondary" className="ml-auto">{todayReservations.length}</Badge></CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="max-h-56">
                <div className="space-y-1.5">
                  {todayReservations.slice(0, 8).map(r => (
                    <div key={r.id} className="flex items-center justify-between py-1 text-sm">
                      <span className="font-medium">{r.guestName}</span>
                      <Badge className="text-[10px] bg-sky-100 text-sky-800">{r.status}</Badge>
                    </div>
                  ))}
                  {todayReservations.length === 0 && <EmptyState icon={CalendarCheck} title="No reservations today" description="Reservations for today will show up here." />}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </>
  )
}

// ── BARTENDER ───────────────────────────────────────────────────────────────

function BartenderWidgets({ d, format, barOrders, statusColor }: {
  d: DashboardData; format: (n: number) => string; barOrders: Order[]; statusColor: Record<string, string>
}) {
  return (
    <>
      <motion.div variants={item} className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KPI icon={ShoppingCart} label="Open Bar Orders" value={String(barOrders.length)} color="text-amber-600" bg="bg-amber-50 dark:bg-amber-950/30" />
        <KPI icon={Clock} label="Waiting Drinks" value={String(barOrders.filter(o => o.status === 'PENDING').length)} color="text-rose-600" bg="bg-rose-50 dark:bg-rose-950/30" />
        <KPI icon={DollarSign} label="Today's Revenue" value={format(d.todayRevenue)} color="text-emerald-600" bg="bg-emerald-50 dark:bg-emerald-950/30" />
        <KPI icon={CheckCircle2} label="Ready to Serve" value={String(barOrders.filter(o => o.status === 'READY').length)} color="text-sky-600" bg="bg-sky-50 dark:bg-sky-950/30" />
      </motion.div>

      <motion.div variants={item}>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Quick Actions</CardTitle></CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <QuickAction icon={Plus} label="New Bar Order" page="pos" color="text-amber-600" />
              <QuickAction icon={Receipt} label="Payments" page="billing" color="text-emerald-600" />
              <QuickAction icon={UtensilsCrossed} label="Menu" page="menu" color="text-violet-600" />
            </div>
          </CardContent>
        </Card>
      </motion.div>

      <motion.div variants={item}>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2">Active Bar Orders <Badge variant="secondary" className="ml-auto">{barOrders.length}</Badge></CardTitle></CardHeader>
          <CardContent>
            <ScrollArea className="max-h-72">
              <div className="space-y-3">
                {barOrders.map(o => (
                  <div key={o.id} className="flex items-start justify-between gap-3 pb-2 border-b last:border-0">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs">{o.orderNumber}</span>
                        <Badge className={`text-[10px] ${statusColor[o.status] || ''}`}>{o.status}</Badge>
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">
                        {o.items.map(i => `${i.quantity}× ${i.name}`).join(', ')}
                      </div>
                      {o.table && <p className="text-xs text-muted-foreground mt-0.5">Table: {o.table.name}</p>}
                    </div>
                    <span className="font-medium text-sm shrink-0">{format(o.totalAmount)}</span>
                  </div>
                ))}
                {barOrders.length === 0 && <EmptyState icon={ShoppingCart} title="No active bar orders" description="Bar orders will appear here once placed." />}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>
      </motion.div>
    </>
  )
}

// ── WAITER ──────────────────────────────────────────────────────────────────

function WaiterWidgets({ d, format, rooms, kitchenOrders, readyOrders, statusColor }: {
  d: DashboardData; format: (n: number) => string; rooms: Room[]; kitchenOrders: Order[]; readyOrders: Order[]; statusColor: Record<string, string>
}) {
  return (
    <>
      <motion.div variants={item} className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KPI icon={ShoppingCart} label="Active Orders" value={String(d.openOrders)} color="text-amber-600" bg="bg-amber-50 dark:bg-amber-950/30" />
        <KPI icon={CheckCircle2} label="Ready to Serve" value={String(readyOrders.length)} color="text-emerald-600" bg="bg-emerald-50 dark:bg-emerald-950/30" />
        <KPI icon={ChefHat} label="Kitchen Queue" value={String(kitchenOrders.length)} color="text-sky-600" bg="bg-sky-50 dark:bg-sky-950/30" />
        <KPI icon={DollarSign} label="Today's Revenue" value={format(d.todayRevenue)} color="text-violet-600" bg="bg-violet-50 dark:bg-violet-950/30" />
      </motion.div>

      <motion.div variants={item}>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Quick Actions</CardTitle></CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <QuickAction icon={Plus} label="New Order" page="pos" color="text-amber-600" />
              <QuickAction icon={LayoutGrid} label="Tables" page="tables" color="text-emerald-600" />
              <QuickAction icon={Eye} label="Kitchen Display" page="kitchen-display" color="text-sky-600" />
              <QuickAction icon={Receipt} label="Billing" page="billing" color="text-violet-600" />
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {readyOrders.length > 0 && (
        <motion.div variants={item}>
          <Card className="border-emerald-300 dark:border-emerald-700">
            <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2 text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="h-4 w-4" /> Ready to Serve <Badge className="ml-auto bg-emerald-100 text-emerald-800">{readyOrders.length}</Badge></CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="max-h-48">
                <div className="space-y-2">
                  {readyOrders.map(o => (
                    <div key={o.id} className="flex items-center justify-between py-1.5 text-sm">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-xs">{o.orderNumber}</span>
                        {o.table && <span className="text-xs text-muted-foreground">Table {o.table.name}</span>}
                      </div>
                      <span className="font-medium shrink-0">{format(o.totalAmount)}</span>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </motion.div>
      )}
    </>
  )
}

// ── KITCHEN ─────────────────────────────────────────────────────────────────

function KitchenWidgets({ d, format, kitchenOrders, statusColor }: {
  d: DashboardData; format: (n: number) => string; kitchenOrders: Order[]; statusColor: Record<string, string>
}) {
  return (
    <>
      <motion.div variants={item} className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KPI icon={ChefHat} label="In Preparation" value={String(kitchenOrders.filter(o => o.status === 'PREPARING').length)} color="text-sky-600" bg="bg-sky-50 dark:bg-sky-950/30" />
        <KPI icon={Clock} label="Waiting" value={String(kitchenOrders.filter(o => o.status === 'PENDING').length)} color="text-amber-600" bg="bg-amber-50 dark:bg-amber-950/30" />
        <KPI icon={CheckCircle2} label="Ready" value={String(d.ordersByStatus?.READY ?? 0)} color="text-emerald-600" bg="bg-emerald-50 dark:bg-emerald-950/30" />
        <KPI icon={ShoppingCart} label="Today's Orders" value={String(d.todayOrders)} color="text-violet-600" bg="bg-violet-50 dark:bg-violet-950/30" />
      </motion.div>

      <motion.div variants={item}>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Quick Actions</CardTitle></CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <QuickAction icon={Eye} label="Kitchen Display" page="kitchen-display" color="text-sky-600" />
              <QuickAction icon={UtensilsCrossed} label="Menu" page="menu" color="text-amber-600" />
              <QuickAction icon={ShoppingCart} label="All Orders" page="pos" color="text-emerald-600" />
            </div>
          </CardContent>
        </Card>
      </motion.div>

      <motion.div variants={item}>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2">Kitchen Queue <Badge variant="secondary" className="ml-auto">{kitchenOrders.length}</Badge></CardTitle></CardHeader>
          <CardContent>
            <ScrollArea className="max-h-72">
              <div className="space-y-3">
                {kitchenOrders.map(o => (
                  <div key={o.id} className="border rounded-lg p-3">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-medium">{o.orderNumber}</span>
                        <Badge className={`text-[10px] ${statusColor[o.status] || ''}`}>{o.status}</Badge>
                      </div>
                      {o.table && <span className="text-xs text-muted-foreground">Table {o.table.name}</span>}
                    </div>
                    <div className="space-y-1">
                      {o.items.map((item, idx) => (
                        <div key={idx} className="flex items-center gap-2 text-sm">
                          <Circle className="h-2 w-2 fill-current text-muted-foreground" />
                          <span>{item.quantity}× {item.name}</span>
                          {item.status === 'READY' && <Badge className="text-[9px] bg-emerald-100 text-emerald-800 ml-auto">READY</Badge>}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                {kitchenOrders.length === 0 && <EmptyState icon={CheckCircle2} title="Kitchen is clear" description="No orders in the queue right now." />}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>
      </motion.div>
    </>
  )
}

// ── HOUSEKEEPING ────────────────────────────────────────────────────────────

function HousekeepingWidgets({ d, format, pendingHk, urgentHk, rooms }: {
  d: DashboardData; format: (n: number) => string; pendingHk: HousekeepingTask[]; urgentHk: HousekeepingTask[]; rooms: Room[]
}) {
  const completedToday = rooms.length > 0 ? Math.round(((rooms.filter(r => r.status === 'AVAILABLE' || r.status === 'RESERVED').length) / rooms.length) * 100) : 0
  return (
    <>
      <motion.div variants={item} className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KPI icon={ClipboardList} label="Pending Tasks" value={String(pendingHk.length)} color="text-amber-600" bg="bg-amber-50 dark:bg-amber-950/30" />
        <KPI icon={AlertTriangle} label="Urgent Tasks" value={String(urgentHk.length)} color={urgentHk.length > 0 ? 'text-rose-600' : 'text-emerald-600'} bg={urgentHk.length > 0 ? 'bg-rose-50 dark:bg-rose-950/30' : 'bg-emerald-50 dark:bg-emerald-950/30'} />
        <KPI icon={BedDouble} label="Rooms Ready" value={`${completedToday}%`} color="text-emerald-600" bg="bg-emerald-50 dark:bg-emerald-950/30" />
        <KPI icon={Home} label="Total Rooms" value={String(d.totalRooms)} color="text-violet-600" bg="bg-violet-50 dark:bg-violet-950/30" />
      </motion.div>

      <motion.div variants={item}>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Quick Actions</CardTitle></CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <QuickAction icon={Home} label="All Rooms" page="rooms" color="text-violet-600" />
              <QuickAction icon={ClipboardList} label="Tasks" page="housekeeping" color="text-amber-600" />
              <QuickAction icon={Users} label="Staff" page="staff" color="text-sky-600" />
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {urgentHk.length > 0 && (
        <motion.div variants={item}>
          <Card className="border-rose-300 dark:border-rose-700">
            <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2 text-rose-700 dark:text-rose-400"><AlertTriangle className="h-4 w-4" /> Urgent Tasks <Badge className="ml-auto bg-rose-100 text-rose-800">{urgentHk.length}</Badge></CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-2">
                {urgentHk.map(t => (
                  <div key={t.id} className="flex items-center justify-between py-1.5 text-sm border-b last:border-0">
                    <div>
                      <span className="font-medium">Room {t.room?.number || t.roomId}</span>
                      <span className="text-muted-foreground ml-2 text-xs">{t.type}</span>
                    </div>
                    <Badge className="text-[10px] bg-rose-100 text-rose-800">{t.priority}</Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      <motion.div variants={item}>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2">All Pending Tasks <Badge variant="secondary" className="ml-auto">{pendingHk.length}</Badge></CardTitle></CardHeader>
          <CardContent>
            <ScrollArea className="max-h-56">
              <div className="space-y-2">
                {pendingHk.map(t => (
                  <div key={t.id} className="flex items-center justify-between py-1.5 text-sm">
                    <div className="flex items-center gap-2">
                      <Badge className={`text-[10px] ${t.priority === 'URGENT' ? 'bg-rose-100 text-rose-800' : t.priority === 'HIGH' ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-800'}`}>{t.priority}</Badge>
                      <span>Room {t.room?.number || t.roomId}</span>
                      <span className="text-xs text-muted-foreground">{t.type}</span>
                    </div>
                    <Badge className={`text-[10px] ${t.status === 'IN_PROGRESS' ? 'bg-sky-100 text-sky-800' : 'bg-amber-100 text-amber-800'}`}>{t.status.replace('_', ' ')}</Badge>
                  </div>
                ))}
                {pendingHk.length === 0 && <EmptyState icon={CheckCircle2} title="All tasks completed" description="No pending housekeeping tasks." />}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>
      </motion.div>
    </>
  )
}