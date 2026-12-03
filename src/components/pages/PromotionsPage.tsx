'use client'

import { useState, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import { format as formatDate, parseISO, isAfter, isBefore } from 'date-fns'
import { toast } from 'sonner'
import { useCurrency } from '@/lib/format'
import { apiFetch } from '@/lib/api-client'
import {
  Tag,
  Plus,
  Calendar,
  Percent,
  DollarSign,
  ToggleLeft,
  Pencil,
  Trash2,
  TrendingUp,
  Clock,
  CheckCircle2,
  XCircle,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

// ─── Types ───────────────────────────────────────────────────────────────────

interface Promotion {
  id: string
  name: string
  description: string
  discountType: 'PERCENTAGE' | 'FIXED'
  discountValue: number
  minOrderAmount: number
  startDate: string
  endDate: string
  status: 'ACTIVE' | 'EXPIRED' | 'SCHEDULED' | 'DRAFT'
  applicableItems: string
  createdAt: string
}

interface PromoFormData {
  name: string
  description: string
  discountType: 'PERCENTAGE' | 'FIXED'
  discountValue: string
  minOrderAmount: string
  startDate: string
  endDate: string
  status: 'ACTIVE' | 'SCHEDULED' | 'DRAFT'
  applicableItems: string
}

interface PromoStats {
  total: number
  active: number
  expired: number
  totalRevenue: number
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const emptyForm: PromoFormData = {
  name: '',
  description: '',
  discountType: 'PERCENTAGE',
  discountValue: '',
  minOrderAmount: '',
  startDate: '',
  endDate: '',
  status: 'DRAFT',
  applicableItems: 'ALL',
}

const statusConfig: Record<
  Promotion['status'],
  { label: string; className: string; icon: React.ElementType }
> = {
  ACTIVE: {
    label: 'Active',
    className:
      'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400',
    icon: CheckCircle2,
  },
  EXPIRED: {
    label: 'Expired',
    className:
      'bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-400',
    icon: XCircle,
  },
  SCHEDULED: {
    label: 'Scheduled',
    className:
      'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400',
    icon: Clock,
  },
  DRAFT: {
    label: 'Draft',
    className:
      'bg-gray-100 text-gray-700 dark:bg-gray-800/40 dark:text-gray-400',
    icon: Tag,
  },
}

function getStatusFromDates(
  startDate: string,
  endDate: string,
  currentStatus: Promotion['status']
): Promotion['status'] {
  if (currentStatus === 'DRAFT') return 'DRAFT'
  const now = new Date()
  const start = parseISO(startDate)
  const end = parseISO(endDate)
  if (isBefore(now, start)) return 'SCHEDULED'
  if (isAfter(now, end)) return 'EXPIRED'
  return 'ACTIVE'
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

function CardSkeleton() {
  return (
    <Card className="p-0 overflow-hidden">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
        <div className="flex items-center gap-4">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-20" />
        </div>
        <div className="flex items-center justify-between pt-2 border-t">
          <Skeleton className="h-8 w-12" />
          <div className="flex gap-2">
            <Skeleton className="h-8 w-8 rounded-md" />
            <Skeleton className="h-8 w-8 rounded-md" />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

// ─── Main Component ──────────────────────────────────────────────────────────

export default function PromotionsPage() {
  const queryClient = useQueryClient()
  const { format, currencySymbol } = useCurrency()

  // ── Local state ──────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState('ALL')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [form, setForm] = useState<PromoFormData>(emptyForm)

  // ── Queries ──────────────────────────────────────────────────────────────
  const { data: promotions, isLoading, isError } = useQuery<Promotion[]>({
    queryKey: ['promotions'],
    queryFn: () => apiFetch('/api/promotions').then((r) => r.json()),
  })

  const { data: stats, isLoading: statsLoading } = useQuery<PromoStats>({
    queryKey: ['promotions-stats'],
    queryFn: () => apiFetch('/api/promotions/stats').then((r) => r.json()),
  })

  // ── Mutations ────────────────────────────────────────────────────────────
  const createMutation = useMutation({
    mutationFn: (data: PromoFormData) =>
      apiFetch('/api/promotions', {
        method: 'POST',
        body: JSON.stringify({
          ...data,
          discountValue: Number(data.discountValue),
          minOrderAmount: Number(data.minOrderAmount),
        }),
      }).then((r) => {
        if (!r.ok) throw new Error('Failed to create promotion')
        return r.json()
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['promotions'] })
      queryClient.invalidateQueries({ queryKey: ['promotions-stats'] })
      toast.success('Promotion created successfully')
      closeDialog()
    },
    onError: () => {
      toast.error('Failed to create promotion')
    },
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: PromoFormData }) =>
      apiFetch(`/api/promotions?id=${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...data,
          discountValue: Number(data.discountValue),
          minOrderAmount: Number(data.minOrderAmount),
        }),
      }).then((r) => {
        if (!r.ok) throw new Error('Failed to update promotion')
        return r.json()
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['promotions'] })
      queryClient.invalidateQueries({ queryKey: ['promotions-stats'] })
      toast.success('Promotion updated successfully')
      closeDialog()
    },
    onError: () => {
      toast.error('Failed to update promotion')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/promotions?id=${id}`, {
        method: 'DELETE',
      }).then((r) => {
        if (!r.ok) throw new Error('Failed to delete promotion')
        return r.json()
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['promotions'] })
      queryClient.invalidateQueries({ queryKey: ['promotions-stats'] })
      toast.success('Promotion deleted successfully')
      setDeleteDialogOpen(false)
      setDeletingId(null)
    },
    onError: () => {
      toast.error('Failed to delete promotion')
    },
  })

  const toggleMutation = useMutation({
    mutationFn: ({
      id,
      enabled,
    }: {
      id: string
      enabled: boolean
    }) =>
      apiFetch(`/api/promotions?id=${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: enabled ? 'ACTIVE' : 'DRAFT',
        }),
      }).then((r) => {
        if (!r.ok) throw new Error('Failed to toggle promotion')
        return r.json()
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['promotions'] })
      queryClient.invalidateQueries({ queryKey: ['promotions-stats'] })
      toast.success('Promotion status updated')
    },
    onError: () => {
      toast.error('Failed to update promotion status')
    },
  })

  // ── Filtered list ────────────────────────────────────────────────────────
  const filteredPromotions = useMemo(() => {
    if (!promotions) return []
    if (activeTab === 'ALL') return promotions
    return promotions.filter((p) => p.status === activeTab)
  }, [promotions, activeTab])

  const tabCounts = useMemo(() => {
    if (!promotions) return { ALL: 0, ACTIVE: 0, EXPIRED: 0, SCHEDULED: 0, DRAFT: 0 }
    return {
      ALL: promotions.length,
      ACTIVE: promotions.filter((p) => p.status === 'ACTIVE').length,
      EXPIRED: promotions.filter((p) => p.status === 'EXPIRED').length,
      SCHEDULED: promotions.filter((p) => p.status === 'SCHEDULED').length,
      DRAFT: promotions.filter((p) => p.status === 'DRAFT').length,
    }
  }, [promotions])

  // ── Form helpers ─────────────────────────────────────────────────────────
  function openCreateDialog() {
    setEditingId(null)
    setForm(emptyForm)
    setDialogOpen(true)
  }

  function openEditDialog(promo: Promotion) {
    setEditingId(promo.id)
    setForm({
      name: promo.name,
      description: promo.description,
      discountType: promo.discountType,
      discountValue: String(promo.discountValue),
      minOrderAmount: String(promo.minOrderAmount),
      startDate: promo.startDate.split('T')[0],
      endDate: promo.endDate.split('T')[0],
      status: promo.status === 'EXPIRED' ? 'DRAFT' : promo.status,
      applicableItems: promo.applicableItems,
    })
    setDialogOpen(true)
  }

  function closeDialog() {
    setDialogOpen(false)
    setEditingId(null)
    setForm(emptyForm)
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) {
      toast.error('Promotion name is required')
      return
    }
    if (!form.discountValue || Number(form.discountValue) <= 0) {
      toast.error('Enter a valid discount value')
      return
    }
    if (form.discountType === 'PERCENTAGE' && Number(form.discountValue) > 100) {
      toast.error('Percentage discount cannot exceed 100%')
      return
    }
    if (!form.startDate || !form.endDate) {
      toast.error('Start and end dates are required')
      return
    }
    if (form.startDate > form.endDate) {
      toast.error('End date must be after start date')
      return
    }

    if (editingId) {
      updateMutation.mutate({ id: editingId, data: form })
    } else {
      createMutation.mutate(form)
    }
  }

  function handleToggle(promo: Promotion, enabled: boolean) {
    if (promo.status === 'EXPIRED') {
      toast.info('Cannot activate an expired promotion')
      return
    }
    toggleMutation.mutate({ id: promo.id, enabled })
  }

  function confirmDelete(id: string) {
    setDeletingId(id)
    setDeleteDialogOpen(true)
  }

  function handleDelete() {
    if (deletingId) {
      deleteMutation.mutate(deletingId)
    }
  }

  function updateField<K extends keyof PromoFormData>(
    field: K,
    value: PromoFormData[K]
  ) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  const isSubmitting =
    createMutation.isPending || updateMutation.isPending

  if (isError) {
    toast.error('Failed to load promotions')
    return (
      <div className="flex items-center justify-center py-24 text-destructive">
        <p className="text-lg font-medium">Failed to load promotions</p>
      </div>
    )
  }

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Tag className="size-6 text-primary" />
            Promotions
          </h1>
          <p className="text-muted-foreground mt-1">
            Manage discounts, deals, and special offers
          </p>
        </div>
        <Button onClick={openCreateDialog} className="w-full sm:w-auto">
          <Plus className="size-4 mr-2" />
          New Promotion
        </Button>
      </div>

      {/* Stats cards */}
      {statsLoading ? (
        <StatsSkeleton />
      ) : stats ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            icon={Tag}
            label="Total Promotions"
            value={String(stats.total)}
            color="text-violet-600 dark:text-violet-400"
            bg="bg-violet-50 dark:bg-violet-950/30"
          />
          <StatCard
            icon={CheckCircle2}
            label="Active"
            value={String(stats.active)}
            color="text-emerald-600 dark:text-emerald-400"
            bg="bg-emerald-50 dark:bg-emerald-950/30"
          />
          <StatCard
            icon={XCircle}
            label="Expired"
            value={String(stats.expired)}
            color="text-rose-600 dark:text-rose-400"
            bg="bg-rose-50 dark:bg-rose-950/30"
          />
          <StatCard
            icon={TrendingUp}
            label="Promo Revenue"
            value={format(stats.totalRevenue)}
            color="text-amber-600 dark:text-amber-400"
            bg="bg-amber-50 dark:bg-amber-950/30"
          />
        </div>
      ) : null}

      {/* Filter tabs & grid */}
      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="space-y-4"
      >
        <TabsList>
          <TabsTrigger value="ALL">
            All
            <Badge variant="secondary" className="ml-1.5 text-[10px] px-1.5 py-0">
              {tabCounts.ALL}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="ACTIVE">
            Active
            <Badge variant="secondary" className="ml-1.5 text-[10px] px-1.5 py-0">
              {tabCounts.ACTIVE}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="EXPIRED">
            Expired
            <Badge variant="secondary" className="ml-1.5 text-[10px] px-1.5 py-0">
              {tabCounts.EXPIRED}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="SCHEDULED">
            Scheduled
            <Badge variant="secondary" className="ml-1.5 text-[10px] px-1.5 py-0">
              {tabCounts.SCHEDULED}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value={activeTab} className="mt-4">
          {isLoading ? (
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <CardSkeleton key={i} />
              ))}
            </div>
          ) : filteredPromotions.length === 0 ? (
            <EmptyState icon={Tag} title="No promotions found" description="Create your first promotion to attract more customers." action={<Button onClick={() => setDialogOpen(true)} size="sm"><Plus className="h-4 w-4 mr-1" />Create Promotion</Button>} />
          ) : (
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
              <AnimatePresence mode="popLayout">
                {filteredPromotions.map((promo) => {
                  const config = statusConfig[promo.status]
                  const StatusIcon = config.icon
                  const isEnabled = promo.status === 'ACTIVE' || promo.status === 'SCHEDULED'

                  return (
                    <motion.div
                      key={promo.id}
                      layout
                      initial={{ opacity: 0, scale: 0.95, y: 10 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: -10 }}
                      transition={{ duration: 0.2, ease: 'easeOut' }}
                    >
                      <Card className="p-0 overflow-hidden h-full flex flex-col">
                        <CardContent className="p-4 flex flex-col flex-1 gap-3">
                          {/* Header: name + badge */}
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-semibold text-sm leading-tight line-clamp-1">
                              {promo.name}
                            </h3>
                            <Badge
                              variant="secondary"
                              className={`shrink-0 text-[11px] ${config.className}`}
                            >
                              <StatusIcon className="size-3 mr-0.5" />
                              {config.label}
                            </Badge>
                          </div>

                          {/* Description */}
                          {promo.description && (
                            <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                              {promo.description}
                            </p>
                          )}

                          {/* Discount badge */}
                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-1.5 rounded-md bg-primary/10 px-2.5 py-1.5 text-sm font-semibold text-primary">
                              {promo.discountType === 'PERCENTAGE' ? (
                                <>
                                  <Percent className="size-3.5" />
                                  {promo.discountValue}% off
                                </>
                              ) : (
                                <>
                                  <DollarSign className="size-3.5" />
                                  {format(promo.discountValue)} off
                                </>
                              )}
                            </div>
                          </div>

                          {/* Dates */}
                          <div className="flex items-center gap-4 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Calendar className="size-3" />
                              {formatDate(parseISO(promo.startDate), 'MMM d, yyyy')}
                            </span>
                            <span className="text-border">→</span>
                            <span className="flex items-center gap-1">
                              <Calendar className="size-3" />
                              {formatDate(parseISO(promo.endDate), 'MMM d, yyyy')}
                            </span>
                          </div>

                          {/* Meta info */}
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                            <span>
                              Min order:{' '}
                              <span className="font-medium text-foreground">
                                {format(promo.minOrderAmount)}
                              </span>
                            </span>
                            <span>
                              Applies to:{' '}
                              <span className="font-medium text-foreground">
                                {promo.applicableItems}
                              </span>
                            </span>
                          </div>

                          {/* Actions */}
                          <div className="flex items-center justify-between pt-3 mt-auto border-t">
                            <div className="flex items-center gap-2">
                              <Switch
                                checked={isEnabled}
                                disabled={promo.status === 'EXPIRED'}
                                onCheckedChange={(checked) =>
                                  handleToggle(promo, checked)
                                }
                                aria-label={`Toggle ${promo.name}`}
                              />
                              <span className="text-[11px] text-muted-foreground">
                                {isEnabled ? 'Enabled' : 'Disabled'}
                              </span>
                            </div>
                            <div className="flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0"
                                onClick={() => openEditDialog(promo)}
                                aria-label={`Edit ${promo.name}`}
                              >
                                <Pencil className="size-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                                onClick={() => confirmDelete(promo.id)}
                                aria-label={`Delete ${promo.name}`}
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </div>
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
      </Tabs>

      {/* ─── Create / Edit Dialog ─────────────────────────────────────────── */}
      <Dialog open={dialogOpen} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingId ? 'Edit Promotion' : 'Create New Promotion'}
            </DialogTitle>
            <DialogDescription>
              {editingId
                ? 'Update the promotion details below.'
                : 'Fill in the details to create a new promotion.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Name */}
            <div className="space-y-2">
              <Label htmlFor="promo-name">Name *</Label>
              <Input
                id="promo-name"
                placeholder="e.g. Weekend Happy Hour"
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                required
              />
            </div>

            {/* Description */}
            <div className="space-y-2">
              <Label htmlFor="promo-desc">Description</Label>
              <Textarea
                id="promo-desc"
                placeholder="Brief description of this promotion..."
                value={form.description}
                onChange={(e) => updateField('description', e.target.value)}
                rows={3}
              />
            </div>

            {/* Discount type & value */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Discount Type *</Label>
                <Select
                  value={form.discountType}
                  onValueChange={(val) =>
                    updateField(
                      'discountType',
                      val as 'PERCENTAGE' | 'FIXED'
                    )
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PERCENTAGE">
                      <span className="flex items-center gap-1.5">
                        <Percent className="size-3.5" />
                        Percentage off
                      </span>
                    </SelectItem>
                    <SelectItem value="FIXED">
                      <span className="flex items-center gap-1.5">
                        <DollarSign className="size-3.5" />
                        Fixed amount
                      </span>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="promo-value">
                  Discount Value{' '}
                  {form.discountType === 'PERCENTAGE' ? '(%)' : `(${currencySymbol})`} *
                </Label>
                <Input
                  id="promo-value"
                  type="number"
                  min="0"
                  max={form.discountType === 'PERCENTAGE' ? '100' : undefined}
                  step={form.discountType === 'FIXED' ? '500' : '1'}
                  placeholder={
                    form.discountType === 'PERCENTAGE'
                      ? 'e.g. 15'
                      : 'e.g. 5000'
                  }
                  value={form.discountValue}
                  onChange={(e) => updateField('discountValue', e.target.value)}
                  required
                />
              </div>
            </div>

            {/* Min order amount */}
            <div className="space-y-2">
              <Label htmlFor="promo-min-order">Minimum Order Amount ({currencySymbol})</Label>
              <Input
                id="promo-min-order"
                type="number"
                min="0"
                step="500"
                placeholder="e.g. 10000"
                value={form.minOrderAmount}
                onChange={(e) => updateField('minOrderAmount', e.target.value)}
              />
            </div>

            {/* Dates */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="promo-start">Start Date *</Label>
                <Input
                  id="promo-start"
                  type="date"
                  value={form.startDate}
                  onChange={(e) => updateField('startDate', e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="promo-end">End Date *</Label>
                <Input
                  id="promo-end"
                  type="date"
                  value={form.endDate}
                  onChange={(e) => updateField('endDate', e.target.value)}
                  required
                />
              </div>
            </div>

            {/* Applicable items */}
            <div className="space-y-2">
              <Label>Applicable Items</Label>
              <Select
                value={form.applicableItems}
                onValueChange={(val) => updateField('applicableItems', val)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select scope" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Items</SelectItem>
                  <SelectItem value="FOOD">Food Only</SelectItem>
                  <SelectItem value="DRINKS">Drinks Only</SelectItem>
                  <SelectItem value="SPECIFIC">Specific Items</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Status */}
            <div className="space-y-2">
              <Label>Status</Label>
              <Select
                value={form.status}
                onValueChange={(val) =>
                  updateField('status', val as PromoFormData['status'])
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="DRAFT">Draft</SelectItem>
                  <SelectItem value="ACTIVE">Active</SelectItem>
                  <SelectItem value="SCHEDULED">Scheduled</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Actions */}
            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={closeDialog}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? (
                  <span className="flex items-center gap-2">
                    <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    {editingId ? 'Updating...' : 'Creating...'}
                  </span>
                ) : editingId ? (
                  'Update Promotion'
                ) : (
                  'Create Promotion'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ─── Delete Confirmation Dialog ──────────────────────────────────── */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Promotion</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this promotion? This action cannot be
              undone. Any active discounts linked to this promotion will be removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? (
                <span className="flex items-center gap-2">
                  <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  Deleting...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <Trash2 className="size-4" />
                  Delete
                </span>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}