import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface VenueInfo {
  id: string
  name: string
  type: string
  code: string
  currency: string
  logoUrl: string | null
  address: string | null
  phone: string | null
}

type CustomerStep = 'landing' | 'menu' | 'cart' | 'tracking' | 'payment'

interface SelectedItem {
  id: string
  name: string
  description: string | null
  price: number
  image: string | null
  prepTime: number
}

interface CustomerOrder {
  id: string
  trackingToken: string
  orderNumber: string
  status: string
  items: { name: string; quantity: number; price: number }[]
  totalAmount: number
  createdAt: string
}

interface CustomerSession {
  venue: VenueInfo | null
  step: CustomerStep
  cart: { menuItemId: string; name: string; price: number; quantity: number; image: string | null }[]
  tableId: string | null
  tableName: string | null
  currentOrder: CustomerOrder | null
  orderPollInterval: ReturnType<typeof setInterval> | null
  selectedItem: SelectedItem | null
}

interface CustomerSessionStore extends CustomerSession {
  setVenue: (venue: VenueInfo) => void
  setStep: (step: CustomerStep) => void
  setSelectedItem: (item: SelectedItem | null) => void
  addToCart: (item: { menuItemId: string; name: string; price: number; image: string | null }) => void
  updateCartQty: (menuItemId: string, delta: number) => void
  removeFromCart: (menuItemId: string) => void
  clearCart: () => void
  setTable: (id: string, name: string) => void
  setCurrentOrder: (order: CustomerOrder | null) => void
  reset: () => void
}

const initialState: CustomerSession = {
  venue: null,
  step: 'landing',
  cart: [],
  tableId: null,
  tableName: null,
  currentOrder: null,
  orderPollInterval: null,
  selectedItem: null,
}

export const useCustomerSession = create<CustomerSessionStore>()(
  persist(
    (set, get) => ({
      ...initialState,

      setVenue: (venue) => {
        const previous = get().venue
        if (previous?.code !== venue.code) {
          const interval = get().orderPollInterval
          if (interval) clearInterval(interval)
          set({
            venue,
            step: 'landing',
            cart: [],
            tableId: null,
            tableName: null,
            currentOrder: null,
            orderPollInterval: null,
            selectedItem: null,
          })
          return
        }
        set({ venue, step: 'landing' })
      },

      setStep: (step) => set({ step }),

      setSelectedItem: (item) => set({ selectedItem: item }),

      addToCart: (item) => {
        const cart = get().cart
        const existing = cart.find((c) => c.menuItemId === item.menuItemId)
        if (existing) {
          set({ cart: cart.map((c) => c.menuItemId === item.menuItemId ? { ...c, quantity: c.quantity + 1 } : c) })
        } else {
          set({ cart: [...cart, { ...item, quantity: 1 }] })
        }
      },

      updateCartQty: (menuItemId, delta) => {
        const cart = get().cart
          .map((c) => (c.menuItemId === menuItemId ? { ...c, quantity: c.quantity + delta } : c))
          .filter((c) => c.quantity > 0)
        set({ cart })
      },

      removeFromCart: (menuItemId) => set({ cart: get().cart.filter((c) => c.menuItemId !== menuItemId) }),

      clearCart: () => set({ cart: [], tableId: null, tableName: null }),

      setTable: (id, name) => set({ tableId: id, tableName: name }),

      setCurrentOrder: (order) => {
        if (get().orderPollInterval) clearInterval(get().orderPollInterval!)
        set({ currentOrder: order, step: order ? 'tracking' : 'landing' })
      },

      reset: () => {
        if (get().orderPollInterval) clearInterval(get().orderPollInterval!)
        set(initialState)
      },
    }),
    {
      name: 'hostpro-customer-session',
      partialize: (state) => ({
        venue: state.venue,
        step: state.step,
        cart: state.cart,
        tableId: state.tableId,
        tableName: state.tableName,
      }),
    }
  )
)