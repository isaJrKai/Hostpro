import type { Metadata } from 'next'
import { DiscoverProfileManager } from '@/components/discover/DiscoverProfileManager'

export const metadata: Metadata = {
  title: 'Public venue profile | HostPro Business',
  robots: { index: false, follow: false },
}

export default function BusinessPublicListingPage() {
  return <DiscoverProfileManager />
}
