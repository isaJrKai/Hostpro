'use client'

import { useState } from 'react'
import { ArrowLeft, Loader2 } from 'lucide-react'

interface StaffSignInProps {
  onBack: () => void
  onSuccess: () => void
}

export function StaffSignIn({ onBack, onSuccess }: StaffSignInProps) {
  const [step, setStep] = useState<'venue' | 'credential'>('venue')
  const [venueCode, setVenueCode] = useState('')
  const [identifier, setIdentifier] = useState('')
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (pin.length !== 4 && pin.length !== 6) {
      setError('Use a 6-digit PIN. Existing 4-digit PINs remain supported.')
      return
    }
    setError('')
    setLoading(true)

    try {
      const res = await fetch('/api/auth/staff-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ venueCode, identifier, pin }),
      })
      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Login failed')
        return
      }

      const { useAuth } = await import('@/store/auth')
      useAuth.getState().setSession(data.session)
      onSuccess()
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <div className="flex-1 flex flex-col items-center justify-center px-6">
        <button
          onClick={onBack}
          className="absolute top-4 left-4 h-10 w-10 flex items-center justify-center rounded-lg hover:bg-accent transition-colors"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <div className="w-full max-w-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-foreground text-background mx-auto mb-6">
            <span className="text-lg font-semibold">S</span>
          </div>
          <h1 className="text-xl font-semibold text-center text-foreground mb-1">Staff Sign In</h1>
          <p className="text-sm text-muted-foreground text-center mb-8">
            {step === 'venue' ? 'Enter your venue code to continue' : 'Enter your staff ID and PIN'}
          </p>

          {step === 'venue' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (venueCode.length === 6) setStep('credential')
              }}
              className="space-y-4"
            >
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Venue Code</label>
                <input
                  value={venueCode}
                  onChange={(e) => setVenueCode(e.target.value.toUpperCase())}
                  placeholder="e.g., W8P4L2"
                  required
                  maxLength={6}
                  autoComplete="off"
                  className="w-full h-14 rounded-lg border border-border bg-background px-4 text-center text-lg font-mono tracking-[0.3em] placeholder:text-muted-foreground/60 placeholder:tracking-normal placeholder:text-sm focus:outline-none focus:ring-2 focus:ring-foreground/20 focus:border-foreground/40 uppercase"
                />
                <p className="text-xs text-muted-foreground text-center">
                  Enter the 6-character code provided by your manager
                </p>
              </div>

              <button
                type="submit"
                disabled={venueCode.length !== 6}
                className="w-full h-11 rounded-lg bg-foreground text-background text-sm font-medium transition-colors hover:bg-foreground/90 disabled:opacity-40"
              >
                Continue
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Staff ID or Phone</label>
                <input
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="e.g., EMP001 or phone number"
                  required
                  autoComplete="off"
                  className="w-full h-11 rounded-lg border border-border bg-background px-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-foreground/20 focus:border-foreground/40"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">PIN</label>
                <input
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="6-digit PIN (legacy 4-digit accepted)"
                  required
                  maxLength={6}
                  type="tel"
                  inputMode="numeric"
                  autoComplete="off"
                  className="w-full h-14 rounded-lg border border-border bg-background px-4 text-center text-xl font-mono tracking-[0.5em] placeholder:text-muted-foreground/60 placeholder:tracking-normal placeholder:text-sm focus:outline-none focus:ring-2 focus:ring-foreground/20 focus:border-foreground/40"
                />
              </div>

              {error && (
                <div className="rounded-lg bg-destructive/10 border border-destructive/20 px-4 py-3 text-sm text-destructive">
                  {error}
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => { setStep('venue'); setError('') }}
                  className="flex-1 h-11 rounded-lg border border-border text-sm font-medium transition-colors hover:bg-accent"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading || (pin.length !== 4 && pin.length !== 6)}
                  className="flex-1 h-11 rounded-lg bg-foreground text-background text-sm font-medium transition-colors hover:bg-foreground/90 disabled:opacity-40 flex items-center justify-center gap-2"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {loading ? 'Signing in...' : 'Sign In'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <div className="px-6 py-4 text-center">
        <p className="text-xs text-muted-foreground">HostPro — Hospitality Operating System</p>
      </div>
    </div>
  )
}