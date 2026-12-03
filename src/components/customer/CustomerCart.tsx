'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useCustomerSession } from '@/store/customer-session'
import { useCurrency } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import {
  ArrowLeft,
  Minus,
  Plus,
  Trash2,
  Loader2,
  ShoppingCart,
  MapPin,
} from 'lucide-react'
import { toast } from 'sonner'

interface Table {
  id: string
  name: string
  capacity: number
  location: string | null
  status: string
}

export function CustomerCart() {
  const {
    venue,
    cart,
    tableId,
    setTable,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    setStep,
    setCurrentOrder,
  } = useCustomerSession()
  const { format } = useCurrency()
  const queryClient = useQueryClient()
  const [staffNote, setStaffNote] = useState('')
  const [orderType, setOrderType] = useState<'DINE_IN' | 'TAKEOUT'>('DINE_IN')

  const { data: tables, isLoading: tablesLoading } = useQuery<Table[]>({
    queryKey: ['customer-tables', venue?.id],
    queryFn: () =>
      fetch(`/api/tables?venueCode=${encodeURIComponent(venue!.code)}`).then((r) => {
        if (!r.ok) throw new Error('Failed to load tables')
        return r.json()
      }),
    staleTime: 30_000,
    enabled: !!venue?.id,
  })

  const availableTables = (tables ?? []).filter((t) => t.status === 'AVAILABLE')

  const cartTotal = cart.reduce((sum, c) => sum + c.price * c.quantity, 0)
  const cartCount = cart.reduce((sum, c) => sum + c.quantity, 0)

  const placeOrderMutation = useMutation({
    mutationFn: async () => {
      const body: Record<string, unknown> = {
        type: orderType,
        items: cart.map((c) => ({
          menuItemId: c.menuItemId,
          quantity: c.quantity,
        })),
      }
      if (orderType === 'DINE_IN' && tableId) {
        body.tableId = tableId
      }
      if (staffNote.trim()) {
        body.staffNote = staffNote.trim()
      }
      const res = await fetch(`/api/orders?venueCode=${encodeURIComponent(venue!.code)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Failed to place order')
      }
      return res.json()
    },
    onSuccess: (order) => {
      setCurrentOrder({
        id: order.id,
        trackingToken: order.trackingToken,
        orderNumber: order.orderNumber,
        status: order.status,
        items: order.items.map((i: { menuItem: { name: string; price: number }; quantity: number }) => ({
          name: i.menuItem.name,
          quantity: i.quantity,
          price: i.menuItem.price,
        })),
        totalAmount: order.totalAmount,
        createdAt: order.createdAt,
      })
      clearCart()
      setStaffNote('')
      queryClient.invalidateQueries({ queryKey: ['customer-menu'] })
      toast.success('Order placed successfully!')
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to place order. Please try again.')
    },
  })

  if (!venue) return null

  if (cart.length === 0) {
    return (
      <div className="min-h-screen bg-background flex flex-col pb-20">
        <header className="sticky top-0 z-20 bg-primary">
          <div className="flex items-center h-14 px-4 max-w-lg mx-auto w-full">
            <Button variant="ghost" size="icon" className="h-10 w-10 -ml-2 text-white hover:bg-primary/90" onClick={() => setStep('menu')}>
              <ArrowLeft className="h-5 w-5" />
              <span className="sr-only">Back</span>
            </Button>
            <h1 className="text-lg font-bold text-white ml-2">Your Order</h1>
          </div>
        </header>
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="text-center">
            <ShoppingCart className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
            <p className="text-foreground font-semibold text-lg">Your order is empty</p>
            <p className="text-muted-foreground text-sm mt-1">Browse the menu to add items</p>
            <Button
              onClick={() => setStep('menu')}
              className="mt-6 rounded-2xl bg-primary hover:bg-primary/90 text-primary-foreground cursor-pointer"
            >
              Browse Menu
            </Button>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background flex flex-col pb-6">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-primary">
        <div className="flex items-center h-14 px-4 max-w-lg mx-auto w-full">
          <Button
            variant="ghost"
            size="icon"
            className="h-10 w-10 -ml-2 shrink-0 text-white hover:bg-primary/90"
            onClick={() => setStep('menu')}
          >
            <ArrowLeft className="h-5 w-5" />
            <span className="sr-only">Back</span>
          </Button>
          <h1 className="text-lg font-bold text-white ml-2">Your Order</h1>
        </div>
      </header>

      <main className="flex-1 max-w-lg mx-auto w-full px-4 py-4 space-y-5">
        {/* Order type toggle */}
        <div className="flex gap-2">
          <Button
            variant={orderType === 'DINE_IN' ? 'default' : 'outline'}
            className={`flex-1 h-11 rounded-2xl font-medium cursor-pointer ${
              orderType === 'DINE_IN' ? 'bg-primary hover:bg-primary/90 text-primary-foreground' : ''
            }`}
            onClick={() => setOrderType('DINE_IN')}
          >
            Dine In
          </Button>
          <Button
            variant={orderType === 'TAKEOUT' ? 'default' : 'outline'}
            className={`flex-1 h-11 rounded-2xl font-medium cursor-pointer ${
              orderType === 'TAKEOUT' ? 'bg-primary hover:bg-primary/90 text-primary-foreground' : ''
            }`}
            onClick={() => setOrderType('TAKEOUT')}
          >
            Takeaway
          </Button>
        </div>

        {/* Table selector */}
        {orderType === 'DINE_IN' && (
          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-muted-foreground" />
              Select your table
            </p>
            {tablesLoading ? (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-11 w-24 rounded-2xl shrink-0" />
                ))}
              </div>
            ) : availableTables.length > 0 ? (
              <div className="flex gap-2 overflow-x-auto pb-1">
                <Button
                  variant={tableId === null ? 'default' : 'outline'}
                  className={`shrink-0 rounded-2xl h-11 cursor-pointer ${
                    tableId === null ? 'bg-primary hover:bg-primary/90 text-primary-foreground' : ''
                  }`}
                  onClick={() => setTable('', '')}
                >
                  No table
                </Button>
                {availableTables.map((t) => (
                  <Button
                    key={t.id}
                    variant={tableId === t.id ? 'default' : 'outline'}
                    className={`shrink-0 rounded-2xl h-11 cursor-pointer ${
                      tableId === t.id ? 'bg-primary hover:bg-primary/90 text-primary-foreground' : ''
                    }`}
                    onClick={() => setTable(t.id, t.name)}
                  >
                    {t.name}
                  </Button>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No tables available right now.</p>
            )}
          </div>
        )}

        <Separator />

        {/* Cart items */}
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-foreground">
            {cartCount} {cartCount === 1 ? 'item' : 'items'}
          </h2>
          {cart.map((item) => (
            <div key={item.menuItemId} className="flex items-center gap-3 bg-card rounded-2xl p-3 shadow-sm">
              {/* Thumbnail */}
              {item.image ? (
                <img
                  src={item.image}
                  alt={item.name}
                  className="h-14 w-14 rounded-xl object-cover shrink-0"
                />
              ) : (
                <div className="h-14 w-14 rounded-xl bg-secondary shrink-0 flex items-center justify-center">
                  <ShoppingCart className="h-5 w-5 text-hospitality-brass" />
                </div>
              )}

              {/* Name + price */}
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm truncate text-foreground">{item.name}</p>
                <p className="text-sm text-hospitality-copper font-bold mt-0.5">{format(item.price)}</p>
              </div>

              {/* Qty controls */}
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-9 w-9 rounded-full border-gray-200 cursor-pointer"
                  onClick={() => updateCartQty(item.menuItemId, -1)}
                >
                  <Minus className="h-3.5 w-3.5" />
                </Button>
                <span className="w-7 text-center font-bold text-sm text-foreground">{item.quantity}</span>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-9 w-9 rounded-full border-gray-200 cursor-pointer"
                  onClick={() =>
                    addToCart({
                      menuItemId: item.menuItemId,
                      name: item.name,
                      price: item.price,
                      image: item.image,
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 text-muted-foreground hover:text-hospitality-copper ml-1 cursor-pointer"
                  onClick={() => removeFromCart(item.menuItemId)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>

        <Separator />

        {/* Staff notes */}
        <div className="space-y-2">
          <label className="text-sm font-medium text-foreground" htmlFor="staff-note">
            Special requests (optional)
          </label>
          <Textarea
            id="staff-note"
            placeholder="Any allergies or special instructions..."
            value={staffNote}
            onChange={(e) => setStaffNote(e.target.value)}
            rows={3}
            className="rounded-2xl border-border resize-none bg-card"
          />
        </div>

        {/* Total card */}
        <div className="bg-secondary rounded-2xl border border-border p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Total</p>
              <p className="text-2xl font-bold text-hospitality-copper">{format(cartTotal)}</p>
            </div>
          </div>
        </div>

        {/* Place Order */}
        <Button
          onClick={() => placeOrderMutation.mutate()}
          disabled={placeOrderMutation.isPending}
          className="w-full h-14 text-lg font-bold rounded-2xl bg-primary hover:bg-primary/90 text-primary-foreground cursor-pointer"
        >
          {placeOrderMutation.isPending ? (
            <>
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Placing Order...
            </>
          ) : (
            'Place Order'
          )}
        </Button>
      </main>
    </div>
  )
}