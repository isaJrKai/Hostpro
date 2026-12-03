'use client'

import { useState, useCallback, useRef } from 'react'
import { useTheme } from 'next-themes'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { toast } from 'sonner'
import {
  Settings,
  Building2,
  Clock,
  Receipt,
  Bell,
  Palette,
  Database,
  Save,
  Upload,
  Download,
  Trash2,
  AlertTriangle,
  ImageIcon,
  UserCircle,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Separator } from '@/components/ui/separator'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { apiFetch } from '@/lib/api-client'
import { useUserRole, ROLE_LABELS } from '@/store/user-role'
import type { WorkspaceRole } from '@/store/auth'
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

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface AppSettings {
  venueCode?: string
  hotelName: string
  hotelAddress: string
  hotelPhone: string
  hotelEmail: string
  hotelLogo: string
  currency: string
  defaultTaxRate: number
  serviceCharge: number
  openTime: string
  closeTime: string
  tableNumberFormat: string
  defaultOrderType: string
  autoPrintKitchen: boolean
  receiptFooter: string
  lowStockAlerts: boolean
  reservationReminders: boolean
  theme: string
}

const DEFAULT_SETTINGS: AppSettings = {
  hotelName: '',
  hotelAddress: '',
  hotelPhone: '',
  hotelEmail: '',
  hotelLogo: '',
  currency: '$',
  defaultTaxRate: 18,
  serviceCharge: 10,
  openTime: '07:00',
  closeTime: '23:00',
  tableNumberFormat: 'T-{number}',
  defaultOrderType: 'DINE_IN',
  autoPrintKitchen: true,
  receiptFooter: 'Thank you for dining with us! We hope to see you again soon.',
  lowStockAlerts: true,
  reservationReminders: true,
  theme: 'system',
}

// ---------------------------------------------------------------------------
// Animation variants
// ---------------------------------------------------------------------------

const fadeInUp = {
  hidden: { opacity: 0, y: 16 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.06, duration: 0.35, ease: 'easeOut' as const },
  }),
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function SettingsPage() {
  const { setTheme, theme: resolvedTheme } = useTheme()
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const { role, setRole } = useUserRole()

  // ---- local form state ----------------------------------------------------
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [initialSettings, setInitialSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [isDirty, setIsDirty] = useState(false)
  const [logoPreview, setLogoPreview] = useState<string | null>(null)

  // ---- helpers to mark dirty ----------------------------------------------
  const updateField = useCallback(<K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setSettings((prev) => {
      const next = { ...prev, [key]: value }
      setIsDirty(JSON.stringify(next) !== JSON.stringify(initialSettings))
      return next
    })
  }, [initialSettings])

  const updateToggle = useCallback((key: keyof AppSettings, checked: boolean) => {
    updateField(key, checked)
  }, [updateField])

  // ---- fetch settings ------------------------------------------------------
  const { data: fetchedSettings, isLoading: isLoadingSettings, isError } = useQuery<AppSettings>({
    queryKey: ['settings'],
    queryFn: () => apiFetch('/api/settings').then((r) => {
      if (!r.ok) throw new Error('Failed to fetch settings')
      return r.json()
    }),
    staleTime: 60_000,
  })

  // Initialize local state from fetched data using the "adjusting state during
  // render" pattern recommended by React to avoid cascading-effect re-renders.
  const [prevFetched, setPrevFetched] = useState<AppSettings | null>(null)
  if (fetchedSettings && fetchedSettings !== prevFetched) {
    setPrevFetched(fetchedSettings)
    const merged: AppSettings = { ...DEFAULT_SETTINGS, ...fetchedSettings }
    setSettings(merged)
    setInitialSettings(merged)
    if (merged.hotelLogo) {
      setLogoPreview(merged.hotelLogo)
    }
  }

  // ---- save mutation -------------------------------------------------------
  const saveMutation = useMutation({
    mutationFn: (payload: AppSettings) =>
      apiFetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((r) => {
        if (!r.ok) throw new Error('Failed to save settings')
        return r.json()
      }),
    onSuccess: (saved: AppSettings) => {
      setInitialSettings(saved)
      setSettings(saved)
      setIsDirty(false)
      queryClient.setQueryData(['settings'], saved)
      toast.success('Settings saved successfully')
    },
    onError: () => {
      toast.error('Failed to save settings. Please try again.')
    },
  })

  const handleSave = () => {
    saveMutation.mutate(settings)
  }

  // ---- logo upload ---------------------------------------------------------
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      toast.error('Please upload an image file')
      return
    }

    if (file.size > 2 * 1024 * 1024) {
      toast.error('Image must be smaller than 2 MB')
      return
    }

    const reader = new FileReader()
    reader.onloadend = () => {
      const base64 = reader.result as string
      setLogoPreview(base64)
      updateField('hotelLogo', base64)
    }
    reader.readAsDataURL(file)
  }

  const removeLogo = () => {
    setLogoPreview(null)
    updateField('hotelLogo', '')
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  // ---- export data ---------------------------------------------------------
  const exportMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/settings/export').then((r) => {
        if (!r.ok) throw new Error('Export failed')
        return r.blob()
      }),
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `hostpro-data-${new Date().toISOString().slice(0, 10)}.json`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      toast.success('Data exported successfully')
    },
    onError: () => {
      toast.error('Failed to export data')
    },
  })

  // ---- clear all data ------------------------------------------------------
  const clearDataMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/settings/clear', { method: 'DELETE' }).then((r) => {
        if (!r.ok) throw new Error('Clear failed')
        return r.json()
      }),
    onSuccess: () => {
      queryClient.invalidateQueries()
      toast.success('All data has been cleared successfully')
    },
    onError: () => {
      toast.error('Failed to clear data')
    },
  })

  // ---- loading state -------------------------------------------------------
  if (isLoadingSettings) {
    return (
      <div className="space-y-6 p-4 md:p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-10 w-full max-w-md" />
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-72 rounded-lg" />
          <Skeleton className="h-72 rounded-lg" />
          <Skeleton className="h-72 rounded-lg" />
          <Skeleton className="h-72 rounded-lg" />
        </div>
      </div>
    )
  }

  // ---- tabs config ---------------------------------------------------------
  const tabs = [
    { value: 'hotel', label: 'Hotel', icon: Building2 },
    { value: 'operations', label: 'Operations', icon: Clock },
    { value: 'pos', label: 'POS', icon: Receipt },
    { value: 'notifications', label: 'Notifications', icon: Bell },
    { value: 'display', label: 'Display', icon: Palette },
    { value: 'data', label: 'Data', icon: Database },
  ] as const

  return (
    <motion.div
      className="space-y-6 p-4 md:p-6"
      initial="hidden"
      animate="visible"
    >
      {isError && <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">Failed to load settings. Please try refreshing the page.</div>}
      {/* Page header */}
      <motion.div
        className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between"
        variants={fadeInUp}
        custom={0}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
            <Settings className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
            <p className="text-sm text-muted-foreground">
              Configure your HostPro application preferences
            </p>
          </div>
        </div>

        <Button
          onClick={handleSave}
          disabled={!isDirty || saveMutation.isPending}
          className="mt-4 w-full sm:mt-0 sm:w-auto"
        >
          <Save className="mr-2 h-4 w-4" />
          {saveMutation.isPending ? 'Saving...' : 'Save Changes'}
        </Button>
      </motion.div>

      {/* Role Selector */}
      <motion.div variants={fadeInUp} custom={1}>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <UserCircle className="h-4 w-4 text-amber-600" />
              Workspace Role
            </CardTitle>
            <CardDescription className="text-xs">
              Select your role to see a personalized dashboard optimized for your daily tasks.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Select
              value={role ?? ''}
              onValueChange={(v) => setRole((v || null) as WorkspaceRole)}
            >
              <SelectTrigger className="w-full max-w-xs">
                <SelectValue placeholder="Select a role (optional)" />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(ROLE_LABELS).map(([key, label]) => (
                  <SelectItem key={key} value={key}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>
      </motion.div>

      {isDirty && (
        <motion.p
          className="text-sm text-amber-600 dark:text-amber-400"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          You have unsaved changes.
        </motion.p>
      )}

      <Separator />

      {/* Tabs */}
      <Tabs defaultValue="hotel" className="space-y-6">
        <motion.div variants={fadeInUp} custom={1}>
          <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 bg-muted p-1">
            {tabs.map((tab) => (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                className="flex items-center gap-2 text-sm data-[state=active]:bg-background data-[state=active]:shadow-sm"
              >
                <tab.icon className="h-4 w-4" />
                <span className="hidden sm:inline">{tab.label}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </motion.div>

        {/* ================================================================ */}
        {/* TAB: Hotel Information                                           */}
        {/* ================================================================ */}
        <TabsContent value="hotel" className="space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-primary" />
                  <CardTitle className="text-lg">Hotel Information</CardTitle>
                </div>
                <CardDescription>
                  Basic details about your establishment displayed on receipts and reports.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Logo upload */}
                <div className="space-y-2">
                  <Label>Hotel Logo</Label>
                  <div className="flex items-start gap-4">
                    <div className="relative">
                      {logoPreview ? (
                        <div className="relative h-24 w-24 overflow-hidden rounded-lg border bg-muted">
                          <img
                            src={logoPreview}
                            alt="Hotel logo preview"
                            className="h-full w-full object-contain p-1"
                          />
                        </div>
                      ) : (
                        <div className="flex h-24 w-24 items-center justify-center rounded-lg border-2 border-dashed border-muted-foreground/30 bg-muted">
                          <ImageIcon className="h-8 w-8 text-muted-foreground/50" />
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleLogoUpload}
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Upload className="mr-2 h-4 w-4" />
                        Upload Logo
                      </Button>
                      {logoPreview && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={removeLogo}
                        >
                          <Trash2 className="mr-2 h-4 w-4" />
                          Remove
                        </Button>
                      )}
                      <p className="text-xs text-muted-foreground">
                        PNG, JPG or SVG. Max 2 MB.
                      </p>
                    </div>
                  </div>
                </div>

                <Separator />

                {/* Venue Code */}
                <div className="space-y-2 sm:col-span-2">
                  <Label>Your Venue Code</Label>
                  <div className="flex items-center gap-2">
                    <div className="flex h-10 items-center justify-center rounded-md border bg-muted px-4 font-mono text-lg font-bold tracking-[0.3em]">
                      {fetchedSettings?.venueCode || '------'}
                    </div>
                    <p className="text-xs text-muted-foreground">Share this code with customers so they can access your venue.</p>
                  </div>
                  <p className="text-xs text-muted-foreground">Customers visit the app and enter this 6-digit code to view your menu and place orders.</p>
                </div>

                <Separator />

                {/* Text fields */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="hotelName">Hotel / Restaurant Name</Label>
                    <Input
                      id="hotelName"
                      placeholder="e.g. Serenity Lodge & Restaurant"
                      value={settings.hotelName}
                      onChange={(e) => updateField('hotelName', e.target.value)}
                    />
                  </div>

                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="hotelAddress">Address</Label>
                    <Input
                      id="hotelAddress"
                      placeholder="e.g. Plot 14 Kampala Road, Kampala, Uganda"
                      value={settings.hotelAddress}
                      onChange={(e) => updateField('hotelAddress', e.target.value)}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="hotelPhone">Phone Number</Label>
                    <Input
                      id="hotelPhone"
                      placeholder="e.g. +256 700 123 456"
                      value={settings.hotelPhone}
                      onChange={(e) => updateField('hotelPhone', e.target.value)}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="hotelEmail">Email Address</Label>
                    <Input
                      id="hotelEmail"
                      type="email"
                      placeholder="e.g. info@serenitylodge.ug"
                      value={settings.hotelEmail}
                      onChange={(e) => updateField('hotelEmail', e.target.value)}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="currency">Currency</Label>
                    <Select
                      value={settings.currency}
                      onValueChange={(v) => updateField('currency', v)}
                    >
                      <SelectTrigger id="currency">
                        <SelectValue placeholder="Select currency" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="USh">USh — Ugandan Shillings</SelectItem>
                        <SelectItem value="KES">KES — Kenyan Shillings</SelectItem>
                        <SelectItem value="TZS">TZS — Tanzanian Shillings</SelectItem>
                        <SelectItem value="RWF">RWF — Rwandan Franc</SelectItem>
                        <SelectItem value="USD">USD — US Dollar</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </TabsContent>

        {/* ================================================================ */}
        {/* TAB: Operational Settings                                        */}
        {/* ================================================================ */}
        <TabsContent value="operations" className="space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-primary" />
                  <CardTitle className="text-lg">Operational Settings</CardTitle>
                </div>
                <CardDescription>
                  Tax rates, service charges, operating hours, and table configuration.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Tax & Service Charge */}
                <div>
                  <h3 className="mb-4 text-sm font-medium text-muted-foreground uppercase tracking-wider">
                    Tax &amp; Service Charges
                  </h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="defaultTaxRate">Default Tax Rate (%)</Label>
                      <Input
                        id="defaultTaxRate"
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={settings.defaultTaxRate}
                        onChange={(e) =>
                          updateField('defaultTaxRate', parseFloat(e.target.value) || 0)
                        }
                      />
                      <p className="text-xs text-muted-foreground">
                        Uganda standard VAT is 18%
                      </p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="serviceCharge">Service Charge (%)</Label>
                      <Input
                        id="serviceCharge"
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={settings.serviceCharge}
                        onChange={(e) =>
                          updateField('serviceCharge', parseFloat(e.target.value) || 0)
                        }
                      />
                      <p className="text-xs text-muted-foreground">
                        Set to 0 to disable service charge
                      </p>
                    </div>
                  </div>
                </div>

                <Separator />

                {/* Operating Hours */}
                <div>
                  <h3 className="mb-4 text-sm font-medium text-muted-foreground uppercase tracking-wider">
                    Operating Hours
                  </h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="openTime">Opening Time</Label>
                      <Input
                        id="openTime"
                        type="time"
                        value={settings.openTime}
                        onChange={(e) => updateField('openTime', e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="closeTime">Closing Time</Label>
                      <Input
                        id="closeTime"
                        type="time"
                        value={settings.closeTime}
                        onChange={(e) => updateField('closeTime', e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <Separator />

                {/* Table Numbering */}
                <div>
                  <h3 className="mb-4 text-sm font-medium text-muted-foreground uppercase tracking-wider">
                    Table Numbering
                  </h3>
                  <div className="space-y-2">
                    <Label htmlFor="tableNumberFormat">Numbering Format</Label>
                    <Select
                      value={settings.tableNumberFormat}
                      onValueChange={(v) => updateField('tableNumberFormat', v)}
                    >
                      <SelectTrigger id="tableNumberFormat" className="max-w-sm">
                        <SelectValue placeholder="Select format" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="T-{number}">T-1, T-2, T-3 …</SelectItem>
                        <SelectItem value="Table {number}">Table 1, Table 2 …</SelectItem>
                        <SelectItem value="{number}">{'{number}'} (just the number)</SelectItem>
                        <SelectItem value="A{number}">A1, A2, A3 …</SelectItem>
                        <SelectItem value="B{number}">B1, B2, B3 …</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      Choose how tables are labeled on the POS and receipts. Use{' '}
                      <code className="rounded bg-muted px-1 py-0.5 text-xs">{'{number}'}</code>{' '}
                      as the placeholder for the table number.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </TabsContent>

        {/* ================================================================ */}
        {/* TAB: POS Configuration                                           */}
        {/* ================================================================ */}
        <TabsContent value="pos" className="space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Receipt className="h-5 w-5 text-primary" />
                  <CardTitle className="text-lg">POS Configuration</CardTitle>
                </div>
                <CardDescription>
                  Point-of-sale defaults and receipt printing behaviour.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Default Order Type */}
                <div className="space-y-2">
                  <Label htmlFor="defaultOrderType">Default Order Type</Label>
                  <Select
                    value={settings.defaultOrderType}
                    onValueChange={(v) => updateField('defaultOrderType', v)}
                  >
                    <SelectTrigger id="defaultOrderType" className="max-w-sm">
                      <SelectValue placeholder="Select default order type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="DINE_IN">Dine In</SelectItem>
                      <SelectItem value="TAKEAWAY">Takeaway</SelectItem>
                      <SelectItem value="DELIVERY">Delivery</SelectItem>
                      <SelectItem value="ROOM_SERVICE">Room Service</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Pre-selected order type when creating a new order at the POS.
                  </p>
                </div>

                <Separator />

                {/* Auto-print kitchen tickets */}
                <div className="flex items-center justify-between rounded-lg border p-4">
                  <div className="space-y-0.5">
                    <Label htmlFor="autoPrintKitchen" className="text-base">
                      Auto-print Kitchen Tickets
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      Automatically send tickets to the kitchen printer when orders are placed.
                    </p>
                  </div>
                  <Switch
                    id="autoPrintKitchen"
                    checked={settings.autoPrintKitchen}
                    onCheckedChange={(checked) => updateToggle('autoPrintKitchen', checked)}
                  />
                </div>

                <Separator />

                {/* Receipt footer */}
                <div className="space-y-2">
                  <Label htmlFor="receiptFooter">Receipt Footer Text</Label>
                  <Textarea
                    id="receiptFooter"
                    placeholder="Text printed at the bottom of every receipt"
                    rows={3}
                    value={settings.receiptFooter}
                    onChange={(e) => updateField('receiptFooter', e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    Leave blank to omit a footer from printed receipts.
                  </p>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </TabsContent>

        {/* ================================================================ */}
        {/* TAB: Notification Settings                                       */}
        {/* ================================================================ */}
        <TabsContent value="notifications" className="space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Bell className="h-5 w-5 text-primary" />
                  <CardTitle className="text-lg">Notification Settings</CardTitle>
                </div>
                <CardDescription>
                  Control which alerts and reminders you receive within the app.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Low stock alerts */}
                <div className="flex items-center justify-between rounded-lg border p-4">
                  <div className="space-y-0.5">
                    <Label htmlFor="lowStockAlerts" className="text-base">
                      Low Stock Alerts
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      Get notified when menu items or inventory fall below minimum stock levels.
                    </p>
                  </div>
                  <Switch
                    id="lowStockAlerts"
                    checked={settings.lowStockAlerts}
                    onCheckedChange={(checked) => updateToggle('lowStockAlerts', checked)}
                  />
                </div>

                <Separator />

                {/* Reservation reminders */}
                <div className="flex items-center justify-between rounded-lg border p-4">
                  <div className="space-y-0.5">
                    <Label htmlFor="reservationReminders" className="text-base">
                      Reservation Reminders
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      Receive reminders before upcoming reservations to help your staff prepare.
                    </p>
                  </div>
                  <Switch
                    id="reservationReminders"
                    checked={settings.reservationReminders}
                    onCheckedChange={(checked) => updateToggle('reservationReminders', checked)}
                  />
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </TabsContent>

        {/* ================================================================ */}
        {/* TAB: Display Settings                                            */}
        {/* ================================================================ */}
        <TabsContent value="display" className="space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Palette className="h-5 w-5 text-primary" />
                  <CardTitle className="text-lg">Display Settings</CardTitle>
                </div>
                <CardDescription>
                  Customise the look and feel of the HostPro interface.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-2">
                  <Label>Theme Preference</Label>
                  <Select
                    value={settings.theme || resolvedTheme || 'system'}
                    onValueChange={(v) => { updateField('theme', v); setTheme(v) }}
                  >
                    <SelectTrigger className="max-w-sm">
                      <SelectValue placeholder="Select theme" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="light">
                        <span className="flex items-center gap-2">
                          <span className="inline-block h-4 w-4 rounded-full border bg-white" />
                          Light
                        </span>
                      </SelectItem>
                      <SelectItem value="dark">
                        <span className="flex items-center gap-2">
                          <span className="inline-block h-4 w-4 rounded-full border bg-neutral-900" />
                          Dark
                        </span>
                      </SelectItem>
                      <SelectItem value="system">
                        <span className="flex items-center gap-2">
                          <span className="inline-block h-4 w-4 rounded-full border bg-gradient-to-br from-white to-neutral-900" />
                          System
                        </span>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    &quot;System&quot; follows your device&apos;s appearance setting.
                  </p>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </TabsContent>

        {/* ================================================================ */}
        {/* TAB: Data Management                                             */}
        {/* ================================================================ */}
        <TabsContent value="data" className="space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="grid gap-6 md:grid-cols-2"
          >
            {/* Export Data */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Download className="h-5 w-5 text-primary" />
                  <CardTitle className="text-lg">Export Data</CardTitle>
                </div>
                <CardDescription>
                  Download a backup of all your application data as a JSON file.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Export includes menu items, orders, reservations, rooms, and settings.
                  Use this to keep an off-site backup or migrate data to another device.
                </p>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => exportMutation.mutate()}
                  disabled={exportMutation.isPending}
                >
                  <Download className="mr-2 h-4 w-4" />
                  {exportMutation.isPending ? 'Exporting…' : 'Export All Data'}
                </Button>
              </CardContent>
            </Card>

            {/* Clear All Data */}
            <Card className="border-destructive/30">
              <CardHeader>
                <div className="flex items-center gap-2 text-destructive">
                  <AlertTriangle className="h-5 w-5" />
                  <CardTitle className="text-lg">Clear All Data</CardTitle>
                </div>
                <CardDescription>
                  Permanently delete all data from this installation. This action cannot be undone.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  This will remove <strong className="text-destructive">all</strong> menu items,
                  orders, reservations, guest records, room data, and custom settings. Consider
                  exporting your data first.
                </p>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="destructive"
                      className="w-full"
                      disabled={clearDataMutation.isPending}
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      {clearDataMutation.isPending ? 'Clearing…' : 'Clear All Data'}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This will permanently delete all data including menu items, orders,
                        reservations, rooms, guests, and settings. This action cannot be
                        undone. We strongly recommend exporting your data before proceeding.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() => clearDataMutation.mutate()}
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      >
                        Yes, delete everything
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </CardContent>
            </Card>
          </motion.div>
        </TabsContent>
      </Tabs>
    </motion.div>
  )
}