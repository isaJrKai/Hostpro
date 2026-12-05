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
  MapPin,
  Plus,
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
  const { venue, addToCart, reset } = useCustomerSession()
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

  const displayItems = useMemo(() => {
    if (!activeCategory) return availableItems
    return availableItems.filter(
      (item) => item.category?.type === activeCategory
    )
  }, [availableItems, activeCategory])

  if (!venue) return null

  return (
    <div className="min-h-screen bg-[#F7F4EF] flex flex-col pb-20">
      {/* Guest menu header */}
      <header className="sticky top-0 z-20 bg-[#70283D]">
        <div className="flex items-center h-14 px-4 max-w-lg mx-auto w-full">
          <Button
            variant="ghost"
            size="icon"
            className="h-10 w-10 -ml-2 text-white hover:bg-[#552031]"
            onClick={reset}
          >
            <ArrowLeft className="h-5 w-5" />
            <span className="sr-only">Back</span>
          </Button>
          <h1 className="text-lg font-bold text-white ml-2 truncate">{venue.name}</h1>
        </div>
      </header>

      <main className="flex-1 max-w-lg mx-auto w-full">
        {/* Greeting */}
        <div className="bg-[#70283D] px-4 pb-6 pt-2">
          <p className="text-white/90 text-sm">Welcome to</p>
          <h2 className="text-2xl font-bold text-white">{venue.name}</h2>
        </div>

        {/* Category horizontal scroll */}
        <div className="px-4 -mt-4">
          <div className="bg-white rounded-lg  p-3">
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
                      ? 'bg-[#70283D] text-white'
                      : 'bg-[#F2E8E9] text-[#70283D]'
                  }`}
                >
                  <UtensilsCrossed className="h-5 w-5" />
                </div>
                <span className="text-[11px] font-medium text-[#6C625F]">All</span>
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
                        ? 'bg-[#70283D] text-white'
                        : 'bg-[#F2E8E9] text-[#70283D]'
                    }`}
                  >
                    <cat.icon className="h-5 w-5" />
                  </div>
                  <span className="text-[11px] font-medium text-[#6C625F]">
                    {cat.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Full menu or selected category */}
        <div className="mt-6 px-4 pb-4">
          <h3 className="text-base font-bold text-[#3B3034] mb-3">
            {activeCategory
              ? CATEGORIES.find((c) => c.type === activeCategory)?.label ?? 'Items'
              : 'Menu'}
          </h3>

          {isLoading ? (
            <div className="grid grid-cols-2 gap-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="bg-white rounded-lg overflow-hidden ">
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
              <UtensilsCrossed className="h-12 w-12 text-[#B9AAA4] mx-auto mb-3" />
              <p className="text-[#8C7E82]">No items available</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {displayItems.map((item) => (
                <div
                  key={item.id}
                  className="bg-white rounded-lg overflow-hidden  border border-[#E3D8D2]"
                >
                  <div className="relative h-28 bg-[#F1EBE6]">
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center bg-[#F2E8E9]">
                        <UtensilsCrossed className="h-8 w-8 text-[#B99AA1]" />
                      </div>
                    )}
                    {item.prepTime > 0 && (
                      <span className="absolute bottom-2 left-2 bg-white/90 backdrop-blur-sm rounded-full px-2 py-0.5 text-[10px] font-medium text-[#71666A]">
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
                      className="absolute top-2 right-2 h-8 w-8 rounded-full bg-[#70283D] text-white flex items-center justify-center shadow-md hover:bg-[#552031] transition-colors cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="p-3">
                    <p className="text-sm font-semibold text-[#3B3034] truncate">{item.name}</p>
                    {item.description && (
                      <p className="text-xs text-[#8C7E82] line-clamp-2 mt-0.5 leading-relaxed">
                        {item.description}
                      </p>
                    )}
                    <p className="text-sm font-bold text-[#70283D] mt-1.5">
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
            className="w-full h-12 rounded-lg border-[#D9C9C2] text-[#67283B] font-medium justify-start gap-3 cursor-pointer"
          >
            <MapPin className="h-5 w-5" />
            Table Info
          </Button>
        </div>
      </main>
    </div>
  )
}