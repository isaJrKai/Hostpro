'use client'

import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/empty-state'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import { useAppConfig } from '@/store/app-config'
import { useCurrency, formatNumber } from '@/lib/format'
import { useAuth, type WorkspaceRole } from '@/store/auth'
import { useNavigation } from '@/store/navigation'
import { apiFetch } from '@/lib/api-client'
import {
  DollarSign, ShoppingCart, BedDouble, Users, Wine, UtensilsCrossed,
  Grid3X3, Clock, LogIn, LogOut, DoorOpen, ChefHat, CalendarCheck,
  CreditCard, Star, Sparkles, TrendingUp, BarChart3, MessageSquare,
} from 'lucide-react'

// ─── Types ──────────────────────────────────────────────────────────────────

interface DashboardData {
  totalRooms: number
  occupiedRooms: number
  availableRooms: number
  maintenanceRooms: number
  todayOrders: number
  todayRevenue: number
  totalGuests: number
  roomOccupancy: { available: number; occupied: number; maintenance: number; reserved: number }
  orderStats: { pending: number; preparing: number; ready: number; completed: number; cancelled: number }
  recentOrders: { id: string; orderNumber: string; type: string; status: string; totalAmount: number; tableName: string; itemCount: number; createdAt: string }[]
}

interface TableData { id: string; name: string; status: string; capacity: number }
interface RoomData { id: string; number: string; status: string; floor: number; type: { name: string; basePrice: number } }
interface ReservationData { id: string; guestName: string; checkIn: string; checkOut: string; status: string }
interface BillData { id: string; billNumber: string; type: string; guestName: string; totalAmount: number; paymentMethod: string | null; paymentStatus: string; createdAt: string }
interface OrderItem { id: string; name: string; quantity: number; price: number }
interface MenuItem { id: string; name: string; price: number; category: { type: string } }
interface HKTask { id: string; status: string; type: string; roomId: string }

// ─── Helpers ────────────────────────────────────────────────────────────────

const statusColors: Record<string, string> = {
  PENDING: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400',
  PREPARING: 'bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-400',
  READY: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400',
  SERVED: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
  COMPLETED: 'bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-400',
  CANCELLED: 'bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-400',
  CONFIRMED: 'bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-400',
  CHECKED_IN: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400',
  AVAILABLE: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400',
  OCCUPIED: 'bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-400',
  MAINTENANCE: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400',
  RESERVED: 'bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-400',
  PAID: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400',
  UNPAID: 'bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-400',
}

const CHART_COLORS = ['#f59e0b', '#10b981', '#f43f5e', '#8b5cf6', '#06b6d4', '#84cc16']

const hasHotel = (t: string | null) => t === 'HOTEL' || t === 'HOTEL_RESTAURANT' || t === 'HOTEL_RESTAURANT_BAR'
const hasFood = (t: string | null) => t === 'RESTAURANT' || t === 'HOTEL_RESTAURANT' || t === 'HOTEL_RESTAURANT_BAR'
const hasBar = (t: string | null) => t === 'BAR' || t === 'HOTEL_RESTAURANT_BAR'
const isCombined = (t: string | null) => t === 'HOTEL_RESTAURANT' || t === 'HOTEL_RESTAURANT_BAR'

function getGreeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

function isToday(dateStr: string) {
  const d = new Date(dateStr)
  const now = new Date()
  return d.toDateString() === now.toDateString()
}

// ─── Animation ──────────────────────────────────────────────────────────────

const container = { hidden: { opacity: 0 }, visible: { opacity: 1, transition: { staggerChildren: 0.06 } } }
const item = { hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' as const } } }

// ─── Component ──────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const { business } = useAppConfig()
  const businessType = business?.type ?? null
  const { format } = useCurrency()
  const { session } = useAuth()
  const role = session?.role as WorkspaceRole | undefined
  const nav = useNavigation()

  // Fetch all data sources
  const { data: dash, isLoading: dashLoading, error: dashError } = useQuery<DashboardData>({
    queryKey: ['dashboard'],
    queryFn: () => apiFetch('/api/dashboard').then((r) => { if (!r.ok) throw new Error('Failed'); return r.json() }),
  })

  const { data: tables = [] } = useQuery<TableData[]>({
    queryKey: ['tables'], queryFn: () => apiFetch('/api/tables').then((r) => r.json()), staleTime: 30_000,
  })
  const { data: rooms = [] } = useQuery<RoomData[]>({
    queryKey: ['rooms'], queryFn: () => apiFetch('/api/rooms').then((r) => r.json()), staleTime: 30_000,
  })
  const { data: reservations = [] } = useQuery<ReservationData[]>({
    queryKey: ['room-reservations'], queryFn: () => apiFetch('/api/rooms/reservations').then((r) => r.json()), staleTime: 30_000,
  })
  const { data: bills = [] } = useQuery<BillData[]>({
    queryKey: ['bills'], queryFn: () => apiFetch('/api/bills').then((r) => r.json()), staleTime: 30_000,
  })
  const { data: menuItems = [] } = useQuery<MenuItem[]>({
    queryKey: ['menu-items'], queryFn: () => apiFetch('/api/menu/items').then((r) => r.json()), staleTime: 60_000,
  })
  const { data: hkTasks = [] } = useQuery<HKTask[]>({
    queryKey: ['hk-tasks'], queryFn: () => apiFetch('/api/rooms/housekeeping').then((r) => r.json()), staleTime: 30_000,
  })

  const loading = dashLoading
  if (loading) return <DashboardSkeleton businessType={businessType} />
  if (dashError || !dash) return <div className="text-center py-16 text-destructive">Failed to load dashboard data. Please refresh the page.</div>

  // ── Computed data ─────────────────────────────────────────────────────────

  const openTables = tables.filter((t) => t.status === 'OCCUPIED').length
  const kitchenQueue = dash.orderStats.pending + dash.orderStats.preparing
  const ordersWaiting = dash.orderStats.ready
  const occupiedRate = dash.totalRooms > 0 ? Math.round((dash.occupiedRooms / dash.totalRooms) * 100) : 0
  const todayCheckins = reservations.filter((r) => r.status === 'CONFIRMED' && isToday(r.checkIn)).length
  const todayCheckouts = reservations.filter((r) => r.status === 'CHECKED_IN' && isToday(r.checkOut)).length
  const vacantRooms = rooms.filter((r) => r.status === 'AVAILABLE').length
  const paidBills = bills.filter((b) => b.paymentStatus === 'PAID')
  const totalRevenue = paidBills.reduce((s, b) => s + b.totalAmount, 0)
  const todayReservations = reservations.filter((r) => isToday(r.checkIn) || isToday(r.checkOut))

  // Popular items: count from recent orders (client-side aggregate)
  const drinkItems = menuItems.filter((m) => m.category?.type === 'DRINK')
  const foodItems = menuItems.filter((m) => m.category?.type === 'FOOD')
  const popularDrinks = drinkItems.slice(0, 3).map((m) => ({ name: m.name, price: m.price }))
  const popularMeals = foodItems.slice(0, 3).map((m) => ({ name: m.name, price: m.price }))

  // Housekeeping status
  const hkPending = hkTasks.filter((t) => t.status === 'PENDING').length
  const hkInProgress = hkTasks.filter((t) => t.status === 'IN_PROGRESS').length
  const hkCompleted = hkTasks.filter((t) => t.status === 'COMPLETED').length

  // Recent payments (last 5 paid bills)
  const recentPayments = paidBills
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 5)

  // Order status pie data
  const pieData = [
    { name: 'Pending', value: dash.orderStats.pending },
    { name: 'Preparing', value: dash.orderStats.preparing },
    { name: 'Ready', value: dash.orderStats.ready },
    { name: 'Completed', value: dash.orderStats.completed },
    { name: 'Cancelled', value: dash.orderStats.cancelled },
  ].filter((d) => d.value > 0)

  // Room occupancy bar data
  const barData = [
    { name: 'Available', value: dash.roomOccupancy.available, fill: '#10b981' },
    { name: 'Occupied', value: dash.roomOccupancy.occupied, fill: '#f43f5e' },
    { name: 'Maintenance', value: dash.roomOccupancy.maintenance, fill: '#f59e0b' },
    { name: 'Reserved', value: dash.roomOccupancy.reserved, fill: '#8b5cf6' },
  ]

  // Housekeeping bar data
  const hkBarData = [
    { name: 'Pending', value: hkPending, fill: '#f59e0b' },
    { name: 'In Progress', value: hkInProgress, fill: '#06b6d4' },
    { name: 'Completed', value: hkCompleted, fill: '#10b981' },
  ]

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <motion.div variants={container} initial="hidden" animate="visible" className="space-y-6">
      {/* Greeting */}
      <motion.div variants={item}>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
          {getGreeting()}, {business?.name?.split(' ')[0] || 'there'}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Here&apos;s how your business is performing right now.
        </p>
      </motion.div>

      {/* Role workspace prompt */}
      {!role && (
        <motion.div variants={item}>
          <div className="flex items-center gap-3 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40">
            <Sparkles className="h-4 w-4 text-amber-600 shrink-0" />
            <p className="text-sm text-amber-800 dark:text-amber-300">
              Want a personalized workspace? Select your role in{' '}
              <button onClick={() => nav.setCurrentPage('settings')} className="underline font-medium hover:text-amber-900 dark:hover:text-amber-200">
                Settings
              </button>{' '}
              to see a dashboard optimized for your tasks.
            </p>
          </div>
        </motion.div>
      )}

      {/* Combined type: show sections */}
      {isCombined(businessType) ? (
        <>
          {/* Hotel Section */}
          <motion.div variants={item}>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">Hotel Operations</h3>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-2">
              <KPICard icon={BedDouble} label="Occupancy" value={`${occupiedRate}%`} sub={`${dash.occupiedRooms} of ${dash.totalRooms} rooms`} color="text-emerald-600" bg="bg-emerald-50 dark:bg-emerald-950/30" />
              <KPICard icon={LogIn} label="Today's Check-ins" value={String(todayCheckins)} sub={todayCheckins === 1 ? '1 reservation' : `${todayCheckins} reservations`} color="text-sky-600" bg="bg-sky-50 dark:bg-sky-950/30" />
              <KPICard icon={LogOut} label="Today's Check-outs" value={String(todayCheckouts)} color="text-rose-600" bg="bg-rose-50 dark:bg-rose-950/30" />
            </div>
          </motion.div>

          {/* Restaurant & Bar Section */}
          <motion.div variants={item}>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">Restaurant & Bar</h3>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-2">
              <KPICard icon={DollarSign} label="Today's Sales" value={format(dash.todayRevenue)} color="text-emerald-600" bg="bg-emerald-50 dark:bg-emerald-950/30" />
              <KPICard icon={ShoppingCart} label="Open Orders" value={String(kitchenQueue)} sub={kitchenQueue === 0 ? 'All caught up' : `${dash.orderStats.pending} pending, ${dash.orderStats.preparing} preparing`} color="text-amber-600" bg="bg-amber-50 dark:bg-amber-950/30" />
              <KPICard icon={Grid3X3} label="Open Tables" value={String(openTables)} sub={`of ${tables.length} total`} color="text-violet-600" bg="bg-violet-50 dark:bg-violet-950/30" />
              <KPICard icon={Clock} label="Orders Waiting" value={String(ordersWaiting)} sub={ordersWaiting === 0 ? 'None' : 'Ready to serve'} color="text-rose-600" bg="bg-rose-50 dark:bg-rose-950/30" />
            </div>
          </motion.div>
        </>
      ) : (
        /* Non-completed: type-specific KPIs */
        <motion.div variants={item} className="grid grid-cols-2 lg:grid-cols-3 gap-4">
          {/* BAR */}
          {businessType === 'BAR' && (
            <>
              <KPICard icon={DollarSign} label="Today's Sales" value={format(dash.todayRevenue)} color="text-emerald-600" bg="bg-emerald-50 dark:bg-emerald-950/30" />
              <KPICard icon={ShoppingCart} label="Open Orders" value={String(kitchenQueue)} sub={kitchenQueue === 0 ? 'All caught up' : `${dash.orderStats.pending} pending`} color="text-amber-600" bg="bg-amber-50 dark:bg-amber-950/30" />
              <KPICard icon={Clock} label="Orders Waiting" value={String(ordersWaiting)} sub={ordersWaiting === 0 ? 'None ready' : 'Ready to serve'} color="text-rose-600" bg="bg-rose-50 dark:bg-rose-950/30" />
            </>
          )}

          {/* RESTAURANT */}
          {businessType === 'RESTAURANT' && (
            <>
              <KPICard icon={Grid3X3} label="Open Tables" value={String(openTables)} sub={`of ${tables.length} total`} color="text-amber-600" bg="bg-amber-50 dark:bg-amber-950/30" />
              <KPICard icon={ChefHat} label="Kitchen Queue" value={String(kitchenQueue)} sub={kitchenQueue === 0 ? 'Kitchen is clear' : `${dash.orderStats.pending} pending`} color="text-orange-600" bg="bg-orange-50 dark:bg-orange-950/30" />
              <KPICard icon={ShoppingCart} label="Today's Orders" value={String(dash.todayOrders)} color="text-violet-600" bg="bg-violet-50 dark:bg-violet-950/30" />
              <KPICard icon={CalendarCheck} label="Reservations" value={String(todayReservations.length)} sub="for today" color="text-sky-600" bg="bg-sky-50 dark:bg-sky-950/30" />
            </>
          )}

          {/* HOTEL */}
          {businessType === 'HOTEL' && (
            <>
              <KPICard icon={BedDouble} label="Occupancy" value={`${occupiedRate}%`} sub={`${dash.occupiedRooms} of ${dash.totalRooms} rooms`} color="text-emerald-600" bg="bg-emerald-50 dark:bg-emerald-950/30" />
              <KPICard icon={LogIn} label="Check-ins Today" value={String(todayCheckins)} color="text-sky-600" bg="bg-sky-50 dark:bg-sky-950/30" />
              <KPICard icon={LogOut} label="Check-outs Today" value={String(todayCheckouts)} color="text-rose-600" bg="bg-rose-50 dark:bg-rose-950/30" />
              <KPICard icon={DoorOpen} label="Vacant Rooms" value={String(vacantRooms)} color="text-green-600" bg="bg-green-50 dark:bg-green-950/30" />
              <KPICard icon={DollarSign} label="Revenue Today" value={format(totalRevenue)} color="text-amber-600" bg="bg-amber-50 dark:bg-amber-950/30" />
            </>
          )}
        </motion.div>
      )}

      {/* Charts Row */}
      <div className="grid md:grid-cols-2 gap-6">
        {/* Order Status Pie — for food/drink businesses */}
        {(hasFood(businessType) || hasBar(businessType)) && (
          <motion.div variants={item}>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><BarChart3 className="h-4 w-4" /> Order Status</CardTitle></CardHeader>
              <CardContent>
                {pieData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={220}>
                    <PieChart>
                      <Pie data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                        {pieData.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState icon={ShoppingCart} title="No orders yet" description="Order statistics will appear here once you start taking orders." className="py-6" />
                )}
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Room Occupancy Bar — for hotel businesses */}
        {hasHotel(businessType) && (
          <motion.div variants={item}>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><BedDouble className="h-4 w-4" /> Room Occupancy</CardTitle></CardHeader>
              <CardContent>
                {barData.some((d) => d.value > 0) ? (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={barData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                        {barData.map((entry, i) => <Cell key={i} fill={entry.fill} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState icon={BedDouble} title="No rooms yet" description="Add rooms in the Rooms section to see occupancy data." className="py-6" />
                )}
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Housekeeping Status — for hotel businesses */}
        {hasHotel(businessType) && (
          <motion.div variants={item}>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><Sparkles className="h-4 w-4" /> Housekeeping Status</CardTitle></CardHeader>
              <CardContent>
                {hkBarData.some((d) => d.value > 0) ? (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={hkBarData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                        {hkBarData.map((entry, i) => <Cell key={i} fill={entry.fill} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState icon={Sparkles} title="No tasks yet" description="Housekeeping tasks will appear here." className="py-6" />
                )}
              </CardContent>
            </Card>
          </motion.div>
        )}
      </div>

      {/* Bottom Row: Popular Items + Recent Activity */}
      <div className="grid md:grid-cols-2 gap-6">
        {/* Popular Drinks — BAR & Combined */}
        {(hasBar(businessType)) && (
          <motion.div variants={item}>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><Wine className="h-4 w-4" /> Popular Drinks</CardTitle></CardHeader>
              <CardContent>
                {popularDrinks.length > 0 ? (
                  <div className="space-y-3">
                    {popularDrinks.map((item, i) => (
                      <div key={item.name} className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-xs font-bold">{i + 1}</span>
                          <span className="text-sm font-medium">{item.name}</span>
                        </div>
                        <span className="text-sm text-muted-foreground">{format(item.price)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState icon={Wine} title="No drinks listed" description="Add drink items to your menu." className="py-4" />
                )}
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Popular Meals — RESTAURANT & Combined */}
        {hasFood(businessType) && (
          <motion.div variants={item}>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><UtensilsCrossed className="h-4 w-4" /> Popular Meals</CardTitle></CardHeader>
              <CardContent>
                {popularMeals.length > 0 ? (
                  <div className="space-y-3">
                    {popularMeals.map((m, i) => (
                      <div key={m.name} className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 text-xs font-bold">{i + 1}</span>
                          <span className="text-sm font-medium">{m.name}</span>
                        </div>
                        <span className="text-sm text-muted-foreground">{format(m.price)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState icon={UtensilsCrossed} title="No meals listed" description="Add food items to your menu." className="py-4" />
                )}
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Recent Payments — BAR, RESTAURANT */}
        {(hasBar(businessType) || hasFood(businessType)) && (
          <motion.div variants={item}>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><CreditCard className="h-4 w-4" /> Recent Payments</CardTitle></CardHeader>
              <CardContent>
                {recentPayments.length > 0 ? (
                  <div className="space-y-2">
                    {recentPayments.map((bill) => (
                      <div key={bill.id} className="flex items-center justify-between text-sm">
                        <div className="min-w-0">
                          <p className="font-medium truncate">{bill.guestName}</p>
                          <p className="text-xs text-muted-foreground">{bill.type.replace('_', ' ')}</p>
                        </div>
                        <div className="text-right shrink-0 ml-3">
                          <p className="font-medium">{format(bill.totalAmount)}</p>
                          <p className="text-xs text-muted-foreground">{bill.paymentMethod?.replace('_', ' ') || 'N/A'}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState icon={CreditCard} title="No payments yet" description="Completed payments will appear here." className="py-4" />
                )}
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Today's Reservations — HOTEL */}
        {hasHotel(businessType) && (
          <motion.div variants={item}>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><CalendarCheck className="h-4 w-4" /> Today&apos;s Reservations</CardTitle></CardHeader>
              <CardContent>
                {todayReservations.length > 0 ? (
                  <div className="space-y-2">
                    {todayReservations.slice(0, 5).map((res) => (
                      <div key={res.id} className="flex items-center justify-between text-sm">
                        <div>
                          <p className="font-medium">{res.guestName}</p>
                          <p className="text-xs text-muted-foreground">{isToday(res.checkIn) ? 'Checking in' : 'Checking out'}</p>
                        </div>
                        <Badge className={statusColors[res.status] || ''}>{res.status.replace('_', ' ')}</Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState icon={CalendarCheck} title="No reservations today" description="Today&apos;s guest reservations will appear here." className="py-4" />
                )}
              </CardContent>
            </Card>
          </motion.div>
        )}
      </div>

      {/* Recent Orders Table — food/drink businesses */}
      {(hasBar(businessType) || hasFood(businessType)) && (
        <motion.div variants={item}>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><TrendingUp className="h-4 w-4" /> Recent Orders</CardTitle></CardHeader>
            <CardContent>
              {dash.recentOrders.length > 0 ? (
                <div className="overflow-x-auto -mx-6 px-6">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Order #</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead className="hidden sm:table-cell">Table</TableHead>
                        <TableHead className="text-center">Items</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {dash.recentOrders.slice(0, 8).map((order) => (
                        <TableRow key={order.id}>
                          <TableCell className="font-mono text-sm">{order.orderNumber}</TableCell>
                          <TableCell><Badge variant="outline">{order.type.replace('_', ' ')}</Badge></TableCell>
                          <TableCell className="hidden sm:table-cell">{order.tableName || '—'}</TableCell>
                          <TableCell className="text-center">{order.itemCount}</TableCell>
                          <TableCell><Badge className={statusColors[order.status] || ''}>{order.status}</Badge></TableCell>
                          <TableCell className="text-right font-medium">{format(order.totalAmount)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <EmptyState icon={ShoppingCart} title="No orders yet" description="Create your first order from the POS page to see it here." className="py-6" />
              )}
            </CardContent>
          </Card>
        </motion.div>
      )}
    </motion.div>
  )
}

// ─── KPI Card ────────────────────────────────────────────────────────────────

function KPICard({ icon: Icon, label, value, sub, color, bg }: {
  icon: React.ElementType; label: string; value: string; sub?: string; color: string; bg: string
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${bg}`}>
            <Icon className={`h-5 w-5 ${color}`} />
          </div>
          <div className="text-right min-w-0 ml-3">
            <p className="text-2xl font-bold leading-tight">{value}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
            {sub && <p className="text-[11px] text-muted-foreground/70 mt-0.5 truncate">{sub}</p>}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

// ─── Skeleton ────────────────────────────────────────────────────────────────

function DashboardSkeleton({ businessType }: { businessType: string | null }) {
  const kpiCount = businessType === 'HOTEL' ? 5 : businessType === 'RESTAURANT' ? 4 : 3
  const chartCount = hasHotel(businessType) ? 2 : 1
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-72 mt-2" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        {Array.from({ length: kpiCount }).map((_, i) => (
          <Card key={i}><CardContent className="p-4"><Skeleton className="h-16 w-full" /></CardContent></Card>
        ))}
      </div>
      <div className="grid md:grid-cols-2 gap-6">
        {Array.from({ length: chartCount }).map((_, i) => (
          <Card key={i}><CardContent className="p-6"><Skeleton className="h-[220px] w-full" /></CardContent></Card>
        ))}
      </div>
      <div className="grid md:grid-cols-2 gap-6">
        <Card><CardContent className="p-6"><Skeleton className="h-[150px] w-full" /></CardContent></Card>
        <Card><CardContent className="p-6"><Skeleton className="h-[150px] w-full" /></CardContent></Card>
      </div>
    </div>
  )
}