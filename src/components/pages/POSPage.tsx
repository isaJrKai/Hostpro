'use client'

import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Plus, Minus, Trash2, ShoppingCart, ImageIcon } from 'lucide-react'
import { toast } from 'sonner'
import { useCurrency } from '@/lib/format'
import { apiFetch } from '@/lib/api-client'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'

interface MenuItem {
  id: string; name: string; description: string | null; price: number
  categoryId: string; isAvailable: boolean; prepTime: number; image: string | null
  category: { id: string; name: string; type: string }
}
interface MenuCategory {
  id: string; name: string; type: string; sortOrder: number; _count: { items: number }
}
interface Table {
  id: string; name: string; capacity: number; location: string | null; status: string
}

interface CartItem {
  menuItemId: string; name: string; price: number; quantity: number
}

export default function POSPage() {
  const queryClient = useQueryClient()
  const { format } = useCurrency()
  const [orderType, setOrderType] = useState('DINE_IN')
  const [selectedTable, setSelectedTable] = useState('')
  const [staffNote, setStaffNote] = useState('')
  const [cart, setCart] = useState<CartItem[]>([])
  const [activeTab, setActiveTab] = useState('FOOD')

  const { data: menuItems = [], isLoading, isError } = useQuery<MenuItem[]>({
    queryKey: ['menu-items'],
    queryFn: () => apiFetch('/api/menu/items').then((r) => r.json()),
  })

  useEffect(() => { if (isError) toast.error('Failed to load menu') }, [isError])

  const { data: categories = [] } = useQuery<MenuCategory[]>({
    queryKey: ['menu-categories'],
    queryFn: () => apiFetch('/api/menu/categories').then((r) => r.json()),
  })

  const { data: tables = [] } = useQuery<Table[]>({
    queryKey: ['tables'],
    queryFn: () => apiFetch('/api/tables').then((r) => r.json()),
  })

  const placeOrder = useMutation({
    mutationFn: (body: { type: string; tableId?: string; items: { menuItemId: string; quantity: number }[]; staffNote?: string }) =>
      apiFetch('/api/orders', { method: 'POST', body: JSON.stringify(body) }).then((r) => r.json()),
    onSuccess: () => {
      toast.success('Order placed successfully!')
      setCart([])
      setStaffNote('')
      setSelectedTable('')
      queryClient.invalidateQueries({ queryKey: ['orders'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (err: Error) => toast.error(err.message || 'Failed to place order'),
  })

  const addToCart = (item: MenuItem) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.menuItemId === item.id)
      if (existing) return prev.map((c) => c.menuItemId === item.id ? { ...c, quantity: c.quantity + 1 } : c)
      return [...prev, { menuItemId: item.id, name: item.name, price: item.price, quantity: 1 }]
    })
  }

  const updateQty = (menuItemId: string, delta: number) => {
    setCart((prev) => prev.map((c) => {
      if (c.menuItemId !== menuItemId) return c
      const q = c.quantity + delta
      return q > 0 ? { ...c, quantity: q } : c
    }).filter((c) => c.quantity > 0))
  }

  const removeItem = (menuItemId: string) => setCart((prev) => prev.filter((c) => c.menuItemId !== menuItemId))

  const total = cart.reduce((s, c) => s + c.price * c.quantity, 0)

  const filteredItems = menuItems.filter((i) => i.category?.type === activeTab)
  const availableTables = tables.filter((t) => t.status === 'AVAILABLE')
  const categoryTypes = [...new Set(categories.map((c) => c.type))]

  const handlePlaceOrder = () => {
    if (cart.length === 0) return toast.error('Add items to the order first')
    if (orderType === 'DINE_IN' && !selectedTable) return toast.error('Please select a table for dine-in orders')
    placeOrder.mutate({
      type: orderType,
      tableId: orderType === 'DINE_IN' ? selectedTable : undefined,
      items: cart.map((c) => ({ menuItemId: c.menuItemId, quantity: c.quantity })),
      staffNote: staffNote || undefined,
    })
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Point of Sale</h2>
        <p className="text-sm text-muted-foreground">Create and manage orders quickly.</p>
      </div>
    <div className="grid lg:grid-cols-3 gap-6">
      {/* Menu Items - Left Panel */}
      <div className="lg:col-span-2 space-y-4">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-4">
            {categoryTypes.map((t) => (
              <TabsTrigger key={t} value={t}>{t.charAt(0) + t.slice(1).toLowerCase()}</TabsTrigger>
            ))}
          </TabsList>
          {categoryTypes.map((t) => (
            <TabsContent key={t} value={t} className="mt-4">
              <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {isLoading ? Array.from({length:6}).map((_,i) => (
                  <Card key={i}><CardContent className="p-3"><div className="flex gap-3"><Skeleton className="h-14 w-14 rounded-lg shrink-0"/><div className="flex-1 space-y-2"><Skeleton className="h-4 w-24"/><Skeleton className="h-3 w-16"/><Skeleton className="h-4 w-16"/></div></div></CardContent></Card>
                )) : filteredItems.map((item) => (
                  <Card key={item.id} className={`transition-all ${!item.isAvailable ? 'opacity-50' : 'hover:shadow-md cursor-pointer'}`} onClick={() => item.isAvailable && addToCart(item)}>
                    <CardContent className="p-3">
                      <div className="flex gap-3">
                        {item.image ? (
                          <img src={item.image} alt={item.name} className="h-14 w-14 rounded-lg object-cover shrink-0" />
                        ) : (
                          <div className="h-14 w-14 rounded-lg bg-muted flex items-center justify-center shrink-0">
                            <ImageIcon className="h-5 w-5 text-muted-foreground/50" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between items-start gap-1">
                            <h3 className="font-medium text-sm truncate">{item.name}</h3>
                            {item.isAvailable && <Plus className="h-4 w-4 text-muted-foreground shrink-0" />}
                          </div>
                          {item.description && <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">{item.description}</p>}
                          <div className="flex items-center justify-between mt-1">
                            <p className="text-xs text-muted-foreground">{item.category?.name} &middot; {item.prepTime}min</p>
                            <p className="font-bold text-amber-600 text-sm">{format(item.price)}</p>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </TabsContent>
          ))}
        </Tabs>
      </div>

      {/* Cart - Right Panel */}
      <div className="space-y-4">
        <Card className="sticky top-4">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <ShoppingCart className="h-4 w-4" />
              Current Order
              {cart.length > 0 && <Badge variant="secondary" className="ml-auto">{cart.reduce((s, c) => s + c.quantity, 0)} items</Badge>}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Order Type</label>
              <Select value={orderType} onValueChange={setOrderType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="DINE_IN">Dine In</SelectItem>
                  <SelectItem value="TAKEOUT">Takeout</SelectItem>
                  <SelectItem value="BAR">Bar</SelectItem>
                  <SelectItem value="ROOM_SERVICE">Room Service</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {orderType === 'DINE_IN' && (
              <div className="space-y-2">
                <label className="text-sm font-medium">Table</label>
                <Select value={selectedTable} onValueChange={setSelectedTable}>
                  <SelectTrigger><SelectValue placeholder="Select table..." /></SelectTrigger>
                  <SelectContent>
                    {availableTables.map((t) => (
                      <SelectItem key={t.id} value={t.id}>{t.name} ({t.capacity} seats - {t.location})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <Separator />

            {cart.length === 0 ? (
              <EmptyState icon={ShoppingCart} title="No items added" description="Browse the menu and tap items to add them to the order." className="py-6" />
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {cart.map((item) => (
                  <div key={item.menuItemId} className="flex items-center gap-2 py-1">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{format(item.price)} each</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => updateQty(item.menuItemId, -1)}><Minus className="h-4 w-4" /></Button>
                      <span className="w-8 text-center text-sm font-medium">{item.quantity}</span>
                      <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => updateQty(item.menuItemId, 1)}><Plus className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" className="h-9 w-9 text-destructive" onClick={() => removeItem(item.menuItemId)}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                    <span className="text-sm font-medium w-16 text-right">{format(item.price * item.quantity)}</span>
                  </div>
                ))}
              </div>
            )}

            <Separator />

            <Textarea placeholder="Staff notes (optional)..." value={staffNote} onChange={(e) => setStaffNote(e.target.value)} rows={2} />

            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Total</span>
              <span className="text-xl font-bold text-amber-600">{format(total)}</span>
            </div>

            <Button className="w-full bg-amber-600 hover:bg-amber-700 text-white" size="lg" onClick={handlePlaceOrder} disabled={cart.length === 0 || placeOrder.isPending}>
              {placeOrder.isPending ? 'Placing Order...' : 'Place Order'}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
    </div>
  )
}