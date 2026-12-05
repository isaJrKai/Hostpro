'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, MapPin, Search } from 'lucide-react'

type Listing = {
  slug: string
  name: string
  type: string
  headline: string
  description: string
  city: string
  region: string | null
  country: string
  coverImageUrl: string | null
  categories: string[]
  priceLevel: string | null
}
type Result = { items: Listing[]; total: number; page: number; totalPages: number }

const categories = [
  { value: 'HOTEL', title: 'Stays', subtitle: 'Hotels, lodges & retreats', slot: '01', alt: 'Hotel and accommodation photography' },
  { value: 'RESTAURANT', title: 'Dining', subtitle: 'Restaurants, cafés & tables', slot: '02', alt: 'Restaurant and dining photography' },
  { value: 'BAR', title: 'After hours', subtitle: 'Bars, lounges & nightlife', slot: '03', alt: 'Bar and lounge photography' },
]

const labelFor = (type: string) => {
  if (type.includes('HOTEL') && (type.includes('RESTAURANT') || type.includes('BAR'))) return 'Stay · Eat · Drink'
  if (type.includes('HOTEL')) return 'Stay'
  if (type.includes('RESTAURANT')) return 'Dining'
  return 'Drinks & nightlife'
}

function PhotoSlot({ label, number, className = '' }: { label: string; number: string; className?: string }) {
  return (
    <div
      role="img"
      aria-label={label + ' photo placeholder'}
      className={'relative isolate overflow-hidden border border-[#d7d2c6] bg-[#e9e5db] ' + className}
    >
      <div className="absolute inset-3 border border-[#718174]/25 sm:inset-4" />
      <div className="absolute left-6 top-6 flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[0.2em] text-[#52675a] sm:left-8 sm:top-8">
        <span className="h-1.5 w-1.5 rounded-full bg-[#9a563f]" />
        Photography · {number}
      </div>
      <div className="absolute bottom-6 left-6 right-6 flex items-end justify-between gap-4 sm:bottom-8 sm:left-8 sm:right-8">
        <span className="max-w-[75%] font-serif text-[clamp(1.8rem,4vw,3.3rem)] leading-[.98] tracking-[-0.045em] text-[#35483e]">{label}</span>
        <span className="pb-1 text-[9px] font-semibold uppercase tracking-[0.16em] text-[#68786b]">Image slot</span>
      </div>
    </div>
  )
}

export function DiscoverBrowser() {
  const [q, setQ] = useState('')
  const [city, setCity] = useState('')
  const [type, setType] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<Result | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setLoading(true)
      setError('')
      const params = new URLSearchParams({ page: String(page), limit: '12' })
      if (q.trim()) params.set('q', q.trim())
      if (city.trim()) params.set('city', city.trim())
      if (type) params.set('type', type)

      try {
        const response = await fetch('/api/discover?' + params.toString(), {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        })
        const body = await response.json()
        if (!response.ok) throw new Error(body.error || 'Unable to load places.')
        setResult(body as Result)
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(err instanceof Error ? err.message : 'Unable to load places.')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 220)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [q, city, type, page, retry])

  const chooseCategory = (value: string) => {
    setType(value)
    setPage(1)
    document.getElementById('venues')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const clear = () => {
    setQ('')
    setCity('')
    setType('')
    setPage(1)
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b border-foreground/15">
        <div className="mx-auto flex max-w-[1380px] items-center justify-between px-6 py-5 sm:px-10">
          <Link href="/" aria-label="HostPro Discover home" className="inline-flex items-center gap-4">
            <span className="font-serif text-[27px] leading-none tracking-[-0.07em]">hostpro</span>
            <span className="h-5 w-px bg-foreground/20" />
            <span className="text-[9px] font-semibold uppercase tracking-[0.24em] text-muted-foreground">Discover</span>
          </Link>
          <nav aria-label="Explore categories" className="hidden items-center gap-9 md:flex">
            {categories.map(category => (
              <button key={category.value} type="button" onClick={() => chooseCategory(category.value)} className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground transition-colors hover:text-primary">
                {category.title}
              </button>
            ))}
          </nav>
          <span className="text-[9px] font-semibold uppercase tracking-[0.18em] text-hospitality-copper">Places worth finding</span>
        </div>
      </header>

      <section className="mx-auto grid max-w-[1380px] gap-10 px-6 pb-16 pt-10 sm:px-10 sm:pt-14 lg:grid-cols-[.92fr_1.08fr] lg:items-center lg:gap-14 lg:pb-20 lg:pt-16">
        <div className="max-w-[630px]">
          <p className="mb-7 flex items-center gap-3 text-[10px] font-semibold uppercase tracking-[0.24em] text-hospitality-copper">
            <span className="h-px w-9 bg-hospitality-copper" />
            The HostPro guide
          </p>
          <h1 className="font-serif text-[clamp(3.4rem,7.3vw,6.6rem)] leading-[.94] tracking-[-0.06em]">
            Find your
            <br />
            <em className="font-normal text-primary">next place.</em>
          </h1>
          <p className="mt-7 max-w-[460px] text-[15px] leading-7 text-muted-foreground">
            Considered stays, memorable tables and places to meet. Explore hospitality around you and connect directly with the people behind each place.
          </p>

          <div className="mt-10 grid border-y border-foreground/25 sm:grid-cols-[minmax(0,1fr)_minmax(170px,.65fr)_auto]">
            <label className="flex min-w-0 items-center gap-3 px-3 py-4 sm:border-r sm:border-foreground/15 sm:px-4">
              <Search className="h-[17px] w-[17px] shrink-0 text-hospitality-copper" strokeWidth={1.6} />
              <span className="min-w-0 flex-1">
                <span className="block text-[9px] font-semibold uppercase tracking-[0.17em] text-muted-foreground">What are you looking for?</span>
                <input value={q} onChange={event => { setQ(event.target.value); setPage(1) }} placeholder="A place, name or experience" className="mt-1 h-7 w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground/75" />
              </span>
            </label>
            <label className="flex min-w-0 items-center gap-3 border-t border-foreground/15 px-3 py-4 sm:border-t-0 sm:px-4">
              <MapPin className="h-[17px] w-[17px] shrink-0 text-hospitality-copper" strokeWidth={1.6} />
              <span className="min-w-0 flex-1">
                <span className="block text-[9px] font-semibold uppercase tracking-[0.17em] text-muted-foreground">Where?</span>
                <input value={city} onChange={event => { setCity(event.target.value); setPage(1) }} placeholder="City or area" className="mt-1 h-7 w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground/75" />
              </span>
            </label>
            <button type="button" onClick={() => { setPage(1); setRetry(value => value + 1) }} className="flex items-center justify-center gap-2 border-t border-foreground/15 bg-primary px-6 py-4 text-[10px] font-semibold uppercase tracking-[0.15em] text-primary-foreground transition-colors hover:bg-primary/90 sm:border-l sm:border-t-0">
              Explore
              <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <PhotoSlot label="A sense of place" number="01 · Hero" className="aspect-[1.18] min-h-[290px] w-full sm:aspect-[1.35] lg:aspect-[1.14]" />
      </section>

      <section className="border-y border-foreground/15 bg-[#f0ede5]">
        <div className="mx-auto max-w-[1380px] px-6 py-14 sm:px-10 sm:py-20">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-[0.22em] text-hospitality-copper">Find your kind of place</p>
              <h2 className="mt-3 font-serif text-4xl tracking-[-0.045em] sm:text-5xl">Explore by experience</h2>
            </div>
            <p className="max-w-sm text-sm leading-6 text-muted-foreground">From a quiet weekend away to a table worth sharing, start with what you have in mind.</p>
          </div>

          <div className="grid gap-7 md:grid-cols-3 md:gap-5">
            {categories.map(category => (
              <button key={category.value} type="button" onClick={() => chooseCategory(category.value)} aria-pressed={type === category.value} className="group block min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4">
                <PhotoSlot label={category.title} number={category.slot + ' · ' + category.alt} className="aspect-[1.12] transition-colors group-hover:border-hospitality-copper/70" />
                <div className="flex items-center justify-between gap-4 pt-4">
                  <div>
                    <h3 className="font-serif text-[27px] leading-tight tracking-[-0.035em] group-hover:text-primary">{category.title}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">{category.subtitle}</p>
                  </div>
                  <ArrowUpRight className="h-5 w-5 shrink-0 text-hospitality-copper transition-transform group-hover:-translate-y-1 group-hover:translate-x-1" />
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section id="venues" className="mx-auto max-w-[1380px] scroll-mt-8 px-6 pb-24 pt-16 sm:px-10 sm:pt-20">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[0.22em] text-hospitality-copper">The directory</p>
            <h2 className="mt-3 font-serif text-4xl tracking-[-0.045em] sm:text-5xl">{type ? categories.find(category => category.value === type)?.title || 'Places' : 'Places to discover'}</h2>
          </div>
          <p className="text-xs tracking-wide text-muted-foreground" aria-live="polite">{loading ? 'Finding places…' : (result?.total ?? 0) + ' ' + (result?.total === 1 ? 'place' : 'places')}</p>
        </div>

        {(q || city || type) && (
          <div className="mb-6 flex items-center justify-between border-b border-foreground/15 pb-3">
            <p className="text-xs text-muted-foreground">Showing matches for your search</p>
            <button type="button" onClick={clear} className="text-xs font-semibold uppercase tracking-[0.12em] text-primary underline decoration-primary/30 underline-offset-4">Clear filters</button>
          </div>
        )}

        {error && (
          <div role="alert" className="border-y border-destructive/35 py-5 text-sm text-destructive">
            {error}
            <button type="button" onClick={() => setRetry(value => value + 1)} className="ml-3 font-semibold underline underline-offset-4">Try again</button>
          </div>
        )}

        {loading && !result && <div className="border-y border-foreground/15 py-8 text-sm text-muted-foreground">Loading the directory…</div>}

        {result && result.items.length > 0 && (
          <div className="grid gap-x-10 gap-y-14 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-12">
            {result.items.map(item => (
              <Link key={item.slug} href={'/discover/' + encodeURIComponent(item.slug)} className="group block min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4">
                <div className="relative aspect-[1.22] overflow-hidden bg-[#e9e5db]">
                  {item.coverImageUrl ? <img src={item.coverImageUrl} alt={item.name + ' venue'} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.035]" /> : <PhotoSlot label={item.name} number="Venue image" className="h-full w-full border-0" />}
                </div>
                <div className="pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-hospitality-copper">{item.categories.slice(0, 2).join(' · ') || labelFor(item.type)}</p>
                    <p className="text-[10px] uppercase tracking-[0.13em] text-muted-foreground">{[item.city, item.region].filter(Boolean).join(', ')}</p>
                  </div>
                  <div className="mt-3 flex items-start justify-between gap-4">
                    <h3 className="font-serif text-[28px] leading-tight tracking-[-0.035em] group-hover:text-primary">{item.name}</h3>
                    <ArrowUpRight className="mt-1 h-5 w-5 shrink-0 text-hospitality-copper transition-transform group-hover:-translate-y-1 group-hover:translate-x-1" />
                  </div>
                  <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">{item.headline || item.description}</p>
                </div>
              </Link>
            ))}
          </div>
        )}

        {!loading && !error && result?.items.length === 0 && (
          <div className="border-y border-foreground/20 py-12 sm:py-16">
            <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-hospitality-copper">{q || city || type ? 'No matching places' : 'New places are joining'}</p>
            <h3 className="mt-4 max-w-2xl font-serif text-3xl leading-tight tracking-[-0.04em] sm:text-4xl">
              {q || city || type ? 'Try a different search.' : 'The next place you discover could be close by.'}
            </h3>
            <p className="mt-4 max-w-xl text-sm leading-7 text-muted-foreground">
              {q || city || type ? 'There are no published venues matching those details yet.' : 'As local hotels, restaurants and bars publish their profiles, you’ll find their photographs, useful details and ways to connect here.'}
            </p>
            {(q || city || type) && <button type="button" onClick={clear} className="mt-6 inline-flex items-center gap-2 border-b border-primary pb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">View all places <ArrowUpRight className="h-4 w-4" /></button>}
          </div>
        )}

        {result && result.totalPages > 1 && (
          <div className="mt-16 flex items-center justify-between border-t border-foreground/20 pt-5">
            <button type="button" disabled={page <= 1 || loading} onClick={() => setPage(value => Math.max(1, value - 1))} className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground transition-colors hover:text-foreground disabled:opacity-35">← Previous</button>
            <span className="text-xs tabular-nums text-muted-foreground">Page {page} of {result.totalPages}</span>
            <button type="button" disabled={page >= result.totalPages || loading} onClick={() => setPage(value => Math.min(result.totalPages, value + 1))} className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground transition-colors hover:text-foreground disabled:opacity-35">Next →</button>
          </div>
        )}
      </section>

      <footer className="border-t border-foreground/20">
        <div className="mx-auto flex max-w-[1380px] flex-col gap-3 px-6 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-10">
          <div className="flex items-center gap-4">
            <span className="font-serif text-xl tracking-[-0.06em]">hostpro</span>
            <span className="h-4 w-px bg-foreground/20" />
            <span className="text-[9px] uppercase tracking-[0.18em] text-muted-foreground">Discover good hospitality</span>
          </div>
          <span className="text-xs text-muted-foreground">Stay curious. Find your place.</span>
        </div>
      </footer>
    </main>
  )
}
