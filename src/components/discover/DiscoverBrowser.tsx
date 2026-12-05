'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Building2, Compass, MapPin, Search, Store } from 'lucide-react'

type Listing = {
  slug:string; name:string; type:string; headline:string; description:string; city:string;
  region:string|null; country:string; coverImageUrl:string|null; categories:string[];
  priceLevel:string|null;
}
type Result = { items:Listing[]; total:number; page:number; totalPages:number }
const kinds = [{label:'All places',value:''},{label:'Hotels',value:'HOTEL'},{label:'Restaurants',value:'RESTAURANT'},{label:'Bars',value:'BAR'}]
const labelFor = (type:string) => type.includes('HOTEL') ? (type.includes('RESTAURANT') || type.includes('BAR') ? 'Hotel · Dining' : 'Hotel') : type.includes('RESTAURANT') ? 'Restaurant' : 'Bar'

export function DiscoverBrowser(){
  const [q,setQ]=useState(''); const [city,setCity]=useState(''); const [type,setType]=useState(''); const [page,setPage]=useState(1)
  const [result,setResult]=useState<Result|null>(null); const [loading,setLoading]=useState(true); const [error,setError]=useState(''); const [retry,setRetry]=useState(0)
  useEffect(()=>{
    const controller=new AbortController()
    const timer=window.setTimeout(async()=>{
      setLoading(true); setError('')
      const params=new URLSearchParams({page:String(page),limit:'12'})
      if(q.trim()) params.set('q',q.trim()); if(city.trim()) params.set('city',city.trim()); if(type) params.set('type',type)
      try{
        const response=await fetch('/api/discover?'+params.toString(),{signal:controller.signal,headers:{Accept:'application/json'}})
        const body=await response.json()
        if(!response.ok) throw new Error(body.error||'Unable to load places.')
        setResult(body as Result)
      }catch(err){if(err instanceof DOMException&&err.name==='AbortError') return; setError(err instanceof Error?err.message:'Unable to load places.')}
      finally{if(!controller.signal.aborted) setLoading(false)}
    },220)
    return ()=>{window.clearTimeout(timer);controller.abort()}
  },[q,city,type,page,retry])
  const clear=()=>{setQ('');setCity('');setType('');setPage(1)}
  return <main className="min-h-screen bg-background">
    <header className="border-b border-border"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
      <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground"><Store className="h-4 w-4"/></span> HOSTPRO <span className="font-normal text-muted-foreground">/ Discover</span></Link>
      <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">Business sign in <ArrowRight className="ml-1 inline h-3.5 w-3.5"/></Link>
    </div></header>
    <section className="mx-auto max-w-7xl px-5 pb-9 pt-12 sm:px-8 sm:pt-20">
      <p className="mb-4 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-hospitality-copper"><Compass className="h-4 w-4"/> HostPro / Discover</p>
      <h1 className="max-w-3xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-6xl">Find a place worth <span className="text-primary">coming back to.</span></h1>
      <p className="mt-5 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">Explore independent hotels, restaurants and bars. Discover the places, then connect with them directly.</p>
      <div className="mt-9 grid gap-3 rounded-2xl border border-border bg-card p-3 sm:grid-cols-[minmax(0,1fr)_minmax(180px,.45fr)] sm:p-4">
        <label className="flex items-center gap-3 rounded-xl bg-muted/70 px-4"><Search className="h-5 w-5 text-muted-foreground"/><span className="sr-only">Search venues</span><input value={q} onChange={e=>{setQ(e.target.value);setPage(1)}} placeholder="Search by venue, experience or name" className="h-12 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"/></label>
        <label className="flex items-center gap-3 rounded-xl bg-muted/70 px-4"><MapPin className="h-5 w-5 text-muted-foreground"/><span className="sr-only">City or area</span><input value={city} onChange={e=>{setCity(e.target.value);setPage(1)}} placeholder="City or area" className="h-12 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"/></label>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2" aria-label="Filter venues">
        {kinds.map(k=><button type="button" key={k.value||'all'} onClick={()=>{setType(k.value);setPage(1)}} aria-pressed={type===k.value} className={`rounded-full border px-4 py-2 text-sm transition-colors ${type===k.value?'border-primary bg-primary text-primary-foreground':'border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground'}`}>{k.label}</button>)}
        {(q||city||type)&&<button type="button" onClick={clear} className="ml-1 text-sm text-muted-foreground underline-offset-4 hover:underline">Clear filters</button>}
      </div>
    </section>
    <section className="mx-auto max-w-7xl px-5 pb-20 sm:px-8">
      <div className="mb-5 flex items-end justify-between"><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-muted-foreground">The collection</p><h2 className="mt-1 text-2xl font-semibold">Places to explore</h2></div><p className="text-sm tabular-nums text-muted-foreground">{loading?'Searching…':`${result?.total??0} places`}</p></div>
      {error&&<div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive">{error}<button type="button" onClick={()=>setRetry(v=>v+1)} className="ml-3 underline">Retry</button></div>}
      {loading&&!result&&<div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[0,1,2,3,4,5].map(n=><div key={n} className="overflow-hidden rounded-2xl border border-border bg-card"><div className="aspect-[5/3] animate-pulse bg-muted"/><div className="space-y-3 p-5"><div className="h-3 w-24 animate-pulse rounded bg-muted"/><div className="h-5 w-3/4 animate-pulse rounded bg-muted"/><div className="h-3 w-full animate-pulse rounded bg-muted"/></div></div>)}</div>}
      {!loading&&!error&&result?.items.length===0&&<div className="rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center"><Building2 className="mx-auto h-9 w-9 text-muted-foreground/60"/><h3 className="mt-4 text-lg font-semibold">No published places yet</h3><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">Try another search or check back as more local venues complete their public profiles.</p></div>}
      {result&&result.items.length>0&&<div className="grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">{result.items.map(item=><Link key={item.slug} href={`/discover/${encodeURIComponent(item.slug)}`} className="group overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <div className="relative aspect-[5/3] overflow-hidden bg-muted">{item.coverImageUrl?<img src={item.coverImageUrl} alt={item.name+' venue'} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.025]"/>:<div className="flex h-full items-center justify-center bg-secondary/70 text-primary/70"><Building2 className="h-12 w-12" strokeWidth={1.2}/></div>}<span className="absolute left-4 top-4 rounded-full bg-background/90 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide backdrop-blur">{labelFor(item.type)}</span></div>
        <div className="p-5"><p className="text-xs font-medium uppercase tracking-wide text-hospitality-copper">{item.categories.slice(0,2).join(' · ')||labelFor(item.type)}</p><h3 className="mt-2 truncate text-xl font-semibold group-hover:text-primary">{item.name}</h3><p className="mt-2 line-clamp-2 min-h-10 text-sm leading-5 text-muted-foreground">{item.headline||item.description}</p><p className="mt-4 flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin className="h-4 w-4 shrink-0"/>{[item.city,item.region,item.country].filter(Boolean).join(', ')}</p><div className="mt-4 flex items-center justify-between border-t border-border pt-4 text-sm"><span className="font-medium">Explore venue</span><ArrowRight className="h-4 w-4 text-primary transition-transform group-hover:translate-x-1"/></div></div>
      </Link>)}</div>}
      {result&&result.totalPages>1&&<div className="mt-10 flex items-center justify-between border-t border-border pt-5"><button type="button" disabled={page<=1||loading} onClick={()=>setPage(p=>Math.max(1,p-1))} className="rounded-full border border-border px-4 py-2 text-sm disabled:opacity-40">← Previous</button><span className="text-sm text-muted-foreground">Page {page} of {result.totalPages}</span><button type="button" disabled={page>=result.totalPages||loading} onClick={()=>setPage(p=>Math.min(result.totalPages,p+1))} className="rounded-full border border-border px-4 py-2 text-sm disabled:opacity-40">Next →</button></div>}
    </section>
    <footer className="border-t border-border bg-card"><div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-7 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8"><span>HostPro Discover · A better way to find local hospitality</span><Link href="/discover/manage" className="font-medium text-primary hover:underline">List your venue</Link></div></footer>
  </main>
}
