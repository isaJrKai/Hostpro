'use client';

import { useEffect, useState, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  UtensilsCrossed,
  Clock,
  Loader2,
  Sparkles,
  ArrowLeft,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNavigation } from '@/store/navigation';
import { apiFetch } from '@/lib/api-client';

interface ReadyOrderItem {
  name: string;
  quantity: number;
  notes?: string;
  image?: string | null;
  menuItem: {
    id: string;
    name: string;
    price: number;
    prepTime: number;
  };
}

interface ReadyOrder {
  id: string;
  orderNumber: string;
  status: string;
  type: string;
  tableId: string | null;
  totalAmount: number;
  createdAt: string;
  updatedAt: string;
  table: { id: string; name: string; location: string } | null;
  items: ReadyOrderItem[];
}

interface HotelSettings {
  hotelName: string;
  tagline: string;
  currency: string;
  currencySymbol: string;
  timezone: string;
  defaultPrepTime: number;
}

function useAnimatedProgress(createdAt: string, estimatedMinutes: number) {
  const [progress, setProgress] = useState(0);
  const startMs = useRef(Date.now() - new Date(createdAt).getTime());
  const estimatedMs = estimatedMinutes * 60 * 1000;

  useEffect(() => {
    const update = () => {
      const elapsed = Date.now() - startMs.current;
      const pct = Math.min((elapsed / estimatedMs) * 100, 98);
      setProgress(pct);
    };
    update();
    const interval = setInterval(update, 2000);
    return () => clearInterval(interval);
  }, [createdAt, estimatedMs]);

  return progress;
}

function getEstimatedWait(order: ReadyOrder): number {
  if (order.items.length > 0) {
    const maxPrep = Math.max(
      ...order.items.map((item) => item.menuItem?.prepTime ?? 15)
    );
    const elapsedMin = (Date.now() - new Date(order.createdAt).getTime()) / 60000;
    const remaining = Math.max(Math.ceil(maxPrep - elapsedMin), 1);
    return remaining;
  }
  return 15;
}

function formatCountdown(minutes: number): string {
  if (minutes >= 60) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${h}h ${m}m`;
  }
  return `~${minutes} min`;
}

export default function CustomerDisplayPage() {
  const { data: settings } = useQuery<HotelSettings>({
    queryKey: ['settings'],
    queryFn: () => apiFetch('/api/settings').then((r) => { if (!r.ok) throw new Error('Failed to load venue settings'); return r.json() }),
    refetchInterval: 30000,
  });

  const { data: orders = [], isLoading, isError } = useQuery<ReadyOrder[]>({
    queryKey: ['customer-ready-order'],
    queryFn: () =>
      apiFetch('/api/orders?status=READY&limit=1').then((r) => r.json()),
    refetchInterval: 10000,
  });

  const order = orders.length > 0 ? orders[0] : null;
  const estimatedWait = order ? getEstimatedWait(order) : 0;
  // Always call the hook unconditionally — pass fallback values when no order
  const progress = useAnimatedProgress(
    order?.createdAt ?? new Date().toISOString(),
    settings?.defaultPrepTime ?? 20
  );

  if (isError) return <div className="flex h-screen items-center justify-center bg-background text-muted-foreground">Please check back shortly...</div>

  const hotelName = settings?.hotelName ?? 'HostPro';
  const tagline = settings?.tagline ?? 'East Africa\'s Premier Hotel & Restaurant';

  return (
    <div className="fixed inset-0 bg-zinc-950 flex flex-col items-center justify-center overflow-hidden">
      {/* Exit button */}
      <Button
        variant="ghost"
        size="sm"
        className="absolute top-3 right-3 z-50 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
        onClick={() => useNavigation.getState().setCurrentPage('dashboard')}
        aria-label="Back to workspace"
      >
        <ArrowLeft className="h-4 w-4 mr-1" />
        Back to workspace
      </Button>
      {/* Background animated gradient */}
      <motion.div
        className="absolute inset-0 pointer-events-none"
        animate={{
          background: [
            'radial-gradient(ellipse at 50% 50%, rgba(16, 185, 129, 0.08) 0%, transparent 70%)',
            'radial-gradient(ellipse at 30% 60%, rgba(16, 185, 129, 0.12) 0%, transparent 70%)',
            'radial-gradient(ellipse at 70% 40%, rgba(16, 185, 129, 0.08) 0%, transparent 70%)',
            'radial-gradient(ellipse at 50% 50%, rgba(16, 185, 129, 0.08) 0%, transparent 70%)',
          ],
        }}
        transition={{ repeat: Infinity, duration: 8, ease: 'easeInOut' }}
      />

      {/* Floating sparkles */}
      {[...Array(6)].map((_, i) => (
        <motion.div
          key={i}
          className="absolute text-green-500/20 pointer-events-none"
          style={{
            left: `${15 + i * 14}%`,
            top: `${20 + (i % 3) * 25}%`,
          }}
          animate={{
            y: [0, -20, 0],
            opacity: [0.15, 0.4, 0.15],
            scale: [1, 1.2, 1],
          }}
          transition={{
            repeat: Infinity,
            duration: 3 + i * 0.5,
            delay: i * 0.4,
            ease: 'easeInOut',
          }}
        >
          <Sparkles className="h-8 w-8" />
        </motion.div>
      ))}

      <div className="relative z-10 w-full max-w-3xl mx-auto px-6 flex flex-col items-center">
        {/* Hotel branding */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="text-center mb-8"
        >
          <h1 className="text-3xl md:text-4xl font-bold text-zinc-100 tracking-wide">
            {hotelName}
          </h1>
          <p className="text-zinc-500 mt-1 text-base">{tagline}</p>
        </motion.div>

        <AnimatePresence mode="wait">
          {isLoading ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center gap-6 py-20"
            >
              <Loader2 className="h-16 w-16 text-zinc-600 animate-spin" />
              <p className="text-xl text-zinc-500">Loading...</p>
            </motion.div>
          ) : order ? (
            <motion.div
              key={order.id}
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 300, damping: 25 }}
              className="w-full"
            >
              <Card className="bg-zinc-900/80 border-green-500/30 border-2 backdrop-blur-sm shadow-2xl shadow-green-500/5">
                <CardContent className="p-8 md:p-12 space-y-8">
                  {/* Main status message */}
                  <div className="text-center space-y-4">
                    <motion.div
                      animate={{ scale: [1, 1.05, 1] }}
                      transition={{ repeat: Infinity, duration: 2, ease: 'easeInOut' }}
                      className="inline-flex items-center justify-center h-24 w-24 rounded-full bg-green-500/15 border-2 border-green-500/30 mb-2"
                    >
                      <UtensilsCrossed className="h-12 w-12 text-green-400" />
                    </motion.div>

                    <h2 className="text-3xl md:text-4xl font-bold text-zinc-100 leading-tight">
                      Your order is being prepared
                    </h2>

                    <Badge className="bg-green-500/20 text-green-300 border-green-500/30 px-4 py-1.5 text-lg border">
                      {order.orderNumber}
                    </Badge>

                    {order.table && (
                      <p className="text-lg text-zinc-400">
                        Table: <span className="text-zinc-200 font-semibold">{order.table.name}</span>
                      </p>
                    )}
                  </div>

                  {/* Progress section */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between text-zinc-400">
                      <span className="text-sm uppercase tracking-wider font-medium">
                        Preparation Progress
                      </span>
                      <span className="text-sm">{Math.round(progress)}%</span>
                    </div>

                    <div className="relative h-4 w-full rounded-full bg-zinc-800 overflow-hidden">
                      <motion.div
                        className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-green-600 to-emerald-400"
                        initial={{ width: '0%' }}
                        animate={{ width: `${progress}%` }}
                        transition={{ duration: 1.5, ease: 'easeOut' }}
                      />
                      <motion.div
                        className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-green-600 to-emerald-400"
                        style={{ width: `${progress}%` }}
                        animate={{
                          opacity: [0.6, 1, 0.6],
                        }}
                        transition={{
                          repeat: Infinity,
                          duration: 1.5,
                          ease: 'easeInOut',
                        }}
                      />
                    </div>
                  </div>

                  {/* Estimated wait */}
                  <motion.div
                    animate={{ opacity: [0.7, 1, 0.7] }}
                    transition={{ repeat: Infinity, duration: 2.5, ease: 'easeInOut' }}
                    className="flex items-center justify-center gap-3 text-xl text-zinc-300"
                  >
                    <Clock className="h-7 w-7 text-green-400" />
                    <span className="font-semibold">
                      Estimated wait: {formatCountdown(estimatedWait)}
                    </span>
                  </motion.div>

                  {/* Items list */}
                  {order.items.length > 0 && (
                    <div className="space-y-3">
                      <h3 className="text-sm uppercase tracking-wider font-medium text-zinc-500 text-center">
                        Order Items
                      </h3>
                      <div className="bg-zinc-800/50 rounded-xl p-4 space-y-3 max-h-64 overflow-y-auto custom-scrollbar">
                        {order.items.map((item, idx) => (
                          <motion.div
                            key={idx}
                            initial={{ opacity: 0, x: -15 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: idx * 0.1 }}
                            className="flex items-center gap-3"
                          >
                            {item.image ? (
                              <img src={item.image} alt={item.name} className="h-10 w-10 rounded-full object-cover shrink-0" />
                            ) : (
                              <span className="flex items-center justify-center bg-green-500/15 text-green-300 rounded-full min-w-[2.5rem] h-10 text-lg font-bold px-2 shrink-0">
                                {item.quantity}×
                              </span>
                            )}
                            <span className="text-lg text-zinc-200 font-medium flex-1">
                              {item.name}
                            </span>
                            {item.quantity > 1 && !item.image && (
                              <span className="text-sm text-zinc-400">×{item.quantity}</span>
                            )}
                            {item.notes && (
                              <span className="text-sm text-amber-400/70 italic max-w-[200px] text-right truncate">
                                {item.notes}
                              </span>
                            )}
                          </motion.div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          ) : (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="text-center space-y-6 py-16"
            >
              <div className="inline-flex items-center justify-center h-28 w-28 rounded-full bg-zinc-800/50 border border-zinc-700/50">
                <UtensilsCrossed className="h-14 w-14 text-zinc-600" />
              </div>
              <div className="space-y-2">
                <h2 className="text-3xl font-bold text-zinc-300">
                  No orders to display
                </h2>
                <p className="text-lg text-zinc-500">
                  Waiting for the next order...
                </p>
              </div>
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 3, ease: 'linear' }}
                className="inline-block"
              >
                <Loader2 className="h-8 w-8 text-zinc-600" />
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Footer timestamp */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1 }}
          className="mt-8 text-center"
        >
          <LiveClock />
          <p className="text-xs text-zinc-600 mt-1">
            Display refreshes automatically
          </p>
        </motion.div>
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

function LiveClock() {
  const [time, setTime] = useState('');

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setTime(
        now.toLocaleTimeString('en-KE', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        })
      );
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex items-center justify-center gap-2 text-zinc-500">
      <div className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
      <span className="text-sm font-mono">{time}</span>
    </div>
  );
}