'use client'

import { useEffect, useState, useRef, useCallback } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth, getAuthPersist } from '@/store/auth'
import { useNavigation } from '@/store/navigation'
import { useAppConfig } from '@/store/app-config'
import { WorkspaceRouter } from '@/components/workspaces/WorkspaceRouter'
import { EntryScreen } from '@/components/auth/EntryScreen'
import { BusinessSignIn } from '@/components/auth/BusinessSignIn'
import { BusinessRegister } from '@/components/auth/BusinessRegister'
import { StaffSignIn } from '@/components/auth/StaffSignIn'
import { Skeleton } from '@/components/ui/skeleton'

type AuthScreen = 'entry' | 'business-signin' | 'business-register' | 'staff'

function setWorkspacePage(role: string) {
  const { setCurrentPage } = useNavigation.getState()
  switch (role) {
    case 'WAITER': setCurrentPage('waiter-home'); break
    case 'BARTENDER': setCurrentPage('bartender-home'); break
    case 'HOUSEKEEPING': setCurrentPage('hk-home'); break
    case 'RECEPTIONIST': setCurrentPage('reception-home'); break
    default: setCurrentPage('dashboard'); break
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

function BusinessContent() {
  const { session, isInitialized, setSession, setInitialized } = useAuth()
  const queryClient = useQueryClient()
  const setNotOnboarded = useAppConfig(state => state.setNotOnboarded)
  const [authScreen, setAuthScreen] = useState<AuthScreen>('entry')
  const [rehydrated, setRehydrated] = useState(false)
  const validated = useRef(false)
  const previousSessionScope = useRef<string | null>(null)
  const sessionScope = session
    ? [session.identity, session.userId || session.staffId || '', session.businessId].join(':')
    : null

  useEffect(() => {
    if (!isInitialized || previousSessionScope.current === sessionScope) return
    previousSessionScope.current = sessionScope
    queryClient.clear()
    setNotOnboarded()
  }, [isInitialized, sessionScope, queryClient, setNotOnboarded])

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
    return persist.onFinishHydration(() => setRehydrated(true))
  }, [])

  useEffect(() => {
    if (!rehydrated || validated.current) return
    validated.current = true

    const token = useAuth.getState().session?.token
    ;(async () => {
      try {
        const headers = token ? { Authorization: 'Bearer ' + token } : undefined
        const response = await fetch('/api/auth/me', {
          headers,
          credentials: 'same-origin',
          cache: 'no-store',
        })
        if (response.ok) {
          const data = await response.json()
          setSession(data.session)
          setWorkspacePage(data.session.role)
        } else {
          setSession(null)
        }
      } catch {
        setSession(null)
      } finally {
        setInitialized()
      }
    })()
  }, [rehydrated])

  useEffect(() => {
    if (isInitialized && !session) setAuthScreen('entry')
  }, [session, isInitialized])

  const handleAuthSuccess = useCallback(() => {
    const activeSession = useAuth.getState().session
    if (activeSession) setWorkspacePage(activeSession.role)
  }, [])

  if (!rehydrated || !isInitialized) return <AuthLoadingScreen />
  if (session) return <WorkspaceRouter />

  switch (authScreen) {
    case 'entry':
      return <EntryScreen onSelectIdentity={identity => setAuthScreen(identity as AuthScreen)} />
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

export default function BusinessPage() {
  return <BusinessContent />
}
