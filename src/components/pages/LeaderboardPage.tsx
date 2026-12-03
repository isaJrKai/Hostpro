'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { toast } from 'sonner'
import { useAuth } from '@/store/auth'
import { useCurrency } from '@/lib/format'
import { format as formatDate } from 'date-fns'
import {
  Trophy,
  Medal,
  Crown,
  Star,
  TrendingUp,
  Award,
  Filter,
  Users,
  ShoppingCart,
  Banknote,
  StarHalf,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { ScrollArea } from '@/components/ui/scroll-area'

// ── Types ───────────────────────────────────────────────────────────────────

interface StaffEntry {
  id: string
  name: string
  role: string
  department: string
  avatar?: string
  ordersProcessed: number
  revenue: number
  rating: number
  kudosCount: number
}

interface LeaderboardData {
  stats: {
    totalStaff: number
    ordersThisMonth: number
    revenueGenerated: number
    avgRating: number
  }
  staff: StaffEntry[]
}

// ── Helpers ─────────────────────────────────────────────────────────────────

const DEPARTMENTS = ['All', 'Bar', 'Kitchen', 'Service', 'Front Desk'] as const
type Period = 'today' | 'week' | 'month' | 'all'

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

function StarRating({ rating, size = 14 }: { rating: number; size?: number }) {
  const full = Math.floor(rating)
  const hasHalf = rating - full >= 0.3
  const empty = 5 - full - (hasHalf ? 1 : 0)

  return (
    <span className="inline-flex items-center gap-0.5">
      {Array.from({ length: full }).map((_, i) => (
        <Star key={`f-${i}`} size={size} className="fill-amber-400 text-amber-400" />
      ))}
      {hasHalf && <StarHalf size={size} className="fill-amber-400 text-amber-400" />}
      {Array.from({ length: empty }).map((_, i) => (
        <Star key={`e-${i}`} size={size} className="text-muted-foreground/40" />
      ))}
    </span>
  )
}

const podiumVariants = {
  hidden: { opacity: 0, y: 40 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.15, duration: 0.5, ease: 'easeOut' as const },
  }),
}

// ── Skeleton ────────────────────────────────────────────────────────────────

function LeaderboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-lg" />
        ))}
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-52 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-96 rounded-lg" />
    </div>
  )
}

// ── Main Component ────────────────────────────────────────────────────────

export default function LeaderboardPage() {
  const { format } = useCurrency()
  const [period, setPeriod] = useState<Period>('month')
  const [department, setDepartment] = useState<string>('All')

  const { data, isLoading, error } = useQuery<LeaderboardData>({
    queryKey: ['staff-leaderboard', period, department],
    queryFn: () => {
      const token = useAuth.getState().session?.token
      const params = new URLSearchParams({ period, department })
      const h: Record<string, string> = {}
      if (token) h['Authorization'] = `Bearer ${token}`
      return fetch(`/api/staff/leaderboard?${params}`, { headers: h }).then((r) => {
        if (!r.ok) throw new Error('Failed to fetch leaderboard')
        return r.json()
      })
    },
  })

  if (error) {
    toast.error('Failed to load leaderboard data')
    return (
      <div className="text-center py-16 text-destructive">
        <p className="text-lg font-medium">Failed to load leaderboard</p>
        <p className="text-sm text-muted-foreground mt-1">{error.message}</p>
      </div>
    )
  }

  const stats = data?.stats
  const staff = data?.staff ?? []
  const top3 = staff.slice(0, 3)
  const rest = staff.slice(3)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Trophy className="text-amber-500" size={28} />
            Staff Leaderboard
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Top performing staff members — {formatDate(new Date(), 'MMMM yyyy')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Period filter */}
          <Tabs
            value={period}
            onValueChange={(v) => setPeriod(v as Period)}
          >
            <TabsList>
              <TabsTrigger value="today">Today</TabsTrigger>
              <TabsTrigger value="week">This Week</TabsTrigger>
              <TabsTrigger value="month">This Month</TabsTrigger>
              <TabsTrigger value="all">All Time</TabsTrigger>
            </TabsList>
          </Tabs>

          {/* Department filter */}
          <Select value={department} onValueChange={setDepartment}>
            <SelectTrigger className="w-[160px]">
              <Filter size={14} className="mr-1.5 text-muted-foreground" />
              <SelectValue placeholder="Department" />
            </SelectTrigger>
            <SelectContent>
              {DEPARTMENTS.map((d) => (
                <SelectItem key={d} value={d}>
                  {d}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {isLoading ? (
        <LeaderboardSkeleton />
      ) : (
        <>
          {/* ── Stats Cards ──────────────────────────────────────────────── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              icon={Users}
              label="Total Staff"
              value={String(stats?.totalStaff ?? 0)}
              color="text-violet-600 dark:text-violet-400"
              bg="bg-violet-50 dark:bg-violet-950/30"
            />
            <StatCard
              icon={ShoppingCart}
              label="Orders This Month"
              value={String(stats?.ordersThisMonth ?? 0)}
              color="text-emerald-600 dark:text-emerald-400"
              bg="bg-emerald-50 dark:bg-emerald-950/30"
            />
            <StatCard
              icon={Banknote}
              label="Revenue Generated"
              value={format(stats?.revenueGenerated ?? 0)}
              color="text-amber-600 dark:text-amber-400"
              bg="bg-amber-50 dark:bg-amber-950/30"
            />
            <StatCard
              icon={Star}
              label="Avg Rating"
              value={String((stats?.avgRating ?? 0).toFixed(1))}
              color="text-rose-600 dark:text-rose-400"
              bg="bg-rose-50 dark:bg-rose-950/30"
              extra={<StarRating rating={stats?.avgRating ?? 0} size={12} />}
            />
          </div>

          {/* ── Top 3 Podium ─────────────────────────────────────────────── */}
          {top3.length > 0 && (
            <div className="grid md:grid-cols-3 gap-4">
              {/* Reorder for display: 2nd, 1st, 3rd */}
              {[top3[1], top3[0], top3[2]].map((member, idx) => {
                if (!member) return null
                const rank = idx === 0 ? 2 : idx === 1 ? 1 : 3
                return <PodiumCard key={member.id} member={member} rank={rank} index={idx} />
              })}
            </div>
          )}

          {/* ── Full Table ───────────────────────────────────────────────── */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Award size={18} className="text-muted-foreground" />
                Full Rankings
                <Badge variant="secondary" className="ml-auto">
                  {staff.length} staff
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ScrollArea className="max-h-[520px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12 text-center">Rank</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead className="hidden sm:table-cell">Role</TableHead>
                      <TableHead className="hidden md:table-cell">Department</TableHead>
                      <TableHead className="text-right">Orders</TableHead>
                      <TableHead className="text-right">Revenue</TableHead>
                      <TableHead className="text-center">Rating</TableHead>
                      <TableHead className="text-right hidden sm:table-cell">Kudos</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {staff.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="p-0">
                          <EmptyState icon={Trophy} title="No staff data" description="No data available for the selected filters." className="py-8" />
                        </TableCell>
                      </TableRow>
                    ) : (
                      staff.map((s) => (
                        <TableRow key={s.id} className="group">
                          <TableCell className="text-center font-bold">
                            <RankBadge rank={staff.indexOf(s) + 1} />
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2.5">
                              <Avatar className="h-8 w-8">
                                <AvatarFallback className="text-xs font-medium">
                                  {getInitials(s.name)}
                                </AvatarFallback>
                              </Avatar>
                              <span className="font-medium">{s.name}</span>
                            </div>
                          </TableCell>
                          <TableCell className="hidden sm:table-cell text-muted-foreground">
                            {s.role}
                          </TableCell>
                          <TableCell className="hidden md:table-cell">
                            <DeptBadge dept={s.department} />
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {s.ordersProcessed.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right tabular-nums font-medium">
                            {format(s.revenue)}
                          </TableCell>
                          <TableCell className="text-center">
                            <StarRating rating={s.rating} size={13} />
                          </TableCell>
                          <TableCell className="text-right hidden sm:table-cell">
                            <span className="inline-flex items-center gap-1 text-sm">
                              <TrendingUp size={12} className="text-emerald-500" />
                              {s.kudosCount}
                            </span>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}

// ── Sub-components ─────────────────────────────────────────────────────────

function StatCard({
  icon: Icon,
  label,
  value,
  color,
  bg,
  extra,
}: {
  icon: React.ComponentType<{ size?: number; className?: string }>
  label: string
  value: string
  color: string
  bg: string
  extra?: React.ReactNode
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg ${bg}`}>
            <Icon size={20} className={color} />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground truncate">{label}</p>
            <p className={`text-lg font-bold truncate ${color}`}>{value}</p>
            {extra}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function PodiumCard({
  member,
  rank,
  index,
}: {
  member: StaffEntry
  rank: number
  index: number
}) {
  const { format } = useCurrency()
  const configs = {
    1: {
      gradient: 'from-amber-400 via-yellow-300 to-amber-500',
      ring: 'ring-amber-400/40',
      icon: Crown,
      label: '1st Place',
      labelColor: 'text-amber-600 dark:text-amber-400',
      badgeBg: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
    },
    2: {
      gradient: 'from-slate-300 via-gray-200 to-slate-400',
      ring: 'ring-slate-300/40',
      icon: Medal,
      label: '2nd Place',
      labelColor: 'text-slate-600 dark:text-slate-400',
      badgeBg: 'bg-slate-100 text-slate-700 dark:bg-slate-900/40 dark:text-slate-300',
    },
    3: {
      gradient: 'from-orange-400 via-amber-600 to-orange-700',
      ring: 'ring-orange-400/40',
      icon: Medal,
      label: '3rd Place',
      labelColor: 'text-orange-600 dark:text-orange-400',
      badgeBg: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
    },
  }[rank]!

  const isSecond = rank === 2

  return (
    <motion.div
      custom={index}
      variants={podiumVariants}
      initial="hidden"
      animate="visible"
    >
      <Card
        className={`relative overflow-hidden ${rank === 1 ? 'md:col-span-1 md:-translate-y-0' : ''} ${isSecond ? 'md:order-first' : ''}`}
      >
        {/* Gradient bg */}
        <div
          className={`absolute inset-0 bg-gradient-to-br ${configs.gradient} opacity-[0.08] pointer-events-none`}
        />

        <CardContent className="relative p-6 flex flex-col items-center text-center gap-3">
          {/* Rank badge */}
          <div className="flex flex-col items-center gap-1.5">
            <div
              className={`inline-flex items-center justify-center rounded-full p-2.5 ring-2 ${configs.ring} ${configs.badgeBg}`}
            >
              <configs.icon size={24} className={configs.labelColor} />
            </div>
            <span className={`text-xs font-semibold ${configs.labelColor}`}>
              {configs.label}
            </span>
          </div>

          {/* Avatar + name */}
          <Avatar className="h-14 w-14">
            <AvatarFallback className="text-base font-bold bg-background/80">
              {getInitials(member.name)}
            </AvatarFallback>
          </Avatar>
          <div>
            <p className="font-bold text-lg leading-tight">{member.name}</p>
            <p className="text-xs text-muted-foreground">{member.role}</p>
          </div>

          {/* Stats row */}
          <div className="w-full grid grid-cols-2 gap-2 mt-1">
            <div className="rounded-lg bg-background/60 p-2">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
                Orders
              </p>
              <p className="text-sm font-bold tabular-nums">{member.ordersProcessed.toLocaleString()}</p>
            </div>
            <div className="rounded-lg bg-background/60 p-2">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
                Revenue
              </p>
              <p className="text-sm font-bold tabular-nums">{format(member.revenue)}</p>
            </div>
          </div>

          {/* Rating + Kudos */}
          <div className="flex items-center gap-4 text-sm">
            <div className="flex items-center gap-1.5">
              <StarRating rating={member.rating} size={14} />
              <span className="font-semibold tabular-nums">{member.rating.toFixed(1)}</span>
            </div>
            <div className="flex items-center gap-1 text-muted-foreground">
              <TrendingUp size={13} className="text-emerald-500" />
              <span className="text-xs font-medium">{member.kudosCount} kudos</span>
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  )
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) return <span className="text-amber-500 font-black">🥇</span>
  if (rank === 2) return <span className="text-slate-400 font-black">🥈</span>
  if (rank === 3) return <span className="text-orange-400 font-black">🥉</span>
  return <span className="text-muted-foreground font-medium tabular-nums">#{rank}</span>
}

function DeptBadge({ dept }: { dept: string }) {
  const colors: Record<string, string> = {
    Bar: 'bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400',
    Kitchen: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
    Service: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
    'Front Desk': 'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-400',
  }
  return (
    <Badge variant="secondary" className={colors[dept] ?? ''}>
      {dept}
    </Badge>
  )
}
