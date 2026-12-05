'use client';

import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Clock,
  ChefHat,
  CheckCircle2,
  UtensilsCrossed,
  Bell,
  AlertTriangle,
  ArrowLeft,
} from 'lucide-react';
import { useNavigation } from '@/store/navigation';
import { useAuth } from '@/store/auth';
import { apiFetch } from '@/lib/api-client';

interface KitchenOrderItem {
  name: string;
  quantity: number;
  notes?: string;
}

interface KitchenOrder {
  id: string;
  orderNumber: string;
  tableName: string;
  type: string;
  status: string;
  items: KitchenOrderItem[];
  createdAt: string;
}

const STATUS_CONFIG = {
  PENDING: {
    label: 'Pending',
    color: 'amber',
    borderColor: 'border-amber-500/60',
    bgColor: 'bg-amber-950/40',
    headerBg: 'bg-amber-600',
    badgeBg: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    buttonLabel: 'Start Preparing',
    buttonClass:
      'bg-amber-600 hover:bg-amber-500 text-white text-lg font-bold h-14 px-6',
    icon: Bell,
    nextStatus: 'PREPARING' as const,
  },
  PREPARING: {
    label: 'Preparing',
    color: 'blue',
    borderColor: 'border-blue-500/60',
    bgColor: 'bg-blue-950/40',
    headerBg: 'bg-blue-600',
    badgeBg: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
    buttonLabel: 'Mark Ready',
    buttonClass:
      'bg-blue-600 hover:bg-blue-500 text-white text-lg font-bold h-14 px-6',
    icon: ChefHat,
    nextStatus: 'READY' as const,
  },
  READY: {
    label: 'Ready',
    color: 'green',
    borderColor: 'border-green-500/60',
    bgColor: 'bg-green-950/40',
    headerBg: 'bg-primary',
    badgeBg: 'bg-green-500/20 text-green-300 border-green-500/30',
    buttonLabel: 'Mark Served',
    buttonClass:
      'bg-primary hover:bg-primary/90 text-primary-foreground text-lg font-bold h-14 px-6',
    icon: CheckCircle2,
    nextStatus: 'SERVED' as const,
  },
} as const;

function useElapsedTime(createdAt: string) {
  const [seconds, setSeconds] = useState(0);
  const startMs = useRef(Date.now() - new Date(createdAt).getTime());

  useEffect(() => {
    setSeconds(Math.floor((Date.now() - startMs.current) / 1000));
    const interval = setInterval(() => {
      setSeconds(Math.floor((Date.now() - startMs.current) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, [createdAt]);

  return seconds;
}

function formatElapsed(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  const h = Math.floor(m / 60);
  if (h > 0) {
    return `${h}h ${m % 60}m ${s}s`;
  }
  return `${m}m ${s}s`;
}

function ElapsedTimer({ createdAt }: { createdAt: string }) {
  const seconds = useElapsedTime(createdAt);
  const isUrgent = seconds > 900; // 15 minutes

  return (
    <div
      className={`flex items-center gap-2 text-xl font-mono font-bold ${
        isUrgent ? 'text-red-400 animate-pulse' : 'text-zinc-300'
      }`}
    >
      <Clock className="h-6 w-6" />
      {formatElapsed(seconds)}
      {isUrgent && <AlertTriangle className="h-5 w-5 text-red-400" />}
    </div>
  );
}

function OrderCard({
  order,
}: {
  order: KitchenOrder;
}) {
  const queryClient = useQueryClient();
  const config = STATUS_CONFIG[order.status as keyof typeof STATUS_CONFIG];

  const updateStatus = useMutation({
    mutationFn: (status: string) =>
      apiFetch(`/api/orders/${order.id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      }).then((r) => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] });
    },
  });

  const totalItems = order.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.9, y: 20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.9, x: 100 }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
    >
      <Card
        className={`${config.bgColor} ${config.borderColor} border-2 shadow-lg backdrop-blur-sm`}
      >
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <config.icon className="h-7 w-7 text-zinc-300" />
              <CardTitle className="text-2xl font-bold text-zinc-100">
                {order.orderNumber}
              </CardTitle>
            </div>
            <Badge className={`${config.badgeBg} text-sm px-3 py-1 border`}>
              {config.label}
            </Badge>
          </div>
          <div className="flex items-center justify-between mt-2">
            <div className="flex items-center gap-2 text-lg text-zinc-400">
              <UtensilsCrossed className="h-5 w-5" />
              {order.tableName}
            </div>
            <span className="text-sm text-zinc-500">{order.type.replace('_', ' ')}</span>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="space-y-2">
            {order.items.map((item, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.05 }}
                className="flex items-start gap-3"
              >
                <span className="flex items-center justify-center bg-zinc-700 text-zinc-100 rounded-full min-w-[2.25rem] h-9 text-lg font-bold px-2">
                  {item.quantity}×
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-lg font-semibold text-zinc-100">{item.name}</p>
                  {item.notes && (
                    <p className="text-sm text-amber-400/80 mt-0.5 italic">
                      📝 {item.notes}
                    </p>
                  )}
                </div>
              </motion.div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-zinc-700/50">
            <div className="text-zinc-400 text-sm">
              {totalItems} {totalItems === 1 ? 'item' : 'items'} total
            </div>
            <ElapsedTimer createdAt={order.createdAt} />
          </div>

          <Button
            className={`w-full ${config.buttonClass}`}
            size="lg"
            onClick={() => updateStatus.mutate(config.nextStatus)}
            disabled={updateStatus.isPending}
          >
            {updateStatus.isPending ? (
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                className="h-6 w-6 border-2 border-current border-t-transparent rounded-full"
              />
            ) : (
              <>
                <config.icon className="h-6 w-6" />
                {config.buttonLabel}
              </>
            )}
          </Button>
        </CardContent>
      </Card>
    </motion.div>
  );
}

export default function KitchenDisplayPage() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const [newOrderFlash, setNewOrderFlash] = useState(false);
  const flashTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const { data: orders = [], isLoading, isError } = useQuery<KitchenOrder[]>({
    queryKey: ['kitchen-orders'],
    queryFn: () => apiFetch('/api/orders/kitchen').then((r) => r.json()),
    refetchInterval: 5000,
  });

  // Detect new orders using a stable ref to track previous IDs
  const previousIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const currentIds = new Set(orders.map((o) => o.id));
    const prev = previousIdsRef.current;
    const hasNew =
      orders.length > 0 &&
      prev.size > 0 &&
      (currentIds.size > prev.size ||
        [...currentIds].some((id) => !prev.has(id)));

    if (hasNew) {
      // Use async callback to avoid synchronous setState in effect
      setTimeout(() => {
        setNewOrderFlash(true);
        if (flashTimeoutRef.current) clearTimeout(flashTimeoutRef.current);
        flashTimeoutRef.current = setTimeout(() => setNewOrderFlash(false), 2000);
      }, 0);
    }

    previousIdsRef.current = currentIds;
  }, [orders]);

  const pendingOrders = orders.filter((o) => o.status === 'PENDING');
  const preparingOrders = orders.filter((o) => o.status === 'PREPARING');
  const readyOrders = orders.filter((o) => o.status === 'READY');

  const columns: { key: string; title: string; orders: KitchenOrder[] }[] = [
    { key: 'pending', title: 'Pending', orders: pendingOrders },
    { key: 'preparing', title: 'Preparing', orders: preparingOrders },
    { key: 'ready', title: 'Ready', orders: readyOrders },
  ];

  if (isError) return <div className="flex h-screen items-center justify-center bg-gray-950 text-gray-400 text-lg">Unable to load orders. Retrying...</div>

  if (isLoading) {
    return (
      <div className="fixed inset-0 bg-zinc-950 flex items-center justify-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
          className="h-12 w-12 border-4 border-amber-500 border-t-transparent rounded-full"
        />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-zinc-950 overflow-hidden">
      {/* Flash overlay for new orders */}
      <AnimatePresence>
        {newOrderFlash && (
          <motion.div
            initial={{ opacity: 0.7 }}
            animate={{ opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 2 }}
            className="fixed inset-0 bg-amber-500/30 pointer-events-none z-50"
          />
        )}
      </AnimatePresence>

      {/* Header */}
      <header className="bg-zinc-900 border-b border-zinc-800 px-6 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <ChefHat className="h-8 w-8 text-amber-500" />
          <h1 className="text-2xl font-bold text-zinc-100 tracking-wide">
            Kitchen Display
          </h1>
        </div>
        <div className="flex items-center gap-4">
{session?.role !== 'KITCHEN' && (
            <Button
              variant="ghost"
              size="sm"
              className="text-zinc-400 hover:text-zinc-100 gap-1.5"
              onClick={() => useNavigation.getState().setCurrentPage('dashboard')}
              aria-label="Back to workspace"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to workspace
            </Button>
          )}
          <div className="flex items-center gap-2 text-zinc-400">
            <motion.div
              animate={{ opacity: [0.3, 1, 0.3] }}
              transition={{ repeat: Infinity, duration: 2 }}
              className="h-3 w-3 rounded-full bg-green-500"
            />
            <span className="text-sm">LIVE</span>
          </div>
          <div className="text-zinc-500 text-sm">
            Auto-refresh: 5s
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="text-zinc-400 hover:text-zinc-100"
            onClick={() => queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] })}
          >
            Refresh Now
          </Button>
        </div>
      </header>

      {/* Column summary badges */}
      <div className="bg-zinc-900/80 border-b border-zinc-800 px-6 py-2 flex items-center gap-4">
        <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/30 px-3 py-1 text-sm">
          {pendingOrders.length} Pending
        </Badge>
        <Badge className="bg-blue-500/20 text-blue-300 border-blue-500/30 px-3 py-1 text-sm">
          {preparingOrders.length} Preparing
        </Badge>
        <Badge className="bg-green-500/20 text-green-300 border-green-500/30 px-3 py-1 text-sm">
          {readyOrders.length} Ready
        </Badge>
        <span className="text-zinc-600 text-sm ml-auto">
          {orders.length} active order{orders.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Order columns */}
      <div className="flex-1 overflow-hidden grid grid-cols-1 md:grid-cols-3 gap-4 p-4">
        {columns.map((col) => (
          <div
            key={col.key}
            className="flex flex-col overflow-hidden"
          >
            <div
              className={`text-center py-3 rounded-lg mb-3 ${
                col.key === 'pending'
                  ? 'bg-amber-900/30 text-amber-400'
                  : col.key === 'preparing'
                  ? 'bg-blue-900/30 text-blue-400'
                  : 'bg-green-900/30 text-green-400'
              }`}
            >
              <h2 className="text-xl font-bold tracking-wide uppercase">
                {col.title}
              </h2>
              <p className="text-sm opacity-70 mt-0.5">{col.orders.length} order{col.orders.length !== 1 ? 's' : ''}</p>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-1 custom-scrollbar">
              <AnimatePresence mode="popLayout">
                {col.orders.length === 0 ? (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex flex-col items-center justify-center h-40 text-zinc-600"
                  >
                    <div className="h-16 w-16 rounded-full bg-zinc-800/50 flex items-center justify-center mb-3">
                      {col.key === 'pending' ? (
                        <Bell className="h-8 w-8" />
                      ) : col.key === 'preparing' ? (
                        <ChefHat className="h-8 w-8" />
                      ) : (
                        <CheckCircle2 className="h-8 w-8" />
                      )}
                    </div>
                    <p className="text-sm">No {col.title.toLowerCase()} orders</p>
                  </motion.div>
                ) : (
                  col.orders.map((order) => (
                    <OrderCard key={order.id} order={order} />
                  ))
                )}
              </AnimatePresence>
            </div>
          </div>
        ))}
      </div>

      {/* Scrollbar styles */}
      <style jsx global>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.1);
          border-radius: 3px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.2);
        }
      `}</style>
    </div>
  );
}