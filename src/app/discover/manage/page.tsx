import type { Metadata } from 'next'
import { DiscoverProfileManager } from '@/components/discover/DiscoverProfileManager'
export const metadata:Metadata={title:'Manage public listing | HostPro',robots:{index:false,follow:false}}
export default function ManageDiscoverPage(){return <DiscoverProfileManager/>}
