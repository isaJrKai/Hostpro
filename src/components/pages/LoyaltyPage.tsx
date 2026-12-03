'use client'

import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Gift,
  Heart,
  Loader2,
  Plus,
  Search,
  TicketCheck,
  Pause,
  Play,
  Trash2,
  Stamp,
} from 'lucide-react'
import { toast } from 'sonner'
import { apiFetch } from '@/lib/api-client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Progress } from '@/components/ui/progress'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

interface CustomerCard {
  id: string
  ruleId: string
  ruleName: string
  stampsCount: number
  requiredStamps: number
  rewardItemName: string
  redeemed: boolean
  isComplete: boolean
  updatedAt: string
}

interface CustomerLookup {
  phone: string
  totalCards: number
  totalStamps: number
  redeemedCount: number
  activeCards: number
  readyToRedeem: number
  loyalties: CustomerCard[]
}

interface LoyaltyRule {
  id: string
  name: string
  description: string | null
  menuItemId: string | null
  requiredStamps: number
  rewardItemName: string
  rewardItemDesc: string | null
  isActive: boolean
  customerLoyalty: Array<{
    id: string
    customerPhone: string
    stampsCount: number
    redeemed: boolean
    updatedAt: string
  }>
}

interface MenuItem {
  id: string
  name: string
  isAvailable: boolean
}

interface EligibleOrder {
  id: string
  orderNumber: string
  createdAt: string
  items: Array<{ menuItemId: string; name: string; quantity: number }>
  bill: { billNumber: string; totalAmount: number; paidAt: string | null } | null
  stampedRuleIds: string[]
}

interface RuleForm {
  name: string
  description: string
  menuItemId: string
  requiredStamps: string
  rewardItemName: string
  rewardItemDesc: string
}

const emptyRuleForm: RuleForm = {
  name: '',
  description: '',
  menuItemId: 'none',
  requiredStamps: '8',
  rewardItemName: '',
  rewardItemDesc: '',
}

async function readJson<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error((payload as { error?: string }).error || 'The request could not be completed')
  }
  return payload as T
}

export default function LoyaltyPage() {
  const queryClient = useQueryClient()
  const [phoneInput, setPhoneInput] = useState('')
  const [searchedPhone, setSearchedPhone] = useState('')
  const [ruleDialogOpen, setRuleDialogOpen] = useState(false)
  const [ruleForm, setRuleForm] = useState<RuleForm>(emptyRuleForm)
  const [selectedOrderByRule, setSelectedOrderByRule] = useState<Record<string, string>>({})

  const {
    data: rules = [],
    isLoading: rulesLoading,
    isError: rulesError,
    refetch: refetchRules,
  } = useQuery<LoyaltyRule[]>({
    queryKey: ['loyalty-rules'],
    queryFn: async () => readJson<LoyaltyRule[]>(await apiFetch('/api/loyalty/rules')),
  })

  const { data: menuItems = [] } = useQuery<MenuItem[]>({
    queryKey: ['loyalty-menu-items'],
    queryFn: async () => readJson<MenuItem[]>(await apiFetch('/api/menu/items')),
  })

  const {
    data: customer,
    isFetching: lookupLoading,
    isError: lookupError,
    error: lookupErrorValue,
  } = useQuery<CustomerLookup>({
    queryKey: ['loyalty-customer', searchedPhone],
    enabled: searchedPhone.length >= 5,
    queryFn: async () => readJson<CustomerLookup>(
      await apiFetch('/api/loyalty/lookup?phone=' + encodeURIComponent(searchedPhone))
    ),
  })

  const { data: eligibleOrders = [], isFetching: eligibleOrdersLoading } = useQuery<EligibleOrder[]>({
    queryKey: ['loyalty-eligible-orders'],
    enabled: searchedPhone.length >= 5,
    queryFn: async () => readJson<EligibleOrder[]>(
      await apiFetch('/api/loyalty/eligible-orders')
    ),
  })

  const invalidateLoyalty = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['loyalty-rules'] }),
      queryClient.invalidateQueries({ queryKey: ['loyalty-customer'] }),
      queryClient.invalidateQueries({ queryKey: ['loyalty-eligible-orders'] }),
    ])
  }

  const createRule = useMutation({
    mutationFn: async () => {
      const payload = {
        name: ruleForm.name.trim(),
        description: ruleForm.description.trim() || null,
        menuItemId: ruleForm.menuItemId === 'none' ? null : ruleForm.menuItemId,
        requiredStamps: Number(ruleForm.requiredStamps),
        rewardItemName: ruleForm.rewardItemName.trim(),
        rewardItemDesc: ruleForm.rewardItemDesc.trim() || null,
      }
      return readJson<LoyaltyRule>(await apiFetch('/api/loyalty/rules', {
        method: 'POST',
        body: JSON.stringify(payload),
      }))
    },
    onSuccess: async () => {
      toast.success('Loyalty card created')
      setRuleDialogOpen(false)
      setRuleForm(emptyRuleForm)
      await invalidateLoyalty()
    },
    onError: (error) => toast.error(error.message || 'Could not create the loyalty card'),
  })

  const updateRule = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) =>
      readJson<LoyaltyRule>(await apiFetch('/api/loyalty/rules/' + id, {
        method: 'PUT',
        body: JSON.stringify({ isActive }),
      })),
    onSuccess: async (_, variables) => {
      toast.success(variables.isActive ? 'Loyalty card reactivated' : 'Loyalty card paused')
      await invalidateLoyalty()
    },
    onError: (error) => toast.error(error.message || 'Could not update the loyalty card'),
  })

  const deleteRule = useMutation({
    mutationFn: async (id: string) =>
      readJson<{ success: boolean }>(await apiFetch('/api/loyalty/rules/' + id, { method: 'DELETE' })),
    onSuccess: async () => {
      toast.success('Loyalty card removed')
      await invalidateLoyalty()
    },
    onError: (error) => toast.error(error.message || 'Could not remove the loyalty card'),
  })

  const stampCustomer = useMutation({
    mutationFn: async ({ ruleId, orderId }: { ruleId: string; orderId: string }) =>
      readJson<CustomerCard>(await apiFetch('/api/loyalty', {
        method: 'POST',
        body: JSON.stringify({
          customerPhone: searchedPhone,
          ruleId,
          orderId,
        }),
      })),
    onSuccess: async (card, variables) => {
      toast.success(card.isComplete ? 'Final stamp added. Reward is ready.' : 'Stamp added')
      setSelectedOrderByRule((current) => ({ ...current, [variables.ruleId]: '' }))
      await invalidateLoyalty()
    },
    onError: (error) => toast.error(error.message || 'Could not add a stamp'),
  })

  const redeemCustomer = useMutation({
    mutationFn: async (ruleId: string) =>
      readJson<CustomerCard>(await apiFetch('/api/loyalty/redeem', {
        method: 'POST',
        body: JSON.stringify({ customerPhone: searchedPhone, ruleId }),
      })),
    onSuccess: async () => {
      toast.success('Reward marked as redeemed')
      await invalidateLoyalty()
    },
    onError: (error) => toast.error(error.message || 'Could not redeem this reward'),
  })

  const activeRules = useMemo(() => rules.filter((rule) => rule.isActive), [rules])
  const totalCardsIssued = useMemo(
    () => rules.reduce((total, rule) => total + rule.customerLoyalty.length, 0),
    [rules],
  )
  const totalStampsRecorded = useMemo(
    () => rules.reduce((total, rule) => total + rule.customerLoyalty.reduce((sum, card) => sum + card.stampsCount, 0), 0),
    [rules],
  )
  const readyRewards = useMemo(
    () => rules.reduce((total, rule) => total + rule.customerLoyalty.filter((card) => !card.redeemed && card.stampsCount >= rule.requiredStamps).length, 0),
    [rules],
  )

  function submitLookup() {
    const phone = phoneInput.trim()
    if (phone.length < 5 || phone.length > 30) {
      toast.error('Enter a valid customer phone number')
      return
    }
    setSearchedPhone(phone)
  }

  function submitRule() {
    if (ruleForm.name.trim().length < 1 || ruleForm.rewardItemName.trim().length < 1) {
      toast.error('Enter a card name and reward')
      return
    }
    const requiredStamps = Number(ruleForm.requiredStamps)
    if (!Number.isInteger(requiredStamps) || requiredStamps < 2 || requiredStamps > 100) {
      toast.error('Set a stamp target between 2 and 100')
      return
    }
    createRule.mutate()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Heart className="h-5 w-5 text-hospitality-copper" />
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Guest rewards</p>
          </div>
          <h2 className="mt-1 text-2xl font-semibold">Loyalty cards</h2>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            Reward repeat visits with simple stamp cards. Find a guest by phone, add stamps and redeem completed rewards.
          </p>
        </div>
        <Button onClick={() => setRuleDialogOpen(true)} className="gap-2">
          <Plus className="h-4 w-4" />
          Create a card
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Active card designs</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{activeRules.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Cards issued</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{totalCardsIssued}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Rewards ready</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{readyRewards}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Find a customer</CardTitle>
          <p className="text-sm text-muted-foreground">Use the phone number the guest gives your team.</p>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault()
              submitLookup()
            }}
          >
            <Input
              value={phoneInput}
              onChange={(event) => setPhoneInput(event.target.value)}
              placeholder="+256 7XX XXX XXX"
              inputMode="tel"
              className="sm:max-w-sm"
              aria-label="Customer phone number"
            />
            <Button type="submit" variant="secondary" disabled={lookupLoading} className="gap-2">
              {lookupLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              Search customer
            </Button>
          </form>

          {lookupError && (
            <p className="text-sm text-destructive">
              {lookupErrorValue instanceof Error ? lookupErrorValue.message : 'Unable to look up this customer'}
            </p>
          )}

          {customer && (
            <div className="rounded-xl border bg-muted/20 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-muted-foreground">Customer</p>
                  <p className="font-semibold">{customer.phone}</p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <Badge variant="secondary">{customer.totalCards} cards</Badge>
                  <Badge variant="secondary">{customer.totalStamps} stamps</Badge>
                  {customer.readyToRedeem > 0 && <Badge>{customer.readyToRedeem} rewards ready</Badge>}
                </div>
              </div>

              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {activeRules.map((rule) => {
                  const card = customer.loyalties.find((item) => item.ruleId === rule.id)
                  const stamps = card?.stampsCount ?? 0
                  const complete = stamps >= rule.requiredStamps
                  const redeemed = card?.redeemed ?? false
                  const percent = Math.min(100, Math.round((stamps / rule.requiredStamps) * 100))
                  const stamping = stampCustomer.isPending && stampCustomer.variables?.ruleId === rule.id
                  const redeeming = redeemCustomer.isPending && redeemCustomer.variables === rule.id
                  const eligibleForRule = eligibleOrders.filter((order) =>
                    !order.stampedRuleIds.includes(rule.id) &&
                    (!rule.menuItemId || order.items.some((item) => item.menuItemId === rule.menuItemId))
                  )
                  const selectedOrderId = selectedOrderByRule[rule.id] ?? ''

                  return (
                    <div key={rule.id} className="rounded-lg border bg-card p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium">{rule.name}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">{rule.rewardItemName}</p>
                        </div>
                        <Badge variant={redeemed ? 'secondary' : complete ? 'default' : 'outline'}>
                          {redeemed ? 'Redeemed' : complete ? 'Ready' : card ? 'In progress' : 'Not started'}
                        </Badge>
                      </div>
                      <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                        <span>{stamps} of {rule.requiredStamps} stamps</span>
                        <span>{percent}%</span>
                      </div>
                      <Progress value={percent} className="mt-1.5 h-2" />
                      {!redeemed && !complete && (
                        <div className="mt-3 space-y-1.5">
                          <Label className="text-xs">Paid order for this stamp</Label>
                          <Select
                            value={selectedOrderId}
                            onValueChange={(value) => setSelectedOrderByRule((current) => ({ ...current, [rule.id]: value }))}
                            disabled={eligibleOrdersLoading || eligibleForRule.length === 0 || stampCustomer.isPending}
                          >
                            <SelectTrigger className="h-9 text-xs">
                              <SelectValue placeholder={eligibleOrdersLoading ? 'Checking paid orders…' : 'Choose a completed, paid order'} />
                            </SelectTrigger>
                            <SelectContent>
                              {eligibleForRule.map((order) => (
                                <SelectItem key={order.id} value={order.id}>
                                  {order.orderNumber} · {order.bill?.billNumber ?? 'Paid bill'} · {Number(order.bill?.totalAmount ?? 0).toLocaleString()}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {eligibleForRule.length === 0 && !eligibleOrdersLoading && (
                            <p className="text-xs text-muted-foreground">
                              No unused paid, completed orders qualify for this card yet.
                            </p>
                          )}
                        </div>
                      )}
                      {card?.isComplete && !card.redeemed ? (
                        <Button
                          className="mt-3 w-full"
                          size="sm"
                          onClick={() => redeemCustomer.mutate(rule.id)}
                          disabled={redeemCustomer.isPending}
                        >
                          {redeeming ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Gift className="mr-2 h-4 w-4" />}
                          Redeem reward
                        </Button>
                      ) : (
                        <Button
                          className="mt-3 w-full"
                          size="sm"
                          variant="secondary"
                          onClick={() => stampCustomer.mutate({ ruleId: rule.id, orderId: selectedOrderId })}
                          disabled={redeemed || complete || !selectedOrderId || stampCustomer.isPending}
                        >
                          {stamping ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Stamp className="mr-2 h-4 w-4" />}
                          {card ? 'Add stamp' : 'Start card'}
                        </Button>
                      )}
                    </div>
                  )
                })}
                {activeRules.length === 0 && (
                  <p className="text-sm text-muted-foreground">There are no active loyalty cards yet.</p>
                )}
              </div>
            </div>
          )}

          {searchedPhone && !customer && !lookupLoading && !lookupError && (
            <p className="text-sm text-muted-foreground">No loyalty activity found for this phone number yet.</p>
          )}
        </CardContent>
      </Card>

      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold">Your card designs</h3>
            <p className="text-sm text-muted-foreground">Each design can reward a different visit or purchase.</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => refetchRules()} disabled={rulesLoading}>Refresh</Button>
        </div>

        {rulesLoading ? (
          <div className="grid gap-3 md:grid-cols-2">
            {[0, 1].map((item) => <Skeleton key={item} className="h-36 rounded-xl" />)}
          </div>
        ) : rulesError ? (
          <Card>
            <CardContent className="flex flex-col items-start gap-3 p-5">
              <p className="text-sm text-destructive">Could not load loyalty card designs.</p>
              <Button size="sm" variant="outline" onClick={() => refetchRules()}>Try again</Button>
            </CardContent>
          </Card>
        ) : rules.length === 0 ? (
          <Card>
            <CardContent className="p-6">
              <div className="mx-auto max-w-md text-center">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-primary">
                  <TicketCheck className="h-5 w-5" />
                </div>
                <h4 className="mt-3 font-semibold">Start with one simple reward</h4>
                <p className="mt-1 text-sm text-muted-foreground">Create a card such as “Buy 7 coffees, get the 8th free”.</p>
                <Button className="mt-4" onClick={() => setRuleDialogOpen(true)}>Create your first card</Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {rules.map((rule) => {
              const issued = rule.customerLoyalty.length
              const redeemed = rule.customerLoyalty.filter((card) => card.redeemed).length
              const stamps = rule.customerLoyalty.reduce((sum, card) => sum + card.stampsCount, 0)
              return (
                <Card key={rule.id}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
                          <Gift className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold">{rule.name}</p>
                          <p className="mt-0.5 text-sm text-muted-foreground">{rule.description || rule.rewardItemName}</p>
                        </div>
                      </div>
                      <Badge variant={rule.isActive ? 'default' : 'secondary'}>{rule.isActive ? 'Active' : 'Paused'}</Badge>
                    </div>
                    <div className="mt-4 rounded-lg bg-muted/30 px-3 py-2">
                      <p className="text-xs text-muted-foreground">Reward</p>
                      <p className="text-sm font-medium">{rule.rewardItemName}</p>
                      {rule.rewardItemDesc && <p className="mt-0.5 text-xs text-muted-foreground">{rule.rewardItemDesc}</p>}
                      <p className="mt-2 text-xs text-muted-foreground">Earn {rule.requiredStamps} stamps to unlock</p>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>{issued} cards issued</span>
                      <span>{stamps} stamps recorded</span>
                      <span>{redeemed} redeemed</span>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2 border-t pt-3">
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1.5"
                        onClick={() => updateRule.mutate({ id: rule.id, isActive: !rule.isActive })}
                        disabled={updateRule.isPending}
                      >
                        {rule.isActive ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        {rule.isActive ? 'Pause card' : 'Reactivate'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="gap-1.5 text-muted-foreground hover:text-destructive"
                        onClick={() => {
                          if (window.confirm('Remove this card and its guest stamp records?')) deleteRule.mutate(rule.id)
                        }}
                        disabled={deleteRule.isPending}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </section>

      <Dialog open={ruleDialogOpen} onOpenChange={setRuleDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create a loyalty card</DialogTitle>
            <DialogDescription>Set the visit target and the reward guests will receive.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="loyalty-name">Card name</Label>
              <Input id="loyalty-name" placeholder="Coffee regulars" value={ruleForm.name} onChange={(event) => setRuleForm({ ...ruleForm, name: event.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="loyalty-description">Description (optional)</Label>
              <Textarea id="loyalty-description" rows={2} placeholder="A little thank-you for every visit." value={ruleForm.description} onChange={(event) => setRuleForm({ ...ruleForm, description: event.target.value })} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="loyalty-stamps">Stamps to complete</Label>
                <Input id="loyalty-stamps" type="number" min={2} max={100} value={ruleForm.requiredStamps} onChange={(event) => setRuleForm({ ...ruleForm, requiredStamps: event.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Link a menu item (optional)</Label>
                <Select value={ruleForm.menuItemId} onValueChange={(value) => setRuleForm({ ...ruleForm, menuItemId: value })}>
                  <SelectTrigger><SelectValue placeholder="Any qualifying visit" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Any qualifying visit</SelectItem>
                    {menuItems.filter((item) => item.isAvailable).map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="loyalty-reward">Reward name</Label>
              <Input id="loyalty-reward" placeholder="Free cappuccino" value={ruleForm.rewardItemName} onChange={(event) => setRuleForm({ ...ruleForm, rewardItemName: event.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="loyalty-reward-description">Reward details (optional)</Label>
              <Textarea id="loyalty-reward-description" rows={2} placeholder="One regular cappuccino, any day." value={ruleForm.rewardItemDesc} onChange={(event) => setRuleForm({ ...ruleForm, rewardItemDesc: event.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRuleDialogOpen(false)}>Cancel</Button>
            <Button onClick={submitRule} disabled={createRule.isPending}>
              {createRule.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
              Create card
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
