'use client'

import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { BedDouble, Wifi, Tv, Coffee, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useCurrency } from '@/lib/format'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { apiFetch } from '@/lib/api-client'

interface RoomType { id: string; name: string; description: string | null; basePrice: number; maxGuests: number; amenities: string }
interface Room { id: string; number: string; floor: number; typeId: string; status: string; type: RoomType; reservations: { id: string; guestName: string; status: string }[] }

const statusStyles: Record<string, string> = {
  AVAILABLE: 'border-emerald-300 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950/30',
  OCCUPIED: 'border-rose-300 bg-rose-50 dark:border-rose-700 dark:bg-rose-950/30',
  MAINTENANCE: 'border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/30',
  RESERVED: 'border-violet-300 bg-violet-50 dark:border-violet-700 dark:bg-violet-950/30',
}
const statusBadge: Record<string, string> = {
  AVAILABLE: 'bg-emerald-100 text-emerald-800',
  OCCUPIED: 'bg-rose-100 text-rose-800',
  MAINTENANCE: 'bg-amber-100 text-amber-800',
  RESERVED: 'bg-violet-100 text-violet-800',
}

const amenityIcons: Record<string, React.ElementType> = { 'WiFi': Wifi, 'TV': Tv, 'Coffee Machine': Coffee }

export default function RoomsPage() {
  const queryClient = useQueryClient()
  const { format } = useCurrency()
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null)
  const [newStatus, setNewStatus] = useState('')
  const [floorFilter, setFloorFilter] = useState('all')

  const { data: rooms = [], isLoading, isError } = useQuery<Room[]>({
    queryKey: ['rooms'],
    queryFn: () => apiFetch('/api/rooms').then((r) => r.json()),
  })

  useEffect(() => { if (isError) toast.error('Failed to load rooms') }, [isError])

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/api/rooms/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) }).then((r) => r.json()),
    onSuccess: () => { toast.success('Room status updated'); queryClient.invalidateQueries({ queryKey: ['rooms'] }); setSelectedRoom(null) },
    onError: () => toast.error('Failed to update room'),
  })

  const floors = [...new Set(rooms.map((r) => r.floor))].sort()
  const filteredRooms = floorFilter === 'all' ? rooms : rooms.filter((r) => r.floor === parseInt(floorFilter))
  const stats = { total: rooms.length, available: rooms.filter((r) => r.status === 'AVAILABLE').length, occupied: rooms.filter((r) => r.status === 'OCCUPIED').length, maintenance: rooms.filter((r) => r.status === 'MAINTENANCE').length }

  const parseAmenities = (str: string): string[] => { try { return JSON.parse(str) } catch { return [] } }

  if (isLoading) return <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">{Array.from({length:6}).map((_,i)=><Card key={i}><CardContent className="p-3 space-y-2"><Skeleton className="h-8 w-16 mx-auto"/><Skeleton className="h-3 w-12 mx-auto"/></CardContent></Card>)}</div>
  if (isError) return <div className="flex items-center justify-center py-16"><p className="text-destructive">Failed to load room data</p></div>

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Room Management</h2>
        <p className="text-sm text-muted-foreground">Manage rooms, availability, and room types.</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Total Rooms', value: stats.total, color: '' },
          { label: 'Available', value: stats.available, color: 'text-emerald-600' },
          { label: 'Occupied', value: stats.occupied, color: 'text-rose-600' },
          { label: 'Maintenance', value: stats.maintenance, color: 'text-amber-600' },
        ].map((s) => (
          <Card key={s.label}><CardContent className="p-3 text-center"><p className={`text-2xl font-bold ${s.color}`}>{s.value}</p><p className="text-xs text-muted-foreground">{s.label}</p></CardContent></Card>
        ))}
      </div>

      {/* Floor Filter */}
      <Tabs value={floorFilter} onValueChange={setFloorFilter}>
        <TabsList>
          <TabsTrigger value="all">All Floors</TabsTrigger>
          {floors.map((f) => <TabsTrigger key={f} value={String(f)}>Floor {f}</TabsTrigger>)}
        </TabsList>
      </Tabs>

      {/* Room Grid */}
      {filteredRooms.length === 0 ? (
        <EmptyState icon={BedDouble} title="No rooms configured" description="Add room types and rooms to manage your property" />
      ) : (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
        {filteredRooms.map((room) => {
          const amenities = parseAmenities(room.type.amenities)
          return (
            <Card key={room.id} className={`cursor-pointer border-2 transition-all hover:shadow-md ${statusStyles[room.status] || ''}`} onClick={() => { setSelectedRoom(room); setNewStatus(room.status) }}>
              <CardContent className="p-3 text-center">
                <p className="text-lg font-bold">{room.number}</p>
                <p className="text-xs text-muted-foreground">{room.type.name}</p>
                <p className="text-sm font-semibold text-amber-600 mt-1">{format(room.type.basePrice)}/night</p>
                <div className="flex justify-center gap-1 mt-1.5 flex-wrap">
                  {amenities.slice(0, 3).map((a) => {
                    const Icon = amenityIcons[a] || BedDouble
                    return <Icon key={a} className="h-3 w-3 text-muted-foreground" title={a} />
                  })}
                  {amenities.length > 3 && <span className="text-[10px] text-muted-foreground">+{amenities.length - 3}</span>}
                </div>
                <Badge className={`mt-2 text-[10px] ${statusBadge[room.status] || ''}`}>{room.status}</Badge>
              </CardContent>
            </Card>
          )
        })}
      </div>
      )}

      {/* Room Detail Dialog */}
      <Dialog open={!!selectedRoom} onOpenChange={() => setSelectedRoom(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Room {selectedRoom?.number}</DialogTitle></DialogHeader>
          {selectedRoom && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-muted-foreground">Type:</span> <strong>{selectedRoom.type.name}</strong></div>
                <div><span className="text-muted-foreground">Floor:</span> {selectedRoom.floor}</div>
                <div><span className="text-muted-foreground">Price:</span> <span className="font-semibold text-amber-600">{format(selectedRoom.type.basePrice)}/night</span></div>
                <div><span className="text-muted-foreground">Max Guests:</span> {selectedRoom.type.maxGuests}</div>
              </div>
              <div className="text-sm"><span className="text-muted-foreground">Amenities:</span> <div className="flex flex-wrap gap-1 mt-1">{parseAmenities(selectedRoom.type.amenities).map((a) => <Badge key={a} variant="outline" className="text-xs">{a}</Badge>)}</div></div>
              {selectedRoom.reservations.length > 0 && (
                <div className="text-sm"><span className="text-muted-foreground">Current Guest:</span> <strong>{selectedRoom.reservations[0].guestName}</strong> ({selectedRoom.reservations[0].status})</div>
              )}
              <div className="space-y-2">
                <label className="text-sm font-medium">Change Status</label>
                <Select value={newStatus} onValueChange={setNewStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{['AVAILABLE', 'OCCUPIED', 'MAINTENANCE', 'RESERVED'].map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <Button className="w-full" onClick={() => updateStatus.mutate({ id: selectedRoom.id, status: newStatus })} disabled={updateStatus.isPending}>Update Status</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}