import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { DiscoverBrowser } from '@/components/discover/DiscoverBrowser'

export const metadata: Metadata = {
  title: 'HostPro | Discover hotels, restaurants and bars',
  description: 'Explore considered stays, memorable tables and places to meet. Discover hospitality around you with HostPro.',
  openGraph: {
    title: 'HostPro Discover',
    description: 'Find your next place.',
    type: 'website',
  },
}

type Props = {
  searchParams: Promise<{ c?: string; customer?: string; venue?: string }>
}

export default async function Home({ searchParams }: Props) {
  const params = await searchParams
  const legacyGuestLink = params.c === '1' || params.customer === '1' || typeof params.venue === 'string'

  if (legacyGuestLink) {
    const guestParams = new URLSearchParams()
    if (params.venue) guestParams.set('venue', params.venue)
    const query = guestParams.toString()
    redirect('/guest' + (query ? '?' + query : ''))
  }

  return <DiscoverBrowser />
}
