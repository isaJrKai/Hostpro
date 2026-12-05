import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, ArrowUpRight, MapPin, Phone, Globe2 } from 'lucide-react'
import { db } from '@/lib/db'

type Props = {\n  params: Promise<{ slug: string }>\n  searchParams?: Promise<{ checkIn?: string; checkOut?: string; adults?: string; children?: string; rooms?: string }>\n}

async function getProfile(slug: string) {
  return db.discoverProfile.findFirst({
    where: { slug, isPublished: true, business: { is: { onboardingComplete: true } } },
    select: {
      slug: true, headline: true, description: true, city: true, region: true, country: true,
      publicAddress: true, coverImageUrl: true, galleryUrls: true, categories: true, amenities: true,
      websiteUrl: true, bookingUrl: true, contactPhone: true, priceLevel: true,
      business: { select: { name: true, type: true, venueCode: true, logoUrl: true } },
    },
  })
}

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

function dateAfter(value: string, days: number): string {
  const date = new Date(value + 'T12:00:00.000Z')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function typeLabel(type: string) {
  if (type === 'HOTEL_RESTAURANT_BAR') return 'Hotel · Restaurant · Bar'
  if (type === 'HOTEL_RESTAURANT') return 'Hotel · Restaurant'
  if (type === 'HOTEL') return 'Hotel'
  if (type === 'RESTAURANT') return 'Restaurant'
  if (type === 'BAR') return 'Bar'
  return 'Hospitality'
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const profile = await getProfile(slug)
  if (!profile) return { title: 'Venue not found | HostPro Discover' }
  return {
    title: profile.business.name + ' | HostPro Discover',
    description: profile.description.slice(0, 155),
    openGraph: {
      title: profile.business.name,
      description: profile.description.slice(0, 200),
      images: profile.coverImageUrl ? [profile.coverImageUrl] : [],
      type: 'website',
    },
  }
}

export default async function DiscoverVenuePage({ params, searchParams }: Props) {
  const { slug } = await params
  const requested = searchParams ? await searchParams : {}
  const profile = await getProfile(slug)
  if (!profile) notFound()

  const checkIn = /^\d{4}-\d{2}-\d{2}$/.test(requested.checkIn || '') ? requested.checkIn! : dateOffset(1)
  const checkOut = /^\d{4}-\d{2}-\d{2}$/.test(requested.checkOut || '') && requested.checkOut! > checkIn
    ? requested.checkOut!
    : dateOffset(2)
  const adults = Math.max(1, Math.min(20, Number.parseInt(requested.adults || '2', 10) || 2))
  const children = Math.max(0, Math.min(20, Number.parseInt(requested.children || '0', 10) || 0))
  const rooms = Math.max(1, Math.min(6, Number.parseInt(requested.rooms || '1', 10) || 1))
  const menuHref = profile.business.venueCode
    ? '/guest?venue=' + encodeURIComponent(profile.business.venueCode)
    : '/guest'
  const staySearch = new URLSearchParams({
    city: profile.city,
    checkIn,
    checkOut,
    adults: String(Math.max(adults, rooms)),
    children: String(children),
    rooms: String(rooms),
  })
  const isHotel = profile.business.type.includes('HOTEL')
  const primaryHref = isHotel
    ? '/?' + staySearch.toString()
    : profile.bookingUrl || menuHref
  const primaryLabel = isHotel
    ? 'Check room availability'
    : profile.bookingUrl ? 'Book or reserve' : 'Explore menu'
  const price = profile.priceLevel
    ? ({ BUDGET: 'Good value', MODERATE: 'Mid-range', UPSCALE: 'Upscale', LUXURY: 'Luxury' } as Record<string, string>)[profile.priceLevel]
    : null

  return (
    <main className="min-h-screen bg-background">
      <header className="border-b border-foreground/15">
        <div className="mx-auto flex max-w-[1320px] items-center justify-between px-6 py-5 sm:px-10">
          <Link href="/" className="inline-flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.13em] text-muted-foreground transition-colors hover:text-primary">
            <ArrowLeft className="h-4 w-4" />
            Back to stays
          </Link>
          <Link href="/" className="font-serif text-[25px] leading-none tracking-[-0.06em]">hostpro</Link>
        </div>
      </header>

      <article className="mx-auto max-w-[1320px] px-6 pb-24 pt-8 sm:px-10 sm:pt-12">
        <div className="relative overflow-hidden bg-[#e9e5db]">
          {profile.coverImageUrl ? (
            <img
              src={profile.coverImageUrl}
              alt={profile.business.name + ' venue'}
              className="max-h-[680px] min-h-[260px] w-full object-cover sm:aspect-[16/7]"
            />
          ) : (
            <div className="flex min-h-[260px] items-center justify-center px-8 py-10 sm:min-h-[420px]">
              {profile.business.logoUrl ? (
                <img src={profile.business.logoUrl} alt={profile.business.name + ' logo'} className="max-h-32 max-w-[260px] object-contain" />
              ) : (
                <span className="font-serif text-[clamp(8rem,24vw,18rem)] leading-none tracking-[-0.09em] text-[#496557]/35">
                  {profile.business.name.trim().charAt(0).toLocaleUpperCase()}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="mt-12 grid gap-14 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-20">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-hospitality-copper">{typeLabel(profile.business.type)}</p>
            <h1 className="mt-4 max-w-4xl font-serif text-[clamp(3rem,6vw,5.5rem)] leading-[0.98] tracking-[-0.055em]">{profile.business.name}</h1>
            <p className="mt-5 max-w-3xl font-serif text-xl leading-relaxed text-muted-foreground sm:text-2xl">{profile.headline}</p>
            <p className="mt-7 flex items-start gap-3 text-sm leading-6 text-muted-foreground">
              <MapPin className="mt-1 h-4 w-4 shrink-0 text-hospitality-copper" />
              {[profile.publicAddress, profile.city, profile.region, profile.country].filter(Boolean).join(', ')}
            </p>

            <section className="mt-16 max-w-3xl border-t border-foreground/15 pt-8">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-hospitality-copper">About</p>
              <h2 className="mt-3 font-serif text-3xl tracking-[-0.035em]">About this venue</h2>
              <p className="mt-5 whitespace-pre-line text-base leading-8 text-muted-foreground">{profile.description}</p>
            </section>

            {profile.categories.length > 0 && (
              <section className="mt-12 border-t border-foreground/15 pt-7">
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-hospitality-copper">What to expect</p>
                <div className="mt-5 flex flex-wrap gap-x-7 gap-y-3">
                  {profile.categories.map(item => <span key={item} className="text-sm text-foreground">{item}</span>)}
                </div>
              </section>
            )}

            {profile.amenities.length > 0 && (
              <section className="mt-12 border-t border-foreground/15 pt-7">
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-hospitality-copper">Facilities</p>
                <div className="mt-5 grid gap-x-8 gap-y-3 sm:grid-cols-2">
                  {profile.amenities.map(item => <span key={item} className="border-b border-foreground/10 pb-3 text-sm text-muted-foreground">{item}</span>)}
                </div>
              </section>
            )}

            {profile.galleryUrls.length > 0 && (
              <section className="mt-14 border-t border-foreground/15 pt-8">
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-hospitality-copper">Gallery</p>
                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  {profile.galleryUrls.map((url, index) => (
                    <img key={url} src={url} alt={profile.business.name + ' gallery ' + (index + 1)} loading="lazy" className="aspect-[5/4] w-full object-cover" />
                  ))}
                </div>
              </section>
            )}
          </div>

          <aside className="h-fit border-t border-hospitality-copper/60 pt-7 lg:sticky lg:top-8 lg:border-t-0 lg:border-l lg:pl-9">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-hospitality-copper">{isHotel ? 'Book on HostPro' : 'Contact & bookings'}</p>
            <h2 className="mt-3 font-serif text-3xl leading-tight tracking-[-0.04em]">{isHotel ? 'Check room availability.' : 'Contact the venue.'}</h2>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">
              {isHotel
                ? 'Choose your dates and guest count to see available room types and current rates. Your reservation is recorded in the property’s HostPro workspace.'
                : 'Call the venue or use its booking link for reservations and questions.'}
            </p>

            {primaryHref && (
              <a
                href={primaryHref}
                target={profile.bookingUrl ? '_blank' : undefined}
                rel={profile.bookingUrl ? 'noopener noreferrer' : undefined}
                className="mt-7 inline-flex min-h-12 w-full items-center justify-center gap-3 bg-primary px-5 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-primary-foreground transition-colors hover:bg-primary/90"
              >
                {primaryLabel}
                <ArrowUpRight className="h-4 w-4" />
              </a>
            )}

            {isHotel && (
              <p className="mt-3 text-xs leading-5 text-muted-foreground">Pay the property directly. Online payment is not enabled for this reservation yet.</p>
            )}

            {isHotel && (
              <p className="mt-3 text-xs leading-5 text-muted-foreground">Pay the property directly. Online payment is not enabled for this reservation yet.</p>
            )}

            {profile.contactPhone && (
              <a href={'tel:' + profile.contactPhone.replace(/[^+\d]/g, '')} className="mt-5 flex items-center gap-3 border-b border-foreground/15 pb-4 text-sm text-foreground hover:text-primary">
                <Phone className="h-4 w-4 text-hospitality-copper" />
                {profile.contactPhone}
              </a>
            )}

            {profile.bookingUrl && isHotel && (
              <a href={profile.bookingUrl} target="_blank" rel="noopener noreferrer" className="mt-4 flex items-center gap-3 border-b border-foreground/15 pb-4 text-sm text-foreground hover:text-primary">
                <Globe2 className="h-4 w-4 text-hospitality-copper" />
                Visit the property’s other booking site
              </a>
            )}

            {profile.bookingUrl && isHotel && (
              <a href={profile.bookingUrl} target="_blank" rel="noopener noreferrer" className="mt-4 flex items-center gap-3 border-b border-foreground/15 pb-4 text-sm text-foreground hover:text-primary">
                <Globe2 className="h-4 w-4 text-hospitality-copper" />
                Visit the property’s other booking site
              </a>
            )}

            {profile.websiteUrl && (
              <a href={profile.websiteUrl} target="_blank" rel="noopener noreferrer" className="mt-4 flex items-center gap-3 border-b border-foreground/15 pb-4 text-sm text-foreground hover:text-primary">
                <Globe2 className="h-4 w-4 text-hospitality-copper" />
                Visit website
              </a>
            )}

            {price && (
              <p className="mt-5 text-xs text-muted-foreground">Price positioning <span className="ml-2 font-semibold text-foreground">{price}</span></p>
            )}
          </aside>
        </div>
      </article>

      <footer className="border-t border-foreground/20">
        <div className="mx-auto flex max-w-[1320px] items-center justify-between px-6 py-8 sm:px-10">
          <Link href="/" className="font-serif text-xl tracking-[-0.06em]">hostpro</Link>
          <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-primary hover:text-hospitality-copper">
            Explore more places
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      </footer>
    </main>
  )
}
