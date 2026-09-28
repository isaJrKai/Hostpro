'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { motion, AnimatePresence } from 'framer-motion'
import {
  CalendarDays,
  Plus,
  LogIn,
  LogOut,
  XCircle,
  Mail,
  Phone,
  User,
  CreditCard,
  BedDouble,
} from 'lucide-react'
import { toast } from 'sonner'

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Card, CardContent } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { useCurrency } from '@/lib/format'
import { EmptyState } from '@/components/ui/empty-state'
import { apiFetch } from '@/lib/api-client'

// ─── Types ───────────────────────────────────────────────────────────────────

interface Reservation {
  id: string
  guestName: string
  guestEmail: string
  guestPhone: string
  roomId: string
  checkIn: string
  checkOut: string
  status: 'CONFIRMED' | 'CHECKED_IN' | 'CHECKED_OUT' | 'CANCELLED'
  adults: number
  children: number
  notes: string
  totalAmount: number
  room: {
    id: string
    number: string
    floor: number
    type: { name: string; basePrice: number }
  }
}

interface Room {
  id: string
  number: string
  floor: number
  status: string
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const STATUS_STYLES: Record<string, string> = {
  CONFIRMED: 'bg-blue-500/15 text-blue-700 border-blue-500/25',
  CHECKED_IN: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/25',
  CHECKED_OUT: 'bg-gray-500/15 text-gray-600 border-gray-500/25',
  CANCELLED: 'bg-red-500/15 text-red-700 border-red-500/25',
}

const STATUS_LABELS: Record<string, string> = {
  CONFIRMED: 'Confirmed',
  CHECKED_IN: 'Checked In',
  CHECKED_OUT: 'Checked Out',
  CANCELLED: 'Cancelled',
}

type ReservationStatus = Reservation['status']

function formatDate(dateStr: string): string {
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy')
  } catch {
    return dateStr
  }
}

// ─── Default form state ─────────────────────────────────────────────────────

const DEFAULT_FORM = {
  guestName: '',
  guestEmail: '',
  guestPhone: '',
  roomId: '',
  checkIn: '',
  checkOut: '',
  adults: 1,
  children: 0,
  notes: '',
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function ReservationsPage() {
  const queryClient = useQueryClient()
  const { format } = useCurrency()
  const [activeTab, setActiveTab] = useState<string>('all')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(DEFAULT_FORM)

  // Fetch reservations
  const {
    data: reservations = [],
    isLoading,
    isError,
  } = useQuery<Reservation[]>({
    queryKey: ['reservations'],
    queryFn: () => apiFetch('/api/rooms/reservations').then((r) => r.json()),
  })

  // Fetch available rooms for the new reservation form
  const { data: availableRooms = [] } = useQuery<Room[]>({
    queryKey: ['rooms', 'available'],
    queryFn: () => apiFetch('/api/rooms').then((r) => r.json()),
    select: (rooms) =>
      rooms.filter((r) => r.status === 'AVAILABLE'),
    enabled: dialogOpen,
  })

  // Create reservation
  const createMutation = useMutation({
    mutationFn: (payload: typeof DEFAULT_FORM) =>
      apiFetch('/api/rooms/reservations', {
        method: 'POST',
        body: JSON.stringify(payload),
      }).then((r) => {
        if (!r.ok) throw new Error('Failed to create reservation')
        return r.json()
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reservations'] })
      queryClient.invalidateQueries({ queryKey: ['rooms'] })
      toast.success('Reservation created successfully')
      setDialogOpen(false)
      setForm(DEFAULT_FORM)
    },
    onError: () => {
      toast.error('Failed to create reservation')
    },
  })

  // Update reservation status
  const updateStatusMutation = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string
      status: ReservationStatus
    }) =>
      apiFetch(`/api/rooms/reservations/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      }).then((r) => {
        if (!r.ok) throw new Error('Failed to update reservation')
        return r.json()
      }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['reservations'] })
      queryClient.invalidateQueries({ queryKey: ['rooms'] })
      toast.success(
        `Reservation ${STATUS_LABELS[variables.status].toLowerCase()}`
      )
    },
    onError: () => {
      toast.error('Failed to update reservation')
    },
  })

  if (isError) return <div className="flex items-center justify-center py-16"><p className="text-destructive">Failed to load reservations</p></div>

  // ─── Derived ───────────────────────────────────────────────────────────────

  const filteredReservations =
    activeTab === 'all'
      ? reservations
      : reservations.filter((r) => r.status === activeTab)

  const statusCounts: Record<string, number> = {
    all: reservations.length,
    CONFIRMED: reservations.filter((r) => r.status === 'CONFIRMED').length,
    CHECKED_IN: reservations.filter((r) => r.status === 'CHECKED_IN').length,
    CHECKED_OUT: reservations.filter((r) => r.status === 'CHECKED_OUT').length,
    CANCELLED: reservations.filter((r) => r.status === 'CANCELLED').length,
  }

  const totalRevenue = reservations.reduce(
    (sum, r) => sum + (r.totalAmount ?? 0),
    0
  )

  // ─── Handlers ──────────────────────────────────────────────────────────────

  const handleCreate = () => {
    if (!form.guestName || !form.roomId || !form.checkIn || !form.checkOut) {
      toast.error('Please fill in all required fields')
      return
    }
    createMutation.mutate(form)
  }

  const handleStatusAction = (id: string, status: ReservationStatus) => {
    updateStatusMutation.mutate({ id, status })
  }

  const updateForm = (field: string, value: string | number) => {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <CalendarDays className="h-6 w-6" />
            Reservations
          </h1>
          <p className="text-muted-foreground mt-1">
            Manage guest reservations, check-ins, and check-outs
          </p>
        </div>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2">
              <Plus className="h-4 w-4" />
              New Reservation
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>New Reservation</DialogTitle>
            </DialogHeader>

            <div className="space-y-4 pt-2">
              {/* Guest Info */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                  Guest Information
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="guestName">
                      Full Name <span className="text-red-500">*</span>
                    </Label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="guestName"
                        placeholder="John Doe"
                        className="pl-9"
                        value={form.guestName}
                        onChange={(e) =>
                          updateForm('guestName', e.target.value)
                        }
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="guestEmail">Email</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="guestEmail"
                        type="email"
                        placeholder="john@example.com"
                        className="pl-9"
                        value={form.guestEmail}
                        onChange={(e) =>
                          updateForm('guestEmail', e.target.value)
                        }
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="guestPhone">Phone</Label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="guestPhone"
                        placeholder="+1 234 567 890"
                        className="pl-9"
                        value={form.guestPhone}
                        onChange={(e) =>
                          updateForm('guestPhone', e.target.value)
                        }
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Room & Dates */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                  Room & Dates
                </h3>
                <div className="space-y-1.5">
                  <Label htmlFor="roomSelect">
                    Room <span className="text-red-500">*</span>
                  </Label>
                  <Select
                    value={form.roomId}
                    onValueChange={(v) => updateForm('roomId', v)}
                  >
                    <SelectTrigger id="roomSelect">
                      <SelectValue placeholder="Select an available room" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableRooms.length === 0 ? (
                        <SelectItem value="none" disabled>
                          No available rooms
                        </SelectItem>
                      ) : (
                        availableRooms.map((room) => (
                          <SelectItem key={room.id} value={room.id}>
                            Room {room.number} — Floor {room.floor}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="checkIn">
                      Check-in <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      id="checkIn"
                      type="date"
                      value={form.checkIn}
                      onChange={(e) => updateForm('checkIn', e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="checkOut">
                      Check-out <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      id="checkOut"
                      type="date"
                      value={form.checkOut}
                      onChange={(e) => updateForm('checkOut', e.target.value)}
                    />
                  </div>
                </div>
              </div>

              {/* Guests */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                  Guests
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="adults">Adults</Label>
                    <Input
                      id="adults"
                      type="number"
                      min={1}
                      max={10}
                      value={form.adults}
                      onChange={(e) =>
                        updateForm('adults', Number(e.target.value))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="children">Children</Label>
                    <Input
                      id="children"
                      type="number"
                      min={0}
                      max={10}
                      value={form.children}
                      onChange={(e) =>
                        updateForm('children', Number(e.target.value))
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <Label htmlFor="notes">Notes</Label>
                <Textarea
                  id="notes"
                  placeholder="Special requests, preferences…"
                  rows={3}
                  value={form.notes}
                  onChange={(e) => updateForm('notes', e.target.value)}
                />
              </div>

              {/* Actions */}
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setDialogOpen(false)
                    setForm(DEFAULT_FORM)
                  }}
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleCreate}
                  disabled={createMutation.isPending}
                >
                  {createMutation.isPending ? 'Creating…' : 'Create Reservation'}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total</p>
                <p className="text-2xl font-bold">{statusCounts.all}</p>
              </div>
              <div className="rounded-lg bg-muted p-2.5">
                <CalendarDays className="h-4 w-4" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Confirmed</p>
                <p className="text-2xl font-bold text-blue-600">
                  {statusCounts.CONFIRMED}
                </p>
              </div>
              <div className="rounded-lg bg-blue-500/10 p-2.5">
                <BedDouble className="h-4 w-4 text-blue-600" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Checked In</p>
                <p className="text-2xl font-bold text-emerald-600">
                  {statusCounts.CHECKED_IN}
                </p>
              </div>
              <div className="rounded-lg bg-emerald-500/10 p-2.5">
                <LogIn className="h-4 w-4 text-emerald-600" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Revenue</p>
                <p className="text-2xl font-bold">{format(totalRevenue)}</p>
              </div>
              <div className="rounded-lg bg-muted p-2.5">
                <CreditCard className="h-4 w-4" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs & Table */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="flex-wrap h-auto gap-1">
          <TabsTrigger value="all">All ({statusCounts.all})</TabsTrigger>
          <TabsTrigger value="CONFIRMED">
            Confirmed ({statusCounts.CONFIRMED})
          </TabsTrigger>
          <TabsTrigger value="CHECKED_IN">
            Checked In ({statusCounts.CHECKED_IN})
          </TabsTrigger>
          <TabsTrigger value="CHECKED_OUT">
            Checked Out ({statusCounts.CHECKED_OUT})
          </TabsTrigger>
          <TabsTrigger value="CANCELLED">
            Cancelled ({statusCounts.CANCELLED})
          </TabsTrigger>
        </TabsList>

        <TabsContent value={activeTab} className="mt-4">
          <Card>
            <CardContent className="p-0">
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Guest</TableHead>
                      <TableHead>Room</TableHead>
                      <TableHead>Check-in</TableHead>
                      <TableHead>Check-out</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoading ? (
                      Array.from({ length: 6 }).map((_, i) => (
                        <TableRow key={i}>
                          {Array.from({ length: 7 }).map((_, j) => (
                            <TableCell key={j}>
                              <Skeleton className="h-4 w-20" />
                            </TableCell>
                          ))}
                        </TableRow>
                      ))
                    ) : filteredReservations.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="p-0">
                          <EmptyState icon={CalendarDays} title="No reservations found" description="Create a new reservation to get started." className="py-8" />
                        </TableCell>
                      </TableRow>
                    ) : (
                      <AnimatePresence>
                        {filteredReservations.map((res) => (
                          <motion.tr
                            key={res.id}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="border-b transition-colors hover:bg-muted/50"
                          >
                            <TableCell>
                              <div>
                                <p className="font-medium">{res.guestName}</p>
                                <p className="text-xs text-muted-foreground">
                                  {res.guestEmail || res.guestPhone}
                                </p>
                              </div>
                            </TableCell>
                            <TableCell>
                              <div>
                                <p className="font-medium">
                                  Room {res.room?.number ?? '—'}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {res.room?.type?.name ?? ''}
                                </p>
                              </div>
                            </TableCell>
                            <TableCell>
                              {formatDate(res.checkIn)}
                            </TableCell>
                            <TableCell>
                              {formatDate(res.checkOut)}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={STATUS_STYLES[res.status]}
                              >
                                {STATUS_LABELS[res.status]}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right font-medium">
                              {format(res.totalAmount ?? 0)}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1">
                                {res.status === 'CONFIRMED' && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="gap-1 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                                    onClick={() =>
                                      handleStatusAction(
                                        res.id,
                                        'CHECKED_IN'
                                      )
                                    }
                                    disabled={
                                      updateStatusMutation.isPending
                                    }
                                  >
                                    <LogIn className="h-3.5 w-3.5" />
                                    Check-in
                                  </Button>
                                )}
                                {res.status === 'CHECKED_IN' && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="gap-1 text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                                    onClick={() =>
                                      handleStatusAction(
                                        res.id,
                                        'CHECKED_OUT'
                                      )
                                    }
                                    disabled={
                                      updateStatusMutation.isPending
                                    }
                                  >
                                    <LogOut className="h-3.5 w-3.5" />
                                    Check-out
                                  </Button>
                                )}
                                {(res.status === 'CONFIRMED' ||
                                  res.status === 'CHECKED_IN') && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="gap-1 text-red-600 hover:text-red-700 hover:bg-red-50"
                                    onClick={() =>
                                      handleStatusAction(
                                        res.id,
                                        'CANCELLED'
                                      )
                                    }
                                    disabled={
                                      updateStatusMutation.isPending
                                    }
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                    Cancel
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </motion.tr>
                        ))}
                      </AnimatePresence>
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden p-4 space-y-3">
                {isLoading ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-36 rounded-lg" />
                  ))
                ) : filteredReservations.length === 0 ? (
                  <EmptyState icon={CalendarDays} title="No reservations found" description="Try adjusting your filters or create a new reservation." />
                ) : (
                  <AnimatePresence>
                    {filteredReservations.map((res) => (
                      <motion.div
                        key={res.id}
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -5 }}
                      >
                        <Card>
                          <CardContent className="p-4 space-y-2">
                            <div className="flex items-start justify-between">
                              <div>
                                <p className="font-medium">{res.guestName}</p>
                                <p className="text-xs text-muted-foreground">
                                  {res.guestEmail || res.guestPhone}
                                </p>
                              </div>
                              <Badge
                                variant="outline"
                                className={STATUS_STYLES[res.status]}
                              >
                                {STATUS_LABELS[res.status]}
                              </Badge>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-sm">
                              <div>
                                <p className="text-muted-foreground">Room</p>
                                <p className="font-medium">
                                  Room {res.room?.number ?? '—'}
                                </p>
                              </div>
                              <div>
                                <p className="text-muted-foreground">Amount</p>
                                <p className="font-medium">
                                  {format(res.totalAmount ?? 0)}
                                </p>
                              </div>
                              <div>
                                <p className="text-muted-foreground">Check-in</p>
                                <p>{formatDate(res.checkIn)}</p>
                              </div>
                              <div>
                                <p className="text-muted-foreground">Check-out</p>
                                <p>{formatDate(res.checkOut)}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 pt-1">
                              {res.status === 'CONFIRMED' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="gap-1 flex-1 text-emerald-600"
                                  onClick={() =>
                                    handleStatusAction(res.id, 'CHECKED_IN')
                                  }
                                  disabled={updateStatusMutation.isPending}
                                >
                                  <LogIn className="h-3.5 w-3.5" />
                                  Check-in
                                </Button>
                              )}
                              {res.status === 'CHECKED_IN' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="gap-1 flex-1 text-blue-600"
                                  onClick={() =>
                                    handleStatusAction(res.id, 'CHECKED_OUT')
                                  }
                                  disabled={updateStatusMutation.isPending}
                                >
                                  <LogOut className="h-3.5 w-3.5" />
                                  Check-out
                                </Button>
                              )}
                              {(res.status === 'CONFIRMED' ||
                                res.status === 'CHECKED_IN') && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="gap-1 flex-1 text-red-600"
                                  onClick={() =>
                                    handleStatusAction(res.id, 'CANCELLED')
                                  }
                                  disabled={updateStatusMutation.isPending}
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  Cancel
                                </Button>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
