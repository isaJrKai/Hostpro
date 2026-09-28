'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import { format } from 'date-fns'
import { toast } from 'sonner'
import {
  Plus,
  Play,
  CheckCircle2,
 Sparkles,
  Wrench,
  ClipboardCheck,
  AlertTriangle,
  Clock,
  User,
  StickyNote,
  Search,
  Filter,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { useEffect } from 'react'
import { apiFetch } from '@/lib/api-client'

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

interface Room {
  id: string
  number: string
  floor: number
  status: string
  type: { name: string }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const statusConfig: Record<string, { label: string; className: string }> = {
  PENDING: {
    label: 'Pending',
    className: 'bg-yellow-100 text-yellow-700 border-yellow-200 dark:bg-yellow-950/50 dark:text-yellow-400 dark:border-yellow-800',
  },
  IN_PROGRESS: {
    label: 'In Progress',
    className: 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-400 dark:border-blue-800',
  },
  COMPLETED: {
    label: 'Completed',
    className: 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-400 dark:border-emerald-800',
  },
}

const priorityConfig: Record<string, { label: string; className: string }> = {
  LOW: {
    label: 'Low',
    className: 'bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-800/50 dark:text-gray-400 dark:border-gray-700',
  },
  NORMAL: {
    label: 'Normal',
    className: 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-400 dark:border-blue-800',
  },
  HIGH: {
    label: 'High',
    className: 'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-950/50 dark:text-orange-400 dark:border-orange-800',
  },
  URGENT: {
    label: 'Urgent',
    className: 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-400 dark:border-red-800',
  },
}

const typeConfig: Record<string, { label: string; className: string; icon: React.ReactNode }> = {
  CLEANING: {
    label: 'Cleaning',
    className: 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-400 dark:border-emerald-800',
    icon: <Sparkles className="size-3.5" />,
  },
  MAINTENANCE: {
    label: 'Maintenance',
    className: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-400 dark:border-amber-800',
    icon: <Wrench className="size-3.5" />,
  },
  INSPECTION: {
    label: 'Inspection',
    className: 'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-400 dark:border-purple-800',
    icon: <ClipboardCheck className="size-3.5" />,
  },
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function HousekeepingPage() {
  const queryClient = useQueryClient()
  const [dialogOpen, setDialogOpen] = useState(false)

  // ── Form State ──
  const [form, setForm] = useState({
    roomId: '',
    type: 'CLEANING',
    priority: 'NORMAL',
    assignedTo: '',
    notes: '',
    scheduledAt: '',
  })

  const resetForm = () => {
    setForm({
      roomId: '',
      type: 'CLEANING',
      priority: 'NORMAL',
      assignedTo: '',
      notes: '',
      scheduledAt: '',
    })
  }

  // ── Queries ──

  const { data: tasks = [], isLoading, isError } = useQuery<HousekeepingTask[]>({
    queryKey: ['housekeeping'],
    queryFn: () => apiFetch('/api/rooms/housekeeping').then((r) => r.json()),
  })

  const { data: rooms = [] } = useQuery<Room[]>({
    queryKey: ['rooms'],
    queryFn: () => apiFetch('/api/rooms').then((r) => r.json()),
  })

  useEffect(() => {
    if (isError) toast.error('Failed to load housekeeping data')
  }, [isError])

  // ── Mutations ──

  const createTask = useMutation({
    mutationFn: (body: typeof form) =>
      apiFetch('/api/rooms/housekeeping', {
        method: 'POST',
        body: JSON.stringify(body),
      }).then((r) => {
        if (!r.ok) {
          return r.json().then((err) => {
            throw new Error(err.error || 'Failed to create task')
          })
        }
        return r.json()
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['housekeeping'] })
      toast.success('Housekeeping task created successfully')
      setDialogOpen(false)
      resetForm()
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to create task')
    },
  })

  const updateTaskStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/api/rooms/housekeeping/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      }).then((r) => {
        if (!r.ok) throw new Error('Failed to update task')
        return r.json()
      }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['housekeeping'] })
      const labels: Record<string, string> = {
        IN_PROGRESS: 'marked as in progress',
        COMPLETED: 'marked as complete',
      }
      toast.success(`Task ${labels[variables.status] || 'updated'} successfully`)
    },
    onError: () => {
      toast.error('Failed to update task')
    },
  })

  // ── Handlers ──

  const handleSubmit = () => {
    if (!form.roomId) {
      toast.error('Please select a room')
      return
    }
    createTask.mutate(form)
  }

  // ── Computed Stats ──

  const pendingCount = tasks.filter((t) => t.status === 'PENDING').length
  const inProgressCount = tasks.filter((t) => t.status === 'IN_PROGRESS').length
  const completedCount = tasks.filter((t) => t.status === 'COMPLETED').length

  // ── Render ──

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Housekeeping</h2>
          <p className="text-muted-foreground text-sm">
            Manage cleaning, maintenance, and inspection tasks
          </p>
        </div>
        <Button onClick={() => { resetForm(); setDialogOpen(true) }}>
          <Plus className="size-4" />
          New Task
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0 }}
        >
          <Card className="py-4">
            <CardContent className="flex items-center gap-3 px-4">
              <div className="flex size-10 items-center justify-center rounded-lg bg-yellow-500/10">
                <Clock className="size-5 text-yellow-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{pendingCount}</p>
                <p className="text-muted-foreground text-xs">Pending</p>
              </div>
            </CardContent>
          </Card>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
        >
          <Card className="py-4">
            <CardContent className="flex items-center gap-3 px-4">
              <div className="flex size-10 items-center justify-center rounded-lg bg-blue-500/10">
                <Play className="size-5 text-blue-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{inProgressCount}</p>
                <p className="text-muted-foreground text-xs">In Progress</p>
              </div>
            </CardContent>
          </Card>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <Card className="py-4">
            <CardContent className="flex items-center gap-3 px-4">
              <div className="flex size-10 items-center justify-center rounded-lg bg-emerald-500/10">
                <CheckCircle2 className="size-5 text-emerald-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{completedCount}</p>
                <p className="text-muted-foreground text-xs">Completed</p>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Tasks Table */}
      <Card>
        <CardContent className="p-0">
          {isError ? (
            <div className="flex items-center justify-center py-16">
              <p className="text-sm text-destructive">Failed to load housekeeping data. Please try again.</p>
            </div>
          ) : isLoading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded" />
              ))}
            </div>
          ) : tasks.length === 0 ? (
            <EmptyState icon={Sparkles} title="All caught up!" description="No pending housekeeping tasks. Everything is clean and ready." action={<Button onClick={() => setDialogOpen(true)} size="sm"><Plus className="h-4 w-4 mr-1" />New Task</Button>} />
          ) : (
            <div className="overflow-x-auto max-h-[65vh] overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Room</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="hidden md:table-cell">Assigned To</TableHead>
                    <TableHead className="hidden lg:table-cell">Notes</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <AnimatePresence mode="popLayout">
                    {tasks.map((task, index) => {
                      const sCfg = statusConfig[task.status] || statusConfig.PENDING
                      const pCfg = priorityConfig[task.priority] || priorityConfig.NORMAL
                      const tCfg = typeConfig[task.type] || typeConfig.CLEANING
                      return (
                        <motion.tr
                          key={task.id}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ delay: index * 0.03 }}
                          className="border-b transition-colors hover:bg-muted/50"
                        >
                          <TableCell>
                            <div>
                              <p className="text-sm font-medium">{task.room.number}</p>
                              <p className="text-xs text-muted-foreground">
                                Floor {task.room.floor}
                              </p>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className={`${tCfg.className} gap-1`}>
                              {tCfg.icon}
                              {tCfg.label}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className={pCfg.className}>
                              {task.priority === 'URGENT' && (
                                <AlertTriangle className="size-3 mr-1" />
                              )}
                              {pCfg.label}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className={sCfg.className}>
                              {sCfg.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="hidden md:table-cell">
                            {task.assignedTo ? (
                              <span className="text-sm flex items-center gap-1.5">
                                <User className="size-3.5 text-muted-foreground" />
                                {task.assignedTo}
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground">Unassigned</span>
                            )}
                          </TableCell>
                          <TableCell className="hidden lg:table-cell max-w-[200px]">
                            {task.notes ? (
                              <span className="text-sm text-muted-foreground line-clamp-1">
                                {task.notes}
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground/60">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              {task.status === 'PENDING' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 gap-1 text-xs"
                                  onClick={() =>
                                    updateTaskStatus.mutate({
                                      id: task.id,
                                      status: 'IN_PROGRESS',
                                    })
                                  }
                                  disabled={updateTaskStatus.isPending}
                                >
                                  <Play className="size-3" />
                                  Start
                                </Button>
                              )}
                              {task.status === 'IN_PROGRESS' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 gap-1 text-xs text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                                  onClick={() =>
                                    updateTaskStatus.mutate({
                                      id: task.id,
                                      status: 'COMPLETED',
                                    })
                                  }
                                  disabled={updateTaskStatus.isPending}
                                >
                                  <CheckCircle2 className="size-3" />
                                  Complete
                                </Button>
                              )}
                              {task.status === 'COMPLETED' && task.completedAt && (
                                <span className="text-xs text-muted-foreground">
                                  {format(new Date(task.completedAt), 'MMM d, HH:mm')}
                                </span>
                              )}
                            </div>
                          </TableCell>
                        </motion.tr>
                      )
                    })}
                  </AnimatePresence>
                  </TableBody>
                </Table>
              </div>
          )}
        </CardContent>
      </Card>

      {/* New Task Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New Housekeeping Task</DialogTitle>
            <DialogDescription>
              Create a new cleaning, maintenance, or inspection task
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-2">
            {/* Room */}
            <div className="space-y-1.5">
              <Label>Room *</Label>
              <Select
                value={form.roomId}
                onValueChange={(val) => setForm({ ...form, roomId: val })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select a room" />
                </SelectTrigger>
                <SelectContent>
                  {rooms.length === 0 ? (
                    <SelectItem value="_none" disabled>
                      No rooms available
                    </SelectItem>
                  ) : (
                    rooms.map((room) => (
                      <SelectItem key={room.id} value={room.id}>
                        {room.number} — {room.type.name} (Floor {room.floor})
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            {/* Type & Priority */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Type</Label>
                <Select
                  value={form.type}
                  onValueChange={(val) => setForm({ ...form, type: val })}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CLEANING">Cleaning</SelectItem>
                    <SelectItem value="MAINTENANCE">Maintenance</SelectItem>
                    <SelectItem value="INSPECTION">Inspection</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Priority</Label>
                <Select
                  value={form.priority}
                  onValueChange={(val) => setForm({ ...form, priority: val })}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="LOW">Low</SelectItem>
                    <SelectItem value="NORMAL">Normal</SelectItem>
                    <SelectItem value="HIGH">High</SelectItem>
                    <SelectItem value="URGENT">Urgent</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Assigned To */}
            <div className="space-y-1.5">
              <Label htmlFor="assignedTo">Assigned To</Label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <Input
                  id="assignedTo"
                  placeholder="Staff member name"
                  value={form.assignedTo}
                  onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}
                  className="pl-9"
                />
              </div>
            </div>

            {/* Scheduled At */}
            <div className="space-y-1.5">
              <Label htmlFor="scheduledAt">Scheduled For</Label>
              <div className="relative">
                <Clock className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <Input
                  id="scheduledAt"
                  type="datetime-local"
                  value={form.scheduledAt}
                  onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })}
                  className="pl-9"
                />
              </div>
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <Label htmlFor="hkNotes">Notes</Label>
              <Textarea
                id="hkNotes"
                placeholder="Additional details or instructions..."
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={createTask.isPending}
            >
              {createTask.isPending ? 'Creating...' : 'Create Task'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}