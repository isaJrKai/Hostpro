'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useCustomerSession } from '@/store/customer-session'
import { useCurrency } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  ArrowLeft,
  UtensilsCrossed,
  Wine,
  CakeSlice,
  Sparkles,
  Bell,
  MapPin,
  ChevronRight,
  Plus,
  Star,
} from 'lucide-react'
import { toast } from 'sonner'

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

const CATEGORIES = [
  { type: 'FOOD', label: 'Food', icon: UtensilsCrossed },
  { type: 'DRINK', label: 'Drinks', icon: Wine },
  { type: 'DESSERT', label: 'Desserts', icon: CakeSlice },
  { type: 'SPECIAL', label: 'Specials', icon: Sparkles },
]

export function VenueLanding() {
  const { venue, setStep, addToCart, reset } = useCustomerSession()
  const { format } = useCurrency()
  const [activeCategory, setActiveCategory] = useState<string | null>(null)

  const { data: items, isLoading } = useQuery<MenuItem[]>({
    queryKey: ['customer-home-menu', venue?.id],
    queryFn: () =>
      fetch(`/api/menu/items?businessId=${venue!.id}`).then((r) => {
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

  const featuredItems = useMemo(
    () => availableItems.slice(0, 6),
    [availableItems]
  )

  const displayItems = useMemo(() => {
    if (!activeCategory) return availableItems
    return availableItems.filter(
      (item) => item.category?.type === activeCategory
    )
  }, [availableItems, activeCategory])

  if (!venue) return null

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col pb-20">
      {/* Yellow Header */}
      <header className="sticky top-0 z-20 bg-amber-500">
        <div className="flex items-center h-14 px-4 max-w-lg mx-auto w-full">
          <Button
            variant="ghost"
            size="icon"
            className="h-10 w-10 -ml-2 text-white hover:bg-amber-600"
            onClick={reset}
          >
            <ArrowLeft className="h-5 w-5" />
            <span className="sr-only">Back</span>
          </Button>
          <h1 className="text-lg font-bold text-red-700 ml-2 truncate">{venue.name}</h1>
        </div>
      </header>

      <main className="flex-1 max-w-lg mx-auto w-full">
        {/* Greeting */}
        <div className="bg-amber-500 px-4 pb-6 pt-2">
          <p className="text-white/90 text-sm">Welcome to</p>
          <h2 className="text-2xl font-bold text-white">{venue.name}</h2>
        </div>

        {/* Category horizontal scroll */}
        <div className="px-4 -mt-4">
          <div className="bg-white rounded-2xl shadow-sm p-3">
            <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
              <button
                onClick={() => setActiveCategory(null)}
                className={`flex flex-col items-center gap-1.5 min-w-[64px] cursor-pointer ${
                  !activeCategory ? 'opacity-100' : 'opacity-60'
                }`}
              >
                <div
                  className={`h-12 w-12 rounded-full flex items-center justify-center transition-colors ${
                    !activeCategory
                      ? 'bg-red-500 text-white'
                      : 'bg-amber-50 text-red-500'
                  }`}
                >
                  <Star className="h-5 w-5" />
                </div>
                <span className="text-[11px] font-medium text-gray-700">All</span>
              </button>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.type}
                  onClick={() =>
                    setActiveCategory(activeCategory === cat.type ? null : cat.type)
                  }
                  className={`flex flex-col items-center gap-1.5 min-w-[64px] cursor-pointer ${
                    activeCategory === cat.type ? 'opacity-100' : 'opacity-60'
                  }`}
                >
                  <div
                    className={`h-12 w-12 rounded-full flex items-center justify-center transition-colors ${
                      activeCategory === cat.type
                        ? 'bg-red-500 text-white'
                        : 'bg-amber-50 text-red-500'
                    }`}
                  >
                    <cat.icon className="h-5 w-5" />
                  </div>
                  <span className="text-[11px] font-medium text-gray-700">
                    {cat.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Featured Section */}
        {!activeCategory && !isLoading && featuredItems.length > 0 && (
          <div className="mt-6">
            <div className="flex items-center justify-between px-4 mb-3">
              <h3 className="text-base font-bold text-gray-800">Featured</h3>
              <button
                onClick={() => setStep('menu')}
                className="text-sm text-red-500 font-medium flex items-center gap-0.5 cursor-pointer"
              >
                View All <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="flex gap-3 overflow-x-auto px-4 pb-2 no-scrollbar">
              {featuredItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    addToCart({
                      menuItemId: item.id,
                      name: item.name,
                      price: item.price,
                      image: item.image,
                    })
                    toast.success(`${item.name} added to cart`)
                  }}
                  className="min-w-[144px] max-w-[144px] bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-100 text-left cursor-pointer flex-shrink-0"
                >
                  <div className="relative h-24 bg-gray-100">
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center bg-amber-50">
                        <UtensilsCrossed className="h-6 w-6 text-amber-300" />
                      </div>
                    )}
                  </div>
                  <div className="p-2.5">
                    <p className="text-sm font-medium text-gray-800 truncate">{item.name}</p>
                    <p className="text-sm font-bold text-red-500 mt-0.5">
                      {format(item.price)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Items Grid / Popular Items */}
        <div className="mt-6 px-4 pb-4">
          <h3 className="text-base font-bold text-gray-800 mb-3">
            {activeCategory
              ? CATEGORIES.find((c) => c.type === activeCategory)?.label ?? 'Items'
              : 'Popular Items'}
          </h3>

          {isLoading ? (
            <div className="grid grid-cols-2 gap-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="bg-white rounded-2xl overflow-hidden shadow-sm">
                  <Skeleton className="h-28 w-full" />
                  <div className="p-3 space-y-2">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-4 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : displayItems.length === 0 ? (
            <div className="text-center py-12">
              <UtensilsCrossed className="h-12 w-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-400">No items available</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {displayItems.map((item) => (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-100"
                >
                  <div className="relative h-28 bg-gray-100">
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center bg-amber-50">
                        <UtensilsCrossed className="h-8 w-8 text-amber-300" />
                      </div>
                    )}
                    {item.prepTime > 0 && (
                      <span className="absolute bottom-2 left-2 bg-white/90 backdrop-blur-sm rounded-full px-2 py-0.5 text-[10px] font-medium text-gray-600">
                        {item.prepTime}m
                      </span>
                    )}
                    <button
                      onClick={() => {
                        addToCart({
                          menuItemId: item.id,
                          name: item.name,
                          price: item.price,
                          image: item.image,
                        })
                        toast.success(`${item.name} added`)
                      }}
                      className="absolute top-2 right-2 h-8 w-8 rounded-full bg-red-500 text-white flex items-center justify-center shadow-md hover:bg-red-600 transition-colors cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="p-3">
                    <p className="text-sm font-semibold text-gray-800 truncate">{item.name}</p>
                    {item.description && (
                      <p className="text-xs text-gray-400 line-clamp-2 mt-0.5 leading-relaxed">
                        {item.description}
                      </p>
                    )}
                    <p className="text-sm font-bold text-red-500 mt-1.5">
                      {format(item.price)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div className="px-4 pb-4 space-y-2">
          <Button
            variant="outline"
            onClick={() => {
              if (venue.address) {
                toast.info(venue.address)
              } else {
                toast.info('Ask your server for directions.')
              }
            }}
            className="w-full h-12 rounded-2xl border-amber-200 text-amber-700 font-medium justify-start gap-3 cursor-pointer"
          >
            <MapPin className="h-5 w-5" />
            Table Info
          </Button>
          <Button
            variant="outline"
            onClick={() => toast.success('Service requested! Someone will be with you shortly.')}
            className="w-full h-12 rounded-2xl border-amber-200 text-amber-700 font-medium justify-start gap-3 cursor-pointer"
          >
            <Bell className="h-5 w-5" />
            Request Service
          </Button>
        </div>
      </main>
    </div>
  )
}