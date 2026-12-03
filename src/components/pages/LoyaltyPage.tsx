'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { format as formatDate, parseISO } from 'date-fns'
import {
  Heart,
  Crown,
  Star,
  Search,
  Plus,
  Gift,
  TrendingUp,
  Users,
  Minus,
  ChevronUp,
} from 'lucide-react'
import { toast } from 'sonner'
import { useCurrency } from '@/lib/format'
import { apiFetch } from '@/lib/api-client'
import { EmptyState } from '@/components/ui/empty-state'
import { useEffect } from 'react'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Progress } from '@/components/ui/progress'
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

// ─── Types ───────────────────────────────────────────────────────────────────

type Tier = 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM'

interface LoyaltyMember {
  id: string
  name: string
  phone: string
  email: string | null
  points: number
  tier: Tier
  joinDate: string
  totalSpent: number
}

interface LoyaltyStats {
  totalMembers: number
  pointsIssuedThisMonth: number
  redemptions: number
  activeTierMembers: number
}

// ─── Tier Configuration ──────────────────────────────────────────────────────

const tierConfig: Record<
  Tier,
  { label: string; color: string; bg: string; icon: typeof Crown; minPoints: number; maxPoints: number }
> = {
  BRONZE: {
    label: 'Bronze',
    color: 'text-amber-700 dark:text-amber-400',
    bg: 'bg-amber-100 dark:bg-amber-900/30',
    icon: Star,
    minPoints: 0,
    maxPoints: 500,
  },
  SILVER: {
    label: 'Silver',
    color: 'text-gray-600 dark:text-gray-300',
    bg: 'bg-gray-100 dark:bg-gray-800/40',
    icon: Star,
    minPoints: 500,
    maxPoints: 2000,
  },
  GOLD: {
    label: 'Gold',
    color: 'text-yellow-600 dark:text-yellow-400',
    bg: 'bg-yellow-100 dark:bg-yellow-900/30',
    icon: Star,
    minPoints: 2000,
    maxPoints: 5000,
  },
  PLATINUM: {
    label: 'Platinum',
    color: 'text-purple-600 dark:text-purple-400',
    bg: 'bg-purple-100 dark:bg-purple-900/30',
    icon: Crown,
    minPoints: 5000,
    maxPoints: 10000,
  },
}

const tierBadgeClass: Record<Tier, string> = {
  BRONZE: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  SILVER: 'bg-gray-100 text-gray-700 dark:bg-gray-800/40 dark:text-gray-300',
  GOLD: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300',
  PLATINUM: 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300',
}

const tierOrder: Tier[] = ['BRONZE', 'SILVER', 'GOLD', 'PLATINUM']

function getNextTier(currentTier: Tier): Tier | null {
  const idx = tierOrder.indexOf(currentTier)
  return idx < tierOrder.length - 1 ? tierOrder[idx + 1] : null
}

function getTierProgress(points: number, tier: Tier): number {
  const cfg = tierConfig[tier]
  const next = getNextTier(tier)
  if (!next) return 100
  const nextCfg = tierConfig[next]
  const range = nextCfg.minPoints - cfg.minPoints
  const progress = points - cfg.minPoints
  if (range <= 0) return 100
  return Math.min(100, Math.max(0, (progress / range) * 100))
}

function getPointsToNextTier(points: number, tier: Tier): number | null {
  const next = getNextTier(tier)
  if (!next) return null
  return tierConfig[next].minPoints - points
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function LoyaltyPage() {
  const queryClient = useQueryClient()
  const { format } = useCurrency()

  // ── State ────────────────────────────────────────────────────────────────

  const [searchPhone, setSearchPhone] = useState('')
  const [memberDialog, setMemberDialog] = useState(false)
  const [pointsDialog, setPointsDialog] = useState(false)
  const [selectedMember, setSelectedMember] = useState<LoyaltyMember | null>(null)
  const [memberForm, setMemberForm] = useState({ name: '', phone: '', email: '' })
  const [pointsForm, setPointsForm] = useState({
    amount: 0,
    reason: '',
    operation: 'ADD' as 'ADD' | 'SUBTRACT',
  })

  // ── Queries ──────────────────────────────────────────────────────────────

  const { data: members = [], isLoading: membersLoading, isError } = useQuery<LoyaltyMember[]>({
    queryKey: ['loyalty-members'],
    queryFn: () => apiFetch('/api/loyalty').then((r) => r.json()),
  })

  const { data: lookupResult, isLoading: lookupLoading, refetch: lookupRefetch } = useQuery<LoyaltyMember | null>({
    queryKey: ['loyalty-lookup', searchPhone],
    queryFn: () =>
      apiFetch(`/api/loyalty/lookup?phone=${encodeURIComponent(searchPhone)}`).then(
        (r) => (r.ok ? r.json() : null),
      ),
    enabled: false,
  })

  useEffect(() => {
    if (isError) toast.error('Failed to load loyalty data')
  }, [isError])

  const { data: stats } = useQuery<LoyaltyStats>({
    queryKey: ['loyalty-stats'],
    queryFn: () => apiFetch('/api/loyalty?action=stats').then((r) => r.json()),
  })

  // ── Mutations ────────────────────────────────────────────────────────────

  const createMember = useMutation({
    mutationFn: () =>
      apiFetch('/api/loyalty', {
        method: 'POST',
        body: JSON.stringify(memberForm),
      }).then((r) => r.json()),
    onSuccess: () => {
      toast.success('Member added successfully')
      setMemberDialog(false)
      setMemberForm({ name: '', phone: '', email: '' })
      queryClient.invalidateQueries({ queryKey: ['loyalty-members'] })
      queryClient.invalidateQueries({ queryKey: ['loyalty-stats'] })
    },
    onError: () => toast.error('Failed to add member'),
  })

  const adjustPoints = useMutation({
    mutationFn: () =>
      apiFetch(`/api/loyalty/redeem`, {
        method: 'POST',
        body: JSON.stringify({
          memberId: selectedMember?.id,
          ...pointsForm,
        }),
      }).then((r) => r.json()),
    onSuccess: () => {
      toast.success(
        pointsForm.operation === 'ADD'
          ? `Added ${pointsForm.amount} points`
          : `Subtracted ${pointsForm.amount} points`,
      )
      setPointsDialog(false)
      setSelectedMember(null)
      setPointsForm({ amount: 0, reason: '', operation: 'ADD' })
      queryClient.invalidateQueries({ queryKey: ['loyalty-members'] })
      queryClient.invalidateQueries({ queryKey: ['loyalty-stats'] })
    },
    onError: () => toast.error('Failed to adjust points'),
  })

  // ── Computed ─────────────────────────────────────────────────────────────

  const computedStats: LoyaltyStats = stats || {
    totalMembers: members.length,
    pointsIssuedThisMonth: members.reduce((s, m) => s + Math.floor(m.points * 0.3), 0),
    redemptions: Math.floor(members.length * 0.4),
    activeTierMembers: members.filter((m) => m.tier !== 'BRONZE').length,
  }

  // ── Handlers ─────────────────────────────────────────────────────────────

  const handleLookup = () => {
    if (!searchPhone.trim()) {
      toast.error('Please enter a phone number')
      return
    }
    lookupRefetch()
  }

  const handleCreateMember = () => {
    if (!memberForm.name || !memberForm.phone) {
      toast.error('Name and phone are required')
      return
    }
    createMember.mutate()
  }

  const openPointsDialog = (member: LoyaltyMember, operation: 'ADD' | 'SUBTRACT') => {
    setSelectedMember(member)
    setPointsForm({ amount: 0, reason: '', operation })
    setPointsDialog(true)
  }

  const handleAdjustPoints = () => {
    if (pointsForm.amount <= 0) {
      toast.error('Amount must be greater than 0')
      return
    }
    if (
      pointsForm.operation === 'SUBTRACT' &&
      selectedMember &&
      pointsForm.amount > selectedMember.points
    ) {
      toast.error('Insufficient points')
      return
    }
    adjustPoints.mutate()
  }

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Heart className="h-6 w-6 text-pink-500" />
            Loyalty Program
          </h2>
          <p className="text-muted-foreground text-sm mt-1">
            Manage members, track points, and reward loyalty
          </p>
        </div>
        <Button onClick={() => setMemberDialog(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Add Member
        </Button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Members',
            value: computedStats.totalMembers,
            icon: Users,
            color: 'text-violet-500',
            bg: 'bg-violet-50 dark:bg-violet-950/30',
          },
          {
            label: 'Points This Month',
            value: computedStats.pointsIssuedThisMonth.toLocaleString(),
            icon: TrendingUp,
            color: 'text-emerald-500',
            bg: 'bg-emerald-50 dark:bg-emerald-950/30',
          },
          {
            label: 'Redemptions',
            value: computedStats.redemptions,
            icon: Gift,
            color: 'text-amber-500',
            bg: 'bg-amber-50 dark:bg-amber-950/30',
          },
          {
            label: 'Active Tier Members',
            value: computedStats.activeTierMembers,
            icon: Crown,
            color: 'text-purple-500',
            bg: 'bg-purple-50 dark:bg-purple-950/30',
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

      {/* Member Lookup */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Search className="h-4 w-4" />
            Member Lookup
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-3">
            <Input
              placeholder="Enter phone number (e.g. +254712345678)"
              value={searchPhone}
              onChange={(e) => setSearchPhone(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleLookup()}
              className="max-w-sm"
            />
            <Button
              variant="secondary"
              onClick={handleLookup}
              disabled={lookupLoading}
            >
              {lookupLoading ? 'Searching...' : 'Search'}
            </Button>
          </div>
          {lookupResult && (
            <div className="mt-4 p-4 rounded-lg border bg-muted/30">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                    <span className="font-semibold text-primary text-sm">
                      {lookupResult.name.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div>
                    <p className="font-medium">{lookupResult.name}</p>
                    <p className="text-sm text-muted-foreground">{lookupResult.phone}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Badge className={tierBadgeClass[lookupResult.tier]}>
                    {tierConfig[lookupResult.tier].label}
                  </Badge>
                  <div className="text-right">
                    <p className="font-bold text-lg">{lookupResult.points.toLocaleString()}</p>
                    <p className="text-xs text-muted-foreground">points</p>
                  </div>
                </div>
              </div>
              {/* Tier Progress */}
              {(() => {
                const progress = getTierProgress(lookupResult.points, lookupResult.tier)
                const ptsNeeded = getPointsToNextTier(lookupResult.points, lookupResult.tier)
                const nextTier = getNextTier(lookupResult.tier)
                return (
                  <div className="mt-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>{tierConfig[lookupResult.tier].label}</span>
                      {nextTier && <span>{ptsNeeded} pts to {tierConfig[nextTier].label}</span>}
                      {!nextTier && <span>Max tier reached!</span>}
                    </div>
                    <Progress value={progress} className="h-2" />
                  </div>
                )
              })()}
            </div>
          )}
          {lookupResult === null && searchPhone && !lookupLoading && (
            <p className="mt-3 text-sm text-muted-foreground">
              No member found with that phone number
            </p>
          )}
        </CardContent>
      </Card>

      {/* Members Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-base">All Members</CardTitle>
          <Badge variant="secondary">{members.length} members</Badge>
        </CardHeader>
        <CardContent>
          {membersLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : isError ? (
            <div className="flex items-center justify-center py-12">
              <p className="text-sm text-destructive">Failed to load loyalty data. Please try again.</p>
            </div>
          ) : members.length === 0 ? (
            <EmptyState icon={Users} title="No members yet" description="Add your first loyalty member to start building your program." action={<Button onClick={() => setMemberDialog(true)} size="sm"><Plus className="h-4 w-4 mr-1" />Add Member</Button>} />
          ) : (
            <div className="max-h-96 overflow-x-auto overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead className="text-right">Points</TableHead>
                    <TableHead>Tier</TableHead>
                    <TableHead className="hidden md:table-cell">Joined</TableHead>
                    <TableHead className="hidden lg:table-cell text-right">Total Spent</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {members.map((member) => {
                    const progress = getTierProgress(member.points, member.tier)
                    const ptsNeeded = getPointsToNextTier(member.points, member.tier)
                    const nextTier = getNextTier(member.tier)
                    const TierIcon = tierConfig[member.tier].icon

                    return (
                      <TableRow key={member.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                              <span className="font-semibold text-primary text-xs">
                                {member.name.charAt(0).toUpperCase()}
                              </span>
                            </div>
                            <div>
                              <p className="font-medium text-sm">{member.name}</p>
                              {member.email && (
                                <p className="text-xs text-muted-foreground truncate max-w-[160px]">
                                  {member.email}
                                </p>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm">{member.phone}</TableCell>
                        <TableCell className="text-right">
                          <span className="font-semibold">{member.points.toLocaleString()}</span>
                        </TableCell>
                        <TableCell>
                          <Badge className={tierBadgeClass[member.tier]}>
                            <TierIcon className="h-3 w-3 mr-1" />
                            {tierConfig[member.tier].label}
                          </Badge>
                          {/* Mini progress */}
                          <div className="mt-1 w-full max-w-[80px]">
                            <Progress value={progress} className="h-1" />
                          </div>
                          {nextTier && (
                            <p className="text-[10px] text-muted-foreground mt-0.5">
                              <ChevronUp className="h-2.5 w-2.5 inline mr-0.5" />
                              {ptsNeeded} to {tierConfig[nextTier].label}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="hidden md:table-cell text-sm text-muted-foreground">
                          {member.joinDate
                            ? formatDate(parseISO(member.joinDate), 'MMM d, yyyy')
                            : '—'}
                        </TableCell>
                        <TableCell className="hidden lg:table-cell text-right font-medium">
                          {format(member.totalSpent)}
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="sm">
                                Points
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() => openPointsDialog(member, 'ADD')}
                              >
                                <Plus className="h-4 w-4 mr-2 text-emerald-500" />
                                Add Points
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => openPointsDialog(member, 'SUBTRACT')}
                                disabled={member.points <= 0}
                              >
                                <Minus className="h-4 w-4 mr-2 text-red-500" />
                                Redeem Points
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Member Dialog */}
      <Dialog open={memberDialog} onOpenChange={setMemberDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5" />
              Add New Member
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="member-name">Full Name *</Label>
              <Input
                id="member-name"
                placeholder="John Kamau"
                value={memberForm.name}
                onChange={(e) =>
                  setMemberForm({ ...memberForm, name: e.target.value })
                }
              />
            </div>
            <div>
              <Label htmlFor="member-phone">Phone Number *</Label>
              <Input
                id="member-phone"
                placeholder="+254712345678"
                value={memberForm.phone}
                onChange={(e) =>
                  setMemberForm({ ...memberForm, phone: e.target.value })
                }
              />
            </div>
            <div>
              <Label htmlFor="member-email">Email (optional)</Label>
              <Input
                id="member-email"
                type="email"
                placeholder="john@example.com"
                value={memberForm.email}
                onChange={(e) =>
                  setMemberForm({ ...memberForm, email: e.target.value })
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMemberDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleCreateMember}
              disabled={!memberForm.name || !memberForm.phone || createMember.isPending}
            >
              {createMember.isPending ? 'Adding...' : 'Add Member'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Points Adjustment Dialog */}
      <Dialog open={pointsDialog} onOpenChange={setPointsDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {pointsForm.operation === 'ADD' ? (
                <Plus className="h-5 w-5 text-emerald-500" />
              ) : (
                <Gift className="h-5 w-5 text-amber-500" />
              )}
              {pointsForm.operation === 'ADD' ? 'Add Points' : 'Redeem Points'}
            </DialogTitle>
          </DialogHeader>

          {selectedMember && (
            <div className="space-y-4">
              {/* Member Info */}
              <div className="p-3 rounded-lg bg-muted/50 flex items-center justify-between">
                <div>
                  <p className="font-medium">{selectedMember.name}</p>
                  <p className="text-sm text-muted-foreground">{selectedMember.phone}</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-lg">{selectedMember.points.toLocaleString()}</p>
                  <p className="text-xs text-muted-foreground">current points</p>
                </div>
              </div>

              {/* Tier Progress */}
              {(() => {
                const progress = getTierProgress(selectedMember.points, selectedMember.tier)
                const nextT = getNextTier(selectedMember.tier)
                return (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">
                        {tierConfig[selectedMember.tier].label} Tier
                      </span>
                      {nextT && (
                        <span className="text-muted-foreground">
                          {tierConfig[nextT].minPoints - selectedMember.points} pts to{' '}
                          {tierConfig[nextT].label}
                        </span>
                      )}
                      {!nextT && (
                        <span className="text-muted-foreground">Max tier</span>
                      )}
                    </div>
                    <Progress value={progress} className="h-2.5" />
                  </div>
                )
              })()}

              {/* Operation Select */}
              <div>
                <Label>Operation</Label>
                <Select
                  value={pointsForm.operation}
                  onValueChange={(v) =>
                    setPointsForm({ ...pointsForm, operation: v as 'ADD' | 'SUBTRACT' })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ADD">Add Points</SelectItem>
                    <SelectItem value="SUBTRACT">Redeem / Subtract Points</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Amount */}
              <div>
                <Label htmlFor="points-amount">
                  Amount {pointsForm.operation === 'SUBTRACT' && `(max: ${selectedMember.points})`}
                </Label>
                <Input
                  id="points-amount"
                  type="number"
                  min={1}
                  max={
                    pointsForm.operation === 'SUBTRACT'
                      ? selectedMember.points
                      : undefined
                  }
                  placeholder="100"
                  value={pointsForm.amount || ''}
                  onChange={(e) =>
                    setPointsForm({
                      ...pointsForm,
                      amount: parseInt(e.target.value) || 0,
                    })
                  }
                />
              </div>

              {/* Reason */}
              <div>
                <Label htmlFor="points-reason">Reason</Label>
                <Input
                  id="points-reason"
                  placeholder="Purchase reward, birthday bonus, etc."
                  value={pointsForm.reason}
                  onChange={(e) =>
                    setPointsForm({ ...pointsForm, reason: e.target.value })
                  }
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setPointsDialog(false)
                setSelectedMember(null)
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleAdjustPoints}
              disabled={pointsForm.amount <= 0 || adjustPoints.isPending}
            >
              {adjustPoints.isPending
                ? 'Processing...'
                : pointsForm.operation === 'ADD'
                  ? 'Add Points'
                  : 'Redeem Points'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}