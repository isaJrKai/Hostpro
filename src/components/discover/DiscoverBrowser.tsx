'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  BedDouble,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  MapPin,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react'

type RoomType = {
  id: string
  name: string
  description: string | null
  nightlyPrice: number
  maxGuests: number
  amenities: string[]
  availableRooms: number
}

type Stay = {
  slug: string
  name: string
  type: string
  headline: string
  description: string
  city: string
  region: string | null
  country: string
  address: string | null
  coverImageUrl: string | null
  galleryUrls: string[]
  amenities: string[]
  priceLevel: string | null
  currency: string
  nights: number
  rooms: number
  totalGuests: number
  startingNightlyPrice: number
  startingStayPrice: number
  roomTypes: RoomType[]
}

type StaySearchResponse = {
  items: Stay[]
  total: number
  search: {
    city: string
    checkIn: string
    checkOut: string
    nights: number
    adults: number
    children: number
    rooms: number
  }
}

type BookingResponse = {
  confirmed: boolean
  propertyName: string
  roomType: string
  guestName: string
  guestPhone: string
  currency: string
  nights: number
  rooms: number
  totalAmount: number
  payment: string
  reservations: {
    reference: string
    checkIn: string
    checkOut: string
    totalAmount: number
  }[]
}

const DESTINATIONS = ['Kampala', 'Entebbe', 'Jinja', 'Fort Portal', 'Mbarara', 'Mbale', 'Gulu', 'Arua']

function dateOffset(offset: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Kampala',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const part = (key: string) => parts.find((item) => item.type === key)?.value ?? ''
  const date = new Date(part('year') + '-' + part('month') + '-' + part('day') + 'T12:00:00.000Z')
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

function dateAfter(value: string, offset: number): string {
  const date = new Date(value + 'T12:00:00.000Z')
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

function formatDate(value: string): string {
  if (!value) return ''
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return new Intl.DateTimeFormat('en-UG', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

function formatPrice(amount: number, currency: string): string {
  const code = currency || 'UGX'
  try {
    return new Intl.NumberFormat('en-UG', {
      style: 'currency',
      currency: code,
      maximumFractionDigits: code === 'UGX' ? 0 : 2,
    }).format(amount)
  } catch {
    return code + ' ' + amount.toLocaleString('en-UG')
  }
}

function propertyKind(type: string): string {
  if (type === 'HOTEL_RESTAURANT_BAR') return 'Hotel · Restaurant · Bar'
  if (type === 'HOTEL_RESTAURANT') return 'Hotel · Restaurant'
  return 'Hotel'
}

export function DiscoverBrowser() {
  const [city, setCity] = useState('')
  const [checkIn, setCheckIn] = useState(() => dateOffset(1))
  const [checkOut, setCheckOut] = useState(() => dateOffset(2))
  const [adults, setAdults] = useState(2)
  const [children, setChildren] = useState(0)
  const [rooms, setRooms] = useState(1)
  const [results, setResults] = useState<StaySearchResponse | null>(null)
  const [searched, setSearched] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selectedStay, setSelectedStay] = useState<Stay | null>(null)
  const [selectedRoomType, setSelectedRoomType] = useState<RoomType | null>(null)
  const [guestName, setGuestName] = useState('')
  const [guestPhone, setGuestPhone] = useState('')
  const [guestEmail, setGuestEmail] = useState('')
  const [notes, setNotes] = useState('')
  const [booking, setBooking] = useState(false)
  const [bookingError, setBookingError] = useState('')
  const [confirmation, setConfirmation] = useState<BookingResponse | null>(null)

  const today = useMemo(() => dateOffset(0), [])
  const nights = useMemo(() => {
    if (!checkIn || !checkOut) return 0
    const start = new Date(checkIn + 'T00:00:00')
    const end = new Date(checkOut + 'T00:00:00')
    return Math.round((end.getTime() - start.getTime()) / 86_400_000)
  }, [checkIn, checkOut])

  async function runSearch(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    setError('')
    if (nights < 1 || adults < rooms) {
      setError('Choose a valid date range and at least one adult for each room.')
      return
    }

    setLoading(true)
    setSearched(true)
    setResults(null)
    const params = new URLSearchParams({
      city: city.trim(),
      checkIn,
      checkOut,
      adults: String(adults),
      children: String(children),
      rooms: String(rooms),
    })
    window.history.replaceState(null, '', '/?' + params.toString())

    try {
      const response = await fetch('/api/public/stays?' + params.toString(), {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Unable to search stays.')
      setResults(body as StaySearchResponse)
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : 'Unable to search stays right now.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const initialCity = params.get('city') || ''
    const initialCheckIn = params.get('checkIn')
    const initialCheckOut = params.get('checkOut')
    const initialAdults = Number(params.get('adults') || 2)
    const initialChildren = Number(params.get('children') || 0)
    const initialRooms = Number(params.get('rooms') || 1)

    if (initialCheckIn && initialCheckOut) {
      setCity(initialCity)
      setCheckIn(initialCheckIn)
      setCheckOut(initialCheckOut)
      setAdults(Math.max(initialRooms, Math.min(20, initialAdults)))
      setChildren(Math.max(0, Math.min(20, initialChildren)))
      setRooms(Math.max(1, Math.min(6, initialRooms)))
      void runSearchFromUrl(initialCity, initialCheckIn, initialCheckOut, initialAdults, initialChildren, initialRooms)
    }
    // The initial query string is the only automatic search trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function runSearchFromUrl(
    destination: string,
    arrival: string,
    departure: string,
    adultCount: number,
    childCount: number,
    roomCount: number,
  ) {
    setSearched(true)
    setLoading(true)
    try {
      const params = new URLSearchParams({
        city: destination,
        checkIn: arrival,
        checkOut: departure,
        adults: String(Math.max(roomCount, adultCount)),
        children: String(childCount),
        rooms: String(roomCount),
      })
      const response = await fetch('/api/public/stays?' + params.toString(), { cache: 'no-store' })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Unable to search stays.')
      setResults(body as StaySearchResponse)
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : 'Unable to search stays right now.')
    } finally {
      setLoading(false)
    }
  }

  function openBooking(stay: Stay, roomType: RoomType) {
    setSelectedStay(stay)
    setSelectedRoomType(roomType)
    setGuestName('')
    setGuestPhone('')
    setGuestEmail('')
    setNotes('')
    setBookingError('')
    setConfirmation(null)
  }

  function closeBooking() {
    if (booking) return
    setSelectedStay(null)
    setSelectedRoomType(null)
    setConfirmation(null)
    setBookingError('')
  }

  async function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedStay || !selectedRoomType) return
    setBooking(true)
    setBookingError('')
    try {
      const response = await fetch('/api/public/stays', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          slug: selectedStay.slug,
          roomTypeId: selectedRoomType.id,
          checkIn,
          checkOut,
          adults,
          children,
          rooms,
          guestName,
          guestPhone,
          guestEmail,
          notes,
        }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'We could not complete the reservation.')
      setConfirmation(body as BookingResponse)
      setResults(null)
    } catch (submitError) {
      setBookingError(submitError instanceof Error ? submitError.message : 'We could not complete the reservation.')
    } finally {
      setBooking(false)
    }
  }

  function chooseDestination(destination: string) {
    setCity(destination)
    window.setTimeout(() => {
      document.getElementById('stay-search')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 0)
  }

  const guestSummary = adults + ' adult' + (adults === 1 ? '' : 's') +
    (children ? ', ' + children + ' child' + (children === 1 ? '' : 'ren') : '') +
    ' · ' + rooms + ' room' + (rooms === 1 ? '' : 's')

  return (
    <main className="min-h-screen bg-[#F7F8F6] text-[#202B27]">
      <header className="border-b border-[#DCE3DE] bg-white">
        <div className="mx-auto flex min-h-[76px] max-w-[1240px] items-center justify-between gap-6 px-5 sm:px-8">
          <Link href="/" aria-label="HostPro home" className="flex shrink-0 items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#174C3D] text-[15px] font-bold text-white">H</span>
            <span className="text-[22px] font-bold tracking-[-0.055em] text-[#20332B]">HostPro</span>
            <span className="hidden border-l border-[#DCE3DE] pl-3 text-sm font-medium text-[#627269] sm:inline">Stays</span>
          </Link>
          <nav className="flex items-center gap-3 sm:gap-6">
            <a href="#destinations" className="hidden text-sm font-medium text-[#52635A] transition-colors hover:text-[#174C3D] md:inline">Destinations</a>
            <a href="#how-it-works" className="hidden text-sm font-medium text-[#52635A] transition-colors hover:text-[#174C3D] md:inline">How booking works</a>
            <Link href="/business" className="inline-flex min-h-10 items-center justify-center rounded-md border border-[#CAD5CE] px-3 text-sm font-semibold text-[#24483A] transition-colors hover:bg-[#F2F6F3] sm:px-4">
              List your property
            </Link>
          </nav>
        </div>
      </header>

      <section className="border-b border-[#DCE3DE] bg-[#EAF0EB]">
        <div className="mx-auto max-w-[1240px] px-5 pb-10 pt-11 sm:px-8 sm:pb-14 sm:pt-14">
          <div className="max-w-3xl">
            <p className="text-sm font-semibold text-[#34624F]">Uganda stays, one place to book</p>
            <h1 className="mt-3 text-[clamp(2.1rem,5vw,3.65rem)] font-bold leading-[1.08] tracking-[-0.045em] text-[#1F3029]">
              Find a place to stay in Uganda.
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-[#53645A] sm:text-[17px]">
              Compare available rooms, see clear nightly prices and reserve directly with hotels and accommodation providers.
            </p>
          </div>

          <form id="stay-search" onSubmit={runSearch} className="mt-8 grid gap-0 rounded-xl border border-[#C8D4CC] bg-white p-2 shadow-[0_8px_24px_rgba(30,55,42,0.06)] lg:grid-cols-[1.35fr_1fr_1fr_.9fr_.9fr_auto] lg:items-stretch">
            <label className="flex min-w-0 flex-col justify-center px-4 py-3 lg:border-r lg:border-[#E3E8E4]">
              <span className="mb-1 flex items-center gap-2 text-[12px] font-semibold text-[#4C5D53]"><MapPin className="h-4 w-4 text-[#47735D]" /> Destination</span>
              <input value={city} onChange={(event) => setCity(event.target.value)} list="uganda-destinations" placeholder="Where in Uganda?" className="h-7 w-full bg-transparent text-[15px] font-medium text-[#24332B] outline-none placeholder:font-normal placeholder:text-[#89958D]" />
              <datalist id="uganda-destinations">
                {DESTINATIONS.map((destination) => <option key={destination} value={destination} />)}
              </datalist>
            </label>

            <label className="flex min-w-0 flex-col justify-center border-t border-[#E3E8E4] px-4 py-3 lg:border-l-0 lg:border-t-0 lg:border-r">
              <span className="mb-1 flex items-center gap-2 text-[12px] font-semibold text-[#4C5D53]"><CalendarDays className="h-4 w-4 text-[#47735D]" /> Check-in</span>
              <input type="date" value={checkIn} min={today} onChange={(event) => { setCheckIn(event.target.value); if (event.target.value >= checkOut) setCheckOut(dateAfter(event.target.value, 1)) }} className="h-7 w-full min-w-0 bg-transparent text-[14px] font-medium text-[#24332B] outline-none" required />
            </label>

            <label className="flex min-w-0 flex-col justify-center border-t border-[#E3E8E4] px-4 py-3 lg:border-l-0 lg:border-t-0 lg:border-r">
              <span className="mb-1 flex items-center gap-2 text-[12px] font-semibold text-[#4C5D53]"><CalendarDays className="h-4 w-4 text-[#47735D]" /> Check-out</span>
              <input type="date" value={checkOut} min={checkIn || today} onChange={(event) => setCheckOut(event.target.value)} className="h-7 w-full min-w-0 bg-transparent text-[14px] font-medium text-[#24332B] outline-none" required />
            </label>

            <label className="flex min-w-0 flex-col justify-center border-t border-[#E3E8E4] px-4 py-3 lg:border-l-0 lg:border-t-0 lg:border-r">
              <span className="mb-1 flex items-center gap-2 text-[12px] font-semibold text-[#4C5D53]"><Users className="h-4 w-4 text-[#47735D]" /> Adults</span>
              <select value={adults} onChange={(event) => setAdults(Math.max(rooms, Number(event.target.value)))} className="h-7 w-full bg-transparent text-[14px] font-medium text-[#24332B] outline-none">
                {Array.from({ length: 20 }, (_, index) => index + 1).map((count) => <option key={count} value={count}>{count}</option>)}
              </select>
            </label>

            <div className="grid grid-cols-2 border-t border-[#E3E8E4] lg:border-l-0 lg:border-t-0">
              <label className="flex min-w-0 flex-col justify-center border-r border-[#E3E8E4] px-3 py-3">
                <span className="mb-1 text-[12px] font-semibold text-[#4C5D53]">Children</span>
                <select value={children} onChange={(event) => setChildren(Number(event.target.value))} className="h-7 w-full bg-transparent text-[14px] font-medium text-[#24332B] outline-none">
                  {Array.from({ length: 11 }, (_, index) => index).map((count) => <option key={count} value={count}>{count}</option>)}
                </select>
              </label>
              <label className="flex min-w-0 flex-col justify-center px-3 py-3">
                <span className="mb-1 text-[12px] font-semibold text-[#4C5D53]">Rooms</span>
                <select value={rooms} onChange={(event) => { const next = Number(event.target.value); setRooms(next); setAdults((current) => Math.max(current, next)) }} className="h-7 w-full bg-transparent text-[14px] font-medium text-[#24332B] outline-none">
                  {Array.from({ length: 6 }, (_, index) => index + 1).map((count) => <option key={count} value={count}>{count}</option>)}
                </select>
              </label>
            </div>

            <button type="submit" disabled={loading} className="mt-2 inline-flex min-h-[52px] items-center justify-center gap-2 rounded-lg bg-[#174C3D] px-6 text-[15px] font-semibold text-white transition-colors hover:bg-[#123D31] disabled:cursor-wait disabled:opacity-70 lg:mt-0 lg:min-w-[138px]">
              <Search className="h-4 w-4" />
              {loading ? 'Searching' : 'Search stays'}
            </button>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-[#53665B]">
            <span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-[#3C7659]" /> Availability checked against property inventory</span>
            <span className="hidden h-1 w-1 rounded-full bg-[#9BA89F] sm:block" />
            <span className="inline-flex items-center gap-2"><BedDouble className="h-4 w-4 text-[#3C7659]" /> Book directly with the property</span>
          </div>
        </div>
      </section>

      <section id="destinations" className="mx-auto max-w-[1240px] px-5 py-9 sm:px-8 sm:py-11">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-[22px] font-bold tracking-[-0.025em] text-[#25372E]">Where would you like to go?</h2>
            <p className="mt-1 text-sm text-[#65746A]">Start with a destination, then compare rooms available for your dates.</p>
          </div>
          <button type="button" onClick={() => { setCity(''); document.getElementById('stay-search')?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }} className="text-left text-sm font-semibold text-[#245A45] hover:underline">Search all Uganda</button>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          {DESTINATIONS.map((destination) => (
            <button key={destination} type="button" onClick={() => chooseDestination(destination)} className={'rounded-full border px-4 py-2 text-sm font-medium transition-colors ' + (city.toLowerCase() === destination.toLowerCase() ? 'border-[#245A45] bg-[#E6F0E9] text-[#204C39]' : 'border-[#D4DED7] bg-white text-[#53645A] hover:border-[#7D9A88] hover:text-[#204C39]')}>
              {destination}
            </button>
          ))}
        </div>
      </section>

      {error && (
        <div role="alert" className="mx-auto mb-6 max-w-[1240px] px-5 sm:px-8">
          <div className="rounded-lg border border-[#E5B9B4] bg-[#FFF6F4] px-4 py-3 text-sm text-[#923D36]">{error}</div>
        </div>
      )}

      {searched && (
        <section id="search-results" aria-live="polite" className="border-t border-[#E0E6E1] bg-white">
          <div className="mx-auto max-w-[1240px] px-5 py-9 sm:px-8 sm:py-11">
            <div className="flex flex-col gap-3 border-b border-[#E4E9E5] pb-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-[#47715A]">Available stays in Uganda</p>
                <h2 className="mt-1 text-[25px] font-bold tracking-[-0.03em] text-[#24342C]">{loading ? 'Checking room availability' : results?.total ? results.total + ' properties available' : 'No available properties found'}</h2>
                <p className="mt-2 text-sm text-[#67756B]">{city.trim() || 'All Uganda'} · {formatDate(checkIn)} – {formatDate(checkOut)} · {nights} night{nights === 1 ? '' : 's'} · {guestSummary}</p>
              </div>
              <button type="button" onClick={() => document.getElementById('stay-search')?.scrollIntoView({ behavior: 'smooth', block: 'center' })} className="inline-flex min-h-10 items-center gap-2 self-start rounded-md border border-[#CBD7CF] px-3 text-sm font-semibold text-[#28553F] hover:bg-[#F1F6F2] sm:self-auto">
                Edit search <ChevronDown className="h-4 w-4 rotate-180" />
              </button>
            </div>

            {loading && (
              <div className="divide-y divide-[#E5EAE6]">
                {[1, 2, 3].map((item) => <div key={item} className="grid gap-4 py-6 sm:grid-cols-[250px_1fr]"><div className="h-[170px] animate-pulse rounded-lg bg-[#EDF1EE]" /><div className="space-y-3 py-2"><div className="h-5 w-2/5 animate-pulse rounded bg-[#EDF1EE]" /><div className="h-4 w-3/5 animate-pulse rounded bg-[#EDF1EE]" /><div className="h-4 w-1/3 animate-pulse rounded bg-[#EDF1EE]" /></div></div>)}
              </div>
            )}

            {!loading && results && results.items.length > 0 && (
              <div className="divide-y divide-[#E1E7E2]">
                {results.items.map((stay) => (
                  <article key={stay.slug} className="grid gap-5 py-6 sm:grid-cols-[250px_minmax(0,1fr)] lg:grid-cols-[280px_minmax(0,1fr)_230px]">
                    <Link href={'/discover/' + encodeURIComponent(stay.slug) + '?checkIn=' + checkIn + '&checkOut=' + checkOut + '&adults=' + adults + '&children=' + children + '&rooms=' + rooms} className="block overflow-hidden rounded-lg bg-[#E9EFEB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3A7655]">
                      {stay.coverImageUrl ? (
                        <img src={stay.coverImageUrl} alt={stay.name} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-[190px] w-full object-cover sm:h-full sm:min-h-[190px]" />
                      ) : (
                        <div className="flex h-[190px] flex-col items-center justify-center gap-2 text-[#71847A] sm:h-full sm:min-h-[190px]">
                          <Building2 className="h-8 w-8" strokeWidth={1.5} />
                          <span className="text-xs font-medium">Property photos not yet supplied</span>
                        </div>
                      )}
                    </Link>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#6A786F]">
                        <span className="font-semibold text-[#47715A]">{propertyKind(stay.type)}</span>
                        <span>·</span>
                        <span>{[stay.city, stay.region, stay.country].filter(Boolean).join(', ')}</span>
                      </div>
                      <Link href={'/discover/' + encodeURIComponent(stay.slug) + '?checkIn=' + checkIn + '&checkOut=' + checkOut + '&adults=' + adults + '&children=' + children + '&rooms=' + rooms} className="mt-2 inline-block text-[21px] font-bold leading-tight tracking-[-0.025em] text-[#24523D] hover:underline">
                        {stay.name}
                      </Link>
                      {stay.headline && <p className="mt-2 max-w-2xl text-sm leading-6 text-[#58685E]">{stay.headline}</p>}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {stay.amenities.slice(0, 4).map((amenity) => <span key={amenity} className="rounded-md bg-[#F0F4F1] px-2.5 py-1 text-xs font-medium text-[#52645A]">{amenity}</span>)}
                      </div>
                      <div className="mt-5 border-t border-[#E6EBE7] pt-4">
                        <p className="text-xs font-semibold text-[#485A50]">Available room types</p>
                        <div className="mt-3 space-y-3">
                          {stay.roomTypes.map((roomType) => (
                            <div key={roomType.id} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[#293B31]">{roomType.name}</p>
                                <p className="mt-0.5 text-xs text-[#6D7A71]">{roomType.maxGuests} guests per room · {roomType.availableRooms} available</p>
                              </div>
                              <div className="flex items-center justify-between gap-4 sm:justify-end">
                                <div className="text-right">
                                  <p className="text-sm font-bold tabular-nums text-[#263A30]">{formatPrice(roomType.nightlyPrice, stay.currency)}</p>
                                  <p className="text-xs text-[#6C796F]">per room, per night</p>
                                </div>
                                <button type="button" onClick={() => openBooking(stay, roomType)} className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-md bg-[#174C3D] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#123D31]">
                                  Reserve
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <aside className="flex flex-row items-end justify-between gap-3 border-t border-[#E5EAE6] pt-4 sm:items-start sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0 lg:flex-col lg:items-end lg:text-right">
                      <div>
                        <p className="text-xs text-[#6A786F]">From</p>
                        <p className="mt-1 text-[23px] font-bold leading-tight tracking-[-0.035em] tabular-nums text-[#1F372A]">{formatPrice(stay.startingNightlyPrice, stay.currency)}</p>
                        <p className="mt-1 text-xs text-[#6A786F]">per night</p>
                        <p className="mt-3 text-sm font-semibold tabular-nums text-[#33483B]">{formatPrice(stay.startingStayPrice, stay.currency)}</p>
                        <p className="text-xs text-[#6A786F]">estimated stay total</p>
                      </div>
                      <Link href={'/discover/' + encodeURIComponent(stay.slug) + '?checkIn=' + checkIn + '&checkOut=' + checkOut + '&adults=' + adults + '&children=' + children + '&rooms=' + rooms} className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-[#285A43] hover:underline">
                        Property details <ArrowRight className="h-4 w-4" />
                      </Link>
                    </aside>
                  </article>
                ))}
              </div>
            )}

            {!loading && results && results.items.length === 0 && (
              <div className="py-14 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#EDF3EF] text-[#47715A]"><BedDouble className="h-5 w-5" /></div>
                <h3 className="mt-4 text-lg font-bold text-[#2B3C32]">No rooms available for this search</h3>
                <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-[#69766D]">Try nearby dates or search another destination. HostPro only shows properties with published listings and rooms available for the dates you selected.</p>
                <button type="button" onClick={() => { setCity(''); setCheckIn(dateOffset(1)); setCheckOut(dateOffset(2)) }} className="mt-5 inline-flex min-h-10 items-center rounded-md border border-[#C9D6CE] px-4 text-sm font-semibold text-[#28553F] hover:bg-[#F2F6F3]">Reset search</button>
              </div>
            )}
          </div>
        </section>
      )}

      {!searched && (
        <section id="how-it-works" className="mx-auto grid max-w-[1240px] gap-8 px-5 py-11 sm:grid-cols-3 sm:px-8 sm:py-14">
          <div className="border-t border-[#CDD8D0] pt-4">
            <p className="text-sm font-bold text-[#254B39]">01 · Search</p>
            <h2 className="mt-2 text-lg font-bold text-[#293B31]">Choose your destination and dates</h2>
            <p className="mt-2 text-sm leading-6 text-[#68766C]">See accommodation with rooms available for the dates and guest count you enter.</p>
          </div>
          <div className="border-t border-[#CDD8D0] pt-4">
            <p className="text-sm font-bold text-[#254B39]">02 · Compare</p>
            <h2 className="mt-2 text-lg font-bold text-[#293B31]">Compare room types and prices</h2>
            <p className="mt-2 text-sm leading-6 text-[#68766C]">Review the property details, room capacity and nightly rate before you choose.</p>
          </div>
          <div className="border-t border-[#CDD8D0] pt-4">
            <p className="text-sm font-bold text-[#254B39]">03 · Reserve</p>
            <h2 className="mt-2 text-lg font-bold text-[#293B31]">Reserve directly on HostPro</h2>
            <p className="mt-2 text-sm leading-6 text-[#68766C]">Your room is checked again when you book, then the reservation appears in the property's HostPro workspace.</p>
          </div>
        </section>
      )}

      <footer className="border-t border-[#DCE3DE] bg-white">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-4 px-5 py-7 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div>
            <p className="text-base font-bold tracking-[-0.03em] text-[#25382E]">HostPro</p>
            <p className="mt-1 text-xs text-[#728077]">Stays across Uganda</p>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-[#56675D]">
            <Link href="/business" className="hover:text-[#1D563E]">For accommodation providers</Link>
            <Link href="/guest" className="hover:text-[#1D563E]">Guest ordering</Link>
          </div>
        </div>
      </footer>

      {selectedStay && selectedRoomType && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#14231B]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) closeBooking() }}>
          <section role="dialog" aria-modal="true" aria-labelledby="booking-title" className="max-h-[94vh] w-full max-w-[560px] overflow-y-auto rounded-t-xl border border-[#D8E1DA] bg-white shadow-2xl sm:rounded-xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#E1E8E3] px-5 py-4 sm:px-6">
              <div>
                <p className="text-xs font-semibold text-[#47715A]">HostPro reservation</p>
                <h2 id="booking-title" className="mt-1 text-xl font-bold text-[#24362C]">Reserve your room</h2>
                <p className="mt-1 text-sm text-[#69766D]">{selectedStay.name} · {selectedRoomType.name}</p>
              </div>
              <button type="button" onClick={closeBooking} aria-label="Close booking form" className="rounded-md p-2 text-[#6A786F] hover:bg-[#F0F4F1]"><X className="h-5 w-5" /></button>
            </div>

            {confirmation ? (
              <div className="px-5 py-7 sm:px-6">
                <div className="flex items-start gap-3 rounded-lg border border-[#BFD8C8] bg-[#F0F7F2] p-4">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#287047]" />
                  <div>
                    <h3 className="font-bold text-[#22583A]">Your reservation is confirmed</h3>
                    <p className="mt-1 text-sm leading-6 text-[#4D6858]">{confirmation.propertyName} has a confirmed reservation in its HostPro reservation book. Payment is made directly to the property.</p>
                  </div>
                </div>
                <div className="mt-6 space-y-3 rounded-lg border border-[#E1E8E3] p-4">
                  <div className="flex justify-between gap-4 text-sm"><span className="text-[#718077]">Guest</span><span className="font-semibold text-[#2B3C32]">{confirmation.guestName}</span></div>
                  <div className="flex justify-between gap-4 text-sm"><span className="text-[#718077]">Stay</span><span className="font-semibold text-[#2B3C32]">{formatDate(checkIn)} – {formatDate(checkOut)}</span></div>
                  <div className="flex justify-between gap-4 text-sm"><span className="text-[#718077]">Rooms</span><span className="font-semibold text-[#2B3C32]">{confirmation.rooms} × {confirmation.roomType}</span></div>
                  <div className="flex justify-between gap-4 border-t border-[#E1E8E3] pt-3 text-sm"><span className="font-semibold text-[#42554A]">Room total</span><span className="font-bold tabular-nums text-[#203A2C]">{formatPrice(confirmation.totalAmount, confirmation.currency)}</span></div>
                </div>
                <div className="mt-5">
                  <p className="text-xs font-semibold text-[#56675D]">Booking reference{confirmation.reservations.length === 1 ? '' : 's'}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {confirmation.reservations.map((reservation) => <span key={reservation.reference} className="rounded-md bg-[#EEF3EF] px-3 py-2 text-sm font-bold tracking-wide text-[#28553F]">{reservation.reference}</span>)}
                  </div>
                </div>
                <p className="mt-4 text-xs leading-5 text-[#738077]">{confirmation.payment}</p>
                <button type="button" onClick={() => { setSelectedStay(null); setSelectedRoomType(null); setConfirmation(null); setSearched(false); setResults(null) }} className="mt-6 min-h-11 w-full rounded-md bg-[#174C3D] px-4 text-sm font-semibold text-white hover:bg-[#123D31]">Done</button>
              </div>
            ) : (
              <form onSubmit={submitBooking} className="px-5 py-5 sm:px-6">
                <div className="grid grid-cols-2 gap-3 rounded-lg bg-[#F4F7F4] p-3 text-sm">
                  <div><p className="text-xs text-[#718077]">Dates</p><p className="mt-1 font-semibold text-[#293B31]">{formatDate(checkIn)} – {formatDate(checkOut)}</p></div>
                  <div><p className="text-xs text-[#718077]">Guests and rooms</p><p className="mt-1 font-semibold text-[#293B31]">{guestSummary}</p></div>
                  <div className="col-span-2 border-t border-[#DCE5DE] pt-3"><p className="text-xs text-[#718077]">Room price · {nights} night{nights === 1 ? '' : 's'}</p><p className="mt-1 text-lg font-bold tabular-nums text-[#203A2C]">{formatPrice(selectedRoomType.nightlyPrice * nights * rooms, selectedStay.currency)}</p></div>
                </div>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <label className="block space-y-1.5 sm:col-span-2"><span className="text-sm font-semibold text-[#42554A]">Full name</span><input required minLength={2} maxLength={120} value={guestName} onChange={(event) => setGuestName(event.target.value)} autoComplete="name" placeholder="Name of the lead guest" className="h-11 w-full rounded-md border border-[#CDD8D0] bg-white px-3 text-sm text-[#25372D] outline-none focus:border-[#5C8C70] focus:ring-2 focus:ring-[#D8E9DD]" /></label>
                  <label className="block space-y-1.5"><span className="text-sm font-semibold text-[#42554A]">Phone number</span><input required minLength={7} maxLength={30} value={guestPhone} onChange={(event) => setGuestPhone(event.target.value)} autoComplete="tel" type="tel" placeholder="+256…" className="h-11 w-full rounded-md border border-[#CDD8D0] bg-white px-3 text-sm text-[#25372D] outline-none focus:border-[#5C8C70] focus:ring-2 focus:ring-[#D8E9DD]" /></label>
                  <label className="block space-y-1.5"><span className="text-sm font-semibold text-[#42554A]">Email <span className="font-normal text-[#859188]">· optional</span></span><input value={guestEmail} onChange={(event) => setGuestEmail(event.target.value)} autoComplete="email" type="email" maxLength={200} placeholder="name@example.com" className="h-11 w-full rounded-md border border-[#CDD8D0] bg-white px-3 text-sm text-[#25372D] outline-none focus:border-[#5C8C70] focus:ring-2 focus:ring-[#D8E9DD]" /></label>
                  <label className="block space-y-1.5 sm:col-span-2"><span className="text-sm font-semibold text-[#42554A]">Note to the property <span className="font-normal text-[#859188]">· optional</span></span><textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={500} rows={3} placeholder="Arrival time or a request for the property" className="w-full resize-y rounded-md border border-[#CDD8D0] bg-white px-3 py-2.5 text-sm text-[#25372D] outline-none focus:border-[#5C8C70] focus:ring-2 focus:ring-[#D8E9DD]" /></label>
                </div>

                <div className="mt-5 rounded-lg border border-[#E3E9E4] px-3 py-3 text-xs leading-5 text-[#637268]">
                  Your reservation is confirmed immediately if rooms remain available. Payment is made directly to the property; HostPro does not collect payment for this booking.
                </div>
                {bookingError && <p role="alert" className="mt-3 rounded-md bg-[#FFF3F1] px-3 py-2 text-sm text-[#933F37]">{bookingError}</p>}
                <button type="submit" disabled={booking} className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-[#174C3D] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#123D31] disabled:cursor-wait disabled:opacity-65">
                  {booking ? 'Confirming reservation…' : 'Confirm reservation'}
                </button>
                <p className="mt-3 text-center text-[11px] leading-5 text-[#869188]">By confirming, you agree that the property may contact you about this reservation.</p>
              </form>
            )}
          </section>
        </div>
      )}
    </main>
  )
}
