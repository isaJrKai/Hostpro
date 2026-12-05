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

const kinds = [
  { label: 'Everything', value: '' },
  { label: 'Places to stay', value: 'HOTEL' },
  { label: 'Places to eat', value: 'RESTAURANT' },
  { label: 'Drinks & nights out', value: 'BAR' },
]

const labelFor = (type: string) => {
  if (type.includes('HOTEL') && (type.includes('RESTAURANT') || type.includes('BAR'))) return 'Stay · Eat · Drink'
  if (type.includes('HOTEL')) return 'Stay'
  if (type.includes('RESTAURANT')) return 'Dining'
  return 'Drinks & nightlife'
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

  const clear = () => {
    setQ('')
    setCity('')
    setType('')
    setPage(1)
  }

  return (
    <main className="min-h-screen bg-background">
      <header className="border-b border-foreground/15">
        <div className="mx-auto flex max-w-[1320px] items-center justify-between px-6 py-5 sm:px-10">
          <Link href="/" className="inline-flex items-center gap-4" aria-label="HostPro home">
            <span className="font-serif text-[25px] leading-none tracking-[-0.06em]">hostpro</span>
            <span className="h-5 w-px bg-foreground/20" />
            <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Discover</span>
          </Link>
          <Link href="/" className="group inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-foreground transition-colors hover:text-hospitality-copper">
            For venue owners
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-[1320px] px-6 pb-12 pt-14 sm:px-10 sm:pb-16 sm:pt-20">
        <p className="mb-7 flex items-center gap-3 text-[10px] font-semibold uppercase tracking-[0.24em] text-hospitality-copper">
          <span className="h-px w-8 bg-hospitality-copper" />
          The HostPro guide
        </p>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(260px,.75fr)] lg:items-end lg:gap-16">
          <h1 className="max-w-[850px] font-serif text-[clamp(3.2rem,7.2vw,6.6rem)] leading-[0.98] tracking-[-0.055em] text-foreground">
            Places to stay,
            <br />
            eat <em className="font-normal text-primary">and gather.</em>
          </h1>
          <div className="max-w-md border-l border-hospitality-copper/60 pb-1 pl-6 lg:mb-2">
            <p className="font-serif text-[22px] leading-snug text-foreground">Good hospitality is personal.</p>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">
              Discover independent hotels, restaurants and bars, with the useful details shared by the people who run them. Then make contact directly.
            </p>
          </div>
        </div>

        <div className="mt-12 grid border-y border-foreground/25 md:grid-cols-[minmax(0,1fr)_minmax(240px,.48fr)_auto]">
          <label className="flex min-w-0 items-center gap-4 px-4 py-4 md:border-r md:border-foreground/15 md:px-6">
            <Search className="h-[18px] w-[18px] shrink-0 text-hospitality-copper" strokeWidth={1.6} />
            <span className="min-w-0 flex-1">
              <span className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Find a place</span>
              <input value={q} onChange={event => { setQ(event.target.value); setPage(1) }} placeholder="Name, neighbourhood or experience" className="mt-1 h-7 w-full min-w-0 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/75" />
            </span>
          </label>
          <label className="flex min-w-0 items-center gap-4 border-t border-foreground/15 px-4 py-4 md:border-t-0 md:px-6">
            <MapPin className="h-[18px] w-[18px] shrink-0 text-hospitality-copper" strokeWidth={1.6} />
            <span className="min-w-0 flex-1">
              <span className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Where</span>
              <input value={city} onChange={event => { setCity(event.target.value); setPage(1) }} placeholder="City or area" className="mt-1 h-7 w-full min-w-0 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/75" />
            </span>
          </label>
          <button type="button" onClick={() => { setPage(1); setRetry(value => value + 1) }} className="flex items-center justify-center gap-2 border-t border-foreground/15 bg-primary px-7 py-4 text-xs font-semibold uppercase tracking-[0.14em] text-primary-foreground transition-colors hover:bg-primary/90 md:border-l md:border-t-0">
            Search
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-3 border-b border-foreground/15 pb-4" aria-label="Filter venues">
          <span className="mr-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Browse</span>
          {kinds.map(kind => (
            <button type="button" key={kind.value || 'all'} onClick={() => { setType(kind.value); setPage(1) }} aria-pressed={type === kind.value}
              className={'relative pb-1 text-sm transition-colors after:absolute after:inset-x-0 after:-bottom-[17px] after:h-[2px] after:origin-left after:transition-transform ' + (type === kind.value ? 'font-semibold text-primary after:scale-x-100 after:bg-primary' : 'text-muted-foreground after:scale-x-0 after:bg-foreground hover:text-foreground')}>
              {kind.label}
            </button>
          ))}
          {(q || city || type) && <button type="button" onClick={clear} className="ml-auto text-xs text-muted-foreground underline decoration-foreground/30 underline-offset-4 hover:text-foreground">Clear search</button>}
        </div>
      </section>

      <section className="mx-auto max-w-[1320px] px-6 pb-24 sm:px-10">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-hospitality-copper">The collection</p>
            <h2 className="mt-2 font-serif text-3xl tracking-[-0.035em] sm:text-[38px]">Recently added</h2>
          </div>
          <p className="text-xs tracking-wide text-muted-foreground" aria-live="polite">{loading ? 'Updating the guide' : (result?.total ?? 0) + ' ' + (result?.total === 1 ? 'place' : 'places')}</p>
        </div>

        {error && (
          <div role="alert" className="border-y border-destructive/35 py-5 text-sm text-destructive">
            {error}
            <button type="button" onClick={() => setRetry(value => value + 1)} className="ml-3 font-semibold underline underline-offset-4">Try again</button>
          </div>
        )}

        {loading && !result && (
          <div className="flex items-center gap-4 border-y border-foreground/15 py-8 text-sm text-muted-foreground">
            <span className="h-px w-12 animate-pulse bg-hospitality-copper" />
            Gathering the guide…
          </div>
        )}

        {!loading && !error && result?.items.length === 0 && (
          <div className="grid gap-8 border-y border-foreground/20 py-12 sm:py-16 md:grid-cols-[minmax(0,1.15fr)_minmax(240px,.85fr)] md:gap-16">
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-hospitality-copper">A new collection</p>
              <h3 className="mt-4 max-w-xl font-serif text-4xl leading-[1.08] tracking-[-0.04em] sm:text-5xl">The guide starts with the places themselves.</h3>
              <p className="mt-5 max-w-xl text-sm leading-7 text-muted-foreground">
                No venues have published a profile here yet. As they do, this is where you’ll find their atmosphere, practical details and direct ways to get in touch.
              </p>
            </div>
            <div className="flex flex-col justify-between border-l border-hospitality-copper/50 pl-6 md:py-1">
              <div>
                <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">For hotels, restaurants & bars</p>
                <p className="mt-3 font-serif text-2xl leading-snug">Put your place on the map.</p>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">Create a public profile so guests can find you and contact your team.</p>
              </div>
              <Link href="/discover/manage" className="mt-8 inline-flex w-fit items-center gap-2 border-b border-primary pb-2 text-xs font-semibold uppercase tracking-[0.12em] text-primary hover:border-hospitality-copper hover:text-hospitality-copper">
                List your venue
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        )}

        {result && result.items.length > 0 && (
          <div className="grid gap-x-10 gap-y-14 sm:grid-cols-2 lg:gap-x-14 lg:gap-y-16">
            {result.items.map(item => (
              <Link key={item.slug} href={'/discover/' + encodeURIComponent(item.slug)} className="group block min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4">
                <div className="relative aspect-[1.36] overflow-hidden bg-[#e9e5db]">
                  {item.coverImageUrl ? (
                    <img src={item.coverImageUrl} alt={item.name + ' venue'} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.035]" />
                  ) : (
                    <div className="flex h-full items-center justify-center bg-[#e9e5db]">
                      <span className="font-serif text-[clamp(5rem,12vw,9rem)] leading-none tracking-[-0.08em] text-[#496557]/70">{item.name.trim().charAt(0).toLocaleUpperCase()}</span>
                    </div>
                  )}
                </div>
                <div className="pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-hospitality-copper">{item.categories.slice(0, 2).join(' · ') || labelFor(item.type)}</p>
                    <p className="text-[10px] uppercase tracking-[0.13em] text-muted-foreground">{[item.city, item.region].filter(Boolean).join(', ')}</p>
                  </div>
                  <div className="mt-3 flex items-start justify-between gap-4">
                    <h3 className="font-serif text-[28px] leading-tight tracking-[-0.035em] group-hover:text-primary sm:text-[32px]">{item.name}</h3>
                    <ArrowUpRight className="mt-1 h-5 w-5 shrink-0 text-hospitality-copper transition-transform group-hover:-translate-y-1 group-hover:translate-x-1" />
                  </div>
                  <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">{item.headline || item.description}</p>
                </div>
              </Link>
            ))}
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
        <div className="mx-auto flex max-w-[1320px] flex-col gap-5 px-6 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-10">
          <div className="flex items-center gap-4">
            <span className="font-serif text-xl tracking-[-0.06em]">hostpro</span>
            <span className="h-4 w-px bg-foreground/20" />
            <span className="text-[9px] uppercase tracking-[0.18em] text-muted-foreground">The hospitality guide</span>
          </div>
          <Link href="/discover/manage" className="inline-flex w-fit items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-primary hover:text-hospitality-copper">
            List your venue
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      </footer>
    </main>
  )
}
