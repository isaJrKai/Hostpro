'use client'

import { useState, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import { format as formatDate, parseISO, formatDistanceToNow } from 'date-fns'
import { useCurrency } from '@/lib/format'
import { toast } from 'sonner'
import { apiFetch } from '@/lib/api-client'
import {
  Truck,
  MapPin,
  Phone,
  User,
  Search,
  Package,
  CheckCircle,
  Clock,
  Plus,
  ClipboardList,
} from 'lucide-react'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area'

// ─── Types ───────────────────────────────────────────────────────────────────

type DeliveryStatus =
  | 'PENDING'
  | 'ASSIGNED'
  | 'PICKED_UP'
  | 'IN_TRANSIT'
  | 'DELIVERED'

interface Delivery {
  id: string
  orderNumber: string
  customerName: string
  customerPhone: string
  address: string
  riderName: string | null
  riderPhone: string | null
  status: DeliveryStatus
  createdAt: string
  updatedAt: string
  amount: number
}

interface DeliveryStats {
  activeDeliveries: number
  completedToday: number
  avgDeliveryTime: number
  deliveryRevenue: number
}

interface AssignRiderForm {
  riderName: string
  riderPhone: string
}

// ─── Constants ───────────────────────────────────────────────────────────────

const DELIVERY_STEPS: { key: DeliveryStatus; label: string }[] = [
  { key: 'PENDING', label: 'New' },
  { key: 'ASSIGNED', label: 'Assigned Rider' },
  { key: 'PICKED_UP', label: 'Picked Up' },
  { key: 'IN_TRANSIT', label: 'In Transit' },
  { key: 'DELIVERED', label: 'Delivered' },
]

const STATUS_STEP_INDEX: Record<DeliveryStatus, number> = {
  PENDING: 0,
  ASSIGNED: 1,
  PICKED_UP: 2,
  IN_TRANSIT: 3,
  DELIVERED: 4,
}

const STATUS_CONFIG: Record<
  DeliveryStatus,
  { label: string; className: string }
> = {
  PENDING: {
    label: 'Pending',
    className:
      'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400 border-amber-200 dark:border-amber-800',
  },
  ASSIGNED: {
    label: 'Assigned',
    className:
      'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400 border-blue-200 dark:border-blue-800',
  },
  PICKED_UP: {
    label: 'Picked Up',
    className:
      'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800',
  },
  IN_TRANSIT: {
    label: 'In Transit',
    className:
      'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400 border-purple-200 dark:border-purple-800',
  },
  DELIVERED: {
    label: 'Delivered',
    className:
      'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
  },
}

const NEXT_STATUS_MAP: Partial<Record<DeliveryStatus, DeliveryStatus>> = {
  PENDING: 'ASSIGNED',
  ASSIGNED: 'PICKED_UP',
  PICKED_UP: 'IN_TRANSIT',
  IN_TRANSIT: 'DELIVERED',
}

const NEXT_STATUS_LABEL: Partial<Record<DeliveryStatus, string>> = {
  PENDING: 'Mark Assigned',
  ASSIGNED: 'Mark Picked Up',
  PICKED_UP: 'Mark In Transit',
  IN_TRANSIT: 'Mark Delivered',
}

const TAB_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'PENDING', label: 'Pending' },
  { key: 'ASSIGNED', label: 'Assigned' },
  { key: 'PICKED_UP', label: 'Picked Up' },
  { key: 'IN_TRANSIT', label: 'In Transit' },
  { key: 'DELIVERED', label: 'Delivered' },
] as const

type TabFilter = (typeof TAB_FILTERS)[number]['key']

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatTime(dateStr: string): string {
  try {
    return formatDistanceToNow(parseISO(dateStr), { addSuffix: true })
  } catch {
    return dateStr
  }
}

// ─── Sub-Components ──────────────────────────────────────────────────────────

function StatCard({
  icon: Icon,
  label,
  value,
  color,
  bg,
}: {
  icon: React.ElementType
  label: string
  value: string
  color: string
  bg: string
}) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-3">
        <div className={`flex items-center justify-center rounded-lg p-2.5 ${bg}`}>
          <Icon className={`size-5 ${color}`} />
        </div>
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground truncate">{label}</p>
          <p className="text-xl font-bold leading-tight">{value}</p>
        </div>
      </div>
    </Card>
  )
}

function StatsSkeleton() {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <Card key={i} className="p-4">
          <div className="flex items-center gap-3">
            <Skeleton className="h-10 w-10 rounded-lg" />
            <div className="space-y-2">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-6 w-16" />
            </div>
          </div>
        </Card>
      ))}
    </div>
  )
}

function DeliveryStepper({ status }: { status: DeliveryStatus }) {
  const currentIndex = STATUS_STEP_INDEX[status]

  return (
    <div className="flex items-center gap-0 w-full">
      {DELIVERY_STEPS.map((step, idx) => {
        const isCompleted = idx < currentIndex
        const isCurrent = idx === currentIndex
        const isFuture = idx > currentIndex

        return (
          <div key={step.key} className="flex items-center flex-1 last:flex-initial">
            <div className="flex flex-col items-center gap-1">
              <motion.div
                initial={false}
                animate={{
                  scale: isCurrent ? 1.15 : 1,
                  backgroundColor: isCompleted
                    ? '#10b981'
                    : isCurrent
                      ? STATUS_CONFIG[status].className.includes('amber')
                        ? '#f59e0b'
                        : STATUS_CONFIG[status].className.includes('blue')
                          ? '#3b82f6'
                          : STATUS_CONFIG[status].className.includes('indigo')
                            ? '#6366f1'
                            : STATUS_CONFIG[status].className.includes('purple')
                              ? '#a855f7'
                              : '#10b981'
                      : '#e5e7eb',
                }}
                className={`flex items-center justify-center rounded-full size-7 text-xs font-semibold transition-colors ${
                  isCompleted || isCurrent
                    ? 'text-white shadow-sm'
                    : 'text-gray-400'
                }`}
              >
                {isCompleted ? (
                  <CheckCircle className="size-4" />
                ) : (
                  <span>{idx + 1}</span>
                )}
              </motion.div>
              <span
                className={`text-[10px] leading-tight text-center hidden sm:block max-w-[70px] ${
                  isCompleted
                    ? 'text-emerald-600 font-medium'
                    : isCurrent
                      ? 'text-foreground font-semibold'
                      : 'text-muted-foreground'
                }`}
              >
                {step.label}
              </span>
            </div>
            {idx < DELIVERY_STEPS.length - 1 && (
              <div className="flex-1 mx-1">
                <div
                  className={`h-0.5 rounded-full transition-colors ${
                    idx < currentIndex
                      ? 'bg-emerald-500'
                      : 'bg-gray-200 dark:bg-gray-700'
                  }`}
                />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function TableSkeleton() {
  return (
    <div className="space-y-3 p-4">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-16 rounded-full" />
          <Skeleton className="h-4 w-20" />
        </div>
      ))}
    </div>
  )
}

// ─── Main Component ──────────────────────────────────────────────────────────

export default function DeliveryPage() {
  const queryClient = useQueryClient()
  const { format } = useCurrency()

  // ── Local state ──────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<TabFilter>('ALL')
  const [search, setSearch] = useState('')
  const [assignDialogOpen, setAssignDialogOpen] = useState(false)
  const [assigningId, setAssigningId] = useState<string | null>(null)
  const [assignForm, setAssignForm] = useState<AssignRiderForm>({
    riderName: '',
    riderPhone: '',
  })
  const [expandedRow, setExpandedRow] = useState<string | null>(null)

  // ── Queries ──────────────────────────────────────────────────────────────
  const { data: deliveries, isLoading, isError } = useQuery<Delivery[]>({
    queryKey: ['deliveries'],
    queryFn: () => apiFetch('/api/delivery').then((r) => r.json()),
  })

  const { data: stats, isLoading: statsLoading } = useQuery<DeliveryStats>({
    queryKey: ['delivery-stats'],
    queryFn: () => apiFetch('/api/delivery').then((r) => r.json()).then((data) => {
      const all: Delivery[] = data.deliveries || data || []
      const activeDeliveries = all.filter(
        (d) => d.status !== 'DELIVERED'
      ).length
      const completedToday = all.filter((d) => {
        if (d.status !== 'DELIVERED') return false
        try {
          return (
            formatDate(parseISO(d.updatedAt || d.createdAt), 'yyyy-MM-dd') ===
            formatDate(new Date(), 'yyyy-MM-dd')
          )
        } catch {
          return false
        }
      }).length
      const deliveredOrders = all.filter(
        (d) => d.status === 'DELIVERED'
      )
      const avgDeliveryTime =
        deliveredOrders.length > 0
          ? Math.round(
              deliveredOrders.reduce((sum, d) => {
                try {
                  const created = parseISO(d.createdAt).getTime()
                  const updated = parseISO(d.updatedAt || d.createdAt).getTime()
                  return sum + (updated - created) / 60000
                } catch {
                  return sum
                }
              }, 0) / deliveredOrders.length
            )
          : 0
      const deliveryRevenue = all
        .filter((d) => d.status === 'DELIVERED')
        .reduce((sum, d) => sum + (d.amount || 0), 0)

      return {
        activeDeliveries,
        completedToday,
        avgDeliveryTime,
        deliveryRevenue,
      }
    }),
  })

  // ── Mutations ────────────────────────────────────────────────────────────
  const createMutation = useMutation({
    mutationFn: (data: {
      customerName: string
      customerPhone: string
      address: string
      amount: number
    }) =>
      apiFetch('/api/delivery', {
        method: 'POST',
        body: JSON.stringify(data),
      }).then((r) => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['deliveries'] })
      queryClient.invalidateQueries({ queryKey: ['delivery-stats'] })
      toast.success('Delivery order created successfully')
    },
    onError: () => {
      toast.error('Failed to create delivery order')
    },
  })

  const updateStatusMutation = useMutation({
    mutationFn: ({
      id,
      status,
      riderName,
      riderPhone,
    }: {
      id: string
      status?: DeliveryStatus
      riderName?: string
      riderPhone?: string
    }) =>
      apiFetch(`/api/delivery/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ status, riderName, riderPhone }),
      }).then((r) => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['deliveries'] })
      queryClient.invalidateQueries({ queryKey: ['delivery-stats'] })
      toast.success('Delivery updated successfully')
    },
    onError: () => {
      toast.error('Failed to update delivery')
    },
  })

  // ── Handlers ─────────────────────────────────────────────────────────────
  const openAssignDialog = (delivery: Delivery) => {
    setAssigningId(delivery.id)
    setAssignForm({
      riderName: delivery.riderName || '',
      riderPhone: delivery.riderPhone || '',
    })
    setAssignDialogOpen(true)
  }

  const handleAssignRider = () => {
    if (!assigningId) return
    if (!assignForm.riderName.trim() || !assignForm.riderPhone.trim()) {
      toast.error('Please fill in both rider name and phone')
      return
    }
    updateStatusMutation.mutate(
      {
        id: assigningId,
        status: 'ASSIGNED',
        riderName: assignForm.riderName.trim(),
        riderPhone: assignForm.riderPhone.trim(),
      },
      {
        onSuccess: () => {
          setAssignDialogOpen(false)
          setAssigningId(null)
          setAssignForm({ riderName: '', riderPhone: '' })
        },
      }
    )
  }

  const handleAdvanceStatus = (delivery: Delivery) => {
    const nextStatus = NEXT_STATUS_MAP[delivery.status]
    if (!nextStatus) return
    updateStatusMutation.mutate({
      id: delivery.id,
      status: nextStatus,
    })
  }

  // ── Filtering ────────────────────────────────────────────────────────────
  const filteredDeliveries = useMemo(() => {
    const items = deliveries || []
    const searchLower = search.toLowerCase().trim()

    return items.filter((d) => {
      // Tab filter
      if (activeTab !== 'ALL' && d.status !== activeTab) return false
      // Search filter
      if (
        searchLower &&
        !d.orderNumber.toLowerCase().includes(searchLower) &&
        !d.customerName.toLowerCase().includes(searchLower)
      ) {
        return false
      }
      return true
    })
  }, [deliveries, activeTab, search])

  if (isError) {
    toast.error('Failed to load deliveries')
    return (
      <div className="flex items-center justify-center py-24 text-destructive">
        <p className="text-lg font-medium">Failed to load deliveries</p>
      </div>
    )
  }

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Truck className="size-6" />
            Delivery Management
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Track and manage all delivery orders
          </p>
        </div>
        <Button
          onClick={() =>
            createMutation.mutate({
              customerName: 'Walk-in Customer',
              customerPhone: '',
              address: '',
              amount: 0,
            })
          }
          disabled={createMutation.isPending}
          className="w-full sm:w-auto"
        >
          <Plus className="size-4 mr-2" />
          New Delivery
        </Button>
      </div>

      {/* Stats */}
      {statsLoading ? (
        <StatsSkeleton />
      ) : stats ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            icon={Truck}
            label="Active Deliveries"
            value={String(stats.activeDeliveries)}
            color="text-orange-600"
            bg="bg-orange-100 dark:bg-orange-900/30"
          />
          <StatCard
            icon={CheckCircle}
            label="Completed Today"
            value={String(stats.completedToday)}
            color="text-emerald-600"
            bg="bg-emerald-100 dark:bg-emerald-900/30"
          />
          <StatCard
            icon={Clock}
            label="Avg Delivery Time"
            value={`${stats.avgDeliveryTime} min`}
            color="text-violet-600"
            bg="bg-violet-100 dark:bg-violet-900/30"
          />
          <StatCard
            icon={Package}
            label="Delivery Revenue"
            value={format(stats.deliveryRevenue)}
            color="text-teal-600"
            bg="bg-teal-100 dark:bg-teal-900/30"
          />
        </div>
      ) : null}

      {/* Filters Row */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            placeholder="Search by order # or customer name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as TabFilter)}
        >
          <TabsList className="h-9">
            {TAB_FILTERS.map((tab) => (
              <TabsTrigger key={tab.key} value={tab.key} className="text-xs px-2.5">
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      {/* Delivery Table */}
      <Card>
        <CardContent className="p-0">
          <ScrollArea className="w-full">
            {isLoading ? (
              <TableSkeleton />
            ) : filteredDeliveries && filteredDeliveries.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Order #</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead className="hidden md:table-cell">Phone</TableHead>
                    <TableHead className="hidden lg:table-cell">Address</TableHead>
                    <TableHead>Rider</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="hidden sm:table-cell">Created</TableHead>
                    <TableHead className="pr-4 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <AnimatePresence mode="popLayout">
                    {filteredDeliveries.map((delivery) => {
                      const statusConf = STATUS_CONFIG[delivery.status]
                      const nextStatus = NEXT_STATUS_MAP[delivery.status]
                      const nextLabel = NEXT_STATUS_LABEL[delivery.status]
                      const isExpanded = expandedRow === delivery.id

                      return (
                        <motion.tr
                          key={delivery.id}
                          layout
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -10 }}
                          transition={{ duration: 0.2 }}
                          className="border-b transition-colors hover:bg-muted/50"
                        >
                          <TableCell className="pl-4 font-mono text-sm font-medium">
                            {delivery.orderNumber}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <User className="size-3.5 text-muted-foreground" />
                              <span className="font-medium">
                                {delivery.customerName}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="hidden md:table-cell">
                            {delivery.customerPhone ? (
                              <div className="flex items-center gap-1.5 text-muted-foreground">
                                <Phone className="size-3" />
                                <span>{delivery.customerPhone}</span>
                              </div>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="hidden lg:table-cell max-w-[200px] truncate">
                            {delivery.address ? (
                              <div className="flex items-center gap-1.5 text-muted-foreground">
                                <MapPin className="size-3 shrink-0" />
                                <span className="truncate">{delivery.address}</span>
                              </div>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            {delivery.riderName ? (
                              <div className="flex flex-col">
                                <span className="text-sm font-medium">
                                  {delivery.riderName}
                                </span>
                                {delivery.riderPhone && (
                                  <span className="text-xs text-muted-foreground">
                                    {delivery.riderPhone}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground italic">
                                Unassigned
                              </span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={statusConf.className}
                            >
                              {statusConf.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="hidden sm:table-cell text-muted-foreground text-xs">
                            {formatTime(delivery.createdAt)}
                          </TableCell>
                          <TableCell className="pr-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {delivery.status === 'PENDING' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 text-xs gap-1"
                                  onClick={() => openAssignDialog(delivery)}
                                >
                                  <ClipboardList className="size-3" />
                                  Assign
                                </Button>
                              )}
                              {nextStatus && (
                                <Button
                                  size="sm"
                                  className="h-7 text-xs gap-1"
                                  onClick={() => handleAdvanceStatus(delivery)}
                                  disabled={
                                    updateStatusMutation.isPending &&
                                    updateStatusMutation.variables?.id ===
                                      delivery.id
                                  }
                                >
                                  {delivery.status === 'IN_TRANSIT' ? (
                                    <CheckCircle className="size-3" />
                                  ) : (
                                    <Truck className="size-3" />
                                  )}
                                  {nextLabel}
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 w-7 p-0"
                                onClick={() =>
                                  setExpandedRow(
                                    isExpanded ? null : delivery.id
                                  )
                                }
                              >
                                <motion.span
                                  animate={{ rotate: isExpanded ? 180 : 0 }}
                                  transition={{ duration: 0.2 }}
                                  className="text-muted-foreground text-sm"
                                >
                                  ▾
                                </motion.span>
                              </Button>
                            </div>
                          </TableCell>
                        </motion.tr>
                      )
                    })}
                  </AnimatePresence>
                </TableBody>
              </Table>
            ) : (
              <EmptyState icon={Truck} title="No deliveries" description="Delivery orders will appear here when created." />
            )}
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        </CardContent>
      </Card>

      {/* Expanded Stepper Panel */}
      <AnimatePresence>
        {expandedRow && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden"
          >
            {(() => {
              const delivery = (deliveries || []).find(
                (d) => d.id === expandedRow
              )
              if (!delivery) return null
              return (
                <Card>
                  <CardContent className="p-6">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                      <div>
                        <h3 className="font-semibold text-sm flex items-center gap-2">
                          <Package className="size-4" />
                          Order {delivery.orderNumber}
                        </h3>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {delivery.customerName} — {delivery.address || 'No address'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge
                          variant="outline"
                          className={STATUS_CONFIG[delivery.status].className}
                        >
                          {STATUS_CONFIG[delivery.status].label}
                        </Badge>
                        {delivery.amount > 0 && (
                          <span className="text-sm font-semibold text-emerald-600">
                            {format(delivery.amount)}
                          </span>
                        )}
                      </div>
                    </div>
                    <DeliveryStepper status={delivery.status} />
                  </CardContent>
                </Card>
              )
            })()}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Assign Rider Dialog */}
      <Dialog open={assignDialogOpen} onOpenChange={setAssignDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ClipboardList className="size-5" />
              Assign Rider
            </DialogTitle>
            <DialogDescription>
              Assign a rider to this delivery order. The status will be updated
              to &ldquo;Assigned&rdquo;.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="riderName">
                Rider Name <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <Input
                  id="riderName"
                  placeholder="Enter rider name"
                  value={assignForm.riderName}
                  onChange={(e) =>
                    setAssignForm((f) => ({ ...f, riderName: e.target.value }))
                  }
                  className="pl-9"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="riderPhone">
                Rider Phone <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <Input
                  id="riderPhone"
                  placeholder="e.g. 0771234567"
                  value={assignForm.riderPhone}
                  onChange={(e) =>
                    setAssignForm((f) => ({ ...f, riderPhone: e.target.value }))
                  }
                  className="pl-9"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setAssignDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={handleAssignRider}
              disabled={
                updateStatusMutation.isPending ||
                !assignForm.riderName.trim() ||
                !assignForm.riderPhone.trim()
              }
            >
              {updateStatusMutation.isPending ? 'Assigning...' : 'Assign Rider'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}