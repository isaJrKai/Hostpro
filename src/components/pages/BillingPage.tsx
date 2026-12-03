'use client'

import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CreditCard, Eye, Receipt } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/store/auth'
import { toast } from 'sonner'
import { useCurrency } from '@/lib/format'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { apiFetch } from '@/lib/api-client'

interface BillItem { id: string; description: string; quantity: number; unitPrice: number; total: number }
interface Bill {
  id: string; billNumber: string; type: string; guestName: string
  subtotal: number; taxRate: number; taxAmount: number; discount: number; totalAmount: number
  paymentMethod: string | null; paymentReference?: string | null; paidAt?: string | null; paidBy?: string | null; paymentStatus: string
  sourceOrder?: { id: string; orderNumber: string; type: string } | null
  items: BillItem[]; createdAt: string; updatedAt: string
}

const typeBadge: Record<string, string> = { RESTAURANT: 'bg-amber-100 text-amber-800', BAR: 'bg-violet-100 text-violet-800', HOTEL: 'bg-cyan-100 text-cyan-800', ROOM_SERVICE: 'bg-emerald-100 text-emerald-800' }
const payBadge: Record<string, string> = { PAID: 'bg-emerald-100 text-emerald-800', UNPAID: 'bg-rose-100 text-rose-800', PARTIAL: 'bg-amber-100 text-amber-800' }

export default function BillingPage() {
  const queryClient = useQueryClient()
  const { format } = useCurrency()
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [payDialog, setPayDialog] = useState<Bill | null>(null)
  const [payMethod, setPayMethod] = useState('')
  const [paymentReference, setPaymentReference] = useState('')
  const [createDialog, setCreateDialog] = useState(false)
  const [selectedOrderId, setSelectedOrderId] = useState('')
  const [guestName, setGuestName] = useState('')
  const [discount, setDiscount] = useState('0')
  const { session } = useAuth()
  const [detailDialog, setDetailDialog] = useState<Bill | null>(null)

  const { data: bills = [], isLoading, isError } = useQuery<Bill[]>({
    queryKey: ['bills'],
    queryFn: () => apiFetch('/api/bills').then((r) => r.json()),
  })

  const { data: orders = [] } = useQuery<Array<{ id: string; orderNumber: string; type: string; status: string; totalAmount: number }>>({
    queryKey: ['orders-for-billing'],
    queryFn: async () => {
      const response = await apiFetch('/api/orders?limit=100')
      if (!response.ok) throw new Error('Could not load orders')
      return response.json()
    },
  })
  const billableOrders = orders.filter(
    (order) => order.status !== 'CANCELLED' && !bills.some((bill) => bill.sourceOrder?.id === order.id),
  )

  useEffect(() => {
    if (isError) toast.error('Failed to load billing data')
  }, [isError])

  const payBill = useMutation({
    mutationFn: async ({ id, paymentMethod, paymentReference }: { id: string; paymentMethod: string; paymentReference: string }) => {
      const response = await apiFetch(`/api/bills/${id}/pay`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentMethod, paymentReference: paymentReference || undefined }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Payment failed')
      return data
    },
    onSuccess: () => {
      toast.success('Payment recorded')
      setPayDialog(null)
      setPayMethod('')
      setPaymentReference('')
      queryClient.invalidateQueries({ queryKey: ['bills'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (error: Error) => toast.error(error.message || 'Payment failed'),
  })

  const createBill = useMutation({
    mutationFn: async () => {
      const response = await apiFetch('/api/bills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: selectedOrderId,
          guestName: guestName.trim(),
          discount: Number(discount || 0),
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not create bill')
      return data
    },
    onSuccess: () => {
      toast.success('Bill created from order')
      setCreateDialog(false)
      setSelectedOrderId('')
      setGuestName('')
      setDiscount('0')
      queryClient.invalidateQueries({ queryKey: ['bills'] })
    },
    onError: (e: Error) => toast.error(e.message || 'Could not create bill'),
  })

  const filtered = statusFilter === 'ALL' ? bills : bills.filter((b) => b.paymentStatus === statusFilter)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Billing & Payments</h2>
          <p className="text-sm text-muted-foreground">Track payments, view bills, and manage invoices.</p>
        </div>
        <Button onClick={() => setCreateDialog(true)} disabled={billableOrders.length === 0}>
          Create bill from order
        </Button>
      </div>
      {isLoading ? (
        <Card>
          <CardContent className="p-0">
            <div className="max-h-[500px] overflow-x-auto overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {Array.from({ length: 10 }).map((_, i) => (
                      <TableHead key={i}><Skeleton className="h-4 w-16" /></TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {Array.from({ length: 4 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-16 rounded-full" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-16" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-10" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-16" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-16 rounded-full" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                      <TableCell><div className="flex justify-end gap-1"><Skeleton className="h-8 w-8 rounded-md" /><Skeleton className="h-8 w-20 rounded-md" /></div></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ) : isError ? (
        <div className="flex flex-col items-center justify-center py-12">
          <p className="text-muted-foreground">Failed to load billing data</p>
        </div>
      ) : (
        <>
      <Tabs value={statusFilter} onValueChange={setStatusFilter}>
        <TabsList>{['ALL', 'UNPAID', 'PAID'].map((s) => <TabsTrigger key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</TabsTrigger>)}</TabsList>
      </Tabs>

      <Card>
        <CardContent className="p-0">
          <div className="max-h-[500px] overflow-x-auto overflow-y-auto">
            <Table>
              <TableHeader><TableRow><TableHead>Bill #</TableHead><TableHead>Type</TableHead><TableHead>Guest</TableHead><TableHead className="hidden md:table-cell text-right">Subtotal</TableHead><TableHead className="hidden md:table-cell text-right">Tax</TableHead><TableHead className="hidden lg:table-cell text-right">Disc.</TableHead><TableHead className="text-right">Total</TableHead><TableHead>Status</TableHead><TableHead className="hidden md:table-cell">Method</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10}>
                      <EmptyState icon={Receipt} title="No bills yet" description="Bills will appear here when orders are completed" />
                    </TableCell>
                  </TableRow>
                ) : filtered.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell className="font-mono text-sm">{b.billNumber}</TableCell>
                    <TableCell><Badge className={`text-xs ${typeBadge[b.type] || ''}`}>{b.type.replace('_', ' ')}</Badge></TableCell>
                    <TableCell className="text-sm">{b.guestName}</TableCell>
                    <TableCell className="hidden md:table-cell text-right text-sm">{format(b.subtotal)}</TableCell>
                    <TableCell className="hidden md:table-cell text-right text-sm">{format(b.taxAmount)}</TableCell>
                    <TableCell className="hidden lg:table-cell text-right text-sm">{b.discount > 0 ? <span>-{format(b.discount)}</span> : '—'}</TableCell>
                    <TableCell className="text-right font-medium">{format(b.totalAmount)}</TableCell>
                    <TableCell><Badge className={`text-xs ${payBadge[b.paymentStatus] || ''}`}>{b.paymentStatus.replace('_', ' ')}</Badge></TableCell>
                    <TableCell className="hidden md:table-cell text-sm">{b.paymentMethod ? b.paymentMethod.replace('_', ' ') : '—'}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setDetailDialog(b)}><Eye className="h-3.5 w-3.5" /></Button>
                        {b.paymentStatus === 'UNPAID' && <Button size="sm" variant="outline" onClick={() => { setPayDialog(b); setPayMethod(''); setPaymentReference('') }}><CreditCard className="h-3 w-3 mr-1" />Pay</Button>}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
        </>
      )}

      <Dialog open={createDialog} onOpenChange={setCreateDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Create bill from order</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="bill-order">Order</label>
              <select id="bill-order" value={selectedOrderId} onChange={(event) => setSelectedOrderId(event.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Select an order</option>
                {billableOrders.map((order) => (
                  <option key={order.id} value={order.id}>{order.orderNumber} · {order.type.replace('_', ' ')} · {format(order.totalAmount)}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="bill-guest">Guest or customer name</label>
              <Input id="bill-guest" value={guestName} onChange={(event) => setGuestName(event.target.value)} minLength={2} maxLength={100} placeholder="Guest name" />
            </div>
            {['OWNER', 'MANAGER'].includes(session?.role ?? '') && (
              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor="bill-discount">Discount amount ({session?.currency ?? ''})</label>
                <Input id="bill-discount" type="number" min="0" step="0.01" value={discount} onChange={(event) => setDiscount(event.target.value)} />
              </div>
            )}
            <p className="text-xs text-muted-foreground">HostPro takes line items and prices from the selected venue’s saved order and applies its tax setting. Each order can be billed once.</p>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateDialog(false)}>Cancel</Button>
              <Button onClick={() => createBill.mutate()} disabled={!selectedOrderId || guestName.trim().length < 2 || !Number.isFinite(Number(discount)) || Number(discount) < 0 || createBill.isPending}>
                {createBill.isPending ? 'Creating…' : 'Create bill'}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* Pay Dialog */}
      <Dialog open={!!payDialog} onOpenChange={() => setPayDialog(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Pay Bill {payDialog?.billNumber}</DialogTitle></DialogHeader>
          {payDialog && (
            <div className="space-y-4">
              <div className="text-center">
                <p className="text-3xl font-bold text-primary">{format(payDialog.totalAmount)}</p>
                <p className="text-sm text-muted-foreground">{payDialog.guestName}</p>
              </div>
              <div><label className="text-sm font-medium">Payment Method</label>
                <Select value={payMethod} onValueChange={setPayMethod}>
                  <SelectTrigger><SelectValue placeholder="Select method" /></SelectTrigger>
                  <SelectContent>{['CASH', 'CARD', 'MOBILE', 'ROOM_CHARGE'].map((m) => <SelectItem key={m} value={m}>{m.replace('_', ' ')}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              {payMethod && payMethod !== 'CASH' && (
                <div className="space-y-1.5">
                  <label className="text-sm font-medium" htmlFor="payment-reference">Payment reference</label>
                  <Input id="payment-reference" value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} maxLength={100} placeholder="Receipt, transaction or room reference" />
                </div>
              )}
              <p className="text-xs text-muted-foreground">This records a payment confirmed by your cashier. It does not verify settlement with a bank or mobile-money provider.</p>
              <DialogFooter><Button variant="outline" onClick={() => setPayDialog(null)}>Cancel</Button><Button onClick={() => payBill.mutate({ id: payDialog.id, paymentMethod: payMethod, paymentReference })} disabled={!payMethod || (payMethod !== 'CASH' && !paymentReference.trim()) || payBill.isPending}>Confirm Payment</Button></DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Detail Dialog */}
      <Dialog open={!!detailDialog} onOpenChange={() => setDetailDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Bill {detailDialog?.billNumber}</DialogTitle></DialogHeader>
          {detailDialog && (
            <div className="space-y-4">
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">Guest:</span><span>{detailDialog.guestName}</span></div>
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">Type:</span><Badge className={`text-xs ${typeBadge[detailDialog.type] || ''}`}>{detailDialog.type.replace('_', ' ')}</Badge></div>
              <Separator />
              <div className="space-y-1">
                {detailDialog.items.map((item) => (
                  <div key={item.id} className="flex justify-between text-sm"><span>{item.description} x{item.quantity}</span><span>{format(item.total)}</span></div>
                ))}
              </div>
              <Separator />
              <div className="space-y-1 text-sm">
                <div className="flex justify-between"><span>Subtotal</span><span>{format(detailDialog.subtotal)}</span></div>
                <div className="flex justify-between"><span>Tax ({(detailDialog.taxRate * 100).toFixed(0)}%)</span><span>{format(detailDialog.taxAmount)}</span></div>
                {detailDialog.discount > 0 && <div className="flex justify-between"><span>Discount</span><span>-{format(detailDialog.discount)}</span></div>}
                <Separator />
                <div className="flex justify-between font-bold text-base"><span>Total</span><span>{format(detailDialog.totalAmount)}</span></div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}