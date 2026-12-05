import type { Metadata } from 'next'
import { CustomerApp } from '@/components/customer/CustomerApp'

export const metadata: Metadata = {
  title: 'Guest experience | HostPro',
  robots: { index: false, follow: false },
}

type Props = {
  searchParams: Promise<{ venue?: string }>
}

export default async function GuestPage({ searchParams }: Props) {
  const params = await searchParams
  const initialVenueCode = params.venue?.trim().toUpperCase() || undefined
  return <CustomerApp initialVenueCode={initialVenueCode} />
}
