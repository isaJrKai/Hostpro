'use client'

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  ArrowLeft, ArrowRight, BedDouble, CalendarDays, CircleAlert, CheckCircle2,
  Clock3, Copy, Home, Link2, Loader2, LogOut, MapPin, Pencil, Plus,
  RefreshCw, ShieldCheck, Trash2, Users, Wallet,
} from 'lucide-react'
import { apiFetch } from '@/lib/api-client'
import { useCurrency } from '@/lib/format'
import { useAuth } from '@/store/auth'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'

type Property = {
  id: string
  name: string
  description: string | null
  address: string | null
  timezone: string
  maxGuests: number
  baseNightlyRate: number | string
  cleaningFee: number | string
  amenities: string
  isActive: boolean
  _count?: { reservations: number; calendarFeeds: number }
  calendarFeeds?: FeedSummary[]
}

type FeedSummary = {
  id: string
  platform: string
  label: string
  isActive: boolean
  lastStatus: string
  lastSyncedAt: string | null
  nextSyncAt?: string
  lastError?: string | null
}

type Feed = FeedSummary & {
  bufferBeforeDays: number
  bufferAfterDays: number
  syncIntervalMinutes: number
  lastAttemptAt: string | null
  _count: { events: number }
}

type CalendarEvent = {
  id: string
  type: 'STAY' | 'BLOCK'
  startDate: string
  endDate: string
  label: string
  status: string
  source: string
  platform?: string
  amount?: number | string
}

type Reservation = {
  id: string
  guestName: string
  guestEmail: string | null
  guestPhone: string | null
  checkIn: string
  checkOut: string
  adults: number
  children: number
  status: string
  source: string
  totalAmount: number | string
}

type ExportToken = {
  id: string
  label: string
  createdAt: string
  lastUsedAt: string | null
  revokedAt: string | null
}

type ApiResult<T> = T

async function requestJson<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  const response = await apiFetch(url, init)
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    const message = body && typeof body === 'object' && 'error' in body
      ? String(body.error)
      : 'The request could not be completed.'
    throw new Error(message)
  }
  return body as T
}

function dateKey(date: Date): string {
  return date.getUTCFullYear().toString().padStart(4, '0') + '-' +
    (date.getUTCMonth() + 1).toString().padStart(2, '0') + '-' +
    date.getUTCDate().toString().padStart(2, '0')
}

function utcDate(value: string): Date {
  return new Date(value + 'T12:00:00.000Z')
}

function shiftDays(date: Date, amount: number): Date {
  const next = new Date(date)
  next.setUTCDate(next.getUTCDate() + amount)
  return next
}

function formatDate(value: string, options?: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(undefined, options ?? { day: 'numeric', month: 'short', year: 'numeric' })
    .format(utcDate(value))
}

function formatRange(start: string, end: string): string {
  return formatDate(start, { day: 'numeric', month: 'short' }) + ' – ' +
    formatDate(end, { day: 'numeric', month: 'short', year: 'numeric' })
}

function statusTone(status: string): string {
  if (status === 'SUCCESS') return 'bg-emerald-50 text-emerald-800 border-emerald-200'
  if (status === 'CONFLICT') return 'bg-amber-50 text-amber-900 border-amber-200'
  if (status === 'ERROR') return 'bg-rose-50 text-rose-800 border-rose-200'
  if (status === 'PAUSED') return 'bg-stone-100 text-stone-700 border-stone-200'
  return 'bg-sky-50 text-sky-800 border-sky-200'
}

function platformLabel(platform: string): string {
  if (platform === 'BOOKING_COM') return 'Booking.com'
  if (platform === 'AIRBNB') return 'Airbnb'
  if (platform === 'VRBO') return 'Vrbo'
  return 'Other calendar'
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-sm font-medium text-foreground">{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

const inputClass = 'h-10 rounded-xl border-stone-200 bg-white focus-visible:ring-emerald-700'
const currentLocalDate = new Date()
const today = dateKey(new Date(Date.UTC(currentLocalDate.getFullYear(), currentLocalDate.getMonth(), currentLocalDate.getDate())))

export default function ShortStaysPage() {
  const queryClient = useQueryClient()
  const { format } = useCurrency()
  const { session } = useAuth()
  const canManage = session?.role === 'OWNER' || session?.role === 'MANAGER'
  const [selectedPropertyId, setSelectedPropertyId] = useState('')
  const [month, setMonth] = useState(() => new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth(), 1)))
  const [propertyDialog, setPropertyDialog] = useState(false)
  const [editPropertyDialog, setEditPropertyDialog] = useState(false)
  const [feedDialog, setFeedDialog] = useState(false)
  const [stayDialog, setStayDialog] = useState(false)
  const [propertyName, setPropertyName] = useState('')
  const [propertyAddress, setPropertyAddress] = useState('')
  const [propertyDescription, setPropertyDescription] = useState('')
  const [propertyTimezone, setPropertyTimezone] = useState('Africa/Kampala')
  const [propertyGuests, setPropertyGuests] = useState('4')
  const [nightlyRate, setNightlyRate] = useState('')
  const [cleaningFee, setCleaningFee] = useState('0')
  const [amenities, setAmenities] = useState('')
  const [editName, setEditName] = useState('')
  const [editAddress, setEditAddress] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editTimezone, setEditTimezone] = useState('Africa/Kampala')
  const [editGuests, setEditGuests] = useState('4')
  const [editNightlyRate, setEditNightlyRate] = useState('0')
  const [editCleaningFee, setEditCleaningFee] = useState('0')
  const [editAmenities, setEditAmenities] = useState('')
  const [editIsActive, setEditIsActive] = useState(true)
  const [feedPlatform, setFeedPlatform] = useState('AIRBNB')
  const [feedLabel, setFeedLabel] = useState('Airbnb calendar')
  const [feedUrl, setFeedUrl] = useState('')
  const [bufferBefore, setBufferBefore] = useState('0')
  const [bufferAfter, setBufferAfter] = useState('0')
  const [guestName, setGuestName] = useState('')
  const [guestEmail, setGuestEmail] = useState('')
  const [guestPhone, setGuestPhone] = useState('')
  const [checkIn, setCheckIn] = useState(today)
  const [checkOut, setCheckOut] = useState(dateKey(shiftDays(utcDate(today), 1)))
  const [adults, setAdults] = useState('1')
  const [children, setChildren] = useState('0')
  const [stayRate, setStayRate] = useState('')
  const [stayNotes, setStayNotes] = useState('')
  const [newCalendarUrl, setNewCalendarUrl] = useState('')

  const propertiesQuery = useQuery({
    queryKey: ['short-stay-properties'],
    queryFn: () => requestJson<Property[]>('/api/short-stays/properties'),
  })
  const properties = propertiesQuery.data ?? []

  useEffect(() => {
    if (properties.length && !properties.some((item) => item.id === selectedPropertyId)) {
      setSelectedPropertyId(properties[0].id)
    }
  }, [properties, selectedPropertyId])

  const selectedProperty = properties.find((item) => item.id === selectedPropertyId) ?? null
  const gridStart = useMemo(() => {
    const firstDay = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), 1))
    return shiftDays(firstDay, -firstDay.getUTCDay())
  }, [month])
  const gridEnd = shiftDays(gridStart, 42)
  const gridDays = useMemo(() => Array.from({ length: 42 }, (_, index) => shiftDays(gridStart, index)), [gridStart])
  const calendarQuery = useQuery({
    queryKey: ['short-stay-calendar', selectedPropertyId, dateKey(gridStart)],
    queryFn: () => requestJson<{ events: CalendarEvent[] }>(
      '/api/short-stays/properties/' + selectedPropertyId + '/calendar?from=' +
      dateKey(gridStart) + '&to=' + dateKey(gridEnd)
    ),
    enabled: !!selectedPropertyId,
  })
  const feedsQuery = useQuery({
    queryKey: ['short-stay-feeds', selectedPropertyId],
    queryFn: () => requestJson<Feed[]>('/api/short-stays/properties/' + selectedPropertyId + '/feeds'),
    enabled: !!selectedPropertyId,
  })
  const staysQuery = useQuery({
    queryKey: ['short-stay-reservations', selectedPropertyId],
    queryFn: () => requestJson<Reservation[]>(
      '/api/short-stays/reservations?propertyId=' + selectedPropertyId
    ),
    enabled: !!selectedPropertyId,
  })
  const tokensQuery = useQuery({
    queryKey: ['short-stay-export-tokens', selectedPropertyId],
    queryFn: () => requestJson<ExportToken[]>(
      '/api/short-stays/properties/' + selectedPropertyId + '/export-token'
    ),
    enabled: !!selectedPropertyId && canManage,
  })

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['short-stay-properties'] }),
      queryClient.invalidateQueries({ queryKey: ['short-stay-calendar', selectedPropertyId] }),
      queryClient.invalidateQueries({ queryKey: ['short-stay-feeds', selectedPropertyId] }),
      queryClient.invalidateQueries({ queryKey: ['short-stay-reservations', selectedPropertyId] }),
      queryClient.invalidateQueries({ queryKey: ['short-stay-export-tokens', selectedPropertyId] }),
    ])
  }

  const createProperty = useMutation({
    mutationFn: () => requestJson<Property>('/api/short-stays/properties', {
      method: 'POST',
      body: JSON.stringify({
        name: propertyName,
        address: propertyAddress || null,
        description: propertyDescription || null,
        timezone: propertyTimezone,
        maxGuests: Number(propertyGuests),
        baseNightlyRate: Number(nightlyRate || 0),
        cleaningFee: Number(cleaningFee || 0),
        amenities: amenities.split(',').map((value) => value.trim()).filter(Boolean),
      }),
    }),
    onSuccess: async (property) => {
      toast.success('Property added')
      setSelectedPropertyId(property.id)
      setPropertyDialog(false)
      setPropertyName('')
      setPropertyAddress('')
      setPropertyDescription('')
      setNightlyRate('')
      setCleaningFee('0')
      setAmenities('')
      await refresh()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const updateProperty = useMutation({
    mutationFn: () => requestJson<Property>('/api/short-stays/properties/' + selectedPropertyId, {
      method: 'PATCH',
      body: JSON.stringify({
        name: editName,
        address: editAddress || null,
        description: editDescription || null,
        timezone: editTimezone,
        maxGuests: Number(editGuests),
        baseNightlyRate: Number(editNightlyRate || 0),
        cleaningFee: Number(editCleaningFee || 0),
        amenities: editAmenities.split(',').map((value) => value.trim()).filter(Boolean),
        isActive: editIsActive,
      }),
    }),
    onSuccess: async () => {
      toast.success('Property details updated')
      setEditPropertyDialog(false)
      await refresh()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const updateStayStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      requestJson<Reservation>('/api/short-stays/reservations/' + id, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: async (_stay, variables) => {
      const label = variables.status === 'CHECKED_IN' ? 'Guest checked in'
        : variables.status === 'CHECKED_OUT' ? 'Guest checked out'
          : variables.status === 'NO_SHOW' ? 'Stay marked as no-show'
            : 'Stay cancelled'
      toast.success(label)
      await refresh()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const connectFeed = useMutation({
    mutationFn: () => requestJson<FeedSummary>(
      '/api/short-stays/properties/' + selectedPropertyId + '/feeds',
      {
        method: 'POST',
        body: JSON.stringify({
          platform: feedPlatform,
          label: feedLabel,
          url: feedUrl,
          bufferBeforeDays: Number(bufferBefore),
          bufferAfterDays: Number(bufferAfter),
        }),
      }
    ),
    onSuccess: async () => {
      toast.success('Calendar connection saved securely. The feed URL will not be shown again.')
      setFeedDialog(false)
      setFeedUrl('')
      setFeedLabel('Airbnb calendar')
      setBufferBefore('0')
      setBufferAfter('0')
      await refresh()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const syncFeed = useMutation({
    mutationFn: (feedId: string) => requestJson<{ ok: boolean; imported?: number; conflicts?: number; error?: string }>(
      '/api/short-stays/feeds/' + feedId + '/sync',
      { method: 'POST' }
    ),
    onSuccess: async (result) => {
      if ((result.conflicts ?? 0) > 0) toast.warning('Calendar synced with overlapping HostPro stays. Review the dates.')
      else toast.success('Calendar refreshed')
      await refresh()
    },
    onError: async (error: Error) => {
      toast.error(error.message)
      await refresh()
    },
  })

  const updateFeed = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      requestJson<{ ok: boolean }>('/api/short-stays/feeds/' + id, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      }),
    onSuccess: async () => { toast.success('Calendar connection updated'); await refresh() },
    onError: (error: Error) => toast.error(error.message),
  })

  const deleteFeed = useMutation({
    mutationFn: (id: string) => requestJson<{ ok: boolean }>('/api/short-stays/feeds/' + id, { method: 'DELETE' }),
    onSuccess: async () => { toast.success('Calendar connection removed'); await refresh() },
    onError: (error: Error) => toast.error(error.message),
  })

  const createStay = useMutation({
    mutationFn: () => requestJson<Reservation>('/api/short-stays/reservations', {
      method: 'POST',
      body: JSON.stringify({
        propertyId: selectedPropertyId,
        guestName,
        guestEmail: guestEmail || null,
        guestPhone: guestPhone || null,
        checkIn,
        checkOut,
        adults: Number(adults),
        children: Number(children),
        ...(stayRate.trim() ? { nightlyRate: Number(stayRate) } : {}),
        notes: stayNotes || null,
      }),
    }),
    onSuccess: async () => {
      toast.success('Stay recorded')
      setStayDialog(false)
      setGuestName('')
      setGuestEmail('')
      setGuestPhone('')
      setStayRate('')
      setStayNotes('')
      await refresh()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const createExportToken = useMutation({
    mutationFn: () => requestJson<{ id: string; token: string; calendarUrl: string }>(
      '/api/short-stays/properties/' + selectedPropertyId + '/export-token',
      { method: 'POST', body: JSON.stringify({ label: 'Channel availability calendar' }) }
    ),
    onSuccess: async (result) => {
      setNewCalendarUrl(result.calendarUrl)
      toast.success('Share link created. Copy it now; the token itself is shown only once.')
      await refresh()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const revokeToken = useMutation({
    mutationFn: (tokenId: string) => requestJson<{ ok: boolean }>(
      '/api/short-stays/properties/' + selectedPropertyId + '/export-token',
      { method: 'DELETE', body: JSON.stringify({ tokenId }) }
    ),
    onSuccess: async () => { toast.success('Calendar link revoked'); await refresh() },
    onError: (error: Error) => toast.error(error.message),
  })

  const events = calendarQuery.data?.events ?? []
  const feeds = feedsQuery.data ?? []
  const stays = staysQuery.data ?? []
  const upcomingStays = stays.filter((item) => item.checkOut >= today && ['CONFIRMED', 'CHECKED_IN'].includes(item.status)).length
  const conflicts = feeds.filter((item) => item.lastStatus === 'CONFLICT').length
  const [activeTab, setActiveTab] = useState('calendar')

  async function copyLink() {
    if (!newCalendarUrl) return
    try {
      await navigator.clipboard.writeText(newCalendarUrl)
      toast.success('Calendar link copied')
    } catch {
      toast.error('Copy was blocked by this browser. Select and copy the link manually.')
    }
  }

  function beginEditProperty() {
    if (!selectedProperty) return
    setEditName(selectedProperty.name)
    setEditAddress(selectedProperty.address ?? '')
    setEditDescription(selectedProperty.description ?? '')
    setEditTimezone(selectedProperty.timezone)
    setEditGuests(String(selectedProperty.maxGuests))
    setEditNightlyRate(String(Number(selectedProperty.baseNightlyRate)))
    setEditCleaningFee(String(Number(selectedProperty.cleaningFee)))
    try {
      const values = JSON.parse(selectedProperty.amenities) as string[]
      setEditAmenities(Array.isArray(values) ? values.join(', ') : '')
    } catch {
      setEditAmenities('')
    }
    setEditIsActive(selectedProperty.isActive)
    setEditPropertyDialog(true)
  }

  function submitEditProperty(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    updateProperty.mutate()
  }

  function submitProperty(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    createProperty.mutate()
  }
  function submitFeed(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    connectFeed.mutate()
  }
  function submitStay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    createStay.mutate()
  }

  if (propertiesQuery.isLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-5 animate-pulse">
        <div className="h-8 w-64 rounded bg-stone-200" />
        <div className="h-24 rounded-2xl bg-stone-100" />
        <div className="grid gap-5 lg:grid-cols-[280px_1fr]"><div className="h-96 rounded-2xl bg-stone-100" /><div className="h-96 rounded-2xl bg-stone-100" /></div>
      </div>
    )
  }

  if (propertiesQuery.isError) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-900">
        <p className="font-semibold">Short-stay properties could not be loaded.</p>
        <p className="mt-1 text-sm">{(propertiesQuery.error as Error).message}</p>
        <Button className="mt-4" variant="outline" onClick={() => propertiesQuery.refetch()}>Try again</Button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-800">
            <Home className="h-3.5 w-3.5" /> Property management
          </div>
          <h2 className="font-serif text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl">Short stays</h2>
          <p className="mt-1 max-w-2xl text-sm text-stone-600">Manage apartments, holiday homes and external booking calendars in one place.</p>
        </div>
        {canManage && <Button onClick={() => setPropertyDialog(true)} className="h-10 rounded-xl bg-emerald-800 px-4 text-white hover:bg-emerald-900">
          <Plus className="mr-2 h-4 w-4" /> Add property
        </Button>}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="rounded-2xl border-stone-200 bg-[#fbfaf6] shadow-none">
          <CardContent className="p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-stone-500">Properties</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-stone-900">{properties.length}</p>
            <p className="mt-1 text-xs text-stone-500">Managed homes and apartments</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-stone-200 bg-[#fbfaf6] shadow-none">
          <CardContent className="p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-stone-500">Connected calendars</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-stone-900">{properties.reduce((sum, item) => sum + (item.calendarFeeds ?? []).filter((feed) => feed.isActive).length, 0)}</p>
            <p className="mt-1 text-xs text-stone-500">Active iCal connections</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-stone-200 bg-[#fbfaf6] shadow-none">
          <CardContent className="p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-stone-500">Upcoming stays</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-stone-900">{upcomingStays}</p>
            <p className="mt-1 text-xs text-stone-500">{selectedProperty ? 'For the selected property' : 'Across managed homes'}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-stone-200 bg-[#fbfaf6] shadow-none">
          <CardContent className="p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-stone-500">Needs attention</p>
            <p className={'mt-2 text-2xl font-semibold tabular-nums ' + (conflicts ? 'text-amber-800' : 'text-stone-900')}>{conflicts}</p>
            <p className="mt-1 text-xs text-stone-500">Calendar sync conflicts</p>
          </CardContent>
        </Card>
      </div>

      {properties.length === 0 ? (
        <Card className="rounded-3xl border-dashed border-stone-300 bg-[#fbfaf6] shadow-none">
          <CardContent className="flex min-h-[330px] flex-col items-center justify-center px-6 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-900"><Home className="h-7 w-7" /></div>
            <h3 className="mt-5 font-serif text-2xl font-semibold text-stone-900">Start with your first property</h3>
            <p className="mt-2 max-w-md text-sm leading-6 text-stone-600">Add a home or apartment, then connect the calendar from Airbnb or another booking channel. Your existing hotel rooms remain separate.</p>
            {canManage ? <Button onClick={() => setPropertyDialog(true)} className="mt-5 rounded-xl bg-emerald-800 text-white hover:bg-emerald-900"><Plus className="mr-2 h-4 w-4" /> Add your first property</Button> : <p className="mt-4 text-xs text-stone-500">Ask an owner or manager to add the first short-stay property.</p>}
          </CardContent>
        </Card>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[285px_minmax(0,1fr)]">
          <Card className="overflow-hidden rounded-2xl border-stone-200 shadow-none">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-stone-100 px-4 py-3">
              <CardTitle className="text-sm font-semibold text-stone-800">Your properties</CardTitle>
              <span className="text-xs tabular-nums text-stone-500">{properties.length}</span>
            </CardHeader>
            <CardContent className="space-y-2 p-2">
              {properties.map((property) => (
                <button
                  key={property.id}
                  type="button"
                  onClick={() => { setSelectedPropertyId(property.id); setNewCalendarUrl('') }}
                  className={'w-full rounded-xl border p-3 text-left transition-colors ' +
                    (property.id === selectedPropertyId
                      ? 'border-emerald-300 bg-emerald-50/80'
                      : 'border-transparent bg-white hover:bg-stone-50')}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-medium text-stone-900">{property.name}</span>
                    {property.id === selectedPropertyId && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-700" />}
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-xs text-stone-500">
                    <MapPin className="h-3 w-3 shrink-0" /> {property.address || 'Address not added'}
                  </p>
                  <div className="mt-3 flex items-center justify-between text-[11px] text-stone-500">
                    <span className="inline-flex items-center gap-1"><Users className="h-3 w-3" /> Up to {property.maxGuests}</span>
                    <span>{(property.calendarFeeds ?? []).filter((item) => item.isActive).length} calendars</span>
                  </div>
                </button>
              ))}
            </CardContent>
          </Card>

          {selectedProperty && (
            <div className="min-w-0 space-y-4">
              <Card className="rounded-2xl border-stone-200 bg-[#fbfaf6] shadow-none">
                <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate font-serif text-xl font-semibold text-stone-900">{selectedProperty.name}</h3>
                      <Badge variant="outline" className={selectedProperty.isActive ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-stone-200 bg-stone-100 text-stone-600'}>
                        {selectedProperty.isActive ? 'Active' : 'Paused'}
                      </Badge>
                    </div>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-stone-600">
                      <MapPin className="h-3.5 w-3.5" /> {selectedProperty.address || 'Add an address in property settings'}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-500">
                      <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {selectedProperty.maxGuests} guests</span>
                      <span className="inline-flex items-center gap-1"><Wallet className="h-3.5 w-3.5" /> {format(Number(selectedProperty.baseNightlyRate))} / night</span>
                      <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" /> {selectedProperty.timezone}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {canManage && <Button variant="outline" className="rounded-xl border-stone-300 bg-white" onClick={beginEditProperty}>
                      <Pencil className="mr-2 h-4 w-4" /> Edit details
                    </Button>}
                    {canManage && <Button variant="outline" className="rounded-xl border-stone-300 bg-white" onClick={() => setFeedDialog(true)}>
                      <Link2 className="mr-2 h-4 w-4" /> Connect channel
                    </Button>}
                    <Button className="rounded-xl bg-emerald-800 text-white hover:bg-emerald-900" onClick={() => setStayDialog(true)} disabled={!selectedProperty.isActive}>
                      <Plus className="mr-2 h-4 w-4" /> {selectedProperty.isActive ? 'Add stay' : 'Property paused'}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
                <TabsList className="h-11 w-full justify-start rounded-xl border border-stone-200 bg-white p-1">
                  <TabsTrigger value="calendar" className="rounded-lg text-xs sm:text-sm"><CalendarDays className="mr-1.5 h-3.5 w-3.5" /> Calendar</TabsTrigger>
                  <TabsTrigger value="channels" className="rounded-lg text-xs sm:text-sm"><Link2 className="mr-1.5 h-3.5 w-3.5" /> Channels & links</TabsTrigger>
                  <TabsTrigger value="stays" className="rounded-lg text-xs sm:text-sm"><BedDouble className="mr-1.5 h-3.5 w-3.5" /> Stays</TabsTrigger>
                </TabsList>

                <TabsContent value="calendar" className="mt-0 space-y-3">
                  <Card className="rounded-2xl border-stone-200 shadow-none">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 px-4 pb-3 pt-4">
                      <div>
                        <CardTitle className="font-serif text-lg font-semibold text-stone-900">
                          {new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(month)}
                        </CardTitle>
                        <p className="mt-0.5 text-xs text-stone-500">Nightly availability • checkout dates are not occupied</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button variant="outline" size="icon" className="h-8 w-8 rounded-lg" aria-label="Previous month" onClick={() => setMonth(new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() - 1, 1)))}><ArrowLeft className="h-4 w-4" /></Button>
                        <Button variant="outline" size="sm" className="h-8 rounded-lg px-3 text-xs" onClick={() => setMonth(new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth(), 1)))}>Today</Button>
                        <Button variant="outline" size="icon" className="h-8 w-8 rounded-lg" aria-label="Next month" onClick={() => setMonth(new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1)))}><ArrowRight className="h-4 w-4" /></Button>
                      </div>
                    </CardHeader>
                    <CardContent className="px-3 pb-4 sm:px-4">
                      <div className="grid grid-cols-7 border-b border-stone-100 pb-2 text-center text-[10px] font-semibold uppercase tracking-wider text-stone-400 sm:text-xs">
                        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <div key={day}>{day}</div>)}
                      </div>
                      {calendarQuery.isLoading ? (
                        <div className="grid grid-cols-7 gap-px pt-2">{gridDays.map((date) => <div key={dateKey(date)} className="h-20 animate-pulse rounded-lg bg-stone-50 sm:h-24" />)}</div>
                      ) : calendarQuery.isError ? (
                        <div className="py-10 text-center text-sm text-rose-700">Calendar could not be loaded. <button className="underline" onClick={() => calendarQuery.refetch()}>Try again</button></div>
                      ) : (
                        <div className="grid grid-cols-7 gap-px pt-2">
                          {gridDays.map((date) => {
                            const key = dateKey(date)
                            const dayEvents = events.filter((item) => item.startDate <= key && item.endDate > key)
                            const inMonth = date.getUTCMonth() === month.getUTCMonth()
                            const isCurrentDay = key === today
                            return (
                              <div key={key} className={'min-h-[74px] overflow-hidden rounded-lg border p-1.5 sm:min-h-[94px] sm:p-2 ' +
                                (isCurrentDay ? 'border-emerald-300 bg-emerald-50/70' : 'border-stone-100 bg-white') +
                                (!inMonth ? ' opacity-40' : '')}>
                                <div className={'text-xs font-medium tabular-nums ' + (isCurrentDay ? 'text-emerald-900' : 'text-stone-600')}>{date.getUTCDate()}</div>
                                <div className="mt-1 space-y-1">
                                  {dayEvents.slice(0, 2).map((item) => (
                                    <div key={item.id} title={item.label} className={'truncate rounded px-1 py-0.5 text-[9px] font-medium leading-4 sm:text-[10px] ' +
                                      (item.status === 'CONFLICT'
                                        ? 'bg-amber-100 text-amber-900'
                                        : item.type === 'STAY'
                                          ? 'bg-emerald-100 text-emerald-900'
                                          : 'bg-stone-200 text-stone-700')}>
                                      {item.type === 'STAY' ? item.label : 'Blocked'}
                                    </div>
                                  ))}
                                  {dayEvents.length > 2 && <p className="text-[9px] text-stone-500">+{dayEvents.length - 2} more</p>}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )}
                      <div className="mt-4 flex flex-wrap gap-4 border-t border-stone-100 pt-3 text-xs text-stone-500">
                        <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-emerald-200" /> HostPro stay</span>
                        <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-stone-300" /> External calendar block</span>
                        <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-amber-300" /> Conflict to review</span>
                      </div>
                    </CardContent>
                  </Card>
                  <div className="flex flex-wrap items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2.5 text-xs leading-5 text-sky-900">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                    <p>Channel calendars refresh on a schedule, not instantly. Keep the external listing calendars connected and review any conflict before confirming another booking.</p>
                  </div>
                </TabsContent>

                <TabsContent value="channels" className="mt-0 space-y-4">
                  <Card className="rounded-2xl border-stone-200 shadow-none">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 px-4 py-4">
                      <div><CardTitle className="text-base">Inbound calendars</CardTitle><p className="mt-1 text-xs text-stone-500">Import availability from each booking channel.</p></div>
                      {canManage && <Button size="sm" variant="outline" className="rounded-lg" onClick={() => setFeedDialog(true)}><Plus className="mr-1.5 h-3.5 w-3.5" /> Add feed</Button>}
                    </CardHeader>
                    <CardContent className="space-y-3 px-4 pb-4">
                      {feedsQuery.isLoading ? <div className="h-20 animate-pulse rounded-xl bg-stone-100" /> :
                        feeds.length === 0 ? <div className="rounded-xl border border-dashed border-stone-300 px-4 py-8 text-center"><Link2 className="mx-auto h-6 w-6 text-stone-400" /><p className="mt-2 text-sm font-medium text-stone-800">No channels connected yet</p><p className="mt-1 text-xs text-stone-500">Add an Airbnb or other iCal feed to start syncing availability.</p>{canManage && <Button variant="outline" size="sm" className="mt-3 rounded-lg" onClick={() => setFeedDialog(true)}>Connect a channel</Button>}</div> :
                        feeds.map((feed) => (
                          <div key={feed.id} className="flex flex-col gap-3 rounded-xl border border-stone-200 p-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-medium text-stone-900">{feed.label}</p>
                                <Badge variant="outline" className="border-stone-200 bg-stone-50 text-stone-600">{platformLabel(feed.platform)}</Badge>
                                <Badge variant="outline" className={statusTone(feed.lastStatus)}>{feed.lastStatus.replace(/_/g, ' ')}</Badge>
                              </div>
                              <p className="mt-1 text-xs text-stone-500">
                                {feed.lastSyncedAt ? 'Last synced ' + new Date(feed.lastSyncedAt).toLocaleString() : 'Not synced yet'}
                                {' · '}{feed._count?.events ?? 0} blocked dates
                              </p>
                              {feed.lastError && <p className="mt-1 flex items-center gap-1 text-xs text-amber-800"><CircleAlert className="h-3 w-3" /> {feed.lastError}</p>}
                            </div>
                            <div className="flex shrink-0 flex-wrap gap-2">
                              {canManage && <Button size="sm" variant="outline" className="rounded-lg" disabled={syncFeed.isPending || !feed.isActive} onClick={() => syncFeed.mutate(feed.id)}>
                                {syncFeed.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />} Sync
                              </Button>}
                              {canManage && <Button size="sm" variant="ghost" className="rounded-lg" disabled={updateFeed.isPending} onClick={() => updateFeed.mutate({ id: feed.id, isActive: !feed.isActive })}>{feed.isActive ? 'Pause' : 'Resume'}</Button>}
                              {canManage && <Button size="icon" variant="ghost" className="h-8 w-8 rounded-lg text-stone-500 hover:text-rose-700" aria-label="Remove calendar feed" disabled={deleteFeed.isPending} onClick={() => { if (window.confirm('Remove this calendar connection and its imported blocks?')) deleteFeed.mutate(feed.id) }}><Trash2 className="h-4 w-4" /></Button>}
                            </div>
                          </div>
                        ))}
                      <p className="rounded-lg bg-stone-50 px-3 py-2 text-[11px] leading-5 text-stone-500">Feed addresses are encrypted before storage and are never shown again after saving. Imported events are generic unavailable dates; guest details are not copied from external platforms.</p>
                    </CardContent>
                  </Card>

                  <Card className="rounded-2xl border-stone-200 shadow-none">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 px-4 py-4">
                      <div><CardTitle className="text-base">Share availability with channels</CardTitle><p className="mt-1 text-xs text-stone-500">An outbound calendar lets booking channels see HostPro stays and blocked dates.</p></div>
                      {canManage && <Button size="sm" variant="outline" className="rounded-lg" onClick={() => createExportToken.mutate()} disabled={createExportToken.isPending}>
                        {createExportToken.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Plus className="mr-1.5 h-3.5 w-3.5" />} Create link
                      </Button>}
                    </CardHeader>
                    <CardContent className="space-y-3 px-4 pb-4">
                      {newCalendarUrl && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                          <p className="text-sm font-semibold text-emerald-950">Your new calendar link</p>
                          <p className="mt-1 break-all rounded-lg bg-white/80 p-2 text-xs text-emerald-900">{newCalendarUrl}</p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            <Button size="sm" className="rounded-lg bg-emerald-800 text-white hover:bg-emerald-900" onClick={copyLink}><Copy className="mr-1.5 h-3.5 w-3.5" /> Copy link</Button>
                            <Button size="sm" variant="ghost" className="rounded-lg" onClick={() => setNewCalendarUrl('')}>Hide link</Button>
                          </div>
                          <p className="mt-2 text-[11px] text-emerald-900">Add this URL to the channel's import-calendar setting. Anyone with the link can view availability only.</p>
                        </div>
                      )}
                      {(tokensQuery.data ?? []).length === 0 && !newCalendarUrl ? <p className="rounded-xl border border-dashed border-stone-300 px-4 py-6 text-center text-xs text-stone-500">No share links created for this property.</p> :
                        (tokensQuery.data ?? []).map((token) => (
                          <div key={token.id} className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 p-3">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-stone-800">{token.label}</p>
                              <p className="mt-1 text-xs text-stone-500">{token.revokedAt ? 'Revoked' : token.lastUsedAt ? 'Last used ' + new Date(token.lastUsedAt).toLocaleDateString() : 'Created ' + new Date(token.createdAt).toLocaleDateString()}</p>
                            </div>
                            {token.revokedAt
                              ? <Badge variant="outline" className="border-stone-200 text-stone-500">Revoked</Badge>
                              : canManage
                                ? <Button size="sm" variant="ghost" className="rounded-lg text-rose-700" disabled={revokeToken.isPending} onClick={() => { if (window.confirm('Revoke this calendar URL? Any channel using it will stop receiving updates.')) revokeToken.mutate(token.id) }}>Revoke</Button>
                                : null}
                          </div>
                        ))}
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="stays" className="mt-0">
                  <Card className="rounded-2xl border-stone-200 shadow-none">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 px-4 py-4">
                      <div><CardTitle className="text-base">Guest stays</CardTitle><p className="mt-1 text-xs text-stone-500">Reservations recorded directly in HostPro for this property.</p></div>
                      <Button size="sm" className="rounded-lg bg-emerald-800 text-white hover:bg-emerald-900" onClick={() => setStayDialog(true)}><Plus className="mr-1.5 h-3.5 w-3.5" /> Add stay</Button>
                    </CardHeader>
                    <CardContent className="px-4 pb-4">
                      {staysQuery.isLoading ? <div className="h-20 animate-pulse rounded-xl bg-stone-100" /> :
                        stays.length === 0 ? <div className="rounded-xl border border-dashed border-stone-300 px-4 py-10 text-center"><BedDouble className="mx-auto h-6 w-6 text-stone-400" /><p className="mt-2 text-sm font-medium text-stone-800">No HostPro stays yet</p><p className="mt-1 text-xs text-stone-500">Add a direct booking to record the guest and block the dates.</p></div> :
                        <div className="divide-y divide-stone-100">
                          {stays.map((stay) => (
                            <div key={stay.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2"><p className="font-medium text-stone-900">{stay.guestName}</p><Badge variant="outline" className={statusTone(stay.status === 'CONFIRMED' ? 'SUCCESS' : 'PAUSED')}>{stay.status.replace(/_/g, ' ')}</Badge></div>
                                <p className="mt-1 text-xs text-stone-500">{formatRange(stay.checkIn.slice(0, 10), stay.checkOut.slice(0, 10))} · {stay.adults + stay.children} guests</p>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                                <p className="font-semibold tabular-nums text-stone-900">{format(Number(stay.totalAmount))}</p>
                                {stay.status === 'CONFIRMED' && (
                                  <div className="flex flex-wrap gap-1.5">
                                    <Button size="sm" className="h-8 rounded-lg bg-emerald-800 px-2.5 text-xs text-white hover:bg-emerald-900" disabled={updateStayStatus.isPending} onClick={() => updateStayStatus.mutate({ id: stay.id, status: 'CHECKED_IN' })}><CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Check in</Button>
                                    <Button size="sm" variant="ghost" className="h-8 rounded-lg px-2.5 text-xs text-stone-600" disabled={updateStayStatus.isPending} onClick={() => { if (window.confirm('Cancel this stay? The dates will become available again.')) updateStayStatus.mutate({ id: stay.id, status: 'CANCELLED' }) }}>Cancel</Button>
                                    {stay.checkIn.slice(0, 10) <= today && <Button size="sm" variant="ghost" className="h-8 rounded-lg px-2.5 text-xs text-amber-800" disabled={updateStayStatus.isPending} onClick={() => { if (window.confirm('Mark this guest as a no-show?')) updateStayStatus.mutate({ id: stay.id, status: 'NO_SHOW' }) }}>No-show</Button>}
                                  </div>
                                )}
                                {stay.status === 'CHECKED_IN' && (
                                  <Button size="sm" variant="outline" className="h-8 rounded-lg px-2.5 text-xs" disabled={updateStayStatus.isPending} onClick={() => updateStayStatus.mutate({ id: stay.id, status: 'CHECKED_OUT' })}><LogOut className="mr-1 h-3.5 w-3.5" /> Check out</Button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>}
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>
            </div>
          )}
        </div>
      )}

      <Dialog open={propertyDialog} onOpenChange={setPropertyDialog}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader><DialogTitle className="font-serif text-xl">Add a short-stay property</DialogTitle></DialogHeader>
          <form className="space-y-4" onSubmit={submitProperty}>
            <Field label="Property name"><Input className={inputClass} value={propertyName} onChange={(event) => setPropertyName(event.target.value)} placeholder="e.g. Acacia Garden Apartment" required maxLength={100} /></Field>
            <Field label="Address"><Input className={inputClass} value={propertyAddress} onChange={(event) => setPropertyAddress(event.target.value)} placeholder="Neighbourhood, town or full address" maxLength={300} /></Field>
            <Field label="Description"><Textarea value={propertyDescription} onChange={(event) => setPropertyDescription(event.target.value)} placeholder="A short internal description of this property" rows={2} maxLength={2000} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Maximum guests"><Input className={inputClass} type="number" min="1" max="100" value={propertyGuests} onChange={(event) => setPropertyGuests(event.target.value)} required /></Field>
              <Field label="Time zone" hint="Used for the property's calendar."><Input className={inputClass} value={propertyTimezone} onChange={(event) => setPropertyTimezone(event.target.value)} required placeholder="Africa/Kampala" /></Field>
              <Field label="Base nightly rate"><Input className={inputClass} type="number" min="0" step="0.01" value={nightlyRate} onChange={(event) => setNightlyRate(event.target.value)} placeholder="0" /></Field>
              <Field label="Cleaning fee"><Input className={inputClass} type="number" min="0" step="0.01" value={cleaningFee} onChange={(event) => setCleaningFee(event.target.value)} /></Field>
            </div>
            <Field label="Amenities" hint="Separate items with commas."><Input className={inputClass} value={amenities} onChange={(event) => setAmenities(event.target.value)} placeholder="Wi-Fi, parking, kitchen, pool" /></Field>
            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => setPropertyDialog(false)}>Cancel</Button>
              <Button type="submit" className="rounded-xl bg-emerald-800 text-white hover:bg-emerald-900" disabled={createProperty.isPending}>
                {createProperty.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save property
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editPropertyDialog} onOpenChange={setEditPropertyDialog}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader><DialogTitle className="font-serif text-xl">Property details</DialogTitle></DialogHeader>
          <form className="space-y-4" onSubmit={submitEditProperty}>
            <Field label="Property name"><Input className={inputClass} value={editName} onChange={(event) => setEditName(event.target.value)} required minLength={2} maxLength={100} /></Field>
            <Field label="Address"><Input className={inputClass} value={editAddress} onChange={(event) => setEditAddress(event.target.value)} maxLength={300} /></Field>
            <Field label="Description"><Textarea value={editDescription} onChange={(event) => setEditDescription(event.target.value)} rows={2} maxLength={2000} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Maximum guests"><Input className={inputClass} type="number" min="1" max="100" value={editGuests} onChange={(event) => setEditGuests(event.target.value)} required /></Field>
              <Field label="Time zone"><Input className={inputClass} value={editTimezone} onChange={(event) => setEditTimezone(event.target.value)} required /></Field>
              <Field label="Base nightly rate"><Input className={inputClass} type="number" min="0" step="0.01" value={editNightlyRate} onChange={(event) => setEditNightlyRate(event.target.value)} required /></Field>
              <Field label="Cleaning fee"><Input className={inputClass} type="number" min="0" step="0.01" value={editCleaningFee} onChange={(event) => setEditCleaningFee(event.target.value)} required /></Field>
            </div>
            <Field label="Amenities"><Input className={inputClass} value={editAmenities} onChange={(event) => setEditAmenities(event.target.value)} placeholder="Wi-Fi, parking, kitchen" /></Field>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 p-3">
              <input type="checkbox" checked={editIsActive} onChange={(event) => setEditIsActive(event.target.checked)} className="mt-0.5 h-4 w-4 accent-emerald-800" />
              <span><span className="block text-sm font-medium text-stone-900">Accept new bookings</span><span className="mt-0.5 block text-xs text-stone-500">Pause the property without deleting its history or calendar connections.</span></span>
            </label>
            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => setEditPropertyDialog(false)}>Cancel</Button>
              <Button type="submit" className="rounded-xl bg-emerald-800 text-white hover:bg-emerald-900" disabled={updateProperty.isPending}>
                {updateProperty.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={feedDialog} onOpenChange={setFeedDialog}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader><DialogTitle className="font-serif text-xl">Connect a booking calendar</DialogTitle></DialogHeader>
          <form className="space-y-4" onSubmit={submitFeed}>
            <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2.5 text-xs leading-5 text-sky-950">
              Import the iCal or .ics calendar URL from the booking platform. This is scheduled availability sync, not a live partner API connection.
            </div>
            <Field label="Booking platform">
              <select className={inputClass + ' w-full rounded-xl border px-3 text-sm'} value={feedPlatform} onChange={(event) => { setFeedPlatform(event.target.value); setFeedLabel(platformLabel(event.target.value) + ' calendar') }}>
                <option value="AIRBNB">Airbnb</option>
                <option value="BOOKING_COM">Booking.com</option>
                <option value="VRBO">Vrbo</option>
                <option value="OTHER">Other iCal calendar</option>
              </select>
            </Field>
            <Field label="Connection name"><Input className={inputClass} value={feedLabel} onChange={(event) => setFeedLabel(event.target.value)} required maxLength={80} /></Field>
            <Field label="Private iCal URL" hint="Use the HTTPS export URL from the platform. It is encrypted before being stored.">
              <Input className={inputClass} type="url" value={feedUrl} onChange={(event) => setFeedUrl(event.target.value)} placeholder="https://…/calendar.ics" required maxLength={2000} autoComplete="off" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Block before booking (days)"><Input className={inputClass} type="number" min="0" max="30" value={bufferBefore} onChange={(event) => setBufferBefore(event.target.value)} /></Field>
              <Field label="Block after booking (days)"><Input className={inputClass} type="number" min="0" max="30" value={bufferAfter} onChange={(event) => setBufferAfter(event.target.value)} /></Field>
            </div>
            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => setFeedDialog(false)}>Cancel</Button>
              <Button type="submit" className="rounded-xl bg-emerald-800 text-white hover:bg-emerald-900" disabled={connectFeed.isPending || !selectedPropertyId}>
                {connectFeed.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save connection
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={stayDialog} onOpenChange={setStayDialog}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader><DialogTitle className="font-serif text-xl">Record a guest stay</DialogTitle></DialogHeader>
          <form className="space-y-4" onSubmit={submitStay}>
            <Field label="Guest name"><Input className={inputClass} value={guestName} onChange={(event) => setGuestName(event.target.value)} required minLength={2} maxLength={120} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Email (optional)"><Input className={inputClass} type="email" value={guestEmail} onChange={(event) => setGuestEmail(event.target.value)} maxLength={200} /></Field>
              <Field label="Phone (optional)"><Input className={inputClass} value={guestPhone} onChange={(event) => setGuestPhone(event.target.value)} maxLength={30} /></Field>
              <Field label="Check-in"><Input className={inputClass} type="date" value={checkIn} onChange={(event) => setCheckIn(event.target.value)} required /></Field>
              <Field label="Check-out"><Input className={inputClass} type="date" value={checkOut} onChange={(event) => setCheckOut(event.target.value)} required min={checkIn} /></Field>
              <Field label="Adults"><Input className={inputClass} type="number" min="1" max="20" value={adults} onChange={(event) => setAdults(event.target.value)} /></Field>
              <Field label="Children"><Input className={inputClass} type="number" min="0" max="20" value={children} onChange={(event) => setChildren(event.target.value)} /></Field>
              <Field label="Nightly rate override" hint="Leave blank to use the property rate."><Input className={inputClass} type="number" min="0" step="0.01" value={stayRate} onChange={(event) => setStayRate(event.target.value)} /></Field>
            </div>
            <Field label="Internal notes"><Textarea value={stayNotes} onChange={(event) => setStayNotes(event.target.value)} rows={2} maxLength={1000} placeholder="Optional notes for your team" /></Field>
            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => setStayDialog(false)}>Cancel</Button>
              <Button type="submit" className="rounded-xl bg-emerald-800 text-white hover:bg-emerald-900" disabled={createStay.isPending || !selectedPropertyId}>
                {createStay.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Confirm stay
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
