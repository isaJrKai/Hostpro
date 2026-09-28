'use client'

import { Suspense, useEffect, useState, useRef, useCallback } from 'react'
import { useSearchParams } from 'next/navigation'
import { useAuth, getAuthPersist } from '@/store/auth'
import { useNavigation } from '@/store/navigation'
import { WorkspaceRouter } from '@/components/workspaces/WorkspaceRouter'
import { EntryScreen } from '@/components/auth/EntryScreen'
import { BusinessSignIn } from '@/components/auth/BusinessSignIn'
import { BusinessRegister } from '@/components/auth/BusinessRegister'
import { StaffSignIn } from '@/components/auth/StaffSignIn'
import { CustomerApp } from '@/components/customer/CustomerApp'
import { Skeleton } from '@/components/ui/skeleton'

type AuthScreen = 'entry' | 'business-signin' | 'business-register' | 'staff'

/** Set the correct workspace landing page for a given role */
function setWorkspacePage(role: string) {
  const { setCurrentPage } = useNavigation.getState()
  switch (role) {
    case 'WAITER':      setCurrentPage('waiter-home'); break
    case 'BARTENDER':   setCurrentPage('bartender-home'); break
    case 'HOUSEKEEPING': setCurrentPage('hk-home'); break
    case 'RECEPTIONIST': setCurrentPage('reception-home'); break
    default:            setCurrentPage('dashboard'); break
  }
}

function AuthLoadingScreen() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-foreground text-background mb-6">
        <Skeleton className="h-8 w-8 rounded" />
      </div>
      <Skeleton className="h-5 w-32 mb-2" />
      <Skeleton className="h-4 w-48" />
    </div>
  )
}

function HomeContent() {
  const searchParams = useSearchParams()
  const { session, isInitialized, setSession, setInitialized } = useAuth()
  const { setCurrentPage } = useNavigation()

  const isCustomerMode = searchParams.get('c') === '1' || searchParams.get('customer') === '1' || searchParams.get('venue') != null

  const [authScreen, setAuthScreen] = useState<AuthScreen>('entry')
  const [rehydrated, setRehydrated] = useState(false)
  const validated = useRef(false)

  // ── Track Zustand persist rehydration ──
  useEffect(() => {
    const persist = getAuthPersist()
    if (!persist) {
      setRehydrated(true)
      return
    }
    if (persist.hasHydrated()) {
      setRehydrated(true)
      return
    }
    const unsub = persist.onFinishHydration(() => {
      setRehydrated(true)
    })
    return unsub
  }, [])

  // ── Session validation: runs exactly once, after persist rehydration ──
  useEffect(() => {
    if (!rehydrated) return
    if (validated.current) return
    validated.current = true

    const token = useAuth.getState().session?.token

    if (!token) {
      setInitialized()
      return
    }

    const session = useAuth.getState().session!
    if (session.expiresAt && new Date(session.expiresAt) < new Date()) {
      setSession(null)
      setInitialized()
      return
    }

    ;(async () => {
      try {
        const res = await fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (res.ok) {
          const data = await res.json()
          setSession(data.session)
          setWorkspacePage(data.session.role)
        } else {
          setSession(null)
        }
      } catch {
        // Server not available — keep persisted session for offline use
      } finally {
        setInitialized()
      }
    })()
  }, [rehydrated])

  // ── When session is cleared (logout), ensure we're on entry ──
  useEffect(() => {
    if (isInitialized && !session) {
      setAuthScreen('entry')
    }
  }, [session, isInitialized])

  // ── onSuccess handler: sets correct workspace page after sign-in ──
  const handleAuthSuccess = useCallback(() => {
    const s = useAuth.getState().session
    if (s) setWorkspacePage(s.role)
  }, [])

  // ── Customer mode (no auth required) ──
  if (isCustomerMode) {
    return <CustomerApp />
  }

  // ── Loading: wait for both persist rehydration AND initial validation ──
  if (!rehydrated || !isInitialized) {
    return <AuthLoadingScreen />
  }

  // ── Authenticated → workspace ──
  if (session) {
    return <WorkspaceRouter />
  }

  // ── Auth screens ──
  switch (authScreen) {
    case 'entry':
      return (
        <EntryScreen
          onSelectIdentity={(identity) => {
            if (identity === 'customer') {
              window.location.href = '/?c=1'
              return
            }
            setAuthScreen(identity as AuthScreen)
          }}
        />
      )
    case 'business-signin':
      return <BusinessSignIn onBack={() => setAuthScreen('entry')} onSuccess={handleAuthSuccess} />
    case 'business-register':
      return <BusinessRegister onBack={() => setAuthScreen('entry')} onSuccess={handleAuthSuccess} />
    case 'staff':
      return <StaffSignIn onBack={() => setAuthScreen('entry')} onSuccess={handleAuthSuccess} />
    default:
      return <EntryScreen onSelectIdentity={() => setAuthScreen('entry')} />
  }
}

export default function Home() {
  return (
    <Suspense fallback={<AuthLoadingScreen />}>
      <HomeContent />
    </Suspense>
  )
}
