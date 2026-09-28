'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/store/auth'
import { LogOut, RotateCcw } from 'lucide-react'
import dynamic from 'next/dynamic'

const KitchenDisplayPage = dynamic(() => import('@/components/pages/KitchenDisplayPage'), { ssr: false })

export function KitchenWorkspace() {
  const { session, logout } = useAuth()
  const [key, setKey] = useState(1)

  // Prevent accidental back navigation
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [])

  if (!session) return null

  return (
    <div className="h-dvh flex flex-col bg-black text-white overflow-hidden">
      {/* Minimal top bar - only on hover/touch */}
      <div className="flex-shrink-0 flex items-center justify-between px-4 py-2 bg-zinc-900/80 backdrop-blur-sm opacity-0 hover:opacity-100 focus-within:opacity-100 transition-opacity duration-300">
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-zinc-300">{session.name}</span>
          <span className="text-xs text-zinc-500">Kitchen Display System</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setKey((k) => k + 1)}
            className="h-8 px-2 flex items-center gap-1.5 rounded text-xs text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
            title="Refresh"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={logout}
            className="h-8 px-2 flex items-center gap-1.5 rounded text-xs text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
            title="Sign out"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Full KDS */}
      <div className="flex-1 overflow-hidden">
        <KitchenDisplayPage key={key} />
      </div>
    </div>
  )
}