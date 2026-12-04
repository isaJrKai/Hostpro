'use client'

import { useState, useEffect, type ComponentType } from 'react'
import { useAuth, type WorkspaceRole } from '@/store/auth'
import { Skeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { AlertTriangle, RotateCcw } from 'lucide-react'

function WorkspaceLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <Skeleton className="h-8 w-48" />
    </div>
  )
}

function WorkspaceError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="text-center space-y-4 max-w-sm">
        <AlertTriangle className="h-10 w-10 text-destructive mx-auto" />
        <h2 className="text-lg font-semibold">Something went wrong</h2>
        <p className="text-sm text-muted-foreground">{error.message}</p>
        <Button onClick={onRetry} variant="outline" className="gap-2">
          <RotateCcw className="h-4 w-4" />
          Try Again
        </Button>
      </div>
    </div>
  )
}

function WorkspaceRenderer() {
  const { session } = useAuth()
  const [Workspace, setWorkspace] = useState<ComponentType | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [retryKey, setRetryKey] = useState(0)

  useEffect(() => {
    if (!session) {
      setWorkspace(null)
      setError(null)
      return
    }
    const activeSession = session

    setError(null)
    setWorkspace(null)

    let cancelled = false

    async function loadWorkspace() {
      try {
        let mod: ComponentType
        switch (activeSession.role as WorkspaceRole) {
          case 'OWNER':
            mod = (await import('@/components/workspaces/OwnerWorkspace')).OwnerWorkspace
            break
          case 'MANAGER':
            mod = (await import('@/components/workspaces/ManagerWorkspace')).ManagerWorkspace
            break
          case 'ADMIN':
            mod = (await import('@/components/workspaces/AdminWorkspace')).AdminWorkspace
            break
          case 'WAITER':
            mod = (await import('@/components/workspaces/WaiterWorkspace')).WaiterWorkspace
            break
          case 'BARTENDER':
            mod = (await import('@/components/workspaces/BartenderWorkspace')).BartenderWorkspace
            break
          case 'KITCHEN':
            mod = (await import('@/components/workspaces/KitchenWorkspace')).KitchenWorkspace
            break
          case 'HOUSEKEEPING':
            mod = (await import('@/components/workspaces/HousekeepingWorkspace')).HousekeepingWorkspace
            break
          case 'RECEPTIONIST':
            mod = (await import('@/components/workspaces/ReceptionWorkspace')).ReceptionWorkspace
            break
          default:
            return
        }
        if (!cancelled) setWorkspace(() => mod)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err : new Error('Failed to load workspace'))
      }
    }

    loadWorkspace()

    return () => { cancelled = true }
  }, [session?.role, retryKey])

  if (error) {
    return <WorkspaceError error={error} onRetry={() => setRetryKey((k) => k + 1)} />
  }

  if (!Workspace) {
    return <WorkspaceLoader />
  }

  return <Workspace />
}

export function WorkspaceRouter() {
  const { session } = useAuth()

  if (!session) return null

  return <WorkspaceRenderer />
}