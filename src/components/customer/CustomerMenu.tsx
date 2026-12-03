'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useCustomerSession } from '@/store/customer-session'
import { useCurrency } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  ArrowLeft,
  Plus,
  ShoppingCart,
  UtensilsCrossed,
  Wine,
  CakeSlice,
  Sparkles,
  ImageOff,
} from 'lucide-react'

interface MenuItem {
  id: string
  name: string
  description: string | null
  price: number
  isAvailable: boolean
  image: string | null
  prepTime: number
  category: { id: string; name: string; type: string }
}

const CATEGORY_TABS: { type: string; label: string; icon: React.ReactNode }[] = [
  { type: 'FOOD', label: 'Food', icon: <UtensilsCrossed className="h-4 w-4" /> },
  { type: 'DRINK', label: 'Drinks', icon: <Wine className="h-4 w-4" /> },
  { type: 'DESSERT', label: 'Desserts', icon: <CakeSlice className="h-4 w-4" /> },
  { type: 'SPECIAL', label: 'Specials', icon: <Sparkles className="h-4 w-4" /> },
]

export function CustomerMenu() {
  const { venue, cart, setStep, addToCart } = useCustomerSession()
  const { format } = useCurrency()
  const [activeTab, setActiveTab] = useState('FOOD')

  const { data: items, isLoading, isError } = useQuery<MenuItem[]>({
    queryKey: ['customer-menu', venue?.id],
    queryFn: () =>
      fetch(`/api/menu/items?venueCode=${encodeURIComponent(venue!.code)}`).then((r) => {
        if (!r.ok) throw new Error('Failed to load menu')
        return r.json()
      }),
    staleTime: 30_000,
    enabled: !!venue?.id,
  })

  const availableItems = useMemo(
    () => (items ?? []).filter((item) => item.isAvailable),
    [items]
  )

  const tabItems = useMemo(() => {
    const map = new Map<string, MenuItem[]>()
    for (const tab of CATEGORY_TABS) map.set(tab.type, [])
    for (const item of availableItems) {
      const type = item.category?.type || 'FOOD'
      const list = map.get(type)
      if (list) list.push(item)
    }
    return map
  }, [availableItems])

  const cartCount = cart.reduce((sum, c) => sum + c.quantity, 0)
  const cartTotal = cart.reduce((sum, c) => sum + c.price * c.quantity, 0)

  if (!venue) return null

  return (
    <div className="min-h-screen bg-background flex flex-col pb-24">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-primary">
        <div className="flex items-center h-14 px-4 max-w-2xl mx-auto w-full">
          <Button
            variant="ghost"
            size="icon"
            className="h-10 w-10 -ml-2 shrink-0 text-white hover:bg-primary/90"
            onClick={() => setStep('landing')}
          >
            <ArrowLeft className="h-5 w-5" />
            <span className="sr-only">Back</span>
          </Button>
          <h1 className="text-lg font-bold text-white truncate ml-2">{venue.name} Menu</h1>
        </div>
      </header>

      <main className="flex-1 max-w-2xl mx-auto w-full px-4 pt-4">
        {/* Category horizontal pills */}
        <div className="flex gap-2 overflow-x-auto pb-4 no-scrollbar">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.type}
              onClick={() => setActiveTab(tab.type)}
              className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === tab.type
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {isLoading && (
          <div className="grid grid-cols-2 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="bg-card rounded-2xl overflow-hidden shadow-sm">
                <Skeleton className="h-28 w-full" />
                <div className="p-3 space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-5 w-24" />
                </div>
              </div>
            ))}
          </div>
        )}

        {isError && (
          <div className="text-center py-12">
            <UtensilsCrossed className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">Could not load the menu. Please try again.</p>
            <Button
              variant="outline"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-xl"
            >
              Try Again
            </Button>
          </div>
        )}

        {items && !isError && (
          <div className="grid grid-cols-2 gap-3">
            {(tabItems.get(activeTab) ?? []).length === 0 ? (
              <div className="col-span-2 text-center py-12">
                <UtensilsCrossed className="h-12 w-12 text-muted-foreground mx-auto mb-3" />
                <p className="text-muted-foreground">No items in this category</p>
              </div>
            ) : (
              (tabItems.get(activeTab) ?? []).map((item) => (
                <div
                  key={item.id}
                  className="bg-card rounded-2xl overflow-hidden shadow-sm border border-border"
                >
                  <div className="relative h-28 bg-muted">
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center bg-secondary">
                        <ImageOff className="h-6 w-6 text-hospitality-brass" />
                      </div>
                    )}
                    {item.prepTime > 0 && (
                      <span className="absolute bottom-2 left-2 bg-card/90 backdrop-blur-sm rounded-full px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {item.prepTime}m
                      </span>
                    )}
                  </div>
                  <div className="p-3 flex flex-col gap-2">
                    <p className="text-sm font-semibold text-foreground truncate">{item.name}</p>
                    {item.description && (
                      <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                        {item.description}
                      </p>
                    )}
                    <div className="flex items-center justify-between mt-auto">
                      <p className="text-sm font-bold text-hospitality-copper">
                        {format(item.price)}
                      </p>
                      <Button
                        size="sm"
                        onClick={() =>
                          addToCart({
                            menuItemId: item.id,
                            name: item.name,
                            price: item.price,
                            image: item.image,
                          })
                        }
                        className="h-8 px-3 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-medium cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </main>

      {/* Floating cart bar */}
      {cartCount > 0 && (
        <div className="fixed bottom-16 left-0 right-0 z-20 p-3 sm:p-4">
          <div className="max-w-2xl mx-auto">
            <Button
              onClick={() => setStep('cart')}
              className="w-full h-12 rounded-2xl bg-primary hover:bg-primary/90 text-white font-semibold cursor-pointer justify-between px-5"
            >
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-5 w-5" />
                <span>{cartCount} {cartCount === 1 ? 'item' : 'items'}</span>
              </div>
              <span className="font-bold">{format(cartTotal)}</span>
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}