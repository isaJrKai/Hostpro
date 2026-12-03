'use client'

import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useCustomerSession } from '@/store/customer-session'
import { useCurrency } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Clock,
  ChefHat,
  CheckCircle2,
  Heart,
  Star,
  Info,
  AlertCircle,
  RotateCcw,
} from 'lucide-react'
import { motion } from 'framer-motion'

interface ApiTrackItem {
  name: string
  quantity: number
  price: number
}

// Response of GET /api/orders/track?token=... — this order only.
interface ApiTrackResponse {
  orderNumber: string
  status: string
  type: string
  totalAmount: number
  createdAt: string
  items: ApiTrackItem[]
}

const STATUS_CONFIG: Record<string, {
  title: string
  message: string
  icon: React.ReactNode
  iconColor: string
  bg: string
  isDelayed?: (createdAt: string) => boolean
  delayedMessage?: string
}> = {
  PENDING: {
    title: 'Order Received',
    message: 'Your order has been received and will be confirmed shortly.',
    icon: <Clock className="h-10 w-10" />,
    iconColor: 'text-amber-600',
    bg: 'bg-amber-50 border-amber-200',
  },
  PREPARING: {
    title: 'Preparing Your Order',
    message: 'Estimated 15–20 min',
    icon: <ChefHat className="h-10 w-10" />,
    iconColor: 'text-blue-600',
    bg: 'bg-blue-50 border-blue-200',
    isDelayed: (createdAt) => {
      const mins = (Date.now() - new Date(createdAt).getTime()) / 60000
      return mins > 25
    },
    delayedMessage: "We're taking a little longer than expected. Thank you for your patience.",
  },
  READY: {
    title: 'Your Order is Ready!',
    message: 'Please collect from the counter.',
    icon: <CheckCircle2 className="h-10 w-10" />,
    iconColor: 'text-green-600',
    bg: 'bg-green-50 border-green-200',
  },
  SERVED: {
    title: 'Enjoy Your Meal!',
    message: 'We hope everything is to your liking.',
    icon: <Heart className="h-10 w-10" />,
    iconColor: 'text-rose-600',
    bg: 'bg-rose-50 border-rose-200',
  },
  COMPLETED: {
    title: 'Thank You for Visiting!',
    message: 'We hope you enjoyed your experience.',
    icon: <Star className="h-10 w-10" />,
    iconColor: 'text-amber-600',
    bg: 'bg-amber-50 border-amber-200',
  },
  CANCELLED: {
    title: 'Order Cancelled',
    message: 'This order was cancelled.',
    icon: <Info className="h-10 w-10" />,
    iconColor: 'text-gray-500',
    bg: 'bg-gray-50 border-gray-200',
  },
}

export function CustomerTracking() {
  const { venue, currentOrder, setCurrentOrder, reset, setStep } = useCustomerSession()
  const { format } = useCurrency()
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Poll only OUR order via its unguessable tracking token. This replaces
  // the old behaviour of polling the venue's last 5 orders (which could
  // stop finding our order once newer orders arrived, and exposed other
  // customers' order data to the browser).
  const { data: tracked, isLoading } = useQuery<ApiTrackResponse>({
    queryKey: ['customer-track-order', currentOrder?.trackingToken],
    queryFn: () =>
      fetch(`/api/orders/track?token=${encodeURIComponent(currentOrder!.trackingToken)}`).then((r) => {
        if (!r.ok) throw new Error('Failed to fetch order')
        return r.json()
      }),
    refetchInterval: 5000,
    enabled: !!currentOrder?.trackingToken,
  })

  useEffect(() => {
    if (!tracked || !currentOrder) return
    setCurrentOrder({
      ...currentOrder,
      orderNumber: tracked.orderNumber,
      status: tracked.status,
      items: tracked.items.map((i) => ({
        name: i.name,
        quantity: i.quantity,
        price: i.price,
      })),
      totalAmount: tracked.totalAmount,
      createdAt: tracked.createdAt,
    })
  }, [tracked, currentOrder, setCurrentOrder])

  if (!venue || !currentOrder) return null

  const order = currentOrder
  const config = STATUS_CONFIG[order.status] || STATUS_CONFIG.PENDING
  const isDelayed = config.isDelayed?.(order.createdAt) ?? false

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col pb-20">
        <header className="sticky top-0 z-20 bg-amber-500">
          <div className="flex items-center h-14 px-4 max-w-lg mx-auto w-full">
            <h1 className="text-lg font-bold text-white">Your Order</h1>
          </div>
        </header>
        <main className="flex-1 flex items-center justify-center p-4">
          <Skeleton className="h-48 w-full max-w-sm rounded-2xl" />
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col pb-6">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-amber-500">
        <div className="flex items-center h-14 px-4 max-w-lg mx-auto w-full">
          <h1 className="text-lg font-bold text-white">Your Order</h1>
        </div>
      </header>

      <main className="flex-1 max-w-lg mx-auto w-full px-4 py-6 space-y-5">
        {/* Order number */}
        <div className="text-center">
          <p className="text-sm text-gray-400">Order</p>
          <p className="text-3xl font-bold tracking-tight text-gray-800">{order.orderNumber}</p>
        </div>

        {/* Status card */}
        <motion.div
          key={order.status}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className={`rounded-2xl border p-8 ${config.bg}`}
        >
          <div className="flex flex-col items-center text-center gap-3">
            <div className={config.iconColor}>
              {config.icon}
            </div>
            <h2 className="text-xl font-bold text-gray-800">{config.title}</h2>
            <p className="text-sm text-gray-500 max-w-xs">{config.message}</p>
            {isDelayed && config.delayedMessage && (
              <div className="flex items-center gap-2 mt-1 text-sm text-amber-600">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {config.delayedMessage}
              </div>
            )}
          </div>
        </motion.div>

        {/* Order items summary */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-4 py-3">
            <h3 className="text-sm font-bold text-gray-800">Order Summary</h3>
          </div>
          <div className="px-4 pb-3 space-y-3">
            {order.items.map((item, idx) => (
              <div key={idx} className="flex items-center justify-between">
                <span className="text-sm text-gray-600">
                  <span className="text-gray-400">{item.quantity}x</span>{' '}
                  {item.name}
                </span>
                <span className="text-sm font-medium text-gray-800">
                  {format(item.price * item.quantity)}
                </span>
              </div>
            ))}
            <Separator />
            <div className="flex items-center justify-between pt-1">
              <span className="font-bold text-gray-800">Total</span>
              <span className="text-xl font-bold text-red-500">
                {format(order.totalAmount)}
              </span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-3 pt-2">
          <Button
            onClick={() => {
              reset()
              setStep('menu')
            }}
            className="w-full h-12 rounded-2xl bg-red-500 hover:bg-red-600 text-white font-bold cursor-pointer"
          >
            <RotateCcw className="h-4 w-4 mr-2" />
            Place Another Order
          </Button>
          <Button
            variant="outline"
            onClick={() => setStep('landing')}
            className="w-full h-11 rounded-2xl border-amber-200 text-amber-700 font-medium cursor-pointer"
          >
            Back to Home
          </Button>
        </div>
      </main>
    </div>
  )
}