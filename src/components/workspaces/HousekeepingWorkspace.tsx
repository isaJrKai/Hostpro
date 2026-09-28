'use client'

import dynamic from 'next/dynamic'
import { useQuery } from '@tanstack/react-query'
import { useNavigation } from '@/store/navigation'
import { useAuth } from '@/store/auth'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { MobileWorkspaceLayout } from '@/components/workspaces/MobileWorkspaceLayout'
import {
  Sparkles,
  BedDouble,
  ClipboardList,
  AlertTriangle,
  CheckCircle2,
  Clock,
  PlayCircle,
  Circle,
} from 'lucide-react'

const HousekeepingPage = dynamic(() => import('@/components/pages/HousekeepingPage'), { ssr: false })
const RoomsPage = dynamic(() => import('@/components/pages/RoomsPage'), { ssr: false })

// ─── Types ───────────────────────────────────────────────────────────────────

interface TaskRoom {
  number: string
  floor: number
  status: string
}

interface HousekeepingTask {
  id: string
  roomId: string
  type: string
  priority: string
  status: string
  assignedTo: string | null
  notes: string | null
  scheduledAt: string
  completedAt: string | null
  room: TaskRoom
}

interface MaintenanceRoom {
  id: string
  number: string
  floor: number
  status: string
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const priorityColors: Record<string, string> = {
  URGENT: 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-400 dark:border-red-800',
  HIGH: 'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-950/50 dark:text-orange-400 dark:border-orange-800',
  NORMAL: 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-400 dark:border-blue-800',
  LOW: 'bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-800/50 dark:text-gray-400 dark:border-gray-700',
}

function getGreeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function timeAgo(dateStr: string): string {
  const now = Date.now()
  const then = new Date(dateStr).getTime()
  const diffMs = now - then
  const diffMin = Math.floor(diffMs / 60000)
  if (diffMin < 1) return 'Just now'
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDay = Math.floor(diffHr / 24)
  return `${diffDay}d ago`
}

// ─── Tabs ────────────────────────────────────────────────────────────────────

const tabs = [
  { page: 'hk-home' as const, label: 'Home', icon: Sparkles },
  { page: 'rooms' as const, label: 'Rooms', icon: BedDouble },
  { page: 'housekeeping' as const, label: 'Tasks', icon: ClipboardList },
]

// ─── Component ───────────────────────────────────────────────────────────────

export function HousekeepingWorkspace() {
  const { currentPage, setCurrentPage } = useNavigation()
  const { session } = useAuth()

  const authHeaders = {
    Authorization: 'Bearer ' + session?.token,
  }

  const { data: tasks = [], isLoading: tasksLoading, isError: tasksError } = useQuery<HousekeepingTask[]>({
    queryKey: ['housekeeping-workspace-tasks'],
    queryFn: () =>
      fetch('/api/rooms/housekeeping', { headers: authHeaders }).then((r) => {
        if (!r.ok) throw new Error('Failed to fetch tasks')
        return r.json()
      }),
  })

  const { data: maintenanceRooms = [] } = useQuery<MaintenanceRoom[]>({
    queryKey: ['maintenance-rooms'],
    queryFn: () =>
      fetch('/api/rooms?status=MAINTENANCE', { headers: authHeaders }).then((r) => {
        if (!r.ok) throw new Error('Failed to fetch rooms')
        return r.json()
      }),
  })

  // ── Computed Stats ──
  const totalTasks = tasks.length
  const urgentCount = tasks.filter(
    (t) => (t.priority === 'HIGH' || t.priority === 'URGENT') && t.status === 'PENDING'
  ).length
  const completedCount = tasks.filter((t) => t.status === 'COMPLETED').length

  // Urgent/pending tasks (up to 5)
  const urgentTasks = tasks
    .filter((t) => t.status === 'PENDING' && (t.priority === 'URGENT' || t.priority === 'HIGH' || t.priority === 'NORMAL'))
    .sort((a, b) => {
      const order: Record<string, number> = { URGENT: 0, HIGH: 1, NORMAL: 2, LOW: 3 }
      return (order[a.priority] ?? 4) - (order[b.priority] ?? 4)
    })
    .slice(0, 5)

  // ── Home Tab ──
  const renderHome = () => {
    return (
      <div className="space-y-6 p-4 pb-6">
        {/* Greeting */}
        <div>
          <h2 className="text-xl font-bold">
            {getGreeting()}, {session?.name || 'there'}
          </h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Here&apos;s your housekeeping overview for today
          </p>
        </div>

        {/* Stat Cards */}
        {tasksLoading ? (
          <div className="grid grid-cols-3 gap-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-[80px] rounded-xl" />
            ))}
          </div>
        ) : tasksError ? (
          <div className="grid grid-cols-3 gap-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} className="py-3">
                <CardContent className="flex flex-col items-center gap-1 px-3 text-center">
                  <p className="text-2xl font-bold text-muted-foreground">—</p>
                  <p className="text-xs text-muted-foreground">Error</p>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-3">
            <Card className="py-3">
              <CardContent className="flex flex-col items-center gap-1 px-3 text-center">
                <div className="flex size-9 items-center justify-center rounded-lg bg-amber-500/10">
                  <ClipboardList className="size-4.5 text-amber-600" />
                </div>
                <p className="text-2xl font-bold">{totalTasks}</p>
                <p className="text-[11px] text-muted-foreground leading-tight">
                  Today&apos;s<br />Assignments
                </p>
              </CardContent>
            </Card>

            <Card className="py-3">
              <CardContent className="flex flex-col items-center gap-1 px-3 text-center">
                <div className="flex size-9 items-center justify-center rounded-lg bg-red-500/10">
                  <AlertTriangle className="size-4.5 text-red-600" />
                </div>
                <p className="text-2xl font-bold">{urgentCount}</p>
                <p className="text-[11px] text-muted-foreground leading-tight">
                  Urgent
                </p>
              </CardContent>
            </Card>

            <Card className="py-3">
              <CardContent className="flex flex-col items-center gap-1 px-3 text-center">
                <div className="flex size-9 items-center justify-center rounded-lg bg-emerald-500/10">
                  <CheckCircle2 className="size-4.5 text-emerald-600" />
                </div>
                <p className="text-2xl font-bold">{completedCount}</p>
                <p className="text-[11px] text-muted-foreground leading-tight">
                  Completed
                </p>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Quick Actions */}
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            Quick Actions
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => setCurrentPage('housekeeping')}
              className="flex items-center gap-3 rounded-xl border bg-card p-4 text-left transition-colors hover:bg-accent active:scale-[0.98]"
            >
              <div className="flex size-10 items-center justify-center rounded-lg bg-emerald-500/10 shrink-0">
                <PlayCircle className="size-5 text-emerald-600" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium">Start Cleaning</p>
                <p className="text-xs text-muted-foreground truncate">View all tasks</p>
              </div>
            </button>

            <button
              onClick={() => setCurrentPage('rooms')}
              className="flex items-center gap-3 rounded-xl border bg-card p-4 text-left transition-colors hover:bg-accent active:scale-[0.98]"
            >
              <div className="flex size-10 items-center justify-center rounded-lg bg-violet-500/10 shrink-0">
                <BedDouble className="size-5 text-violet-600" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium">View Rooms</p>
                <p className="text-xs text-muted-foreground truncate">
                  {maintenanceRooms.length > 0
                    ? `${maintenanceRooms.length} in maintenance`
                    : 'Room overview'}
                </p>
              </div>
            </button>
          </div>
        </div>

        {/* Urgent / Pending Tasks */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            Urgent &amp; Pending
          </h3>

          {tasksLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-xl" />
              ))}
            </div>
          ) : tasksError ? (
            <Card>
              <CardContent className="flex items-center justify-center py-8">
                <p className="text-sm text-destructive">
                  Failed to load tasks. Pull down to retry.
                </p>
              </CardContent>
            </Card>
          ) : urgentTasks.length === 0 ? (
            <Card>
              <CardContent className="py-2">
                <EmptyState
                  icon={CheckCircle2}
                  title="All caught up!"
                  description="No urgent or pending tasks right now."
                  className="py-8"
                />
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2">
              {urgentTasks.map((task) => (
                <button
                  key={task.id}
                  onClick={() => setCurrentPage('housekeeping')}
                  className="w-full rounded-xl border bg-card p-3.5 text-left transition-colors hover:bg-accent active:scale-[0.98] flex items-center gap-3"
                >
                  {/* Status indicator */}
                  <div className="shrink-0 mt-0.5">
                    {task.priority === 'URGENT' ? (
                      <AlertTriangle className="size-5 text-red-500" />
                    ) : task.priority === 'HIGH' ? (
                      <Clock className="size-5 text-orange-500" />
                    ) : (
                      <Circle className="size-5 text-blue-400" />
                    )}
                  </div>

                  {/* Task info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold">
                        Room {task.room.number}
                      </span>
                      <Badge
                        variant="outline"
                        className={`text-[10px] px-1.5 py-0 ${priorityColors[task.priority] || priorityColors.NORMAL}`}
                      >
                        {task.priority}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {task.type} · Floor {task.room.floor}
                      {task.scheduledAt && (
                        <span className="ml-1.5">· {timeAgo(task.scheduledAt)}</span>
                      )}
                    </p>
                  </div>

                  {/* Arrow */}
                  <svg
                    className="size-4 text-muted-foreground shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }

  // ── Render ──

  return (
    <MobileWorkspaceLayout tabs={tabs} title="Housekeeping">
      {currentPage === 'hk-home' && renderHome()}
      {currentPage === 'rooms' && <RoomsPage />}
      {currentPage === 'housekeeping' && <HousekeepingPage />}
    </MobileWorkspaceLayout>
  )
}