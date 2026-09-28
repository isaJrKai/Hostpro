'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import { format, parseISO } from 'date-fns'
import {
  PartyPopper,
  Calendar,
  MapPin,
  Users,
  Plus,
  Heart,
  Clock,
  ImageOff,
} from 'lucide-react'
import { toast } from 'sonner'
import { apiFetch } from '@/lib/api-client'
import { EmptyState } from '@/components/ui/empty-state'
import { useEffect } from 'react'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

// ─── Types ───────────────────────────────────────────────────────────────────

interface Event {
  id: string
  title: string
  description: string
  date: string
  time: string
  location: string
  type: 'PARTY' | 'CONFERENCE' | 'MEETING' | 'SPECIAL'
  status: 'UPCOMING' | 'ONGOING' | 'COMPLETED' | 'CANCELLED'
  maxAttendees: number
  rsvpCount: number
  image: string | null
  createdAt: string
}

interface EventsStats {
  total: number
  upcoming: number
  totalRsvps: number
}

// ─── Constants ───────────────────────────────────────────────────────────────

const statusConfig: Record<
  Event['status'],
  { label: string; className: string }
> = {
  UPCOMING: {
    label: 'UPCOMING',
    className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  },
  ONGOING: {
    label: 'ONGOING',
    className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  },
  COMPLETED: {
    label: 'COMPLETED',
    className: 'bg-gray-100 text-gray-800 dark:bg-gray-800/40 dark:text-gray-300',
  },
  CANCELLED: {
    label: 'CANCELLED',
    className: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
  },
}

const typeConfig: Record<Event['type'], string> = {
  PARTY: 'bg-pink-100 text-pink-800 dark:bg-pink-900/40 dark:text-pink-300',
  CONFERENCE:
    'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-300',
  MEETING: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
  SPECIAL:
    'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
}

const eventTypeLabels: Record<Event['type'], string> = {
  PARTY: 'Party',
  CONFERENCE: 'Conference',
  MEETING: 'Meeting',
  SPECIAL: 'Special',
}

// ─── Animation Variants ─────────────────────────────────────────────────────

const cardVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.05, duration: 0.4, ease: 'easeOut' as const },
  }),
  exit: { opacity: 0, scale: 0.95, transition: { duration: 0.2 } },
}

const statsVariants = {
  hidden: { opacity: 0, scale: 0.9 },
  visible: (i: number) => ({
    opacity: 1,
    scale: 1,
    transition: { delay: i * 0.1, duration: 0.3, ease: 'easeOut' as const },
  }),
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function EventsPage() {
  const queryClient = useQueryClient()
  const [filter, setFilter] = useState('ALL')
  const [createDialog, setCreateDialog] = useState(false)
  const [form, setForm] = useState({
    title: '',
    description: '',
    date: '',
    time: '',
    location: '',
    type: 'PARTY' as Event['type'],
    maxAttendees: 100,
  })

  // ── Queries ──────────────────────────────────────────────────────────────

  const { data: events = [], isLoading: eventsLoading, isError } = useQuery<Event[]>({
    queryKey: ['events'],
    queryFn: () => apiFetch('/api/events').then((r) => r.json()),
  })

  const { data: stats } = useQuery<EventsStats>({
    queryKey: ['events-stats'],
    queryFn: () => apiFetch('/api/events?action=stats').then((r) => r.json()),
  })

  useEffect(() => {
    if (isError) toast.error('Failed to load events')
  }, [isError])

  // ── Mutations ────────────────────────────────────────────────────────────

  const createEvent = useMutation({
    mutationFn: () =>
      apiFetch('/api/events', {
        method: 'POST',
        body: JSON.stringify(form),
      }).then((r) => r.json()),
    onSuccess: () => {
      toast.success('Event created successfully')
      setCreateDialog(false)
      setForm({
        title: '',
        description: '',
        date: '',
        time: '',
        location: '',
        type: 'PARTY',
        maxAttendees: 100,
      })
      queryClient.invalidateQueries({ queryKey: ['events'] })
      queryClient.invalidateQueries({ queryKey: ['events-stats'] })
    },
    onError: () => toast.error('Failed to create event'),
  })

  const rsvpEvent = useMutation({
    mutationFn: (eventId: string) =>
      apiFetch('/api/events', {
        method: 'POST',
        body: JSON.stringify({ action: 'rsvp', eventId }),
      }).then((r) => r.json()),
    onSuccess: () => {
      toast.success('RSVP confirmed!')
      queryClient.invalidateQueries({ queryKey: ['events'] })
      queryClient.invalidateQueries({ queryKey: ['events-stats'] })
    },
    onError: () => toast.error('RSVP failed'),
  })

  // ── Derived ──────────────────────────────────────────────────────────────

  const filteredEvents =
    filter === 'ALL'
      ? events
      : events.filter((e) => e.status === filter)

  const computedStats: EventsStats = stats || {
    total: events.length,
    upcoming: events.filter((e) => e.status === 'UPCOMING').length,
    totalRsvps: events.reduce((sum, e) => sum + (e.rsvpCount || 0), 0),
  }

  // ── Handlers ─────────────────────────────────────────────────────────────

  const handleCreate = () => {
    if (!form.title || !form.date || !form.time) {
      toast.error('Please fill in all required fields')
      return
    }
    createEvent.mutate()
  }

  const handleRsvp = (eventId: string, title: string) => {
    rsvpEvent.mutate(eventId)
  }

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <PartyPopper className="h-6 w-6 text-pink-500" />
            Events & Notice Board
          </h2>
          <p className="text-muted-foreground text-sm mt-1">
            Manage events, track RSVPs, and keep everyone informed
          </p>
        </div>
        <Button onClick={() => setCreateDialog(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Create Event
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          {
            label: 'Total Events',
            value: computedStats.total,
            icon: Calendar,
            color: 'text-violet-500',
            bg: 'bg-violet-50 dark:bg-violet-950/30',
          },
          {
            label: 'Upcoming',
            value: computedStats.upcoming,
            icon: PartyPopper,
            color: 'text-emerald-500',
            bg: 'bg-emerald-50 dark:bg-emerald-950/30',
          },
          {
            label: 'Total RSVPs',
            value: computedStats.totalRsvps,
            icon: Heart,
            color: 'text-pink-500',
            bg: 'bg-pink-50 dark:bg-pink-950/30',
          },
        ].map((stat, i) => (
          <motion.div
            key={stat.label}
            custom={i}
            variants={statsVariants}
            initial="hidden"
            animate="visible"
          >
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div
                    className={`rounded-lg p-2.5 ${stat.bg}`}
                  >
                    <stat.icon className={`h-5 w-5 ${stat.color}`} />
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">{stat.label}</p>
                    <p className="text-2xl font-bold">{stat.value}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Filter Tabs */}
      <Tabs value={filter} onValueChange={setFilter}>
        <TabsList>
          <TabsTrigger value="ALL">All</TabsTrigger>
          <TabsTrigger value="UPCOMING">Upcoming</TabsTrigger>
          <TabsTrigger value="ONGOING">Ongoing</TabsTrigger>
          <TabsTrigger value="COMPLETED">Completed</TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Events Grid */}
      {eventsLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="overflow-hidden">
              <Skeleton className="h-40 w-full" />
              <CardContent className="p-4 space-y-3">
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-1/2" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : isError ? (
        <div className="flex items-center justify-center py-16">
          <p className="text-sm text-destructive">Failed to load events. Please try again.</p>
        </div>
      ) : filteredEvents.length === 0 ? (
        <EmptyState icon={Calendar} title="No events found" description="Create your first event to start engaging with your guests." action={<Button onClick={() => setCreateDialog(true)} size="sm"><Plus className="h-4 w-4 mr-1" />Create Event</Button>} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          <AnimatePresence mode="popLayout">
            {filteredEvents.map((event, i) => {
              const statusCfg = statusConfig[event.status]
              const isFull =
                event.maxAttendees > 0 &&
                event.rsvpCount >= event.maxAttendees

              return (
                <motion.div
                  key={event.id}
                  custom={i}
                  variants={cardVariants}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  layout
                >
                  <Card className="overflow-hidden h-full flex flex-col hover:shadow-lg transition-shadow">
                    {/* Image Placeholder */}
                    <div className="relative h-40 bg-gradient-to-br from-rose-100 via-pink-50 to-amber-50 dark:from-rose-950/40 dark:via-pink-950/30 dark:to-amber-950/40 flex items-center justify-center">
                      {event.image ? (
                        <img
                          src={event.image}
                          alt={event.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImageOff className="h-10 w-10 text-muted-foreground/40" />
                      )}
                      <div className="absolute top-3 left-3 flex gap-1.5">
                        <Badge className={statusCfg.className}>
                          {statusCfg.label}
                        </Badge>
                        <Badge className={typeConfig[event.type]}>
                          {eventTypeLabels[event.type]}
                        </Badge>
                      </div>
                      <div className="absolute top-3 right-3">
                        <Badge variant="secondary" className="bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm">
                          <Heart className="h-3 w-3 mr-1 text-pink-500" />
                          {event.rsvpCount}
                        </Badge>
                      </div>
                    </div>

                    <CardContent className="p-4 flex-1 flex flex-col gap-3">
                      <div className="flex-1">
                        <h3 className="font-semibold text-base leading-tight line-clamp-2">
                          {event.title}
                        </h3>
                        <p className="text-sm text-muted-foreground mt-1.5 line-clamp-2">
                          {event.description}
                        </p>
                      </div>

                      <div className="space-y-1.5 text-sm text-muted-foreground">
                        <div className="flex items-center gap-2">
                          <Calendar className="h-3.5 w-3.5 shrink-0" />
                          <span>{event.date ? format(parseISO(event.date), 'MMM d, yyyy') : 'TBD'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Clock className="h-3.5 w-3.5 shrink-0" />
                          <span>{event.time || 'TBD'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{event.location || 'TBD'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Users className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {event.rsvpCount}
                            {event.maxAttendees > 0
                              ? ` / ${event.maxAttendees} attendees`
                              : ' attendees'}
                          </span>
                        </div>
                      </div>

                      {/* RSVP Button */}
                      <Button
                        className="w-full mt-1"
                        variant={
                          event.status === 'CANCELLED' || event.status === 'COMPLETED' || isFull
                            ? 'secondary'
                            : 'default'
                        }
                        disabled={
                          event.status === 'CANCELLED' ||
                          event.status === 'COMPLETED' ||
                          isFull ||
                          rsvpEvent.isPending
                        }
                        onClick={() => handleRsvp(event.id, event.title)}
                      >
                        {isFull
                          ? 'Event Full'
                          : event.status === 'COMPLETED'
                            ? 'Event Ended'
                            : event.status === 'CANCELLED'
                              ? 'Cancelled'
                              : (
                                  <span className="flex items-center gap-2">
                                    <Heart className="h-4 w-4" />
                                    RSVP Now
                                  </span>
                                )}
                      </Button>
                    </CardContent>
                  </Card>
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Create Event Dialog */}
      <Dialog open={createDialog} onOpenChange={setCreateDialog}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5" />
              Create New Event
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label htmlFor="event-title">Title *</Label>
              <Input
                id="event-title"
                placeholder="Summer Pool Party"
                value={form.title}
                onChange={(e) =>
                  setForm({ ...form, title: e.target.value })
                }
              />
            </div>

            <div>
              <Label htmlFor="event-desc">Description</Label>
              <Textarea
                id="event-desc"
                placeholder="Describe the event..."
                rows={3}
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="event-date">Date *</Label>
                <Input
                  id="event-date"
                  type="date"
                  value={form.date}
                  onChange={(e) =>
                    setForm({ ...form, date: e.target.value })
                  }
                />
              </div>
              <div>
                <Label htmlFor="event-time">Time *</Label>
                <Input
                  id="event-time"
                  type="time"
                  value={form.time}
                  onChange={(e) =>
                    setForm({ ...form, time: e.target.value })
                  }
                />
              </div>
            </div>

            <div>
              <Label htmlFor="event-location">Location</Label>
              <Input
                id="event-location"
                placeholder="Main Hall, Rooftop, Garden..."
                value={form.location}
                onChange={(e) =>
                  setForm({ ...form, location: e.target.value })
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="event-type">Event Type</Label>
                <Select
                  value={form.type}
                  onValueChange={(v) =>
                    setForm({ ...form, type: v as Event['type'] })
                  }
                >
                  <SelectTrigger id="event-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PARTY">Party</SelectItem>
                    <SelectItem value="CONFERENCE">Conference</SelectItem>
                    <SelectItem value="MEETING">Meeting</SelectItem>
                    <SelectItem value="SPECIAL">Special</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="event-max">Max Attendees</Label>
                <Input
                  id="event-max"
                  type="number"
                  min={1}
                  placeholder="100"
                  value={form.maxAttendees}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      maxAttendees: parseInt(e.target.value) || 0,
                    })
                  }
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCreateDialog(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={handleCreate}
              disabled={
                !form.title || !form.date || !form.time || createEvent.isPending
              }
            >
              {createEvent.isPending ? 'Creating...' : 'Create Event'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}