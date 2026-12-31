'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { apiFetch } from '@/lib/api-client'
import { useAuth, type AuthSession } from '@/store/auth'
import { useNavigation } from '@/store/navigation'
import { useQueryClient } from '@tanstack/react-query'

interface VenueChoice {
  id: string
  name: string
  type: string
  currency: string
  venueCode: string
  membershipRole: string
}

interface VenueListResponse {
  activeBusinessId: string
  venues: VenueChoice[]
  canCreateVenue: boolean
}

const EMPTY_FORM = {
  businessName: '',
  businessType: 'RESTAURANT',
  currency: 'UGX',
  timezone: 'Africa/Kampala',
  language: 'en',
  locationName: 'Main Location',
  locationAddress: '',
  locationPhone: '',
  locationEmail: '',
}

export function VenueSwitcher() {
  const { session, setSession } = useAuth()
  const { setCurrentPage } = useNavigation()
  const queryClient = useQueryClient()
  const [venues, setVenues] = useState<VenueChoice[]>([])
  const [canCreateVenue, setCanCreateVenue] = useState(false)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)

  const loadVenues = useCallback(async () => {
    const response = await apiFetch('/api/venues')
    if (!response.ok) throw new Error('Could not load venues')
    const data = await response.json() as VenueListResponse
    setVenues(data.venues)
    setCanCreateVenue(data.canCreateVenue)
  }, [])

  useEffect(() => {
    if (!session?.token) return
    let active = true
    apiFetch('/api/venues')
      .then(async (response) => {
        if (!response.ok) throw new Error('Could not load venues')
        return response.json() as Promise<VenueListResponse>
      })
      .then((data) => {
        if (!active) return
        setVenues(data.venues)
        setCanCreateVenue(data.canCreateVenue)
      })
      .catch(() => {
        if (active) setVenues([])
      })
    return () => { active = false }
  }, [session?.token, session?.businessId])

  const activateVenue = useCallback(async (businessId: string) => {
    setLoading(true)
    try {
      const response = await apiFetch('/api/venues/switch', {
        method: 'POST',
        body: JSON.stringify({ businessId }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not switch venue')
      setSession(data.session as AuthSession)
      queryClient.clear()
      setCurrentPage('dashboard')
      toast.success('Business switched')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not switch venue')
    } finally {
      setLoading(false)
    }
  }, [queryClient, setCurrentPage, setSession])

  const handleCreateVenue = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setLoading(true)
    try {
      const response = await apiFetch('/api/venues', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          locationAddress: form.locationAddress.trim() || null,
          locationPhone: form.locationPhone.trim() || null,
          locationEmail: form.locationEmail.trim() || null,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not create venue')
      setOpen(false)
      setForm({ ...EMPTY_FORM, currency: session?.currency ?? 'UGX' })
      await activateVenue(data.business.id)
      await loadVenues()
      toast.success('Business created')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not create venue')
    } finally {
      setLoading(false)
    }
  }

  if (!session) return null

  return (
    <div className="flex items-center gap-2 min-w-0">
      <label className="sr-only" htmlFor="active-business">Active business</label>
      <select
        id="active-business"
        aria-label="Active business"
        value={session.businessId}
        disabled={loading || venues.length <= 1}
        onChange={(event) => void activateVenue(event.target.value)}
        className="max-w-[150px] sm:max-w-[220px] h-9 rounded-lg border border-border bg-card px-2 text-xs sm:text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-80"
      >
        {venues.length === 0 ? <option value={session.businessId}>{session.businessName}</option> : null}
        {venues.map((venue) => (
          <option key={venue.id} value={venue.id}>{venue.name}</option>
        ))}
      </select>
      {canCreateVenue && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="h-9 px-2 sm:px-3 rounded-lg border border-border text-xs sm:text-sm font-medium text-primary hover:bg-secondary transition-colors whitespace-nowrap"
        >
          + Add venue
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4" role="presentation">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-border bg-card text-card-foreground p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h2 className="text-lg font-semibold">Add a business</h2>
                <p className="text-sm text-muted-foreground mt-1">Create another business under this organisation</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="text-sm text-muted-foreground hover:text-foreground" aria-label="Close">Close</button>
            </div>
            <form onSubmit={handleCreateVenue} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1.5 text-sm">
                  <span>Business name</span>
                  <input required minLength={2} maxLength={120} value={form.businessName} onChange={(e) => setForm((v) => ({ ...v, businessName: e.target.value }))} className="w-full h-10 rounded-lg border border-input bg-background px-3" placeholder="The Garden Restaurant" />
                </label>
                <label className="space-y-1.5 text-sm">
                  <span>Business type</span>
                  <select value={form.businessType} onChange={(e) => setForm((v) => ({ ...v, businessType: e.target.value }))} className="w-full h-10 rounded-lg border border-input bg-background px-3">
                    <option value="BAR">Bar</option>
                    <option value="RESTAURANT">Restaurant</option>
                    <option value="HOTEL">Hotel</option>
                    <option value="SHORT_STAY">Airbnb / Short-stay rental</option>
                    <option value="HOTEL_RESTAURANT">Hotel + Restaurant</option>
                    <option value="HOTEL_RESTAURANT_BAR">Hotel + Restaurant + Bar</option>
                  </select>
                </label>
                <label className="space-y-1.5 text-sm">
                  <span>Currency</span>
                  <select value={form.currency} onChange={(e) => setForm((v) => ({ ...v, currency: e.target.value }))} className="w-full h-10 rounded-lg border border-input bg-background px-3">
                    {['UGX', 'KES', 'TZS', 'USD', 'EUR', 'GBP', 'NGN', 'ZAR'].map((currency) => <option key={currency}>{currency}</option>)}
                  </select>
                </label>
                <label className="space-y-1.5 text-sm">
                  <span>Time zone</span>
                  <input required value={form.timezone} onChange={(e) => setForm((v) => ({ ...v, timezone: e.target.value }))} className="w-full h-10 rounded-lg border border-input bg-background px-3" />
                </label>
                <label className="space-y-1.5 text-sm">
                  <span>Primary location name</span>
                  <input required minLength={2} value={form.locationName} onChange={(e) => setForm((v) => ({ ...v, locationName: e.target.value }))} className="w-full h-10 rounded-lg border border-input bg-background px-3" />
                </label>
                <label className="space-y-1.5 text-sm">
                  <span>Address (optional)</span>
                  <input value={form.locationAddress} onChange={(e) => setForm((v) => ({ ...v, locationAddress: e.target.value }))} className="w-full h-10 rounded-lg border border-input bg-background px-3" />
                </label>
                <label className="space-y-1.5 text-sm">
                  <span>Phone (optional)</span>
                  <input value={form.locationPhone} onChange={(e) => setForm((v) => ({ ...v, locationPhone: e.target.value }))} className="w-full h-10 rounded-lg border border-input bg-background px-3" />
                </label>
                <label className="space-y-1.5 text-sm">
                  <span>Email (optional)</span>
                  <input type="email" value={form.locationEmail} onChange={(e) => setForm((v) => ({ ...v, locationEmail: e.target.value }))} className="w-full h-10 rounded-lg border border-input bg-background px-3" />
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setOpen(false)} disabled={loading} className="h-10 px-4 rounded-lg border border-border text-sm">Cancel</button>
                <button type="submit" disabled={loading} className="h-10 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-60">{loading ? 'Creating…' : 'Create business'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
