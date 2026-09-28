'use client'

import { useState, useRef, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Plus, Pencil, Trash2, UtensilsCrossed, ImageIcon, X, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useCurrency } from '@/lib/format'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { apiFetch } from '@/lib/api-client'

interface MenuCategory { id: string; name: string; type: string; sortOrder: number; _count: { items: number } }
interface MenuItem {
  id: string; name: string; description: string | null; price: number
  categoryId: string; isAvailable: boolean; prepTime: number; image: string | null
  category: { id: string; name: string; type: string }
}

const typeBadge: Record<string, string> = {
  FOOD: 'bg-amber-100 text-amber-800',
  DRINK: 'bg-violet-100 text-violet-800',
  DESSERT: 'bg-rose-100 text-rose-800',
  SPECIAL: 'bg-emerald-100 text-emerald-800',
}

export default function MenuPage() {
  const queryClient = useQueryClient()
  const { format, currencySymbol } = useCurrency()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [selectedCat, setSelectedCat] = useState<string | null>(null)
  const [catDialog, setCatDialog] = useState(false)
  const [editCat, setEditCat] = useState<MenuCategory | null>(null)
  const [catForm, setCatForm] = useState({ name: '', type: 'FOOD', sortOrder: 0 })
  const [itemDialog, setItemDialog] = useState(false)
  const [editItem, setEditItem] = useState<MenuItem | null>(null)
  const [itemForm, setItemForm] = useState({ name: '', description: '', price: 0, categoryId: '', isAvailable: true, prepTime: 15 })
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [imageRemoved, setImageRemoved] = useState(false)
  const [uploading, setUploading] = useState(false)

  const { data: categories = [], isLoading: catLoading, isError: catError } = useQuery<MenuCategory[]>({
    queryKey: ['menu-categories'],
    queryFn: () => apiFetch('/api/menu/categories').then((r) => r.json()),
  })

  const { data: menuItems = [], isLoading: itemsLoading, isError: itemsError } = useQuery<MenuItem[]>({
    queryKey: ['menu-items', selectedCat],
    queryFn: () => apiFetch(`/api/menu/items${selectedCat ? `?categoryId=${selectedCat}` : ''}`).then((r) => r.json()),
  })

  const isLoading = catLoading || itemsLoading
  const isError = catError || itemsError

  useEffect(() => {
    if (isError) toast.error('Failed to load menu data')
  }, [isError])

  const saveItem = useMutation({
    mutationFn: async () => {
      let imageUrl: string | null | undefined = undefined

      // Upload new image if selected
      if (imageFile) {
        setUploading(true)
        try {
          const formData = new FormData()
          formData.append('file', imageFile)
          const res = await apiFetch('/api/menu/items/upload', { method: 'POST', body: formData })
          if (!res.ok) throw new Error('Upload failed')
          const data = await res.json()
          imageUrl = data.imageUrl
        } catch {
          toast.error('Failed to upload image, saving without it')
        } finally {
          setUploading(false)
        }
      } else if (imageRemoved) {
        imageUrl = null
      }

      const payload = { ...itemForm, ...(imageUrl !== undefined && { image: imageUrl }) }

      if (editItem) return apiFetch(`/api/menu/items/${editItem.id}`, { method: 'PUT', body: JSON.stringify(payload) }).then((r) => r.json())
      return apiFetch('/api/menu/items', { method: 'POST', body: JSON.stringify(payload) }).then((r) => r.json())
    },
    onSuccess: () => {
      toast.success(editItem ? 'Item updated' : 'Item added')
      setItemDialog(false); setEditItem(null)
      setItemForm({ name: '', description: '', price: 0, categoryId: '', isAvailable: true, prepTime: 15 })
      setImageFile(null); setImagePreview(null); setImageRemoved(false)
      queryClient.invalidateQueries({ queryKey: ['menu-items'] }); queryClient.invalidateQueries({ queryKey: ['menu-categories'] })
    },
    onError: () => toast.error('Failed to save item'),
  })

  const saveCat = useMutation({
    mutationFn: () => {
      if (editCat) return apiFetch(`/api/menu/categories/${editCat.id}`, { method: 'PUT', body: JSON.stringify(catForm) }).then((r) => r.json())
      return apiFetch('/api/menu/categories', { method: 'POST', body: JSON.stringify(catForm) }).then((r) => r.json())
    },
    onSuccess: () => { toast.success(editCat ? 'Category updated' : 'Category added'); setCatDialog(false); setEditCat(null); setCatForm({ name: '', type: 'FOOD', sortOrder: 0 }); queryClient.invalidateQueries({ queryKey: ['menu-categories'] }) },
    onError: () => toast.error('Failed to save category'),
  })

  const deleteCat = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/menu/categories/${id}`, { method: 'DELETE' }).then((r) => r.json()),
    onSuccess: () => { toast.success('Category deleted'); queryClient.invalidateQueries({ queryKey: ['menu-categories'] }) },
    onError: (e: Error) => toast.error(e.message || 'Failed'),
  })

  const deleteItem = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/menu/items/${id}`, { method: 'DELETE' }).then((r) => r.json()),
    onSuccess: () => { toast.success('Item deleted'); queryClient.invalidateQueries({ queryKey: ['menu-items'] }); queryClient.invalidateQueries({ queryKey: ['menu-categories'] }) },
    onError: (e: Error) => toast.error(e.message || 'Failed'),
  })

  const toggleAvail = useMutation({
    mutationFn: (item: MenuItem) => apiFetch(`/api/menu/items/${item.id}`, { method: 'PUT', body: JSON.stringify({ isAvailable: !item.isAvailable }) }).then((r) => r.json()),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['menu-items'] }) },
  })

  const openCatDialog = (cat?: MenuCategory) => {
    if (cat) { setEditCat(cat); setCatForm({ name: cat.name, type: cat.type, sortOrder: cat.sortOrder }) }
    else { setEditCat(null); setCatForm({ name: '', type: 'FOOD', sortOrder: 0 }) }
    setCatDialog(true)
  }

  const openItemDialog = (item?: MenuItem) => {
    if (item) {
      setEditItem(item)
      setItemForm({ name: item.name, description: item.description || '', price: item.price, categoryId: item.categoryId, isAvailable: item.isAvailable, prepTime: item.prepTime })
      setImagePreview(item.image || null)
      setImageRemoved(false)
    } else {
      setEditItem(null)
      setItemForm({ name: '', description: '', price: 0, categoryId: selectedCat || categories[0]?.id || '', isAvailable: true, prepTime: 15 })
      setImagePreview(null); setImageRemoved(false)
    }
    setImageFile(null)
    setItemDialog(true)
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 2 * 1024 * 1024) { toast.error('Image must be under 2MB'); return }
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) { toast.error('Allowed: JPG, PNG, WebP, GIF'); return }
    setImageFile(file)
    setImageRemoved(false)
    const reader = new FileReader()
    reader.onload = () => setImagePreview(reader.result as string)
    reader.readAsDataURL(file)
  }

  const removeImage = () => {
    setImageFile(null)
    setImagePreview(null)
    setImageRemoved(true)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Menu Management</h2>
        <p className="text-sm text-muted-foreground">Manage your menu items, categories, and pricing.</p>
      </div>
      {isLoading ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-8 w-24" />
          </CardHeader>
          <CardContent>
            <div className="max-h-[500px] overflow-x-auto overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {Array.from({ length: 7 }).map((_, i) => (
                      <TableHead key={i}><Skeleton className="h-4 w-16" /></TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {Array.from({ length: 4 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell><Skeleton className="h-10 w-10 rounded-md" /></TableCell>
                      <TableCell><div className="space-y-1"><Skeleton className="h-4 w-32" /><Skeleton className="h-3 w-20" /></div></TableCell>
                      <TableCell><Skeleton className="h-5 w-16 rounded-full" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-16" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-8" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-9 rounded-full" /></TableCell>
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
          <p className="text-muted-foreground">Failed to load menu data</p>
        </div>
      ) : (
    <div className="grid lg:grid-cols-4 gap-6">
      {/* Categories */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Categories</h3>
          <Button size="sm" variant="outline" onClick={() => openCatDialog()}><Plus className="h-3.5 w-3.5" /></Button>
        </div>
        <div className="space-y-2">
          <Card className={`cursor-pointer transition-all ${!selectedCat ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30' : 'hover:shadow-sm'}`} onClick={() => setSelectedCat(null)}>
            <CardContent className="p-3 flex justify-between items-center"><span className="text-sm font-medium">All Items</span><Badge variant="secondary">{menuItems.length}</Badge></CardContent>
          </Card>
          {categories.map((c) => (
            <Card key={c.id} className={`cursor-pointer transition-all ${selectedCat === c.id ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30' : 'hover:shadow-sm'}`} onClick={() => setSelectedCat(c.id)}>
              <CardContent className="p-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm font-medium">{c.name}</span>
                  <Badge variant="secondary" className="text-xs">{c._count.items}</Badge>
                </div>
                <div className="flex items-center gap-1 mt-1.5">
                  <Badge className={`text-[10px] ${typeBadge[c.type] || ''}`}>{c.type}</Badge>
                  <div className="ml-auto flex gap-1" onClick={(e) => e.stopPropagation()}>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openCatDialog(c)}><Pencil className="h-3 w-3" /></Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => c._count.items === 0 && deleteCat.mutate(c.id)}><Trash2 className="h-3 w-3" /></Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Items Table */}
      <div className="lg:col-span-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base">Menu Items</CardTitle>
            <Button size="sm" onClick={() => openItemDialog()}><Plus className="h-4 w-4 mr-1" /> Add Item</Button>
          </CardHeader>
          <CardContent>
            <div className="max-h-[500px] overflow-x-auto overflow-y-auto">
              <Table>
                <TableHeader><TableRow><TableHead>Image</TableHead><TableHead>Name</TableHead><TableHead>Category</TableHead><TableHead className="text-right">Price</TableHead><TableHead>Prep</TableHead><TableHead>Available</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                <TableBody>
                  {menuItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7}>
                        <EmptyState icon={UtensilsCrossed} title="No menu items yet" description="Create your first menu item" />
                      </TableCell>
                    </TableRow>
                  ) : menuItems.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        {item.image ? (
                          <img src={item.image} alt={item.name} className="h-10 w-10 rounded-md object-cover" />
                        ) : (
                          <div className="h-10 w-10 rounded-md bg-muted flex items-center justify-center">
                            <ImageIcon className="h-4 w-4 text-muted-foreground" />
                          </div>
                        )}
                      </TableCell>
                      <TableCell><div><p className="font-medium">{item.name}</p><p className="text-xs text-muted-foreground line-clamp-1">{item.description}</p></div></TableCell>
                      <TableCell><Badge className={`text-xs ${typeBadge[item.category?.type] || ''}`}>{item.category?.name}</Badge></TableCell>
                      <TableCell className="text-right font-medium">{format(item.price)}</TableCell>
                      <TableCell className="text-sm">{item.prepTime}m</TableCell>
                      <TableCell><Switch checked={item.isAvailable} onCheckedChange={() => toggleAvail.mutate(item)} /></TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openItemDialog(item)}><Pencil className="h-3.5 w-3.5" /></Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => deleteItem.mutate(item.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Category Dialog */}
      <Dialog open={catDialog} onOpenChange={setCatDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editCat ? 'Edit' : 'Add'} Category</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Name</Label><Input value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} /></div>
            <div><Label>Type</Label><Select value={catForm.type} onValueChange={(v) => setCatForm({ ...catForm, type: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{['FOOD', 'DRINK', 'DESSERT', 'SPECIAL'].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>Sort Order</Label><Input type="number" value={catForm.sortOrder} onChange={(e) => setCatForm({ ...catForm, sortOrder: parseInt(e.target.value) || 0 })} /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setCatDialog(false)}>Cancel</Button><Button onClick={() => saveCat.mutate()} disabled={!catForm.name || saveCat.isPending}>Save</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Item Dialog */}
      <Dialog open={itemDialog} onOpenChange={(open) => { if (!open) { setImageFile(null); setImagePreview(null); setImageRemoved(false) } setItemDialog(open) }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editItem ? 'Edit' : 'Add'} Menu Item</DialogTitle></DialogHeader>
          <div className="space-y-3">
            {/* Image Upload Section */}
            <div>
              <Label>Image</Label>
              <div className="mt-1.5 flex items-center gap-3">
                {imagePreview ? (
                  <div className="relative group">
                    <img src={imagePreview} alt="Preview" className="h-20 w-20 rounded-lg object-cover border" />
                    <button
                      type="button"
                      onClick={removeImage}
                      className="absolute -top-1.5 -right-1.5 h-6 w-6 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <div className="h-20 w-20 rounded-lg border-2 border-dashed border-muted-foreground/30 flex items-center justify-center bg-muted/30">
                    <ImageIcon className="h-6 w-6 text-muted-foreground/50" />
                  </div>
                )}
                <div className="space-y-1.5">
                  <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                    {imagePreview ? 'Replace Image' : 'Upload Image'}
                  </Button>
                  {imagePreview && !imageRemoved && (
                    <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={removeImage}>
                      Remove
                    </Button>
                  )}
                  <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={handleFileSelect} />
                  <p className="text-[10px] text-muted-foreground">JPG, PNG, WebP, GIF &middot; Max 2MB</p>
                </div>
              </div>
            </div>
            <div><Label>Name</Label><Input value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} /></div>
            <div><Label>Description</Label><Input value={itemForm.description} onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })} /></div>
            <div><Label>Price ({currencySymbol})</Label><Input type="number" step="0.01" value={itemForm.price} onChange={(e) => setItemForm({ ...itemForm, price: parseFloat(e.target.value) || 0 })} /></div>
            <div><Label>Category</Label><Select value={itemForm.categoryId} onValueChange={(v) => setItemForm({ ...itemForm, categoryId: v })}><SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger><SelectContent>{categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="flex items-center justify-between"><Label>Available</Label><Switch checked={itemForm.isAvailable} onCheckedChange={(v) => setItemForm({ ...itemForm, isAvailable: v })} /></div>
            <div><Label>Prep Time (min)</Label><Input type="number" value={itemForm.prepTime} onChange={(e) => setItemForm({ ...itemForm, prepTime: parseInt(e.target.value) || 15 })} /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setItemDialog(false)}>Cancel</Button><Button onClick={() => saveItem.mutate()} disabled={!itemForm.name || !itemForm.categoryId || saveItem.isPending || uploading}>
            {uploading && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
            {uploading ? 'Uploading...' : 'Save'}
          </Button></DialogFooter>
        </DialogContent>
      </Dialog>
        </div>
      )}
    </div>
  )
}