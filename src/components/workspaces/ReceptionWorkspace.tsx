'use client'

import dynamic from 'next/dynamic'
import { useQuery } from '@tanstack/react-query'
import {
  CalendarDays,
  BedDouble,
  Receipt,
  DoorOpen,
  LogIn,
  LogOut,
  Users,
  Clock,
  Plus,
} from 'lucide-react'

import { MobileWorkspaceLayout } from '@/components/workspaces/MobileWorkspaceLayout'
import { useNavigation } from '@/store/navigation'
import { useAuth } from '@/store/auth'
import { useAppConfig } from '@/store/app-config'
import { getBusinessDateKey } from '@/lib/business-time'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { Button } from '@/components/ui/button'

const ReservationsPage = dynamic(
  () => import('@/components/pages/ReservationsPage'),
  { ssr: false }
)
const RoomsPage = dynamic(() => import('@/components/pages/RoomsPage'), {
  ssr: false,
})
const BillingPage = dynamic(() => import('@/components/pages/BillingPage'), {
  ssr: false,
})

// ---------- helper ----------

function getGreeting(): string {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

function todayISO(timeZone: string): string {
  return getBusinessDateKey(new Date(), timeZone)
}

// ---------- sub-components ----------

function StatCard({
  label,
  value,
  icon: Icon,
  color,
  isLoading,
}: {
  label: string
  value: number
  icon: React.ElementType
  color: string
  isLoading?: boolean
}) {
  return (
    <Card className="py-4">
      <CardContent className="flex items-center gap-3 p-0">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${color}`}
        >
          <Icon className="h-5 w-5 text-white" />
        </div>
        <div className="min-w-0">
          {isLoading ? (
            <Skeleton className="h-6 w-8 mb-1" />
          ) : (
            <p className="text-2xl font-bold leading-tight">{value}</p>
          )}
          <p className="text-xs text-muted-foreground truncate">{label}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function QuickAction({
  label,
  icon: Icon,
  onClick,
}: {
  label: string
  icon: React.ElementType
  onClick: () => void
}) {
  return (
    <Button
      variant="outline"
      className="flex h-auto flex-col items-center gap-2 rounded-xl py-4 px-3 text-xs font-medium"
      onClick={onClick}
    >
      <Icon className="h-5 w-5" />
      {label}
    </Button>
  )
}

// ---------- types ----------

interface Reservation {
  id: string
  guestName: string
  status: string
  checkIn: string
  checkOut: string
  roomNumber?: string | null
  roomId?: string | null
}

interface Room {
  id: string
  number: string
  status: string
}

// ---------- home view ----------

function ReceptionHome() {
  const { session } = useAuth()
  const { business } = useAppConfig()
  const { setCurrentPage } = useNavigation()
  const businessTimeZone = business?.timezone || 'UTC'
  const today = todayISO(businessTimeZone)

  const headers = {
    Authorization: `Bearer ${session?.token}`,
  }

  // Fetch today's reservations
  const { data: reservations = [], isLoading: resLoading } = useQuery<
    Reservation[]
  >({
    queryKey: ['reception-reservations', today],
    queryFn: () =>
      fetch(`/api/rooms/reservations?date=${today}`, { headers }).then((r) => {
        if (!r.ok) throw new Error('Failed to fetch reservations')
        return r.json()
      }),
    refetchInterval: 30000,
  })

  // Fetch rooms for status counts
  const { data: rooms = [], isLoading: roomsLoading } = useQuery<Room[]>({
    queryKey: ['reception-rooms'],
    queryFn: () =>
      fetch('/api/rooms', { headers }).then((r) => {
        if (!r.ok) throw new Error('Failed to fetch rooms')
        return r.json()
      }),
    refetchInterval: 30000,
  })

  // Compute stats
  const checkIns = (reservations as Reservation[]).filter(
    (r) => r.status === 'CONFIRMED' && r.checkIn?.slice(0, 10) === today
  ).length

  const checkOuts = (reservations as Reservation[]).filter(
    (r) => r.status === 'CHECKED_IN' && r.checkOut?.slice(0, 10) === today
  ).length

  const availableRooms = (rooms as Room[]).filter(
    (r) => r.status === 'AVAILABLE'
  ).length

  // Upcoming check-ins for today (confirmed, up to 5)
  const upcomingCheckIns = (reservations as Reservation[])
    .filter((r) => r.status === 'CONFIRMED' && r.checkIn?.slice(0, 10) === today)
    .slice(0, 5)

  return (
    <div className="space-y-6 p-4">
      {/* Greeting */}
      <div>
        <h2 className="text-lg font-semibold">
          {getGreeting()}, {session?.name}
        </h2>
        <p className="text-sm text-muted-foreground">
          {new Date().toLocaleDateString('en-US', {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
            timeZone: businessTimeZone,
          })}
        </p>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <StatCard
          label="Today's Check-ins"
          value={checkIns}
          icon={LogIn}
          color="bg-emerald-500"
          isLoading={resLoading}
        />
        <StatCard
          label="Today's Check-outs"
          value={checkOuts}
          icon={LogOut}
          color="bg-rose-500"
          isLoading={resLoading}
        />
        <StatCard
          label="Available Rooms"
          value={availableRooms}
          icon={DoorOpen}
          color="bg-sky-500"
          isLoading={roomsLoading}
        />
        <StatCard
          label="Reservations today"
          value={reservations.length}
          icon={CalendarDays}
          color="bg-amber-500"
          isLoading={resLoading}
        />
      </div>

      {/* Quick Actions */}
      <section>
        <h3 className="text-sm font-medium text-muted-foreground mb-3">
          Quick Actions
        </h3>
        <div className="grid grid-cols-4 gap-3">
          <QuickAction
            label="Check In"
            icon={LogIn}
            onClick={() => setCurrentPage('reservations')}
          />
          <QuickAction
            label="Check Out"
            icon={LogOut}
            onClick={() => setCurrentPage('reservations')}
          />
          <QuickAction
            label="View Rooms"
            icon={BedDouble}
            onClick={() => setCurrentPage('rooms')}
          />
          <QuickAction
            label="Billing"
            icon={Receipt}
            onClick={() => setCurrentPage('billing')}
          />
        </div>
      </section>

      {/* Upcoming Check-ins */}
      <section>
        <h3 className="text-sm font-medium text-muted-foreground mb-3">
          Upcoming Check-ins Today
        </h3>
        {resLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} className="py-3">
                <CardContent className="flex items-center gap-3 p-0">
                  <Skeleton className="h-9 w-9 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                  <Skeleton className="h-5 w-16 rounded-md" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : upcomingCheckIns.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="No check-ins today"
            description="All clear! No guests expected to check in today."
          />
        ) : (
          <div className="space-y-3">
            {upcomingCheckIns.map((res) => (
              <Card key={res.id} className="py-3">
                <CardContent className="flex items-center gap-3 p-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/40">
                    <Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">
                      {res.guestName}
                    </p>
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      {res.roomNumber ? (
                        <>
                          <BedDouble className="h-3 w-3" />
                          Room {res.roomNumber}
                        </>
                      ) : (
                        'Unassigned'
                      )}
                    </p>
                  </div>
                  {res.checkIn && (
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="h-3 w-3" />
                      {new Date(res.checkIn).toLocaleTimeString('en-US', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

// ---------- main workspace ----------

const tabs = [
  {
    page: 'reception-home' as const,
    label: 'Home',
    icon: DoorOpen,
  },
  {
    page: 'reservations' as const,
    label: 'Reservations',
    icon: CalendarDays,
  },
  {
    page: 'rooms' as const,
    label: 'Rooms',
    icon: BedDouble,
  },
  {
    page: 'billing' as const,
    label: 'Billing',
    icon: Receipt,
  },
]

export function ReceptionWorkspace() {
  const { currentPage } = useNavigation()

  function renderContent() {
    switch (currentPage) {
      case 'reception-home':
        return <ReceptionHome />
      case 'reservations':
        return <ReservationsPage />
      case 'rooms':
        return <RoomsPage />
      case 'billing':
        return <BillingPage />
      default:
        return <ReceptionHome />
    }
  }

  return (
    <MobileWorkspaceLayout tabs={tabs} title="Front Desk">
      {renderContent()}
    </MobileWorkspaceLayout>
  )
}