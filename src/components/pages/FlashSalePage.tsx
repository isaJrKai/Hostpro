'use client'

import { useState, useEffect, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import { format as formatDate, parseISO } from 'date-fns'
import {
  Zap,
  Clock,
  TrendingDown,
  Plus,
  StopCircle,
  BarChart3,
  Timer,
} from 'lucide-react'
import { toast } from 'sonner'
import { useCurrency } from '@/lib/format'
import { apiFetch } from '@/lib/api-client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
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

// ─── Types ───────────────────────────────────────────────────────────────────

interface MenuItemBrief {
  id: string
  name: string
  price: number
}

interface FlashSale {
  id: string
  menuItemId: string
  menuItem: MenuItemBrief
  discountPercent: number
  originalPrice: number
  salePrice: number
  startTime: string
  durationMinutes: number
  endTime: string
  maxQuantity: number
  soldCount: number
  isActive: boolean
  totalRevenue: number
  createdAt: string
}

interface FlashSaleStats {
  activeSales: number
  totalRevenue: number
  totalItemsSold: number
}

// ─── Countdown Helpers ───────────────────────────────────────────────────────

interface TimeLeft {
  hours: number
  minutes: number
  seconds: number
  total: number
  expired: boolean
}

function getTimeLeft(endTime: string): TimeLeft {
  const end = new Date(endTime).getTime()
  const now = Date.now()
  const diff = end - now

  if (diff <= 0) {
    return { hours: 0, minutes: 0, seconds: 0, total: 0, expired: true }
  }

  return {
    hours: Math.floor(diff / (1000 * 60 * 60)),
    minutes: Math.floor((diff / (1000 * 60)) % 60),
    seconds: Math.floor((diff / 1000) % 60),
    total: diff,
    expired: false,
  }
}

function pad(n: number): string {
  return n.toString().padStart(2, '0')
}

// ─── Countdown Digit Component ───────────────────────────────────────────────

function CountdownDigit({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col items-center">
      <motion.div
        key={value}
        initial={{ rotateX: -90, opacity: 0 }}
        animate={{ rotateX: 0, opacity: 1 }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
        className="bg-foreground text-background rounded-lg w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center text-2xl sm:text-3xl font-bold tabular-nums shadow-lg"
      >
        {value}
      </motion.div>
      <span className="text-[10px] sm:text-xs text-muted-foreground mt-1.5 uppercase tracking-wider">
        {label}
      </span>
    </div>
  )
}

// ─── Animation Variants ──────────────────────────────────────────────────────

const saleCardVariants = {
  hidden: { opacity: 0, y: 20, scale: 0.95 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { delay: i * 0.08, duration: 0.4, ease: 'easeOut' as const },
  }),
  exit: { opacity: 0, scale: 0.95, transition: { duration: 0.2 } },
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function FlashSalePage() {
  const { format } = useCurrency()
  const queryClient = useQueryClient()

  // ── State ────────────────────────────────────────────────────────────────

  const [now, setNow] = useState(Date.now())
  const [createDialog, setCreateDialog] = useState(false)
  const [form, setForm] = useState({
    menuItemId: '',
    discountPercent: 20,
    startTime: '',
    durationMinutes: 60,
    maxQuantity: 50,
  })

  // ── Ticker (every second for countdown) ──────────────────────────────────

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [])

  // ── Queries ──────────────────────────────────────────────────────────────

  const { data: activeSales = [], isLoading: activeLoading, isError } = useQuery<FlashSale[]>({
    queryKey: ['flash-sale-active', now],
    queryFn: () => apiFetch('/api/flash-sale/active').then((r) => r.json()),
    refetchInterval: 15000,
  })

  const { data: allSales = [], isLoading: allLoading } = useQuery<FlashSale[]>({
    queryKey: ['flash-sale-all'],
    queryFn: () => apiFetch('/api/flash-sale').then((r) => r.json()),
  })

  const { data: stats } = useQuery<FlashSaleStats>({
    queryKey: ['flash-sale-stats'],
    queryFn: () => apiFetch('/api/flash-sale?action=stats').then((r) => r.json()),
  })

  const { data: menuItems = [] } = useQuery<MenuItemBrief[]>({
    queryKey: ['flash-sale-menu-items'],
    queryFn: () => apiFetch('/api/menu/items?available=true').then((r) => r.json()),
  })

  // ── Mutations ────────────────────────────────────────────────────────────

  const createSale = useMutation({
    mutationFn: () =>
      apiFetch('/api/flash-sale', {
        method: 'POST',
        body: JSON.stringify(form),
      }).then((r) => r.json()),
    onSuccess: () => {
      toast.success('Flash sale created!')
      setCreateDialog(false)
      setForm({
        menuItemId: '',
        discountPercent: 20,
        startTime: '',
        durationMinutes: 60,
        maxQuantity: 50,
      })
      queryClient.invalidateQueries({ queryKey: ['flash-sale'] })
      queryClient.invalidateQueries({ queryKey: ['flash-sale-active'] })
      queryClient.invalidateQueries({ queryKey: ['flash-sale-stats'] })
    },
    onError: () => toast.error('Failed to create flash sale'),
  })

  const toggleSale = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      apiFetch(`/api/flash-sale/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: active }),
      }).then((r) => r.json()),
    onSuccess: () => {
      toast.success('Flash sale updated')
      queryClient.invalidateQueries({ queryKey: ['flash-sale'] })
      queryClient.invalidateQueries({ queryKey: ['flash-sale-active'] })
      queryClient.invalidateQueries({ queryKey: ['flash-sale-stats'] })
    },
    onError: () => toast.error('Failed to update flash sale'),
  })

  // ── Computed ─────────────────────────────────────────────────────────────

  const computedStats: FlashSaleStats = stats || {
    activeSales: activeSales.length,
    totalRevenue: allSales.reduce((s, fs) => s + (fs.totalRevenue || 0), 0),
    totalItemsSold: allSales.reduce((s, fs) => s + (fs.soldCount || 0), 0),
  }

  const pastSales = allSales.filter((s) => !s.isActive)

  // Find the sale ending soonest for the hero banner
  const activeSorted = [...activeSales].sort(
    (a, b) => new Date(a.endTime).getTime() - new Date(b.endTime).getTime(),
  )
  const featuredSale = activeSorted[0] || null
  const featuredTimeLeft = featuredSale
    ? getTimeLeft(featuredSale.endTime)
    : null

  // ── Handlers ─────────────────────────────────────────────────────────────

  const handleCreate = useCallback(() => {
    if (!form.menuItemId || !form.startTime) {
      toast.error('Please fill in all required fields')
      return
    }
    if (form.discountPercent < 1 || form.discountPercent > 99) {
      toast.error('Discount must be between 1% and 99%')
      return
    }
    createSale.mutate()
  }, [form, createSale])

  const handleToggle = (sale: FlashSale) => {
    toggleSale.mutate({ id: sale.id, active: !sale.isActive })
  }

  const selectedMenuItem = menuItems.find(
    (mi) => mi.id === form.menuItemId,
  )
  const previewSalePrice =
    selectedMenuItem && form.discountPercent > 0
      ? +(selectedMenuItem.price * (1 - form.discountPercent / 100)).toFixed(2)
      : 0

  if (isError) {
    toast.error('Failed to load flash sales')
    return (
      <div className="flex items-center justify-center py-24 text-destructive">
        <p className="text-lg font-medium">Failed to load flash sales</p>
      </div>
    )
  }

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Zap className="h-6 w-6 text-amber-500" />
            Flash Sales
          </h2>
          <p className="text-muted-foreground text-sm mt-1">
            Create time-limited deals to drive urgency and boost sales
          </p>
        </div>
        <Button onClick={() => setCreateDialog(true)}>
          <Plus className="h-4 w-4 mr-2" />
          New Flash Sale
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          {
            label: 'Active Sales',
            value: computedStats.activeSales,
            icon: Zap,
            color: 'text-amber-500',
            bg: 'bg-amber-50 dark:bg-amber-950/30',
          },
          {
            label: 'Total Revenue',
            value: format(computedStats.totalRevenue),
            icon: BarChart3,
            color: 'text-emerald-500',
            bg: 'bg-emerald-50 dark:bg-emerald-950/30',
          },
          {
            label: 'Items Sold',
            value: computedStats.totalItemsSold,
            icon: TrendingDown,
            color: 'text-rose-500',
            bg: 'bg-rose-50 dark:bg-rose-950/30',
          },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className={`rounded-lg p-2.5 ${stat.bg}`}>
                  <stat.icon className={`h-5 w-5 ${stat.color}`} />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">{stat.label}</p>
                  <p className="text-2xl font-bold">{stat.value}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Hero Banner — Featured Active Sale Countdown */}
      {featuredSale && featuredTimeLeft && !featuredTimeLeft.expired && (
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
        >
          <Card className="overflow-hidden border-amber-300 dark:border-amber-700 bg-gradient-to-r from-amber-50 via-orange-50 to-rose-50 dark:from-amber-950/30 dark:via-orange-950/20 dark:to-rose-950/30">
            <CardContent className="p-6">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                <div className="flex items-center gap-4">
                  <div className="rounded-xl bg-amber-100 dark:bg-amber-900/50 p-3">
                    <Zap className="h-8 w-8 text-amber-600 dark:text-amber-400" />
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wider text-amber-600 dark:text-amber-400 font-medium">
                      Live Now
                    </p>
                    <h3 className="text-xl sm:text-2xl font-bold mt-0.5">
                      {featuredSale.menuItem?.name || 'Flash Sale'}
                    </h3>
                    <div className="flex items-center gap-3 mt-1.5">
                      <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                        {format(featuredSale.salePrice)}
                      </span>
                      <span className="text-sm text-muted-foreground line-through">
                        {format(featuredSale.originalPrice)}
                      </span>
                      <Badge className="bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300">
                        -{featuredSale.discountPercent}%
                      </Badge>
                    </div>
                  </div>
                </div>

                {/* Countdown */}
                <div className="flex items-center gap-2 sm:gap-3">
                  <Timer className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <CountdownDigit value={pad(featuredTimeLeft.hours)} label="Hours" />
                  <motion.span
                    animate={{ opacity: [1, 0.3, 1] }}
                    transition={{ repeat: Infinity, duration: 1 }}
                    className="text-2xl font-bold text-muted-foreground mt-[-18px]"
                  >
                    :
                  </motion.span>
                  <CountdownDigit value={pad(featuredTimeLeft.minutes)} label="Mins" />
                  <motion.span
                    animate={{ opacity: [1, 0.3, 1] }}
                    transition={{ repeat: Infinity, duration: 1, delay: 0.5 }}
                    className="text-2xl font-bold text-muted-foreground mt-[-18px]"
                  >
                    :
                  </motion.span>
                  <CountdownDigit value={pad(featuredTimeLeft.seconds)} label="Secs" />
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Tabs: Active / Past */}
      <Tabs defaultValue="active">
        <TabsList>
          <TabsTrigger value="active">
            Active Sales
            {activeSales.length > 0 && (
              <Badge variant="secondary" className="ml-1.5">
                {activeSales.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="past">Past Sales</TabsTrigger>
        </TabsList>

        {/* ── Active Sales Tab ──────────────────────────────────────────────── */}
        <TabsContent value="active" className="mt-4">
          {activeLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Card key={i}>
                  <CardContent className="p-4 space-y-3">
                    <Skeleton className="h-5 w-3/4" />
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-2 w-full" />
                    <Skeleton className="h-9 w-full" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : activeSales.length === 0 ? (
            <Card className="py-16">
              <CardContent className="flex flex-col items-center gap-3 text-center">
                <div className="rounded-full bg-muted p-4">
                  <Zap className="h-8 w-8 text-muted-foreground" />
                </div>
                <p className="text-muted-foreground font-medium">
                  No active flash sales
                </p>
                <p className="text-sm text-muted-foreground">
                  Create one to start driving urgency and boost revenue
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              <AnimatePresence mode="popLayout">
                {activeSales.map((sale, i) => {
                  const timeLeft = getTimeLeft(sale.endTime)
                  const progressPct =
                    sale.maxQuantity > 0
                      ? Math.min(100, (sale.soldCount / sale.maxQuantity) * 100)
                      : 0

                  return (
                    <motion.div
                      key={sale.id}
                      custom={i}
                      variants={saleCardVariants}
                      initial="hidden"
                      animate="visible"
                      exit="exit"
                      layout
                    >
                      <Card className="h-full flex flex-col hover:shadow-lg transition-shadow">
                        <CardContent className="p-4 flex flex-col flex-1 gap-3">
                          {/* Title & Badge */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <h4 className="font-semibold truncate">
                                {sale.menuItem?.name || 'Unknown Item'}
                              </h4>
                              <p className="text-xs text-muted-foreground mt-0.5">
                                {sale.discountPercent}% off
                              </p>
                            </div>
                            <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 shrink-0">
                              LIVE
                            </Badge>
                          </div>

                          {/* Prices */}
                          <div className="flex items-baseline gap-2">
                            <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                              {format(sale.salePrice)}
                            </span>
                            <span className="text-sm text-muted-foreground line-through">
                              {format(sale.originalPrice)}
                            </span>
                          </div>

                          {/* Progress */}
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-sm">
                              <span className="text-muted-foreground">
                                {sale.soldCount} / {sale.maxQuantity} sold
                              </span>
                              <span className="font-medium">{Math.round(progressPct)}%</span>
                            </div>
                            <Progress value={progressPct} className="h-2" />
                          </div>

                          {/* Time Remaining */}
                          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                            <Clock className="h-3.5 w-3.5" />
                            {timeLeft.expired ? (
                              <span className="text-red-500 font-medium">Ended</span>
                            ) : (
                              <span>
                                {pad(timeLeft.hours)}:{pad(timeLeft.minutes)}:
                                {pad(timeLeft.seconds)} remaining
                              </span>
                            )}
                          </div>

                          {/* Revenue */}
                          <div className="flex items-center justify-between text-sm mt-auto pt-2 border-t">
                            <span className="text-muted-foreground">Revenue</span>
                            <span className="font-semibold">
                              {format(sale.totalRevenue || 0)}
                            </span>
                          </div>

                          {/* Stop Toggle */}
                          <div className="flex items-center justify-between">
                            <Label
                              htmlFor={`toggle-${sale.id}`}
                              className="text-sm text-muted-foreground cursor-pointer"
                            >
                              <StopCircle className="h-3.5 w-3.5 inline mr-1" />
                              Active
                            </Label>
                            <Switch
                              id={`toggle-${sale.id}`}
                              checked={sale.isActive}
                              onCheckedChange={() => handleToggle(sale)}
                              disabled={toggleSale.isPending}
                            />
                          </div>
                        </CardContent>
                      </Card>
                    </motion.div>
                  )
                })}
              </AnimatePresence>
            </div>
          )}
        </TabsContent>

        {/* ── Past Sales Tab ────────────────────────────────────────────────── */}
        <TabsContent value="past" className="mt-4">
          {allLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : pastSales.length === 0 ? (
            <Card className="py-12">
              <CardContent className="text-center">
                <BarChart3 className="h-10 w-10 text-muted-foreground/40 mx-auto mb-3" />
                <p className="text-muted-foreground">No past sales yet</p>
                <p className="text-sm text-muted-foreground">
                  Completed and stopped sales will appear here
                </p>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-0">
                <div className="max-h-96 overflow-x-auto overflow-y-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Item</TableHead>
                        <TableHead>Discount</TableHead>
                        <TableHead className="text-right">Original</TableHead>
                        <TableHead className="text-right">Sale Price</TableHead>
                        <TableHead className="text-right">Sold</TableHead>
                        <TableHead className="text-right">Revenue</TableHead>
                        <TableHead className="hidden sm:table-cell">End Date</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pastSales.map((sale) => (
                        <TableRow key={sale.id}>
                          <TableCell className="font-medium">
                            {sale.menuItem?.name || 'Unknown'}
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary">
                              <TrendingDown className="h-3 w-3 mr-1" />
                              {sale.discountPercent}%
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right text-muted-foreground">
                            {format(sale.originalPrice)}
                          </TableCell>
                          <TableCell className="text-right font-medium text-emerald-600 dark:text-emerald-400">
                            {format(sale.salePrice)}
                          </TableCell>
                          <TableCell className="text-right">
                            {sale.soldCount} / {sale.maxQuantity}
                          </TableCell>
                          <TableCell className="text-right font-semibold">
                            {format(sale.totalRevenue || 0)}
                          </TableCell>
                          <TableCell className="hidden sm:table-cell text-sm text-muted-foreground">
                            {sale.endTime
                              ? formatDate(parseISO(sale.endTime), 'MMM d, yyyy HH:mm')
                              : '—'}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {/* Create Flash Sale Dialog */}
      <Dialog open={createDialog} onOpenChange={setCreateDialog}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5 text-amber-500" />
              Create Flash Sale
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {/* Menu Item Select */}
            <div>
              <Label htmlFor="sale-item">Menu Item *</Label>
              <Select
                value={form.menuItemId}
                onValueChange={(v) =>
                  setForm({ ...form, menuItemId: v })
                }
              >
                <SelectTrigger id="sale-item">
                  <SelectValue placeholder="Select an item" />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {menuItems.map((mi) => (
                    <SelectItem key={mi.id} value={mi.id}>
                      <span className="flex items-center justify-between w-full gap-4">
                        <span className="truncate">{mi.name}</span>
                        <span className="text-muted-foreground text-xs shrink-0">
                          {format(mi.price)}
                        </span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Discount */}
            <div>
              <Label htmlFor="sale-discount">
                Discount Percentage *{' '}
                {selectedMenuItem && (
                  <span className="text-muted-foreground font-normal">
                    ({format(selectedMenuItem.price)} →{' '}
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                      {format(previewSalePrice)}
                    </span>
                    )
                  </span>
                )}
              </Label>
              <div className="flex items-center gap-3">
                <Input
                  id="sale-discount"
                  type="number"
                  min={1}
                  max={99}
                  value={form.discountPercent}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      discountPercent: parseInt(e.target.value) || 0,
                    })
                  }
                  className="max-w-[120px]"
                />
                <span className="text-lg font-bold text-muted-foreground">%</span>
              </div>
            </div>

            {/* Start Time */}
            <div>
              <Label htmlFor="sale-start">Start Time *</Label>
              <Input
                id="sale-start"
                type="datetime-local"
                value={form.startTime}
                onChange={(e) =>
                  setForm({ ...form, startTime: e.target.value })
                }
              />
            </div>

            {/* Duration */}
            <div>
              <Label htmlFor="sale-duration">Duration (minutes)</Label>
              <Select
                value={String(form.durationMinutes)}
                onValueChange={(v) =>
                  setForm({ ...form, durationMinutes: parseInt(v) })
                }
              >
                <SelectTrigger id="sale-duration">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="30">30 minutes</SelectItem>
                  <SelectItem value="60">1 hour</SelectItem>
                  <SelectItem value="120">2 hours</SelectItem>
                  <SelectItem value="180">3 hours</SelectItem>
                  <SelectItem value="360">6 hours</SelectItem>
                  <SelectItem value="720">12 hours</SelectItem>
                  <SelectItem value="1440">24 hours</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Max Quantity */}
            <div>
              <Label htmlFor="sale-maxqty">Max Quantity Available</Label>
              <Input
                id="sale-maxqty"
                type="number"
                min={1}
                placeholder="50"
                value={form.maxQuantity}
                onChange={(e) =>
                  setForm({
                    ...form,
                    maxQuantity: parseInt(e.target.value) || 0,
                  })
                }
              />
            </div>

            {/* Preview Summary */}
            {selectedMenuItem && form.discountPercent > 0 && (
              <div className="p-4 rounded-lg bg-muted/50 space-y-2">
                <p className="text-sm font-medium">Sale Preview</p>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <span className="text-muted-foreground">Item:</span>
                  <span className="font-medium text-right">
                    {selectedMenuItem.name}
                  </span>
                  <span className="text-muted-foreground">Original Price:</span>
                  <span className="line-through text-right">
                    {format(selectedMenuItem.price)}
                  </span>
                  <span className="text-muted-foreground">Sale Price:</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 text-right">
                    {format(previewSalePrice)}
                  </span>
                  <span className="text-muted-foreground">Discount:</span>
                  <span className="font-medium text-rose-600 dark:text-rose-400 text-right">
                    -{form.discountPercent}%
                  </span>
                  <span className="text-muted-foreground">Max Qty:</span>
                  <span className="text-right">{form.maxQuantity}</span>
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCreateDialog(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={handleCreate}
              disabled={
                !form.menuItemId ||
                !form.startTime ||
                form.discountPercent < 1 ||
                createSale.isPending
              }
            >
              {createSale.isPending ? 'Creating...' : 'Create Flash Sale'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}