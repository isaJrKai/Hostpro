'use client'

import { useState, useMemo } from 'react'
import { apiFetch } from '@/lib/api-client'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import { format, parseISO } from 'date-fns'
import { toast } from 'sonner'
import {
  Megaphone,
  Image as ImageIcon,
  Eye,
  MousePointerClick,
  Plus,
  ToggleLeft,
  BarChart3,
  ExternalLink,
  Pencil,
  Trash2,
  Layout,
  Monitor,
  Receipt,
} from 'lucide-react'

import { Card, CardContent } from '@/components/ui/card'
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
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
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

type AdPlacement =
  | 'HOMEPAGE_BANNER'
  | 'SIDEBAR'
  | 'POS_SCREEN'
  | 'RECEIPT_FOOTER'

interface Ad {
  id: string
  title: string
  description: string
  imageUrl: string
  sponsorName: string
  placement: AdPlacement
  externalLink: string
  impressions: number
  clicks: number
  startDate: string
  endDate: string
  active: boolean
  createdAt: string
}

interface AdStats {
  totalAds: number
  activeAds: number
  totalImpressions: number
  totalClicks: number
  avgCTR: number
}

interface AdFormData {
  title: string
  description: string
  imageUrl: string
  sponsorName: string
  placement: AdPlacement
  externalLink: string
  startDate: string
  endDate: string
  active: boolean
}

// ─── Constants ───────────────────────────────────────────────────────────────

const PLACEMENT_CONFIG: Record<
  AdPlacement,
  { label: string; icon: React.ElementType; className: string }
> = {
  HOMEPAGE_BANNER: {
    label: 'Homepage Banner',
    icon: Layout,
    className:
      'bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-400 border-rose-200 dark:border-rose-800',
  },
  SIDEBAR: {
    label: 'Sidebar',
    icon: BarChart3,
    className:
      'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400 border-amber-200 dark:border-amber-800',
  },
  POS_SCREEN: {
    label: 'POS Screen',
    icon: Monitor,
    className:
      'bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-400 border-violet-200 dark:border-violet-800',
  },
  RECEIPT_FOOTER: {
    label: 'Receipt Footer',
    icon: Receipt,
    className:
      'bg-teal-100 text-teal-800 dark:bg-teal-900/30 dark:text-teal-400 border-teal-200 dark:border-teal-800',
  },
}

const PLACEMENT_OPTIONS: { value: AdPlacement; label: string }[] = [
  { value: 'HOMEPAGE_BANNER', label: 'Homepage Banner' },
  { value: 'SIDEBAR', label: 'Sidebar' },
  { value: 'POS_SCREEN', label: 'POS Screen' },
  { value: 'RECEIPT_FOOTER', label: 'Receipt Footer' },
]

const TAB_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'HOMEPAGE_BANNER', label: 'Homepage Banner' },
  { key: 'SIDEBAR', label: 'Sidebar' },
  { key: 'POS_SCREEN', label: 'POS Screen' },
  { key: 'RECEIPT_FOOTER', label: 'Receipt Footer' },
] as const

type TabFilter = (typeof TAB_FILTERS)[number]['key']

const emptyForm: AdFormData = {
  title: '',
  description: '',
  imageUrl: '',
  sponsorName: '',
  placement: 'HOMEPAGE_BANNER',
  externalLink: '',
  startDate: '',
  endDate: '',
  active: true,
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatNumber(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`
  return String(num)
}

function computeCTR(clicks: number, impressions: number): string {
  if (impressions === 0) return '0.0'
  return ((clicks / impressions) * 100).toFixed(1)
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
    <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
      {Array.from({ length: 5 }).map((_, i) => (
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

function AdCardSkeleton() {
  return (
    <Card className="overflow-hidden">
      <Skeleton className="h-40 w-full" />
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-5 w-20 rounded-full" />
        </div>
        <Skeleton className="h-4 w-full" />
        <div className="flex items-center gap-4">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-14" />
        </div>
        <div className="flex items-center justify-between pt-3 border-t">
          <Skeleton className="h-5 w-10" />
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

export default function AdPlatformPage() {
  const queryClient = useQueryClient()

  // ── Local state ──────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<TabFilter>('ALL')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [form, setForm] = useState<AdFormData>(emptyForm)

  // ── Queries ──────────────────────────────────────────────────────────────
  const { data: ads, isLoading, isError } = useQuery<Ad[]>({
    queryKey: ['ads'],
    queryFn: () => apiFetch('/api/ads').then((r) => r.json()),
  })

  const { data: stats, isLoading: statsLoading } = useQuery<AdStats>({
    queryKey: ['ads-stats'],
    queryFn: () =>
      apiFetch('/api/ads')
        .then((r) => r.json())
        .then((data: Ad[]) => {
          const all: Ad[] = Array.isArray(data) ? data : []
          const totalAds = all.length
          const activeAds = all.filter((a) => a.active).length
          const totalImpressions = all.reduce(
            (sum, a) => sum + (a.impressions || 0),
            0
          )
          const totalClicks = all.reduce(
            (sum, a) => sum + (a.clicks || 0),
            0
          )
          const avgCTR =
            totalImpressions > 0
              ? (totalClicks / totalImpressions) * 100
              : 0
          return {
            totalAds,
            activeAds,
            totalImpressions,
            totalClicks,
            avgCTR: parseFloat(avgCTR.toFixed(1)),
          }
        }),
  })

  // ── Mutations ────────────────────────────────────────────────────────────
  const createMutation = useMutation({
    mutationFn: (data: AdFormData) =>
      apiFetch('/api/ads', {
        method: 'POST',
        body: JSON.stringify(data),
      }).then((r) => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ads'] })
      queryClient.invalidateQueries({ queryKey: ['ads-stats'] })
      toast.success('Ad created successfully')
      setDialogOpen(false)
      resetForm()
    },
    onError: () => {
      toast.error('Failed to create ad')
    },
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<AdFormData> }) =>
      apiFetch(`/api/ads/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }).then((r) => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ads'] })
      queryClient.invalidateQueries({ queryKey: ['ads-stats'] })
      toast.success('Ad updated successfully')
      setDialogOpen(false)
      setEditingId(null)
      resetForm()
    },
    onError: () => {
      toast.error('Failed to update ad')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/ads/${id}`, { method: 'DELETE' }).then((r) => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ads'] })
      queryClient.invalidateQueries({ queryKey: ['ads-stats'] })
      toast.success('Ad deleted successfully')
      setDeleteDialogOpen(false)
      setDeletingId(null)
    },
    onError: () => {
      toast.error('Failed to delete ad')
    },
  })

  const toggleMutation = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      apiFetch(`/api/ads/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ active }),
      }).then((r) => r.json()),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['ads'] })
      queryClient.invalidateQueries({ queryKey: ['ads-stats'] })
      toast.success(
        variables.active ? 'Ad enabled' : 'Ad disabled'
      )
    },
    onError: () => {
      toast.error('Failed to toggle ad')
    },
  })

  // ── Handlers ─────────────────────────────────────────────────────────────
  function resetForm() {
    setForm(emptyForm)
    setEditingId(null)
  }

  function openCreateDialog() {
    resetForm()
    setDialogOpen(true)
  }

  function openEditDialog(ad: Ad) {
    setEditingId(ad.id)
    setForm({
      title: ad.title,
      description: ad.description,
      imageUrl: ad.imageUrl || '',
      sponsorName: ad.sponsorName,
      placement: ad.placement,
      externalLink: ad.externalLink || '',
      startDate: ad.startDate ? format(parseISO(ad.startDate), 'yyyy-MM-dd') : '',
      endDate: ad.endDate ? format(parseISO(ad.endDate), 'yyyy-MM-dd') : '',
      active: ad.active,
    })
    setDialogOpen(true)
  }

  function openDeleteDialog(id: string) {
    setDeletingId(id)
    setDeleteDialogOpen(true)
  }

  function handleSubmit() {
    if (!form.title.trim()) {
      toast.error('Title is required')
      return
    }
    if (!form.sponsorName.trim()) {
      toast.error('Sponsor name is required')
      return
    }

    if (editingId) {
      updateMutation.mutate({ id: editingId, data: form })
    } else {
      createMutation.mutate(form)
    }
  }

  function handleToggle(ad: Ad) {
    toggleMutation.mutate({ id: ad.id, active: !ad.active })
  }

  // ── Filtering ────────────────────────────────────────────────────────────
  const filteredAds = useMemo(() => {
    const items = ads || []
    if (activeTab === 'ALL') return items
    return items.filter((a) => a.placement === activeTab)
  }, [ads, activeTab])

  if (isError) {
    toast.error('Failed to load ads')
    return (
      <div className="flex items-center justify-center py-24 text-destructive">
        <p className="text-lg font-medium">Failed to load ads</p>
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
            <Megaphone className="size-6" />
            Ad Platform
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Manage advertisements and track performance
          </p>
        </div>
        <Button
          onClick={openCreateDialog}
          className="w-full sm:w-auto"
        >
          <Plus className="size-4 mr-2" />
          Create Ad
        </Button>
      </div>

      {/* Stats */}
      {statsLoading ? (
        <StatsSkeleton />
      ) : stats ? (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <StatCard
            icon={Megaphone}
            label="Total Ads"
            value={String(stats.totalAds)}
            color="text-rose-600"
            bg="bg-rose-100 dark:bg-rose-900/30"
          />
          <StatCard
            icon={ToggleLeft}
            label="Active Ads"
            value={String(stats.activeAds)}
            color="text-emerald-600"
            bg="bg-emerald-100 dark:bg-emerald-900/30"
          />
          <StatCard
            icon={Eye}
            label="Total Impressions"
            value={formatNumber(stats.totalImpressions)}
            color="text-amber-600"
            bg="bg-amber-100 dark:bg-amber-900/30"
          />
          <StatCard
            icon={MousePointerClick}
            label="Total Clicks"
            value={formatNumber(stats.totalClicks)}
            color="text-violet-600"
            bg="bg-violet-100 dark:bg-violet-900/30"
          />
          <StatCard
            icon={BarChart3}
            label="Avg CTR"
            value={`${stats.avgCTR}%`}
            color="text-teal-600"
            bg="bg-teal-100 dark:bg-teal-900/30"
          />
        </div>
      ) : null}

      {/* Placement Filter Tabs */}
      <div className="flex items-center justify-between gap-4">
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
        <p className="text-sm text-muted-foreground hidden sm:block">
          {filteredAds?.length || 0} ad{filteredAds?.length !== 1 ? 's' : ''}
        </p>
      </div>

      {/* Ad Cards Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <AdCardSkeleton key={i} />
          ))}
        </div>
      ) : filteredAds && filteredAds.length > 0 ? (
        <motion.div
          layout
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          <AnimatePresence mode="popLayout">
            {filteredAds.map((ad) => {
              const placementConf = PLACEMENT_CONFIG[ad.placement]
              const PlacementIcon = placementConf.icon
              const ctr = computeCTR(ad.clicks, ad.impressions)

              return (
                <motion.div
                  key={ad.id}
                  layout
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.2 }}
                >
                  <Card
                    className={`overflow-hidden transition-all ${
                      !ad.active ? 'opacity-60' : ''
                    }`}
                  >
                    {/* Image Placeholder */}
                    <div className="relative h-40 bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
                      {ad.imageUrl ? (
                        <img
                          src={ad.imageUrl}
                          alt={ad.title}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            ;(e.target as HTMLImageElement).style.display = 'none'
                            ;(
                              e.target as HTMLImageElement
                            ).nextElementSibling?.classList.remove('hidden')
                          }}
                        />
                      ) : null}
                      <div
                        className={`flex flex-col items-center justify-center gap-2 text-muted-foreground ${
                          ad.imageUrl ? 'hidden' : ''
                        }`}
                      >
                        <ImageIcon className="size-10 opacity-30" />
                        <span className="text-xs opacity-50">No image</span>
                      </div>
                      {/* Active/Inactive overlay badge */}
                      <div className="absolute top-2 right-2">
                        <Badge
                          variant={ad.active ? 'default' : 'secondary'}
                          className={`text-[10px] ${
                            ad.active
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-gray-500 text-white'
                          }`}
                        >
                          {ad.active ? 'Active' : 'Inactive'}
                        </Badge>
                      </div>
                    </div>

                    <CardContent className="p-4">
                      {/* Title & Placement */}
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <h3 className="font-semibold text-sm leading-tight line-clamp-1">
                          {ad.title}
                        </h3>
                        <Badge
                          variant="outline"
                          className={`shrink-0 text-[10px] ${placementConf.className}`}
                        >
                          <PlacementIcon className="size-3 mr-1" />
                          {placementConf.label}
                        </Badge>
                      </div>

                      {/* Sponsor */}
                      <p className="text-xs text-muted-foreground mb-3">
                        Sponsored by{' '}
                        <span className="font-medium text-foreground">
                          {ad.sponsorName}
                        </span>
                      </p>

                      {/* Metrics */}
                      <div className="grid grid-cols-3 gap-3 py-3 border-y">
                        <div className="text-center">
                          <div className="flex items-center justify-center gap-1 text-muted-foreground mb-0.5">
                            <Eye className="size-3" />
                            <span className="text-[10px]">Impressions</span>
                          </div>
                          <p className="text-sm font-semibold">
                            {formatNumber(ad.impressions)}
                          </p>
                        </div>
                        <div className="text-center">
                          <div className="flex items-center justify-center gap-1 text-muted-foreground mb-0.5">
                            <MousePointerClick className="size-3" />
                            <span className="text-[10px]">Clicks</span>
                          </div>
                          <p className="text-sm font-semibold">
                            {formatNumber(ad.clicks)}
                          </p>
                        </div>
                        <div className="text-center">
                          <div className="flex items-center justify-center gap-1 text-muted-foreground mb-0.5">
                            <BarChart3 className="size-3" />
                            <span className="text-[10px]">CTR</span>
                          </div>
                          <p className="text-sm font-semibold">{ctr}%</p>
                        </div>
                      </div>

                      {/* Footer: Toggle + Actions */}
                      <div className="flex items-center justify-between pt-3">
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={ad.active}
                            onCheckedChange={() => handleToggle(ad)}
                            disabled={toggleMutation.isPending}
                          />
                          <span className="text-xs text-muted-foreground">
                            {ad.active ? 'Enabled' : 'Disabled'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          {ad.externalLink && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                              asChild
                            >
                              <a
                                href={ad.externalLink}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <ExternalLink className="size-3.5" />
                              </a>
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                            onClick={() => openEditDialog(ad)}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                            onClick={() => openDeleteDialog(ad.id)}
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
        </motion.div>
      ) : (
        <EmptyState icon={Megaphone} title="No ads found" description="Create your first advertisement to reach your customers." action={<Button onClick={() => setDialogOpen(true)} size="sm"><Plus className="h-4 w-4 mr-1" />Create Ad</Button>} />
      )}

      {/* Create / Edit Ad Dialog */}
      <Dialog open={dialogOpen} onOpenChange={(open) => {
        setDialogOpen(open)
        if (!open) resetForm()
      }}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {editingId ? (
                <>
                  <Pencil className="size-5" />
                  Edit Ad
                </>
              ) : (
                <>
                  <Plus className="size-5" />
                  Create Ad
                </>
              )}
            </DialogTitle>
            <DialogDescription>
              {editingId
                ? 'Update the advertisement details below.'
                : 'Fill in the details to create a new advertisement.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Title */}
            <div className="space-y-2">
              <Label htmlFor="ad-title">
                Title <span className="text-destructive">*</span>
              </Label>
              <Input
                id="ad-title"
                placeholder="e.g. Weekend Special Offer"
                value={form.title}
                onChange={(e) =>
                  setForm((f) => ({ ...f, title: e.target.value }))
                }
              />
            </div>

            {/* Description */}
            <div className="space-y-2">
              <Label htmlFor="ad-description">Description</Label>
              <Textarea
                id="ad-description"
                placeholder="Brief description of the ad..."
                value={form.description}
                onChange={(e) =>
                  setForm((f) => ({ ...f, description: e.target.value }))
                }
                rows={3}
              />
            </div>

            {/* Image URL */}
            <div className="space-y-2">
              <Label htmlFor="ad-image-url">Image URL</Label>
              <div className="relative">
                <ImageIcon className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <Input
                  id="ad-image-url"
                  placeholder="https://example.com/image.jpg"
                  value={form.imageUrl}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, imageUrl: e.target.value }))
                  }
                  className="pl-9"
                />
              </div>
            </div>

            {/* Sponsor Name */}
            <div className="space-y-2">
              <Label htmlFor="ad-sponsor">
                Sponsor Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="ad-sponsor"
                placeholder="e.g. Coca-Cola Uganda"
                value={form.sponsorName}
                onChange={(e) =>
                  setForm((f) => ({ ...f, sponsorName: e.target.value }))
                }
              />
            </div>

            {/* Placement */}
            <div className="space-y-2">
              <Label>Placement</Label>
              <Select
                value={form.placement}
                onValueChange={(v) =>
                  setForm((f) => ({ ...f, placement: v as AdPlacement }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select placement" />
                </SelectTrigger>
                <SelectContent>
                  {PLACEMENT_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* External Link */}
            <div className="space-y-2">
              <Label htmlFor="ad-link">External Link URL</Label>
              <div className="relative">
                <ExternalLink className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <Input
                  id="ad-link"
                  placeholder="https://example.com/offer"
                  value={form.externalLink}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, externalLink: e.target.value }))
                  }
                  className="pl-9"
                />
              </div>
            </div>

            {/* Date Row */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="ad-start">Start Date</Label>
                <Input
                  id="ad-start"
                  type="date"
                  value={form.startDate}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, startDate: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ad-end">End Date</Label>
                <Input
                  id="ad-end"
                  type="date"
                  value={form.endDate}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, endDate: e.target.value }))
                  }
                />
              </div>
            </div>

            {/* Active Toggle */}
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div className="space-y-0.5">
                <Label className="text-sm font-medium">Active</Label>
                <p className="text-xs text-muted-foreground">
                  Enable this ad to display it
                </p>
              </div>
              <Switch
                checked={form.active}
                onCheckedChange={(checked) =>
                  setForm((f) => ({ ...f, active: checked }))
                }
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => { setDialogOpen(false); resetForm() }}>
              Cancel
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={
                createMutation.isPending || updateMutation.isPending
              }
            >
              {createMutation.isPending || updateMutation.isPending
                ? 'Saving...'
                : editingId
                  ? 'Update Ad'
                  : 'Create Ad'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Ad</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this ad? This action cannot be
              undone and all associated stats will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                if (deletingId) {
                  deleteMutation.mutate(deletingId)
                }
              }}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}