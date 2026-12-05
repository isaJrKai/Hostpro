import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod/v4'
import { db } from '@/lib/db'
import {
  checkRateLimit,
  formatRateLimitRetryAfter,
  getClientIp,
} from '@/lib/rate-limit'

const HOTEL_TYPES = ['HOTEL', 'HOTEL_RESTAURANT', 'HOTEL_RESTAURANT_BAR']
const ACTIVE_RESERVATION_STATES = ['CONFIRMED', 'CHECKED_IN']
const UNSELLABLE_ROOM_STATES = ['MAINTENANCE', 'OUT_OF_SERVICE']
const DAY_MS = 86_400_000

const searchSchema = z.object({
  city: z.string().trim().max(80).default(''),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  adults: z.coerce.number().int().min(1).max(20).default(2),
  children: z.coerce.number().int().min(0).max(20).default(0),
  rooms: z.coerce.number().int().min(1).max(6).default(1),
})

const bookingSchema = z.object({
  slug: z.string().trim().min(1).max(120),
  roomTypeId: z.string().min(1).max(64),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  adults: z.number().int().min(1).max(20),
  children: z.number().int().min(0).max(20),
  rooms: z.number().int().min(1).max(6).default(1),
  guestName: z.string().trim().min(2).max(120),
  guestPhone: z.string().trim().min(7).max(30).refine(
    (value) => value.replace(/\D/g, '').length >= 7,
    'Enter a valid phone number.'
  ),
  guestEmail: z.union([z.string().trim().email().max(200), z.literal('')]).optional(),
  notes: z.string().trim().max(500).optional(),
}).strict()

function parseDateOnly(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(value + 'T00:00:00.000Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
    ? date
    : null
}

function ugandaToday(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Kampala',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return value('year') + '-' + value('month') + '-' + value('day')
}

function validateStay(checkIn: string, checkOut: string) {
  const start = parseDateOnly(checkIn)
  const end = parseDateOnly(checkOut)
  if (!start || !end || checkIn < ugandaToday() || end <= start) return null
  const nights = Math.round((end.getTime() - start.getTime()) / DAY_MS)
  if (nights < 1 || nights > 90) return null
  return { start, end, nights }
}

function parseAmenities(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value)
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string').slice(0, 12)
      : []
  } catch {
    return value.split(',').map((item) => item.trim()).filter(Boolean).slice(0, 12)
  }
}

function distributeGuests(adults: number, children: number, rooms: number, maxGuests: number) {
  const allocation = Array.from({ length: rooms }, () => ({ adults: 1, children: 0 }))
  let remainingAdults = adults - rooms
  let cursor = 0
  while (remainingAdults > 0) {
    const room = allocation[cursor % rooms]
    if (room.adults + room.children < maxGuests) {
      room.adults += 1
      remainingAdults -= 1
    }
    cursor += 1
  }

  let remainingChildren = children
  cursor = 0
  while (remainingChildren > 0) {
    const room = allocation[cursor % rooms]
    if (room.adults + room.children < maxGuests) {
      room.children += 1
      remainingChildren -= 1
    }
    cursor += 1
  }
  return allocation
}

function limited(response: NextResponse, windowMs = 900_000) {
  response.headers.set('Retry-After', String(formatRateLimitRetryAfter(windowMs)))
  return response
}

export async function GET(request: NextRequest) {
  const windowMs = 900_000
  const ip = getClientIp(request)
  if (!(await checkRateLimit('public:stays:search:' + ip, 90, windowMs))) {
    return limited(
      NextResponse.json(
        { error: 'Too many searches. Please try again shortly.' },
        { status: 429 }
      ),
      windowMs
    )
  }

  const parsed = searchSchema.safeParse({
    city: request.nextUrl.searchParams.get('city') ?? '',
    checkIn: request.nextUrl.searchParams.get('checkIn'),
    checkOut: request.nextUrl.searchParams.get('checkOut'),
    adults: request.nextUrl.searchParams.get('adults') ?? '2',
    children: request.nextUrl.searchParams.get('children') ?? '0',
    rooms: request.nextUrl.searchParams.get('rooms') ?? '1',
  })
  if (!parsed.success) {
    return NextResponse.json({ error: 'Enter a destination, valid dates and guest counts.' }, { status: 400 })
  }

  const input = parsed.data
  const stay = validateStay(input.checkIn, input.checkOut)
  if (!stay || input.adults < input.rooms) {
    return NextResponse.json(
      { error: 'Check-in must be today or later, check-out must be after check-in, and each room needs at least one adult.' },
      { status: 400 }
    )
  }
  const guestCount = input.adults + input.children

  try {
    const profiles = await db.discoverProfile.findMany({
      where: {
        isPublished: true,
        country: { equals: 'Uganda', mode: 'insensitive' },
        ...(input.city
          ? { OR: [
              { city: { contains: input.city, mode: 'insensitive' } },
              { region: { contains: input.city, mode: 'insensitive' } },
              { publicAddress: { contains: input.city, mode: 'insensitive' } },
            ] }
          : {}),
        business: {
          is: {
            onboardingComplete: true,
            type: { in: HOTEL_TYPES },
          },
        },
      },
      select: {
        slug: true,
        headline: true,
        description: true,
        city: true,
        region: true,
        country: true,
        publicAddress: true,
        coverImageUrl: true,
        galleryUrls: true,
        amenities: true,
        priceLevel: true,
        business: {
          select: {
            id: true,
            name: true,
            type: true,
            currency: true,
            logoUrl: true,
            rooms: {
              where: {
                status: { notIn: UNSELLABLE_ROOM_STATES },
                reservations: {
                  none: {
                    status: { in: ACTIVE_RESERVATION_STATES },
                    checkIn: { lt: stay.end },
                    checkOut: { gt: stay.start },
                  },
                },
              },
              select: {
                id: true,
                type: {
                  select: {
                    id: true,
                    name: true,
                    description: true,
                    basePrice: true,
                    maxGuests: true,
                    amenities: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: [{ publishedAt: 'desc' }, { updatedAt: 'desc' }],
      take: 100,
    })

    const items = profiles.flatMap((profile) => {
      const grouped = new Map<string, {
        id: string
        name: string
        description: string | null
        nightlyPrice: number
        maxGuests: number
        amenities: string[]
        availableRooms: number
      }>()
      for (const room of profile.business.rooms) {
        const type = room.type
        if (type.maxGuests * input.rooms < guestCount || Number(type.basePrice) <= 0) continue
        const existing = grouped.get(type.id)
        if (existing) {
          existing.availableRooms += 1
        } else {
          grouped.set(type.id, {
            id: type.id,
            name: type.name,
            description: type.description,
            nightlyPrice: Number(type.basePrice),
            maxGuests: type.maxGuests,
            amenities: parseAmenities(type.amenities),
            availableRooms: 1,
          })
        }
      }
      const roomTypes = [...grouped.values()]
        .filter((type) => type.availableRooms >= input.rooms)
        .sort((a, b) => a.nightlyPrice - b.nightlyPrice)
      if (roomTypes.length === 0) return []
      return [{
        slug: profile.slug,
        name: profile.business.name,
        type: profile.business.type,
        headline: profile.headline,
        description: profile.description,
        city: profile.city,
        region: profile.region,
        country: profile.country,
        address: profile.publicAddress,
        coverImageUrl: profile.coverImageUrl,
        galleryUrls: profile.galleryUrls,
        amenities: profile.amenities,
        priceLevel: profile.priceLevel,
        currency: profile.business.currency,
        nights: stay.nights,
        rooms: input.rooms,
        totalGuests: guestCount,
        startingNightlyPrice: roomTypes[0].nightlyPrice,
        startingStayPrice: roomTypes[0].nightlyPrice * stay.nights * input.rooms,
        roomTypes,
      }]
    }).sort((a, b) => a.startingNightlyPrice - b.startingNightlyPrice)

    return NextResponse.json(
      {
        items,
        total: items.length,
        search: {
          city: input.city,
          checkIn: input.checkIn,
          checkOut: input.checkOut,
          nights: stay.nights,
          adults: input.adults,
          children: input.children,
          rooms: input.rooms,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error) {
    console.error('[public-stays] Search failed:', error)
    return NextResponse.json({ error: 'We could not search availability right now. Please try again.' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const windowMs = 900_000
  const ip = getClientIp(request)
  if (!(await checkRateLimit('public:stays:booking:' + ip, 8, windowMs))) {
    return limited(
      NextResponse.json(
        { error: 'Too many booking attempts. Please try again later.' },
        { status: 429 }
      ),
      windowMs
    )
  }

  const parsed = bookingSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Check the guest details and booking information.' }, { status: 400 })
  }
  const input = parsed.data
  const stay = validateStay(input.checkIn, input.checkOut)
  if (!stay || input.adults < input.rooms) {
    return NextResponse.json({ error: 'Choose valid dates and at least one adult per room.' }, { status: 400 })
  }

  try {
    const profile = await db.discoverProfile.findFirst({
      where: {
        slug: input.slug,
        isPublished: true,
        country: { equals: 'Uganda', mode: 'insensitive' },
        business: {
          is: {
            onboardingComplete: true,
            type: { in: HOTEL_TYPES },
          },
        },
      },
      select: {
        businessId: true,
        business: { select: { name: true, currency: true } },
      },
    })
    if (!profile) {
      return NextResponse.json({ error: 'This property is not currently available to book on HostPro.' }, { status: 404 })
    }

    const roomType = await db.roomType.findFirst({
      where: { id: input.roomTypeId, businessId: profile.businessId },
      select: { id: true, name: true, basePrice: true, maxGuests: true },
    })
    if (!roomType) {
      return NextResponse.json({ error: 'That room type is no longer available.' }, { status: 404 })
    }
    if (roomType.maxGuests * input.rooms < input.adults + input.children) {
      return NextResponse.json({ error: 'The selected room type cannot accommodate this guest count.' }, { status: 400 })
    }
    const guestsByRoom = distributeGuests(input.adults, input.children, input.rooms, roomType.maxGuests)

    const nightlyPrice = Number(roomType.basePrice)
    if (!Number.isFinite(nightlyPrice) || nightlyPrice <= 0) {
      return NextResponse.json(
        { error: 'This property has not published a room rate yet.' },
        { status: 409 }
      )
    }
    const totalAmount = nightlyPrice * stay.nights
    const guestEmail = input.guestEmail?.trim() || null
    const guestNotes = input.notes?.trim()
    const lockKey = 'public-booking-type:' + profile.businessId + ':' + roomType.id

    const reservations = await db.$transaction(async (tx) => {
      // Serialize public bookings for this room type, then take the same
      // per-room advisory locks used by the authenticated reservation API.
      await tx.$queryRaw`SELECT 1 AS "locked" FROM (SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))) AS lock_result`

      const candidates = await tx.room.findMany({
        where: {
          businessId: profile.businessId,
          typeId: roomType.id,
          status: { notIn: UNSELLABLE_ROOM_STATES },
          reservations: {
            none: {
              status: { in: ACTIVE_RESERVATION_STATES },
              checkIn: { lt: stay.end },
              checkOut: { gt: stay.start },
            },
          },
        },
        select: { id: true, number: true },
        orderBy: { number: 'asc' },
      })

      const allocated: { id: string; number: string }[] = []
      for (const room of candidates) {
        if (allocated.length >= input.rooms) break
        const roomLockKey = 'room:' + profile.businessId + ':' + room.id
        await tx.$queryRaw`SELECT 1 AS "locked" FROM (SELECT pg_advisory_xact_lock(hashtextextended(${roomLockKey}, 0))) AS lock_result`
        const overlap = await tx.roomReservation.findFirst({
          where: {
            businessId: profile.businessId,
            roomId: room.id,
            status: { in: ACTIVE_RESERVATION_STATES },
            checkIn: { lt: stay.end },
            checkOut: { gt: stay.start },
          },
          select: { id: true },
        })
        if (!overlap) allocated.push(room)
      }

      if (allocated.length !== input.rooms) return null

      const created: { reference: string; checkIn: Date; checkOut: Date; totalAmount: number }[] = []
      for (let index = 0; index < allocated.length; index += 1) {
        const adultsForRoom = guestsByRoom[index].adults
        const childrenForRoom = guestsByRoom[index].children
        const reservation = await tx.roomReservation.create({
          data: {
            guestName: input.guestName,
            guestEmail,
            guestPhone: input.guestPhone,
            roomId: allocated[index].id,
            checkIn: stay.start,
            checkOut: stay.end,
            adults: adultsForRoom,
            children: childrenForRoom,
            notes: ['HostPro online booking', guestNotes].filter(Boolean).join(' — ') || null,
            totalAmount,
            businessId: profile.businessId,
          },
          select: { id: true, checkIn: true, checkOut: true, totalAmount: true },
        })
        created.push({
          reference: 'HP-' + reservation.id.slice(-8).toUpperCase(),
          checkIn: reservation.checkIn,
          checkOut: reservation.checkOut,
          totalAmount: Number(reservation.totalAmount),
        })
      }
      return created
    }, { isolationLevel: 'ReadCommitted', maxWait: 5_000, timeout: 20_000 })

    if (!reservations) {
      return NextResponse.json(
        { error: 'Those rooms were just booked. Search again to see the latest availability.' },
        { status: 409 }
      )
    }

    return NextResponse.json({
      confirmed: true,
      propertyName: profile.business.name,
      roomType: roomType.name,
      guestName: input.guestName,
      guestPhone: input.guestPhone,
      currency: profile.business.currency,
      nights: stay.nights,
      rooms: input.rooms,
      totalAmount: totalAmount * input.rooms,
      payment: 'Pay the property directly. Online payments are not enabled for this booking yet.',
      reservations,
    }, { status: 201 })
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : 'UNKNOWN'
    console.error('[public-stays] Booking creation failed:', { code })
    if (code === 'P2004' || code === 'P2034') {
      return NextResponse.json(
        { error: 'Availability changed while you were booking. Search again and choose another room.' },
        { status: 409 }
      )
    }
    return NextResponse.json({ error: 'We could not complete this booking. Please try again.' }, { status: 500 })
  }
}
