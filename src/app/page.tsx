import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { DiscoverBrowser } from '@/components/discover/DiscoverBrowser'

export const metadata: Metadata = {
  title: 'HostPro | Book accommodation across Uganda',
  description: 'Search available hotel rooms, compare nightly prices and reserve directly with accommodation providers across Uganda.',
  openGraph: {
    title: 'HostPro Stays',
    description: 'Find and reserve a place to stay in Uganda.',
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
