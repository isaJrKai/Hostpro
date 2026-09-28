'use client'

import { useState, useEffect, useMemo } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { useAppConfig } from '@/store/app-config'
import { apiFetch } from '@/lib/api-client'
import { useCurrency } from '@/lib/format'
import { toast } from 'sonner'
import {
  Package,
  Plus,
  Search,
  AlertTriangle,
  Edit,
  Trash2,
  RotateCcw,
  Filter,
  Users,
  Tags,
  Move3D,
  ClipboardCheck,
  Play,
  CheckCircle2,
  Eye,
  Save,
} from 'lucide-react'

// ─── Types ────────────────────────────────────────────────────────────────────

interface InventoryItem {
  id: string
  name: string
  sku: string | null
  description: string | null
  categoryId: string | null
  unitId: string | null
  supplierId: string | null
  costPerUnit: number
  sellingPrice: number | null
  reorderPoint: number
  reorderQty: number
  isArchived: boolean
  category: { id: string; name: string } | null
  unit: { id: string; name: string; abbreviation: string } | null
  supplier: { id: string; name: string } | null
  stockLevels: { id: string; locationId: string; quantity: number }[]
  _count?: { movements: number }
}

interface InventoryCategory {
  id: string
  name: string
  description: string | null
  sortOrder: number
  _count: { items: number }
}

interface InventorySupplier {
  id: string
  name: string
  contactName: string | null
  email: string | null
  phone: string | null
  isActive: boolean
  _count: { items: number }
}

interface InventoryUnit {
  id: string
  name: string
  abbreviation: string
  _count?: { items: number }
}

interface StockMovement {
  id: string
  itemId: string
  type: string
  quantity: number
  newQuantity: number | null
  unitCost: number | null
  referenceType: string | null
  referenceId: string | null
  performedBy: string | null
  performedByName: string | null
  notes: string | null
  createdAt: string
  item: { id: string; name: string; sku: string | null } | null
  supplier: { id: string; name: string } | null
}

interface StockSummary {
  totalItems: number
  totalStockValue: number
  lowStockCount: number
  movementSummary: { receipts: number; waste: number; adjustments: number }
  lowStockItems: { id: string; name: string; quantity: number; reorderPoint: number; unit: { id: string; name: string; abbreviation: string } | null; category: { id: string; name: string } | null }[]
  recentMovements: StockMovement[]
}

const MOVEMENT_TYPES = ['RECEIPT', 'TRANSFER_IN', 'TRANSFER_OUT', 'WASTE', 'ADJUSTMENT', 'USAGE'] as const
type MovementType = (typeof MOVEMENT_TYPES)[number]

const movementBadge: Record<string, string> = {
  RECEIPT: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400',
  TRANSFER_IN: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400',
  TRANSFER_OUT: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400',
  WASTE: 'bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-400',
  ADJUSTMENT: 'bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-400',
  USAGE: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400',
}

const statusConfig: Record<string, { label: string; cls: string }> = {
  IN_STOCK: { label: 'In Stock', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400' },
  LOW: { label: 'Low Stock', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400' },
  OUT: { label: 'Out of Stock', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-400' },
}

function getStockQty(item: InventoryItem): number {
  return item.stockLevels?.[0]?.quantity ?? 0
}

function getItemStatus(item: InventoryItem): string {
  const qty = getStockQty(item)
  if (qty <= 0) return 'OUT'
  if (qty <= item.reorderPoint) return 'LOW'
  return 'IN_STOCK'
}


// ─── Main Component ───────────────────────────────────────────────────────────

export default function InventoryPage() {
  const { business } = useAppConfig()
  const { format: fmtCurrency, currencySymbol } = useCurrency()
  const locationId = business?.primaryLocation?.id ?? ''

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Inventory Management</h2>
        <p className="text-sm text-muted-foreground">
          Track stock levels, manage suppliers, and record inventory movements.
        </p>
      </div>
      <Tabs defaultValue="overview">
        <TabsList className="flex flex-wrap h-auto gap-1">
          <TabsTrigger value="overview" className="text-xs sm:text-sm">Overview</TabsTrigger>
          <TabsTrigger value="items" className="text-xs sm:text-sm">Items</TabsTrigger>
          <TabsTrigger value="categories" className="text-xs sm:text-sm">Categories</TabsTrigger>
          <TabsTrigger value="suppliers" className="text-xs sm:text-sm">Suppliers</TabsTrigger>
          <TabsTrigger value="movements" className="text-xs sm:text-sm">Stock Movements</TabsTrigger>
          <TabsTrigger value="counts" className="text-xs sm:text-sm">Stock Counts</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <OverviewTab locationId={locationId} />
        </TabsContent>
        <TabsContent value="items">
          <ItemsTab locationId={locationId} />
        </TabsContent>
        <TabsContent value="categories">
          <CategoriesTab locationId={locationId} />
        </TabsContent>
        <TabsContent value="suppliers">
          <SuppliersTab locationId={locationId} />
        </TabsContent>
        <TabsContent value="movements">
          <MovementsTab locationId={locationId} currencySymbol={currencySymbol} />
        </TabsContent>
        <TabsContent value="counts">
          <CountsTab locationId={locationId} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ─── Overview Tab ─────────────────────────────────────────────────────────────

function OverviewTab({ locationId }: { locationId: string }) {
  const { format: fmtCurrency } = useCurrency()
  const [summary, setSummary] = useState<StockSummary | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!locationId) { setLoading(false); return }
    let cancelled = false
    async function load() {
      try {
        const res = await apiFetch(`/api/inventory/stock/summary?locationId=${locationId}`)
        if (res.ok && !cancelled) {
          const data = await res.json()
          setSummary(data)
        }
      } catch { /* ignore */ }
      finally { if (!cancelled) setLoading(false) }
    }
    load()
    return () => { cancelled = true }
  }, [locationId])

  if (loading) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}><CardContent className="p-4"><Skeleton className="h-4 w-24 mb-2" /><Skeleton className="h-8 w-16" /></CardContent></Card>
        ))}
      </div>
    )
  }

  const stats = summary ?? { totalItems: 0, totalStockValue: 0, lowStockCount: 0, movementSummary: { receipts: 0, waste: 0, adjustments: 0 }, lowStockItems: [], recentMovements: [] }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Total Items</p>
            <p className="text-2xl font-bold">{stats.totalItems}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Total Stock Value</p>
            <p className="text-2xl font-bold">{fmtCurrency(stats.totalStockValue)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Low Stock Alerts</p>
            <p className="text-2xl font-bold text-destructive">{stats.lowStockCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Recent Movements</p>
            <p className="text-2xl font-bold">{stats.movementSummary.receipts + stats.movementSummary.waste + stats.movementSummary.adjustments}</p>
          </CardContent>
        </Card>
      </div>

      {/* Low Stock Alerts */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            Low Stock Alerts
          </CardTitle>
        </CardHeader>
        <CardContent>
          {stats.lowStockItems.length === 0 ? (
            <EmptyState icon={Package} title="No low stock alerts" description="All items are above their reorder points." />
          ) : (
            <div className="max-h-64 overflow-y-auto space-y-2">
              {stats.lowStockItems.map((item) => (
                <div key={item.id} className="flex items-center justify-between p-2 rounded-lg bg-destructive/5 border border-destructive/10">
                  <div>
                    <p className="text-sm font-medium">{item.name}</p>
                    <p className="text-xs text-muted-foreground">
                      Current: {item.quantity} {item.unit?.abbreviation ?? ''} · Reorder at: {item.reorderPoint}
                    </p>
                  </div>
                  <Badge className={item.quantity <= 0 ? 'bg-destructive/10 text-destructive' : 'bg-amber-100 text-amber-800'}>
                    {item.quantity <= 0 ? 'Out of Stock' : 'Low'}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent Movements */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <RotateCcw className="h-4 w-4 text-muted-foreground" />
            Recent Movements
          </CardTitle>
        </CardHeader>
        <CardContent>
          {stats.recentMovements.length === 0 ? (
            <EmptyState icon={Move3D} title="No movements recorded" description="Stock movements will appear here." />
          ) : (
            <div className="max-h-96 overflow-y-auto overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Item</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="hidden sm:table-cell">Performed By</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stats.recentMovements.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="text-xs whitespace-nowrap">
                        {new Date(m.createdAt).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-sm font-medium">{m.item?.name ?? '—'}</TableCell>
                      <TableCell>
                        <Badge className={`text-xs ${movementBadge[m.type] ?? ''}`}>
                          {m.type.replace(/_/g, ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right text-sm">
                        <span className={m.quantity > 0 ? 'text-emerald-600' : 'text-rose-600'}>
                          {m.quantity > 0 ? '+' : ''}{m.quantity}
                        </span>
                      </TableCell>
                      <TableCell className="hidden sm:table-cell text-xs text-muted-foreground">
                        {m.performedByName ?? m.performedBy ?? '—'}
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

// ─── Items Tab ────────────────────────────────────────────────────────────────

const emptyItemForm = {
  name: '',
  sku: '',
  description: '',
  categoryId: '',
  unitId: '',
  supplierId: '',
  costPerUnit: '',
  sellingPrice: '',
  reorderPoint: '',
  reorderQty: '',
}

function ItemsTab({ locationId }: { locationId: string }) {
  const { format: fmtCurrency, currencySymbol } = useCurrency()
  const [items, setItems] = useState<InventoryItem[]>([])
  const [categories, setCategories] = useState<InventoryCategory[]>([])
  const [units, setUnits] = useState<InventoryUnit[]>([])
  const [suppliers, setSuppliers] = useState<InventorySupplier[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [catFilter, setCatFilter] = useState('ALL')
  const [includeArchived, setIncludeArchived] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editItem, setEditItem] = useState<InventoryItem | null>(null)
  const [form, setForm] = useState(emptyItemForm)

  const fetchItems = async () => {
    try {
      const params = new URLSearchParams()
      if (locationId) params.set('locationId', locationId)
      if (includeArchived) params.set('includeArchived', 'true')
      const res = await apiFetch(`/api/inventory/items?${params}`)
      if (res.ok) setItems(await res.json())
    } catch { /* ignore */ }
  }

  const fetchMeta = async () => {
    try {
      const [catRes, unitRes, supRes] = await Promise.all([
        apiFetch(`/api/inventory/categories?locationId=${locationId}`),
        apiFetch(`/api/inventory/units?locationId=${locationId}`),
        apiFetch(`/api/inventory/suppliers?locationId=${locationId}`),
      ])
      if (catRes.ok) setCategories(await catRes.json())
      if (unitRes.ok) setUnits(await unitRes.json())
      if (supRes.ok) setSuppliers(await supRes.json())
    } catch { /* ignore */ }
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!locationId) {
        if (!cancelled) setLoading(false)
        return
      }
      await fetchMeta()
      await fetchItems()
      if (!cancelled) setLoading(false)
    }
    load()
    return () => { cancelled = true }
  }, [locationId, includeArchived])

  const filtered = useMemo(() => {
    let result = items
    if (search) {
      const q = search.toLowerCase()
      result = result.filter((i) => i.name.toLowerCase().includes(q) || (i.sku ?? '').toLowerCase().includes(q))
    }
    if (catFilter !== 'ALL') result = result.filter((i) => i.categoryId === catFilter)
    return result
  }, [items, search, catFilter])

  const openDialog = (item?: InventoryItem) => {
    if (item) {
      setEditItem(item)
      setForm({
        name: item.name,
        sku: item.sku ?? '',
        description: item.description ?? '',
        categoryId: item.categoryId ?? '',
        unitId: item.unitId ?? '',
        supplierId: item.supplierId ?? '',
        costPerUnit: item.costPerUnit.toString(),
        sellingPrice: item.sellingPrice?.toString() ?? '',
        reorderPoint: item.reorderPoint.toString(),
        reorderQty: item.reorderQty.toString(),
      })
    } else {
      setEditItem(null)
      setForm(emptyItemForm)
    }
    setDialogOpen(true)
  }

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error('Item name is required'); return }
    try {
      const payload = {
        name: form.name.trim(),
        sku: form.sku.trim() || null,
        description: form.description.trim() || null,
        categoryId: form.categoryId || null,
        unitId: form.unitId || null,
        supplierId: form.supplierId || null,
        costPerUnit: parseFloat(form.costPerUnit) || 0,
        sellingPrice: form.sellingPrice ? parseFloat(form.sellingPrice) : null,
        reorderPoint: parseInt(form.reorderPoint) || 0,
        reorderQty: parseInt(form.reorderQty) || 0,
        locationId,
      }
      const url = editItem ? `/api/inventory/items/${editItem.id}` : '/api/inventory/items'
      const res = await apiFetch(url, {
        method: editItem ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) { const d = await res.json().catch(() => ({})); toast.error((d as { error?: string }).error || 'Failed to save'); return }
      toast.success(editItem ? 'Item updated' : 'Item created')
      setDialogOpen(false)
      await fetchItems()
      await fetchMeta()
    } catch { toast.error('Failed to save item') }
  }

  const handleArchive = async (id: string) => {
    try {
      const res = await apiFetch(`/api/inventory/items/${id}`, { method: 'DELETE' })
      if (!res.ok) { toast.error('Failed to archive item'); return }
      toast.success('Item archived')
      await fetchItems()
      await fetchMeta()
    } catch { toast.error('Failed to archive item') }
  }

  const categoryOptions = useMemo(() => [
    { value: 'ALL', label: 'All Categories' },
    ...categories.map((c) => ({ value: c.id, label: c.name })),
  ], [categories])

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 flex-1 w-full">
          <div className="relative flex-1 w-full sm:max-w-xs">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search items..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={catFilter} onValueChange={setCatFilter}>
            <SelectTrigger className="w-full sm:w-48">
              <Filter className="h-4 w-4 mr-1 text-muted-foreground" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {categoryOptions.map((c) => (
                <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex items-center gap-2 text-sm">
            <Switch checked={includeArchived} onCheckedChange={setIncludeArchived} id="archived-toggle" />
            <Label htmlFor="archived-toggle" className="text-muted-foreground whitespace-nowrap">Archived</Label>
          </div>
        </div>
        <Button size="sm" onClick={() => openDialog()}>
          <Plus className="h-4 w-4 mr-1" /> New Item
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-4 space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex gap-4"><Skeleton className="h-4 w-32" /><Skeleton className="h-4 w-20" /><Skeleton className="h-4 flex-1" /></div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState icon={Package} title="No inventory items" description="Add your first inventory item to get started." />
          ) : (
            <div className="max-h-[500px] overflow-x-auto overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead className="hidden md:table-cell">SKU</TableHead>
                    <TableHead className="hidden sm:table-cell">Category</TableHead>
                    <TableHead className="hidden lg:table-cell">Unit</TableHead>
                    <TableHead className="text-right hidden sm:table-cell">Cost</TableHead>
                    <TableHead className="text-right">Stock</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((item) => {
                    const status = getItemStatus(item)
                    const sc = statusConfig[status]
                    return (
                      <TableRow key={item.id} className={item.isArchived ? 'opacity-60' : ''}>
                        <TableCell className="font-medium">{item.name}</TableCell>
                        <TableCell className="hidden md:table-cell text-sm text-muted-foreground">{item.sku || '—'}</TableCell>
                        <TableCell className="hidden sm:table-cell">
                          {item.category ? <Badge variant="outline" className="text-xs">{item.category.name}</Badge> : '—'}
                        </TableCell>
                        <TableCell className="hidden lg:table-cell text-sm">{item.unit?.abbreviation ?? '—'}</TableCell>
                        <TableCell className="text-right hidden sm:table-cell text-sm">{fmtCurrency(item.costPerUnit)}</TableCell>
                        <TableCell className="text-right font-medium">
                          {getStockQty(item)} {item.unit?.abbreviation ?? ''}
                        </TableCell>
                        <TableCell>
                          <Badge className={`text-xs ${sc.cls}`}>{sc.label}</Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openDialog(item)}>
                              <Edit className="h-3.5 w-3.5" />
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive">
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Archive Item</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    Are you sure you want to archive &ldquo;{item.name}&rdquo;? This hides it from active inventory lists.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction onClick={() => handleArchive(item.id)}>Archive</AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Item Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editItem ? 'Edit' : 'New'} Inventory Item</DialogTitle>
            <DialogDescription>
              {editItem ? 'Update item details below.' : 'Fill in the details for the new item.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Name *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Item name" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>SKU</Label>
                <Input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="SKU-001" />
              </div>
              <div>
                <Label>Category</Label>
                <Select value={form.categoryId} onValueChange={(v) => setForm({ ...form, categoryId: v })}>
                  <SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>Description</Label>
              <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Optional description" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Unit</Label>
                <Select value={form.unitId} onValueChange={(v) => setForm({ ...form, unitId: v })}>
                  <SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger>
                  <SelectContent>
                    {units.map((u) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Supplier</Label>
                <Select value={form.supplierId} onValueChange={(v) => setForm({ ...form, supplierId: v })}>
                  <SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger>
                  <SelectContent>
                    {suppliers.filter((s) => s.isActive).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Cost per Unit ({currencySymbol})</Label>
                <Input type="number" step="0.01" value={form.costPerUnit} onChange={(e) => setForm({ ...form, costPerUnit: e.target.value })} />
              </div>
              <div>
                <Label>Selling Price ({currencySymbol})</Label>
                <Input type="number" step="0.01" value={form.sellingPrice} onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Reorder Point</Label>
                <Input type="number" value={form.reorderPoint} onChange={(e) => setForm({ ...form, reorderPoint: e.target.value })} placeholder="Min stock level" />
              </div>
              <div>
                <Label>Reorder Qty</Label>
                <Input type="number" value={form.reorderQty} onChange={(e) => setForm({ ...form, reorderQty: e.target.value })} placeholder="Qty to reorder" />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={!form.name.trim()}>{editItem ? 'Update' : 'Create'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ─── Categories Tab ───────────────────────────────────────────────────────────

const emptyCatForm = { name: '', description: '', sortOrder: '0' }

function CategoriesTab({ locationId }: { locationId: string }) {
  const [categories, setCategories] = useState<InventoryCategory[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editCat, setEditCat] = useState<InventoryCategory | null>(null)
  const [form, setForm] = useState(emptyCatForm)

  const fetchCategories = async () => {
    try {
      const res = await apiFetch(`/api/inventory/categories?locationId=${locationId}`)
      if (res.ok) setCategories(await res.json())
    } catch { /* ignore */ }
    finally { setLoading(false) }
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!locationId) {
        if (!cancelled) setLoading(false)
        return
      }
      await fetchCategories()
    }
    load()
    return () => { cancelled = true }
  }, [locationId])

  const openDialog = (cat?: InventoryCategory) => {
    if (cat) {
      setEditCat(cat)
      setForm({ name: cat.name, description: cat.description ?? '', sortOrder: cat.sortOrder.toString() })
    } else {
      setEditCat(null)
      setForm(emptyCatForm)
    }
    setDialogOpen(true)
  }

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error('Category name is required'); return }
    try {
      const payload = { name: form.name.trim(), description: form.description.trim() || null, sortOrder: parseInt(form.sortOrder) || 0 }
      const url = editCat ? `/api/inventory/categories/${editCat.id}` : '/api/inventory/categories'
      const res = await apiFetch(url, {
        method: editCat ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) { toast.error('Failed to save category'); return }
      toast.success(editCat ? 'Category updated' : 'Category created')
      setDialogOpen(false)
      await fetchCategories()
    } catch { toast.error('Failed to save category') }
  }

  const handleDelete = async (cat: InventoryCategory) => {
    if (cat._count.items > 0) { toast.error(`Cannot delete: ${cat._count.items} item(s) use this category`); return }
    try {
      const res = await apiFetch(`/api/inventory/categories/${cat.id}`, { method: 'DELETE' })
      if (!res.ok) { toast.error('Failed to delete'); return }
      toast.success('Category deleted')
      await fetchCategories()
    } catch { toast.error('Failed to delete') }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Inventory Categories</h3>
        <Button size="sm" onClick={() => openDialog()}>
          <Plus className="h-4 w-4 mr-1" /> Add Category
        </Button>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i}><CardContent className="p-4"><Skeleton className="h-5 w-24 mb-2" /><Skeleton className="h-4 w-16" /></CardContent></Card>
          ))}
        </div>
      ) : categories.length === 0 ? (
        <EmptyState icon={Tags} title="No categories" description="Create categories to organize your inventory items." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((cat) => (
            <Card key={cat.id}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-medium">{cat.name}</p>
                    {cat.description && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{cat.description}</p>}
                  </div>
                  <Badge variant="secondary" className="text-xs ml-2 shrink-0">{cat._count.items}</Badge>
                </div>
                <div className="flex items-center justify-between mt-3 pt-3 border-t">
                  <span className="text-xs text-muted-foreground">Order: {cat.sortOrder}</span>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openDialog(cat)}>
                      <Edit className="h-3 w-3" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => handleDelete(cat)}>
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Category Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editCat ? 'Edit' : 'Add'} Category</DialogTitle>
            <DialogDescription>
              {editCat ? 'Update the category details.' : 'Create a new inventory category.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Name *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Category name" />
            </div>
            <div>
              <Label>Description</Label>
              <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Optional description" />
            </div>
            <div>
              <Label>Sort Order</Label>
              <Input type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={!form.name.trim()}>{editCat ? 'Update' : 'Create'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ─── Suppliers Tab ────────────────────────────────────────────────────────────

const emptySupForm = { name: '', contactName: '', email: '', phone: '' }

function SuppliersTab({ locationId }: { locationId: string }) {
  const [suppliers, setSuppliers] = useState<InventorySupplier[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editSup, setEditSup] = useState<InventorySupplier | null>(null)
  const [form, setForm] = useState(emptySupForm)

  const fetchSuppliers = async () => {
    try {
      const res = await apiFetch(`/api/inventory/suppliers?locationId=${locationId}`)
      if (res.ok) setSuppliers(await res.json())
    } catch { /* ignore */ }
    finally { setLoading(false) }
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!locationId) {
        if (!cancelled) setLoading(false)
        return
      }
      await fetchSuppliers()
    }
    load()
    return () => { cancelled = true }
  }, [locationId])

  const openDialog = (sup?: InventorySupplier) => {
    if (sup) {
      setEditSup(sup)
      setForm({ name: sup.name, contactName: sup.contactName ?? '', email: sup.email ?? '', phone: sup.phone ?? '' })
    } else {
      setEditSup(null)
      setForm(emptySupForm)
    }
    setDialogOpen(true)
  }

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error('Supplier name is required'); return }
    try {
      const payload = { name: form.name.trim(), contactName: form.contactName.trim() || null, email: form.email.trim() || null, phone: form.phone.trim() || null }
      const url = editSup ? `/api/inventory/suppliers/${editSup.id}` : '/api/inventory/suppliers'
      const res = await apiFetch(url, {
        method: editSup ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) { toast.error('Failed to save supplier'); return }
      toast.success(editSup ? 'Supplier updated' : 'Supplier created')
      setDialogOpen(false)
      await fetchSuppliers()
    } catch { toast.error('Failed to save supplier') }
  }

  const toggleStatus = async (sup: InventorySupplier) => {
    try {
      const res = await apiFetch(`/api/inventory/suppliers/${sup.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !sup.isActive }),
      })
      if (!res.ok) { toast.error('Failed to update status'); return }
      toast.success(sup.isActive ? 'Supplier deactivated' : 'Supplier activated')
      await fetchSuppliers()
    } catch { toast.error('Failed to update status') }
  }

  const handleDelete = async (id: string) => {
    try {
      const res = await apiFetch(`/api/inventory/suppliers/${id}`, { method: 'DELETE' })
      if (!res.ok) { toast.error('Failed to delete supplier'); return }
      toast.success('Supplier deleted')
      await fetchSuppliers()
    } catch { toast.error('Failed to delete') }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">Suppliers</h3>
        <Button size="sm" onClick={() => openDialog()}>
          <Plus className="h-4 w-4 mr-1" /> Add Supplier
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-4 space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex gap-4"><Skeleton className="h-4 w-32" /><Skeleton className="h-4 w-40" /><Skeleton className="h-4 w-28" /></div>
              ))}
            </div>
          ) : suppliers.length === 0 ? (
            <EmptyState icon={Users} title="No suppliers" description="Add your first supplier to get started." />
          ) : (
            <div className="max-h-[500px] overflow-x-auto overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead className="hidden sm:table-cell">Contact</TableHead>
                    <TableHead className="hidden md:table-cell">Email</TableHead>
                    <TableHead className="hidden lg:table-cell">Phone</TableHead>
                    <TableHead className="hidden sm:table-cell text-right">Items</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {suppliers.map((sup) => (
                    <TableRow key={sup.id} className={!sup.isActive ? 'opacity-60' : ''}>
                      <TableCell className="font-medium">{sup.name}</TableCell>
                      <TableCell className="hidden sm:table-cell text-sm">{sup.contactName || '—'}</TableCell>
                      <TableCell className="hidden md:table-cell text-sm text-muted-foreground">{sup.email || '—'}</TableCell>
                      <TableCell className="hidden lg:table-cell text-sm text-muted-foreground">{sup.phone || '—'}</TableCell>
                      <TableCell className="hidden sm:table-cell text-right">
                        <Badge variant="secondary" className="text-xs">{sup._count.items}</Badge>
                      </TableCell>
                      <TableCell>
                        <Switch checked={sup.isActive} onCheckedChange={() => toggleStatus(sup)} />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openDialog(sup)}>
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive">
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Delete Supplier</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Are you sure you want to delete &ldquo;{sup.name}&rdquo;?
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleDelete(sup.id)}>Delete</AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Supplier Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editSup ? 'Edit' : 'Add'} Supplier</DialogTitle>
            <DialogDescription>
              {editSup ? 'Update supplier details below.' : 'Add a new supplier to your inventory system.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Company Name *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Supplier name" />
            </div>
            <div>
              <Label>Contact Person</Label>
              <Input value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} placeholder="Contact name" />
            </div>
            <div>
              <Label>Email</Label>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="email@example.com" />
            </div>
            <div>
              <Label>Phone</Label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+1 234 567 890" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={!form.name.trim()}>{editSup ? 'Update' : 'Create'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ─── Stock Movements Tab ──────────────────────────────────────────────────────

const emptyMovementForm = {
  itemId: '',
  type: 'RECEIPT' as MovementType,
  quantity: '',
  newQuantity: '',
  unitCost: '',
  referenceType: '',
  notes: '',
}

function MovementsTab({ locationId, currencySymbol }: { locationId: string; currencySymbol: string }) {
  const [movements, setMovements] = useState<StockMovement[]>([])
  const [items, setItems] = useState<InventoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState(emptyMovementForm)
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [itemSearch, setItemSearch] = useState('')

  const fetchMovements = async () => {
    try {
      const params = new URLSearchParams()
      if (locationId) params.set('locationId', locationId)
      const res = await apiFetch(`/api/inventory/stock/movement?${params}`)
      if (res.ok) setMovements(await res.json())
    } catch { /* ignore */ }
    finally { setLoading(false) }
  }

  const fetchItems = async () => {
    try {
      const res = await apiFetch(`/api/inventory/items?locationId=${locationId}`)
      if (res.ok) setItems(await res.json())
    } catch { /* ignore */ }
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!locationId) {
        if (!cancelled) setLoading(false)
        return
      }
      await Promise.all([fetchMovements(), fetchItems()])
    }
    load()
    return () => { cancelled = true }
  }, [locationId])

  const filtered = useMemo(() => {
    let result = movements
    if (typeFilter !== 'ALL') result = result.filter((m) => m.type === typeFilter)
    if (itemSearch) {
      const q = itemSearch.toLowerCase()
      result = result.filter((m) => m.item?.name.toLowerCase().includes(q))
    }
    return result
  }, [movements, typeFilter, itemSearch])

  const selectedUnitCost = useMemo(() => {
    if (!form.itemId) return ''
    const item = items.find((i) => i.id === form.itemId)
    return item?.costPerUnit.toString() ?? ''
  }, [form.itemId, items])

  const handleItemSelect = (itemId: string) => {
    setForm({ ...form, itemId, unitCost: items.find((i) => i.id === itemId)?.costPerUnit.toString() ?? '' })
  }

  const handleSave = async () => {
    if (!form.itemId) { toast.error('Please select an item'); return }
    const isAdjustment = form.type === 'ADJUSTMENT'
    if (isAdjustment && !form.newQuantity) { toast.error('New quantity is required for adjustments'); return }
    if (!isAdjustment && !form.quantity) { toast.error('Quantity is required'); return }
    try {
      const payload = {
        itemId: form.itemId,
        type: form.type,
        quantity: isAdjustment ? 0 : parseInt(form.quantity) || 0,
        newQuantity: isAdjustment ? parseInt(form.newQuantity) || 0 : null,
        unitCost: parseFloat(form.unitCost) || null,
        referenceType: form.referenceType.trim() || null,
        notes: form.notes.trim() || null,
        locationId,
      }
      const res = await apiFetch('/api/inventory/stock/movement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) { toast.error('Failed to record movement'); return }
      toast.success('Movement recorded')
      setDialogOpen(false)
      setForm(emptyMovementForm)
      await fetchMovements()
      await fetchItems()
    } catch { toast.error('Failed to record movement') }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 flex-1 w-full">
          <div className="relative flex-1 w-full sm:max-w-xs">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by item..."
              className="pl-9"
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
            />
          </div>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-full sm:w-48">
              <Filter className="h-4 w-4 mr-1 text-muted-foreground" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Types</SelectItem>
              {MOVEMENT_TYPES.map((t) => (
                <SelectItem key={t} value={t}>{t.replace(/_/g, ' ')}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button size="sm" onClick={() => { setForm(emptyMovementForm); setDialogOpen(true) }}>
          <Plus className="h-4 w-4 mr-1" /> Record Movement
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-4 space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex gap-4"><Skeleton className="h-4 w-20" /><Skeleton className="h-4 w-32" /><Skeleton className="h-4 w-20" /><Skeleton className="h-4 flex-1" /></div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState icon={Move3D} title="No stock movements" description="Record your first stock movement to get started." />
          ) : (
            <div className="max-h-[500px] overflow-x-auto overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Item</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="hidden md:table-cell">Reference</TableHead>
                    <TableHead className="hidden lg:table-cell">By</TableHead>
                    <TableHead className="hidden sm:table-cell">Notes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="text-xs whitespace-nowrap">
                        {new Date(m.createdAt).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-sm font-medium">{m.item?.name ?? '—'}</TableCell>
                      <TableCell>
                        <Badge className={`text-xs ${movementBadge[m.type] ?? ''}`}>
                          {m.type.replace(/_/g, ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right text-sm font-medium">
                        <span className={m.quantity > 0 ? 'text-emerald-600' : m.quantity < 0 ? 'text-rose-600' : ''}>
                          {m.quantity !== 0 ? `${m.quantity > 0 ? '+' : ''}${m.quantity}` : '—'}
                        </span>
                      </TableCell>
                      <TableCell className="hidden md:table-cell text-xs text-muted-foreground">{m.referenceType || '—'}</TableCell>
                      <TableCell className="hidden lg:table-cell text-xs text-muted-foreground">{m.performedByName ?? m.performedBy ?? '—'}</TableCell>
                      <TableCell className="hidden sm:table-cell text-xs text-muted-foreground max-w-[150px] truncate">{m.notes || '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Movement Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Record Stock Movement</DialogTitle>
            <DialogDescription>
              Record a stock receipt, transfer, waste, or adjustment.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Item *</Label>
              <Select value={form.itemId} onValueChange={handleItemSelect}>
                <SelectTrigger><SelectValue placeholder="Select item..." /></SelectTrigger>
                <SelectContent>
                  {items.filter((i) => !i.isArchived).map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name} ({getStockQty(item)}{item.unit ? ` ${item.unit.abbreviation}` : ''})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Type *</Label>
              <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v as MovementType })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {MOVEMENT_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>{t.replace(/_/g, ' ')}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {form.type === 'ADJUSTMENT' ? (
              <div>
                <Label>New Quantity *</Label>
                <Input
                  type="number"
                  value={form.newQuantity}
                  onChange={(e) => setForm({ ...form, newQuantity: e.target.value })}
                  placeholder="Enter new stock quantity"
                />
              </div>
            ) : (
              <div>
                <Label>Quantity *</Label>
                <Input
                  type="number"
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                  placeholder="Enter quantity (+/-)"
                />
                <p className="text-xs text-muted-foreground mt-1">Use positive for stock in, negative for stock out</p>
              </div>
            )}
            <div>
              <Label>Unit Cost ({currencySymbol})</Label>
              <Input
                type="number"
                step="0.01"
                value={form.unitCost}
                onChange={(e) => setForm({ ...form, unitCost: e.target.value })}
                placeholder="Auto-filled from item"
              />
            </div>
            <div>
              <Label>Reference</Label>
              <Input
                value={form.referenceType}
                onChange={(e) => setForm({ ...form, referenceType: e.target.value })}
                placeholder="PO number, invoice, etc."
              />
            </div>
            <div>
              <Label>Notes</Label>
              <Input
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Optional notes"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave}>Record</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ─── Stock Counts Tab ────────────────────────────────────────────────────────

interface CountLine {
  id: string
  itemId: string
  systemQty: number
  countedQty: number
  variance: number
  notes: string | null
  item: { id: string; name: string; sku: string | null; unit: { id: string; name: string; abbreviation: string } | null } | null
}

interface StockCount {
  id: string
  businessId: string
  locationId: string
  status: string
  startedBy: string | null
  completedBy: string | null
  notes: string | null
  startedAt: string
  completedAt: string | null
  lines?: CountLine[]
  _count?: { lines: number }
}

const countStatusBadge: Record<string, string> = {
  DRAFT: 'bg-zinc-100 text-zinc-800 dark:bg-zinc-900/30 dark:text-zinc-400',
  IN_PROGRESS: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400',
  COMPLETED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400',
}

function CountsTab({ locationId }: { locationId: string }) {
  const [counts, setCounts] = useState<StockCount[]>([])
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState<'list' | 'detail'>('list')
  const [selectedCount, setSelectedCount] = useState<StockCount | null>(null)
  const [lines, setLines] = useState<CountLine[]>([])
  const [lineEdits, setLineEdits] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [completing, setCompleting] = useState(false)

  const fetchCounts = async () => {
    try {
      const res = await apiFetch(`/api/inventory/stock/count?locationId=${locationId}`)
      if (res.ok) setCounts(await res.json())
    } catch { /* ignore */ }
    finally { setLoading(false) }
  }

  useEffect(() => {
    if (!locationId) { setLoading(false); return }
    let cancelled = false
    async function load() {
      if (!cancelled) await fetchCounts()
    }
    load()
    return () => { cancelled = true }
  }, [locationId])

  const handleCreate = async () => {
    try {
      const res = await apiFetch('/api/inventory/stock/count', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locationId }),
      })
      if (!res.ok) { toast.error('Failed to create stock count'); return }
      toast.success('Stock count created')
      await fetchCounts()
    } catch { toast.error('Failed to create stock count') }
  }

  const handleDelete = async (id: string) => {
    try {
      const res = await apiFetch(`/api/inventory/stock/count/${id}`, { method: 'DELETE' })
      if (!res.ok) { toast.error('Failed to delete'); return }
      toast.success('Stock count deleted')
      await fetchCounts()
    } catch { toast.error('Failed to delete') }
  }

  const handleStartCount = async (count: StockCount) => {
    try {
      const res = await apiFetch(`/api/inventory/stock/count/${count.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'IN_PROGRESS' }),
      })
      if (!res.ok) { toast.error('Failed to start count'); return }
      const updated = await res.json()
      setSelectedCount(updated)
      setLines(updated.lines ?? [])
      setView('detail')
      toast.success('Count started — enter quantities for each item')
    } catch { toast.error('Failed to start count') }
  }

  const handleViewCount = async (count: StockCount) => {
    try {
      const res = await apiFetch(`/api/inventory/stock/count/${count.id}`)
      if (!res.ok) return
      const data = await res.json()
      setSelectedCount(data)
      setLines(data.lines ?? [])
      setLineEdits({})
      setView('detail')
    } catch { /* ignore */ }
  }

  const handleSaveLines = async () => {
    if (!selectedCount) return
    setSaving(true)
    try {
      const updates = lines
        .filter((l) => lineEdits[l.id] !== undefined)
        .map((l) => ({ id: l.id, countedQty: parseFloat(lineEdits[l.id]) || 0 }))

      if (updates.length === 0) { toast.error('No changes to save'); setSaving(false); return }

      const res = await apiFetch(`/api/inventory/stock/count/${selectedCount.id}/lines`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lines: updates }),
      })
      if (!res.ok) { toast.error('Failed to save lines'); setSaving(false); return }
      const updatedLines = await res.json()
      setLines(updatedLines)
      setLineEdits({})
      toast.success(`${updates.length} line(s) updated`)
    } catch { toast.error('Failed to save lines') }
    finally { setSaving(false) }
  }

  const handleComplete = async () => {
    if (!selectedCount) return
    setCompleting(true)
    try {
      const res = await apiFetch(`/api/inventory/stock/count/${selectedCount.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'COMPLETED' }),
      })
      if (!res.ok) { toast.error('Failed to complete count'); setCompleting(false); return }
      toast.success('Stock count completed — stock levels adjusted')
      setView('list')
      setSelectedCount(null)
      setLines([])
      await fetchCounts()
    } catch { toast.error('Failed to complete count') }
    finally { setCompleting(false) }
  }

  const backToList = () => {
    setView('list')
    setSelectedCount(null)
    setLines([])
    setLineEdits({})
  }

  // ── Detail View ──
  if (view === 'detail' && selectedCount) {
    const hasChanges = Object.keys(lineEdits).length > 0
    const varianceLines = lines.filter((l) => l.variance !== 0)
    const totalVariance = varianceLines.reduce((sum, l) => sum + l.variance, 0)

    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={backToList}>
            ← Back
          </Button>
          <div className="flex-1">
            <h3 className="font-semibold text-sm">
              Stock Count #{selectedCount.id.slice(-6).toUpperCase()}
            </h3>
            <p className="text-xs text-muted-foreground">
              Started {new Date(selectedCount.startedAt).toLocaleString()}
              {selectedCount.completedAt && ` · Completed ${new Date(selectedCount.completedAt).toLocaleString()}`}
            </p>
          </div>
          <Badge className={`text-xs ${countStatusBadge[selectedCount.status] ?? ''}`}>
            {selectedCount.status.replace(/_/g, ' ')}
          </Badge>
        </div>

        {selectedCount.notes && (
          <p className="text-sm text-muted-foreground bg-muted/50 rounded-md p-2">{selectedCount.notes}</p>
        )}

        {selectedCount.status === 'IN_PROGRESS' && (
          <div className="flex items-center gap-2">
            <div className="grid grid-cols-3 gap-3 text-center flex-1">
              <div className="bg-muted/50 rounded-md p-2">
                <p className="text-xs text-muted-foreground">Items</p>
                <p className="text-lg font-bold">{lines.length}</p>
              </div>
              <div className="bg-muted/50 rounded-md p-2">
                <p className="text-xs text-muted-foreground">Variances</p>
                <p className="text-lg font-bold text-destructive">{varianceLines.length}</p>
              </div>
              <div className="bg-muted/50 rounded-md p-2">
                <p className="text-xs text-muted-foreground">Total Variance</p>
                <p className={`text-lg font-bold ${totalVariance < 0 ? 'text-rose-600' : totalVariance > 0 ? 'text-emerald-600' : ''}`}>
                  {totalVariance > 0 ? '+' : ''}{totalVariance}
                </p>
              </div>
            </div>
          </div>
        )}

        <Card>
          <CardContent className="p-0">
            <div className="max-h-[500px] overflow-x-auto overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Item</TableHead>
                    <TableHead className="hidden sm:table-cell">SKU</TableHead>
                    <TableHead className="text-right">System Qty</TableHead>
                    <TableHead className="text-right">Counted Qty</TableHead>
                    <TableHead className="text-right">Variance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lines.map((line) => {
                    const isEditing = lineEdits[line.id] !== undefined
                    const displayQty = isEditing ? (parseFloat(lineEdits[line.id]) || 0) : line.countedQty
                    return (
                      <TableRow key={line.id} className={line.variance !== 0 ? 'bg-amber-50/50 dark:bg-amber-950/10' : ''}>
                        <TableCell className="text-sm font-medium">{line.item?.name ?? '—'}</TableCell>
                        <TableCell className="hidden sm:table-cell text-xs text-muted-foreground">{line.item?.sku || '—'}</TableCell>
                        <TableCell className="text-right text-sm">{line.systemQty} {line.item?.unit?.abbreviation ?? ''}</TableCell>
                        <TableCell className="text-right">
                          {selectedCount.status === 'IN_PROGRESS' ? (
                            <Input
                              type="number"
                              min="0"
                              step="1"
                              className="w-20 text-right h-8 text-sm ml-auto"
                              value={isEditing ? lineEdits[line.id] : (line.countedQty || '')}
                              onChange={(e) => setLineEdits((prev) => ({ ...prev, [line.id]: e.target.value }))}
                            />
                          ) : (
                            <span className="text-sm">{displayQty} {line.item?.unit?.abbreviation ?? ''}</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right text-sm">
                          <span className={displayQty - line.systemQty < 0 ? 'text-rose-600' : displayQty - line.systemQty > 0 ? 'text-emerald-600' : ''}>
                            {(() => {
                              const v = displayQty - line.systemQty
                              return v !== 0 ? `${v > 0 ? '+' : ''}${v}` : '—'
                            })()}
                          </span>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        {selectedCount.status === 'IN_PROGRESS' && (
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={handleSaveLines} disabled={!hasChanges || saving}>
              <Save className="h-4 w-4 mr-1" />
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
            <Button size="sm" onClick={handleComplete} disabled={completing}>
              <CheckCircle2 className="h-4 w-4 mr-1" />
              {completing ? 'Completing...' : 'Complete Count'}
            </Button>
          </div>
        )}
      </div>
    )
  }

  // ── List View ──
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-muted-foreground">
          {counts.length} count{counts.length !== 1 ? 's' : ''}
        </h3>
        <Button size="sm" onClick={handleCreate} disabled={!locationId}>
          <Plus className="h-4 w-4 mr-1" /> New Count
        </Button>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i}><CardContent className="p-4 flex gap-4"><Skeleton className="h-4 w-40" /><Skeleton className="h-4 w-24" /><Skeleton className="h-4 w-32" /></CardContent></Card>
          ))}
        </div>
      ) : counts.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="No stock counts"
          description="Create a stock count to verify and adjust inventory levels."
        />
      ) : (
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {counts.map((count) => (
            <Card key={count.id}>
              <CardContent className="p-4 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">
                      #{count.id.slice(-6).toUpperCase()}
                    </span>
                    <Badge className={`text-xs ${countStatusBadge[count.status] ?? ''}`}>
                      {count.status.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {new Date(count.startedAt).toLocaleDateString()} · {count._count?.lines ?? 0} items
                    {count.notes ? ` · ${count.notes}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {count.status === 'DRAFT' && (
                    <>
                      <Button variant="ghost" size="icon" className="h-8 w-8" title="Start counting" onClick={() => handleStartCount(count)}>
                        <Play className="h-4 w-4" />
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" title="Delete">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete Stock Count</AlertDialogTitle>
                            <AlertDialogDescription>
                              This will permanently delete this draft count. This action cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={() => handleDelete(count.id)}>Delete</AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </>
                  )}
                  {count.status === 'IN_PROGRESS' && (
                    <Button variant="ghost" size="icon" className="h-8 w-8" title="Continue counting" onClick={() => handleViewCount(count)}>
                      <Eye className="h-4 w-4" />
                    </Button>
                  )}
                  {(count.status === 'COMPLETED' || count.status === 'IN_PROGRESS') && (
                    <Button variant="ghost" size="icon" className="h-8 w-8" title="View details" onClick={() => handleViewCount(count)}>
                      <Eye className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}