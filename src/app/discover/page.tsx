import type { Metadata } from 'next'
import { DiscoverBrowser } from '@/components/discover/DiscoverBrowser'
export const metadata:Metadata={title:'Discover | HostPro',description:'Explore hotels, restaurants and bars on HostPro Discover.'}
export default function DiscoverPage(){return <DiscoverBrowser/>}
