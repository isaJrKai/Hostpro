'use client'

import { useState, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import { useAuth } from '@/store/auth'
import { format, parseISO } from 'date-fns'
import {
  MessageSquare,
  Star,
  ThumbsUp,
  TrendingUp,
  Filter,
  Plus,
  Send,
  Heart,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Progress } from '@/components/ui/progress'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { EmptyState } from '@/components/ui/empty-state'

// ── Types ───────────────────────────────────────────────────────────────────

type FeedbackCategory = 'Food' | 'Service' | 'Ambience' | 'Cleanliness' | 'Value'

interface FeedbackEntry {
  id: string
  customerName: string | null
  rating: number
  comment: string
  category: FeedbackCategory
  createdAt: string
}

interface FeedbackData {
  stats: {
    averageRating: number
    totalReviews: number
    responseRate: number
    npsScore: number
  }
  ratingDistribution: {
    stars: number
    count: number
  }[]
  feedback: FeedbackEntry[]
}

// ── Constants ──────────────────────────────────────────────────────────────

const CATEGORIES: FeedbackCategory[] = [
  'Food',
  'Service',
  'Ambience',
  'Cleanliness',
  'Value',
]

const CATEGORY_COLORS: Record<FeedbackCategory, string> = {
  Food: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
  Service: 'bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400',
  Ambience: 'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-400',
  Cleanliness: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
  Value: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

function InteractiveStars({
  value,
  onChange,
  size = 28,
  readonly = false,
}: {
  value: number
  onChange?: (v: number) => void
  size?: number
  readonly?: boolean
}) {
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={readonly}
          onClick={() => onChange?.(star)}
          className={`${readonly ? 'cursor-default' : 'cursor-pointer hover:scale-110'} transition-transform`}
          aria-label={`${star} star${star > 1 ? 's' : ''}`}
        >
          <Star
            size={size}
            className={
              star <= value
                ? 'fill-amber-400 text-amber-400'
                : 'text-muted-foreground/30'
            }
          />
        </button>
      ))}
    </div>
  )
}

function StarRatingDisplay({ rating, size = 14 }: { rating: number; size?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={size}
          className={
            star <= rating
              ? 'fill-amber-400 text-amber-400'
              : 'text-muted-foreground/30'
          }
        />
      ))}
    </span>
  )
}

// ── Skeleton ────────────────────────────────────────────────────────────────

function FeedbackSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-48 rounded-lg" />
      <div className="grid md:grid-cols-2 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-40 rounded-lg" />
        ))}
      </div>
    </div>
  )
}

// ── Main Component ────────────────────────────────────────────────────────

export default function FeedbackPage() {
  const [ratingFilter, setRatingFilter] = useState<string>('all')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [dialogOpen, setDialogOpen] = useState(false)

  // Form state
  const [formRating, setFormRating] = useState(0)
  const [formCategory, setFormCategory] = useState<FeedbackCategory | ''>('')
  const [formComment, setFormComment] = useState('')
  const [formName, setFormName] = useState('')

  const queryClient = useQueryClient()

  // Fetch feedback data
  const { data, isLoading, error } = useQuery<FeedbackData>({
    queryKey: ['feedback', ratingFilter, categoryFilter],
    queryFn: () => {
      const token = useAuth.getState().session?.token
      const params = new URLSearchParams()
      if (ratingFilter !== 'all') params.set('rating', ratingFilter)
      if (categoryFilter !== 'all') params.set('category', categoryFilter)
      const h: Record<string, string> = {}
      if (token) h['Authorization'] = `Bearer ${token}`
      return fetch(`/api/feedback?${params}`, { headers: h }).then((r) => {
        if (!r.ok) throw new Error('Failed to fetch feedback')
        return r.json()
      })
    },
  })

  // Submit mutation
  const submitMutation = useMutation({
    mutationFn: (payload: {
      rating: number
      category: FeedbackCategory
      comment: string
      customerName?: string
    }) => {
      const token = useAuth.getState().session?.token
      const h: Record<string, string> = { 'Content-Type': 'application/json' }
      if (token) h['Authorization'] = `Bearer ${token}`
      return fetch('/api/feedback', {
        method: 'POST',
        headers: h,
        body: JSON.stringify(payload),
      }).then((r) => {
        if (!r.ok) throw new Error('Failed to submit feedback')
        return r.json()
      })
    },
    onSuccess: () => {
      toast.success('Thank you! Your feedback has been submitted.')
      queryClient.invalidateQueries({ queryKey: ['feedback'] })
      // Reset form
      setFormRating(0)
      setFormCategory('')
      setFormComment('')
      setFormName('')
      setDialogOpen(false)
    },
    onError: () => {
      toast.error('Failed to submit feedback. Please try again.')
    },
  })

  const handleSubmit = () => {
    if (formRating === 0) {
      toast.error('Please select a star rating.')
      return
    }
    if (!formCategory) {
      toast.error('Please select a category.')
      return
    }
    if (formComment.trim().length < 5) {
      toast.error('Please write a comment (at least 5 characters).')
      return
    }
    submitMutation.mutate({
      rating: formRating,
      category: formCategory,
      comment: formComment.trim(),
      customerName: formName.trim() || undefined,
    })
  }

  // ── Derived data ─────────────────────────────────────────────────────────

  const stats = data?.stats
  const distribution = data?.ratingDistribution ?? []
  const feedbackList = data?.feedback ?? []

  const maxDistCount = useMemo(
    () => Math.max(...distribution.map((d) => d.count), 1),
    [distribution]
  )

  if (error) {
    toast.error('Failed to load feedback data')
    return (
      <div className="text-center py-16 text-destructive">
        <p className="text-lg font-medium">Failed to load feedback</p>
        <p className="text-sm text-muted-foreground mt-1">{error.message}</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <MessageSquare className="text-rose-500" size={28} />
            Customer Feedback
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Monitor guest satisfaction and reviews
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Rating filter */}
          <Select value={ratingFilter} onValueChange={setRatingFilter}>
            <SelectTrigger className="w-[150px]">
              <Filter size={14} className="mr-1.5 text-muted-foreground" />
              <SelectValue placeholder="Rating" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Ratings</SelectItem>
              {[5, 4, 3, 2, 1].map((r) => (
                <SelectItem key={r} value={String(r)}>
                  {r} Star{r > 1 ? 's' : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Category filter */}
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-[150px]">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Submit dialog */}
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus size={16} className="mr-1.5" />
                Submit Feedback
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Heart size={18} className="text-rose-500" />
                  Share Your Experience
                </DialogTitle>
                <DialogDescription>
                  Help us improve by sharing your feedback. All reviews are anonymous unless you
                  provide your name.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-5 py-2">
                {/* Star picker */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Your Rating</Label>
                  <div className="flex items-center gap-3">
                    <InteractiveStars value={formRating} onChange={setFormRating} />
                    {formRating > 0 && (
                      <span className="text-sm text-muted-foreground font-medium tabular-nums">
                        {formRating}/5
                      </span>
                    )}
                  </div>
                </div>

                {/* Category */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Category</Label>
                  <Select
                    value={formCategory}
                    onValueChange={(v) => setFormCategory(v as FeedbackCategory)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select a category" />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Comment */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Your Feedback</Label>
                  <Textarea
                    placeholder="Tell us about your experience..."
                    rows={4}
                    value={formComment}
                    onChange={(e) => setFormComment(e.target.value)}
                    maxLength={500}
                  />
                  <p className="text-xs text-muted-foreground text-right tabular-nums">
                    {formComment.length}/500
                  </p>
                </div>

                {/* Name (optional) */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">
                    Name <span className="text-muted-foreground font-normal">(optional)</span>
                  </Label>
                  <Input
                    placeholder="Your name"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    maxLength={50}
                  />
                </div>
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setDialogOpen(false)}
                  disabled={submitMutation.isPending}
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleSubmit}
                  disabled={submitMutation.isPending}
                >
                  {submitMutation.isPending ? (
                    <span className="flex items-center gap-1.5">
                      <span className="animate-spin h-4 w-4 border-2 border-current border-t-transparent rounded-full" />
                      Submitting...
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5">
                      <Send size={14} />
                      Submit Feedback
                    </span>
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {isLoading ? (
        <FeedbackSkeleton />
      ) : (
        <>
          {/* ── Stats Cards ──────────────────────────────────────────────── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Average Rating - large display */}
            <Card>
              <CardContent className="p-4">
                <div className="flex flex-col items-center justify-center text-center gap-1">
                  <div className="flex items-center gap-1.5">
                    <Star size={20} className="fill-amber-400 text-amber-400" />
                    <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">
                      Avg Rating
                    </span>
                  </div>
                  <span className="text-3xl font-black text-foreground tabular-nums">
                    {(stats?.averageRating ?? 0).toFixed(1)}
                  </span>
                  <StarRatingDisplay rating={Math.round(stats?.averageRating ?? 0)} size={16} />
                </div>
              </CardContent>
            </Card>

            {/* Total Reviews */}
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30">
                    <MessageSquare size={20} className="text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Total Reviews</p>
                    <p className="text-lg font-bold tabular-nums">
                      {stats?.totalReviews.toLocaleString() ?? 0}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Response Rate */}
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-sky-50 dark:bg-sky-950/30">
                    <ThumbsUp size={20} className="text-sky-600 dark:text-sky-400" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Response Rate</p>
                    <p className="text-lg font-bold tabular-nums">
                      {stats?.responseRate.toFixed(0) ?? 0}%
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* NPS Score */}
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-violet-50 dark:bg-violet-950/30">
                    <TrendingUp size={20} className="text-violet-600 dark:text-violet-400" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">NPS Score</p>
                    <p className="text-lg font-bold tabular-nums">{stats?.npsScore ?? 0}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* ── Rating Distribution ───────────────────────────────────────── */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Star size={16} className="text-amber-500" />
                Rating Distribution
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {[5, 4, 3, 2, 1].map((starLevel) => {
                  const entry = distribution.find((d) => d.stars === starLevel)
                  const count = entry?.count ?? 0
                  const pct = maxDistCount > 0 ? (count / maxDistCount) * 100 : 0
                  return (
                    <div key={starLevel} className="flex items-center gap-3">
                      <div className="flex items-center gap-1 w-16 shrink-0 justify-end">
                        <span className="text-sm font-medium tabular-nums">{starLevel}</span>
                        <Star size={14} className="fill-amber-400 text-amber-400" />
                      </div>
                      <Progress
                        value={pct}
                        className="h-3 flex-1"
                      />
                      <span className="text-sm text-muted-foreground tabular-nums w-10 text-right font-medium">
                        {count}
                      </span>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          {/* ── Recent Feedback Cards ─────────────────────────────────────── */}
          <div>
            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <MessageSquare size={18} className="text-muted-foreground" />
              Recent Feedback
              <Badge variant="secondary" className="ml-auto">
                {feedbackList.length}
              </Badge>
            </h2>

            {feedbackList.length === 0 ? (
              <EmptyState icon={MessageSquare} title="No feedback yet" description="Customer feedback will appear here once submitted." />
            ) : (
              <ScrollArea className="max-h-[600px]">
                <div className="grid md:grid-cols-2 gap-4">
                  <AnimatePresence mode="popLayout">
                    {feedbackList.map((fb, idx) => (
                      <motion.div
                        key={fb.id}
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -16 }}
                        transition={{ delay: idx * 0.04, duration: 0.35 }}
                      >
                        <Card className="h-full">
                          <CardContent className="p-4 space-y-3">
                            {/* Header row */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5">
                                <Avatar className="h-9 w-9">
                                  <AvatarFallback className="text-xs font-medium bg-muted">
                                    {getInitials(fb.customerName ?? 'An')}
                                  </AvatarFallback>
                                </Avatar>
                                <div>
                                  <p className="text-sm font-semibold leading-tight">
                                    {fb.customerName ?? 'Anonymous'}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    {format(parseISO(fb.createdAt), 'MMM d, yyyy')}
                                  </p>
                                </div>
                              </div>
                              <Badge
                                variant="secondary"
                                className={CATEGORY_COLORS[fb.category] ?? ''}
                              >
                                {fb.category}
                              </Badge>
                            </div>

                            {/* Stars */}
                            <div className="flex items-center gap-2">
                              <StarRatingDisplay rating={fb.rating} size={15} />
                              <span className="text-xs text-muted-foreground font-medium tabular-nums">
                                {fb.rating}.0
                              </span>
                            </div>

                            {/* Comment */}
                            <p className="text-sm text-muted-foreground leading-relaxed line-clamp-3">
                              {fb.comment}
                            </p>
                          </CardContent>
                        </Card>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              </ScrollArea>
            )}
          </div>
        </>
      )}
    </div>
  )
}
