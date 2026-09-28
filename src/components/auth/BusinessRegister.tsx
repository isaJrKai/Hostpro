'use client'

import { useState } from 'react'
import { ArrowLeft, Loader2, Eye, EyeOff } from 'lucide-react'
import { BUSINESS_TYPES, CURRENCY_OPTIONS, TIMEZONE_OPTIONS, LANGUAGE_OPTIONS } from '@/lib/business-types'

interface BusinessRegisterProps {
  onBack: () => void
  onSuccess: () => void
}

export function BusinessRegister({ onBack, onSuccess }: BusinessRegisterProps) {
  const [step, setStep] = useState<'info' | 'account'>('info')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Step 1: Business info
  const [businessName, setBusinessName] = useState('')
  const [businessType, setBusinessType] = useState('RESTAURANT')
  const [currency, setCurrency] = useState('USD')
  const [timezone, setTimezone] = useState('America/Los_Angeles')
  const [language, setLanguage] = useState('en')
  const [locationName, setLocationName] = useState('')

  // Step 2: Owner account
  const [ownerName, setOwnerName] = useState('')
  const [ownerEmail, setOwnerEmail] = useState('')
  const [ownerPassword, setOwnerPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName,
          businessType,
          currency,
          timezone,
          language,
          locationName: locationName || businessName,
          ownerName,
          ownerEmail,
          ownerPassword,
        }),
      })
      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Registration failed')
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
      <div className="flex-1 flex flex-col items-center justify-start px-6 pt-16 pb-8 overflow-y-auto">
        <button
          onClick={onBack}
          className="absolute top-4 left-4 h-10 w-10 flex items-center justify-center rounded-lg hover:bg-accent transition-colors"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <div className="w-full max-w-sm">
          {/* Progress */}
          <div className="flex gap-2 mb-8">
            <div className="h-0.5 flex-1 rounded-full bg-foreground" />
            <div className={`h-0.5 flex-1 rounded-full transition-colors ${step === 'account' ? 'bg-foreground' : 'bg-border'}`} />
          </div>

          <h1 className="text-xl font-semibold text-center text-foreground mb-1">
            {step === 'info' ? 'Set Up Your Business' : 'Create Your Account'}
          </h1>
          <p className="text-sm text-muted-foreground text-center mb-6">
            {step === 'info' ? 'Tell us about your hospitality business' : 'Create your owner account to get started'}
          </p>

          {error && (
            <div className="rounded-lg bg-destructive/10 border border-destructive/20 px-4 py-3 text-sm text-destructive mb-4">
              {error}
            </div>
          )}

          {step === 'info' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                setStep('account')
              }}
              className="space-y-4"
            >
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Business Name</label>
                <input
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g., The Grand Hotel"
                  required
                  className="w-full h-11 rounded-lg border border-border bg-background px-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-foreground/20 focus:border-foreground/40"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Business Type</label>
                <div className="grid grid-cols-2 gap-2">
                  {BUSINESS_TYPES.map((bt) => (
                    <button
                      key={bt.id}
                      type="button"
                      onClick={() => setBusinessType(bt.id)}
                      className={`h-auto py-3 px-3 rounded-lg border text-left text-sm transition-colors ${
                        businessType === bt.id
                          ? 'border-foreground bg-foreground/5'
                          : 'border-border hover:border-foreground/20'
                      }`}
                    >
                      <span className="font-medium">{bt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full h-11 rounded-lg border border-border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-foreground/20"
                >
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Location Name</label>
                <input
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  placeholder="e.g., Downtown Location"
                  className="w-full h-11 rounded-lg border border-border bg-background px-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-foreground/20 focus:border-foreground/40"
                />
              </div>

              <button
                type="submit"
                className="w-full h-11 rounded-lg bg-foreground text-background text-sm font-medium transition-colors hover:bg-foreground/90 mt-2"
              >
                Continue
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Your Full Name</label>
                <input
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="John Smith"
                  required
                  className="w-full h-11 rounded-lg border border-border bg-background px-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-foreground/20 focus:border-foreground/40"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Email</label>
                <input
                  type="email"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="john@business.com"
                  required
                  className="w-full h-11 rounded-lg border border-border bg-background px-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-foreground/20 focus:border-foreground/40"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    required
                    minLength={6}
                    className="w-full h-11 rounded-lg border border-border bg-background px-3 pr-10 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-foreground/20 focus:border-foreground/40"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep('info')}
                  className="flex-1 h-11 rounded-lg border border-border text-sm font-medium transition-colors hover:bg-accent"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 h-11 rounded-lg bg-foreground text-background text-sm font-medium transition-colors hover:bg-foreground/90 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {loading ? 'Creating...' : 'Create Business'}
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