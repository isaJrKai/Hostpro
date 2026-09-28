'use client'

import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Users, Plus, MapPin, LayoutGrid, CalendarDays } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from 'sonner'
import { format, parseISO } from 'date-fns'
import { apiFetch } from '@/lib/api-client'

interface DiningTable {
  id: string; name: string; capacity: number; location: string | null; status: string
}
interface TableReservation {
  id: string; tableId: string; guestName: string; guestPhone: string | null
  date: string; time: string; partySize: number; status: string; notes: string | null
  table: { name: string; capacity: number; location: string | null }
}

const statusStyles: Record<string, string> = {
  AVAILABLE: 'border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30',
  OCCUPIED: 'border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/30',
  RESERVED: 'border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30',
  CLEANING: 'border-sky-200 bg-sky-50 dark:border-sky-800 dark:bg-sky-950/30',
}
const statusBadge: Record<string, string> = {
  AVAILABLE: 'bg-emerald-100 text-emerald-800',
  OCCUPIED: 'bg-rose-100 text-rose-800',
  RESERVED: 'bg-amber-100 text-amber-800',
  CLEANING: 'bg-sky-100 text-sky-800',
}
const resStatusBadge: Record<string, string> = {
  CONFIRMED: 'bg-sky-100 text-sky-800',
  SEATED: 'bg-emerald-100 text-emerald-800',
  COMPLETED: 'bg-gray-100 text-gray-800',
  CANCELLED: 'bg-rose-100 text-rose-800',
}

export default function TablesPage() {
  const queryClient = useQueryClient()
  const [selectedTable, setSelectedTable] = useState<DiningTable | null>(null)
  const [newStatus, setNewStatus] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [newTable, setNewTable] = useState({ name: '', capacity: 4, location: '' })

  const { data: tables = [], isLoading, isError } = useQuery<DiningTable[]>({
    queryKey: ['tables'],
    queryFn: () => apiFetch('/api/tables').then((r) => r.json()),
  })

  const { data: reservations = [], isLoading: resLoading, isError: resError } = useQuery<TableReservation[]>({
    queryKey: ['table-reservations'],
    queryFn: () => apiFetch('/api/tables/reservations').then((r) => r.json()),
  })

  useEffect(() => { if (isError || resError) toast.error('Failed to load tables') }, [isError, resError])

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/api/tables/${id}`, { method: 'PUT', body: JSON.stringify({ status }) }).then((r) => r.json()),
    onSuccess: () => { toast.success('Table status updated'); queryClient.invalidateQueries({ queryKey: ['tables'] }); setSelectedTable(null) },
    onError: () => toast.error('Failed to update table'),
  })

  const addTable = useMutation({
    mutationFn: () =>
      apiFetch('/api/tables', { method: 'POST', body: JSON.stringify({ ...newTable, status: 'AVAILABLE' }) }).then((r) => r.json()),
    onSuccess: () => { toast.success('Table added'); setAddOpen(false); setNewTable({ name: '', capacity: 4, location: '' }); queryClient.invalidateQueries({ queryKey: ['tables'] }) },
    onError: () => toast.error('Failed to add table'),
  })

  const updateResStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/api/tables/reservations/${id}`, { method: 'PUT', body: JSON.stringify({ status }) }).then((r) => r.json()),
    onSuccess: () => { toast.success('Reservation updated'); queryClient.invalidateQueries({ queryKey: ['table-reservations'] }) },
    onError: () => toast.error('Failed to update reservation'),
  })

  if (isLoading) return <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">{Array.from({length:6}).map((_,i)=><Card key={i}><CardContent className="p-4 space-y-2"><Skeleton className="h-8 w-12 mx-auto"/><Skeleton className="h-3 w-8 mx-auto"/><Skeleton className="h-5 w-16 mx-auto"/></CardContent></Card>)}</div>
  if (isError) return <div className="flex items-center justify-center py-16"><p className="text-destructive">Failed to load table data</p></div>

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Table Management</h2>
        <p className="text-sm text-muted-foreground">Manage dining tables, floor plan, and reservations.</p>
      </div>
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          {['AVAILABLE', 'OCCUPIED', 'RESERVED'].map((s) => (
            <Badge key={s} variant="outline" className="text-xs">{s}: {tables.filter((t) => t.status === s).length}</Badge>
          ))}
        </div>
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogTrigger asChild><Button size="sm"><Plus className="h-4 w-4 mr-1" /> Add Table</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Add New Table</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label>Table Name</Label><Input value={newTable.name} onChange={(e) => setNewTable({ ...newTable, name: e.target.value })} placeholder="T11" /></div>
              <div><Label>Capacity</Label><Input type="number" value={newTable.capacity} onChange={(e) => setNewTable({ ...newTable, capacity: parseInt(e.target.value) || 4 })} /></div>
              <div><Label>Location</Label><Input value={newTable.location} onChange={(e) => setNewTable({ ...newTable, location: e.target.value })} placeholder="Main Floor" /></div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button onClick={() => addTable.mutate()} disabled={!newTable.name || addTable.isPending}>Add Table</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Table Grid */}
      {tables.length === 0 ? (
        <EmptyState
          icon={LayoutGrid}
          title="No tables yet"
          description="Add your first table to start managing your floor plan."
          action={<Button onClick={() => setAddOpen(true)} size="sm"><Plus className="h-4 w-4 mr-1" />Add Table</Button>}
        />
      ) : (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {tables.map((t) => (
          <Card key={t.id} className={`cursor-pointer border-2 transition-all hover:shadow-md ${statusStyles[t.status] || ''}`} onClick={() => { setSelectedTable(t); setNewStatus(t.status) }}>
            <CardContent className="p-4 text-center">
              <p className="text-2xl font-bold">{t.name}</p>
              <div className="flex items-center justify-center gap-1 mt-1 text-sm text-muted-foreground">
                <Users className="h-3.5 w-3.5" />{t.capacity}
              </div>
              {t.location && <div className="flex items-center justify-center gap-1 mt-1"><MapPin className="h-3 w-3 text-muted-foreground" /><span className="text-xs text-muted-foreground">{t.location}</span></div>}
              <Badge className={`mt-2 text-xs ${statusBadge[t.status] || ''}`}>{t.status}</Badge>
            </CardContent>
          </Card>
        ))}
      </div>
      )}

      {/* Table Detail Dialog */}
      <Dialog open={!!selectedTable} onOpenChange={() => setSelectedTable(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Table {selectedTable?.name}</DialogTitle></DialogHeader>
          {selectedTable && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div><span className="text-muted-foreground">Capacity:</span> {selectedTable.capacity} seats</div>
                <div><span className="text-muted-foreground">Location:</span> {selectedTable.location || 'N/A'}</div>
              </div>
              <div className="space-y-2">
                <Label>Change Status</Label>
                <Select value={newStatus} onValueChange={setNewStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {['AVAILABLE', 'OCCUPIED', 'RESERVED', 'CLEANING'].map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <Button className="w-full" onClick={() => updateStatus.mutate({ id: selectedTable.id, status: newStatus })} disabled={updateStatus.isPending}>Save Status</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Reservations Table */}
      <Card>
        <CardContent className="p-4">
          <h3 className="text-base font-semibold mb-4">Table Reservations</h3>
          {reservations.length === 0 ? (
            <EmptyState icon={CalendarDays} title="No reservations" description="Table reservations will appear here." />
          ) : (
            <div className="max-h-96 overflow-x-auto overflow-y-auto">
              <Table>
                <TableHeader><TableRow><TableHead>Guest</TableHead><TableHead>Table</TableHead><TableHead>Date</TableHead><TableHead>Time</TableHead><TableHead>Party</TableHead><TableHead>Status</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader>
                <TableBody>
                  {reservations.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.guestName}</TableCell>
                      <TableCell>{r.table?.name}</TableCell>
                      <TableCell>{format(parseISO(r.date), 'MMM dd')}</TableCell>
                      <TableCell>{r.time}</TableCell>
                      <TableCell>{r.partySize}</TableCell>
                      <TableCell><Badge className={`text-xs ${resStatusBadge[r.status] || ''}`}>{r.status}</Badge></TableCell>
                      <TableCell>
                        {r.status === 'CONFIRMED' && <Button size="sm" variant="outline" onClick={() => updateResStatus.mutate({ id: r.id, status: 'SEATED' })}>Seat</Button>}
                        {r.status === 'SEATED' && <Button size="sm" variant="outline" onClick={() => updateResStatus.mutate({ id: r.id, status: 'COMPLETED' })}>Complete</Button>}
                        {(r.status === 'CONFIRMED' || r.status === 'SEATED') && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => updateResStatus.mutate({ id: r.id, status: 'CANCELLED' })}>Cancel</Button>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}