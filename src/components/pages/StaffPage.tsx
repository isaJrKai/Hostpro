'use client'

import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Plus, Pencil, Trash2, Users } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from 'sonner'
import { format, parseISO } from 'date-fns'
import { useCurrency } from '@/lib/format'
import { apiFetch } from '@/lib/api-client'


interface StaffMember { id: string; name: string; email: string; phone: string | null; role: string; department: string; status: string; hireDate: string; hourlyRate: number | null }

const roleBadge: Record<string, string> = {
  MANAGER: 'bg-violet-100 text-violet-800',
  RECEPTIONIST: 'bg-cyan-100 text-cyan-800',
  BARTENDER: 'bg-amber-100 text-amber-800',
  SERVER: 'bg-emerald-100 text-emerald-800',
  CHEF: 'bg-orange-100 text-orange-800',
  HOUSEKEEPER: 'bg-teal-100 text-teal-800',
  MAINTENANCE: 'bg-gray-100 text-gray-800',
}
const statusBadge: Record<string, string> = { ACTIVE: 'bg-emerald-100 text-emerald-800', ON_LEAVE: 'bg-amber-100 text-amber-800', INACTIVE: 'bg-rose-100 text-rose-800' }

const emptyForm = { name: '', email: '', phone: '', role: 'SERVER', department: 'RESTAURANT', status: 'ACTIVE', hireDate: '', hourlyRate: '', pin: '' }

export default function StaffPage() {
  const queryClient = useQueryClient()
  const { format: fmtCurrency, currencySymbol } = useCurrency()
  const [deptFilter, setDeptFilter] = useState('ALL')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editStaff, setEditStaff] = useState<StaffMember | null>(null)
  const [form, setForm] = useState(emptyForm)

  const { data: staff = [], isLoading, isError } = useQuery<StaffMember[]>({
    queryKey: ['staff'],
    queryFn: () => apiFetch('/api/staff').then((r) => r.json()),
  })

  useEffect(() => {
    if (isError) toast.error('Failed to load staff data')
  }, [isError])

  const saveStaff = useMutation({
    mutationFn: async () => {
      const payload = { ...form, hourlyRate: form.hourlyRate ? parseFloat(form.hourlyRate) : null }
      const response = editStaff
        ? await apiFetch(`/api/staff/${editStaff.id}`, { method: 'PUT', body: JSON.stringify({ ...payload, pin: undefined }) })
        : await apiFetch('/api/staff', { method: 'POST', body: JSON.stringify(payload) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Failed to save staff member')

      if (editStaff && form.pin) {
        const pinResponse = await apiFetch('/api/staff/set-pin', {
          method: 'PUT',
          body: JSON.stringify({ staffId: editStaff.id, pin: form.pin }),
        })
        const pinResult = await pinResponse.json()
        if (!pinResponse.ok) throw new Error(pinResult.error || 'Failed to set staff PIN')
      }
      return result
    },
    onSuccess: () => { toast.success(editStaff ? 'Staff updated' : 'Staff added'); setDialogOpen(false); setEditStaff(null); setForm(emptyForm); queryClient.invalidateQueries({ queryKey: ['staff'] }) },
    onError: (e: Error) => toast.error(e.message || 'Failed'),
  })

  const deleteStaff = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/staff/${id}`, { method: 'DELETE' }).then((r) => r.json()),
    onSuccess: () => { toast.success('Staff member deleted'); queryClient.invalidateQueries({ queryKey: ['staff'] }) },
    onError: () => toast.error('Failed to delete'),
  })

  const openDialog = (s?: StaffMember) => {
    if (s) { setEditStaff(s); setForm({ name: s.name, email: s.email, phone: s.phone || '', role: s.role, department: s.department, status: s.status, hireDate: s.hireDate?.split('T')[0] || '', hourlyRate: s.hourlyRate?.toString() || '', pin: '' }) }
    else { setEditStaff(null); setForm(emptyForm) }
    setDialogOpen(true)
  }

  const departments = ['ALL', ...new Set(staff.map((s) => s.department))]
  const filtered = deptFilter === 'ALL' ? staff : staff.filter((s) => s.department === deptFilter)

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Staff Management</h2>
        <p className="text-sm text-muted-foreground">Manage your team members, roles, and departments.</p>
      </div>
      {isLoading ? (
        <Card>
          <CardContent className="p-0">
            <div className="max-h-[500px] overflow-x-auto overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {Array.from({ length: 8 }).map((_, i) => (
                      <TableHead key={i}><Skeleton className="h-4 w-16" /></TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {Array.from({ length: 4 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell><Skeleton className="h-4 w-28" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-40" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-28" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-20 rounded-full" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-24 rounded-full" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-16 rounded-full" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-14" /></TableCell>
                      <TableCell><div className="flex justify-end gap-1"><Skeleton className="h-8 w-8 rounded-md" /><Skeleton className="h-8 w-8 rounded-md" /></div></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ) : isError ? (
        <div className="flex flex-col items-center justify-center py-12">
          <p className="text-muted-foreground">Failed to load staff data</p>
        </div>
      ) : (
        <>
      <div className="flex items-center justify-between">
        <Tabs value={deptFilter} onValueChange={setDeptFilter}>
          <TabsList>{departments.map((d) => <TabsTrigger key={d} value={d}>{d === 'ALL' ? 'All' : d.replace('_', ' ')}</TabsTrigger>)}</TabsList>
        </Tabs>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild><Button size="sm" onClick={() => openDialog()}><Plus className="h-4 w-4 mr-1" /> Add Staff</Button></DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader><DialogTitle>{editStaff ? 'Edit' : 'Add'} Staff Member</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label>Name</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              <div><Label>Email</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
              <div><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Role</Label><Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{['MANAGER', 'RECEPTIONIST', 'BARTENDER', 'SERVER', 'CHEF', 'HOUSEKEEPER', 'MAINTENANCE'].map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent></Select></div>
                <div><Label>Department</Label><Select value={form.department} onValueChange={(v) => setForm({ ...form, department: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{['MANAGEMENT', 'FRONT_DESK', 'BAR', 'RESTAURANT', 'KITCHEN', 'HOUSEKEEPING', 'MAINTENANCE'].map((d) => <SelectItem key={d} value={d}>{d.replace('_', ' ')}</SelectItem>)}</SelectContent></Select></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Status</Label><Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{['ACTIVE', 'ON_LEAVE', 'INACTIVE'].map((s) => <SelectItem key={s} value={s}>{s.replace('_', ' ')}</SelectItem>)}</SelectContent></Select></div>
                <div><Label>Hourly Rate ({currencySymbol})</Label><Input type="number" step="0.01" value={form.hourlyRate} onChange={(e) => setForm({ ...form, hourlyRate: e.target.value })} /></div>
              </div>
              <div>
                <Label>{editStaff ? 'New 6-digit PIN (optional)' : '6-digit Staff PIN'}</Label>
                <Input type="password" inputMode="numeric" maxLength={6} value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value.replace(/\\D/g, '').slice(0, 6) })} placeholder="Set staff sign-in PIN" />
                <p className="mt-1 text-xs text-muted-foreground">A six-digit PIN lets this staff member sign in. Leave it blank when editing to keep the current PIN.</p>
              </div>
              <div><Label>Hire Date</Label><Input type="date" value={form.hireDate} onChange={(e) => setForm({ ...form, hireDate: e.target.value })} /></div>
            </div>
            <DialogFooter><Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button><Button onClick={() => saveStaff.mutate()} disabled={!form.name || !form.email || (!editStaff && form.pin.length !== 6) || (form.pin.length > 0 && form.pin.length !== 6) || saveStaff.isPending}>Save</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No staff members yet"
          description="Add your first team member to get started."
        />
      ) : (
      <Card>
        <CardContent className="p-0">
          <div className="max-h-[500px] overflow-x-auto overflow-y-auto">
            <Table>
              <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead className="hidden md:table-cell">Phone</TableHead><TableHead>Role</TableHead><TableHead className="hidden lg:table-cell">Department</TableHead><TableHead>Status</TableHead><TableHead className="text-right hidden md:table-cell">Rate</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
              <TableBody>
                {filtered.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell className="text-sm">{s.email}</TableCell>
                    <TableCell className="hidden md:table-cell text-sm">{s.phone || '—'}</TableCell>
                    <TableCell><Badge className={`text-xs ${roleBadge[s.role] || ''}`}>{s.role}</Badge></TableCell>
                    <TableCell className="hidden lg:table-cell"><Badge variant="outline" className="text-xs">{s.department.replace('_', ' ')}</Badge></TableCell>
                    <TableCell><Badge className={`text-xs ${statusBadge[s.status] || ''}`}>{s.status.replace('_', ' ')}</Badge></TableCell>
                    <TableCell className="text-right hidden md:table-cell">{s.hourlyRate ? fmtCurrency(s.hourlyRate) : '—'}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openDialog(s)}><Pencil className="h-3.5 w-3.5" /></Button>
                        <AlertDialog><AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8 text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete Staff Member</AlertDialogTitle><AlertDialogDescription>Are you sure you want to delete {s.name}? This action cannot be undone.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => deleteStaff.mutate(s.id)}>Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
      )}
        </>
      )}
    </div>
  )
}