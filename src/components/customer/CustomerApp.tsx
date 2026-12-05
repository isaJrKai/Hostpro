'use client'

import { useCustomerSession } from '@/store/customer-session'
import { VenueEntry } from './VenueEntry'
import { VenueLanding } from './VenueLanding'
import { CustomerMenu } from './CustomerMenu'
import { CustomerCart } from './CustomerCart'
import { CustomerTracking } from './CustomerTracking'
import { House, UtensilsCrossed, ShoppingBag, User } from 'lucide-react'

function getActiveNav(step: string | null): string {
  switch (step) {
    case 'menu':
    case 'cart':
      return 'menu'
    case 'tracking':
    case 'payment':
      return 'orders'
    default:
      return 'home'
  }
}

function BottomNav() {
  const { step, setStep, venue } = useCustomerSession()
  if (!venue) return null

  const active = getActiveNav(step)

  const items = [
    { id: 'home', label: 'Home', icon: House },
    { id: 'menu', label: 'Menu', icon: UtensilsCrossed },
    { id: 'orders', label: 'Orders', icon: ShoppingBag },
    { id: 'profile', label: 'Account', icon: User },
  ]

  const handleNav = (id: string) => {
    switch (id) {
      case 'home':
        setStep('landing')
        break
      case 'menu':
        setStep('menu')
        break
      case 'orders':
        // Only go to tracking if there's a current order, otherwise go to menu
        setStep('menu')
        break
      case 'profile':
        // For now, no profile page — stay on current
        break
    }
  }

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-30 bg-primary safe-area-bottom">
      <div className="max-w-lg mx-auto flex">
        {items.map((item) => {
          const isActive = active === item.id
          const Icon = item.icon
          return (
            <button
              key={item.id}
              onClick={() => handleNav(item.id)}
              className="flex-1 flex flex-col items-center gap-0.5 py-2.5 cursor-pointer transition-colors"
            >
              <div
                className={`flex items-center justify-center rounded-full px-4 py-1 transition-colors ${
                  isActive ? 'bg-white/20' : ''
                }`}
              >
                <Icon className={`h-5 w-5 ${isActive ? 'text-white' : 'text-white/60'}`} />
              </div>
              <span
                className={`text-[10px] font-medium ${
                  isActive ? 'text-white' : 'text-white/60'
                }`}
              >
                {item.label}
              </span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

export function CustomerApp({ initialVenueCode }: { initialVenueCode?: string }) {
  const { venue, step } = useCustomerSession()
  const requestedCode = initialVenueCode?.trim().toUpperCase()
  const activeCode = venue?.code?.trim().toUpperCase()

  // A Discover deep-link must not silently open a previously selected venue.
  if (requestedCode && requestedCode !== activeCode) return <VenueEntry initialCode={requestedCode} />
  if (!venue) return <VenueEntry initialCode={requestedCode} />

  return (
    <>
      <CustomerRouter step={step} />
      <BottomNav />
    </>
  )
}

function CustomerRouter({ step }: { step: string | null }) {
  switch (step) {
    case 'landing':
      return <VenueLanding />
    case 'menu':
      return <CustomerMenu />
    case 'cart':
      return <CustomerCart />
    case 'tracking':
    case 'payment':
      return <CustomerTracking />
    default:
      return <VenueLanding />
  }
}