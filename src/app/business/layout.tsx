import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'HostPro Business | Hospitality operations',
  description: 'Manage your hospitality business with HostPro.',
  robots: { index: false, follow: false },
}

export default function BusinessLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children
}
