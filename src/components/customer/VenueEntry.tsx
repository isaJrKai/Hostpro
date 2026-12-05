'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { ArrowRight, Loader2, ShoppingBag } from 'lucide-react'
import { toast } from 'sonner'
import { useCustomerSession } from '@/store/customer-session'

export function VenueEntry({ initialCode }: { initialCode?: string }) {
  const [code, setCode] = useState(initialCode || '')
  const [loading, setLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const { setVenue } = useCustomerSession()
  const initialLookupStarted = useRef(false)

  const lookupVenue = useCallback(async (raw: string) => {
    setLoading(true)
    try {
      const res = await fetch(`/api/venue/${encodeURIComponent(raw)}`)
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        toast.error(data.error || 'Venue not found. Please check your code.')
        inputRef.current?.select()
        return
      }
      const venue = await res.json()
      setVenue(venue)
      toast.success(`Welcome to ${venue.name}!`)
    } catch {
      toast.error('Something went wrong. Please try again.')
      inputRef.current?.select()
    } finally {
      setLoading(false)
    }
  }, [setVenue])

  useEffect(() => {
    if (initialCode && /^[A-HJ-NP-Z2-9]{6}$/i.test(initialCode) && !initialLookupStarted.current) {
      initialLookupStarted.current = true
      setCode(initialCode.toUpperCase())
      void lookupVenue(initialCode.toUpperCase())
      return
    }
    inputRef.current?.focus()
  }, [initialCode, lookupVenue])

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const raw = code.trim().toUpperCase()
    if (raw.length !== 6) {
      toast.error('Please enter a valid 6-digit code')
      inputRef.current?.focus()
      return
    }

    await lookupVenue(raw)
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
    setCode(val)
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-md border-0 shadow-xl rounded-3xl py-8 px-6 gap-0">
        <CardContent className="px-0 flex flex-col items-center text-center gap-6">
          {/* Shopping bag icon */}
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-secondary">
            <ShoppingBag className="h-8 w-8 text-primary" />
          </div>

          <div className="space-y-2">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">Welcome</h1>
            <p className="text-muted-foreground text-base">
              Enter your venue code to get started
            </p>
          </div>

          <form onSubmit={handleSubmit} className="w-full space-y-4">
            <div className="relative">
              <Input
                ref={inputRef}
                value={code}
                onChange={handleChange}
                placeholder="ABC123"
                disabled={loading}
                className="
                  h-14 text-center text-2xl font-mono font-bold tracking-[0.3em]
                  uppercase border-2 border-input focus-visible:border-ring focus-visible:ring-ring/20
                  rounded-2xl transition-colors bg-muted
                "
                maxLength={6}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="characters"
                spellCheck={false}
              />
              {/* 6 dot indicators */}
              <div className="flex justify-center gap-2 mt-3">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div
                    key={i}
                    className={`h-2.5 w-2.5 rounded-full transition-colors ${
                      i < code.length
                        ? 'bg-primary scale-110'
                        : 'bg-gray-200'
                    }`}
                  />
                ))}
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading || code.length !== 6}
              className="w-full h-14 text-base font-bold rounded-2xl bg-secondary0 hover:bg-red-600 text-white cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  Finding venue...
                </>
              ) : (
                'Enter'
              )}
            </Button>
          </form>

          <p className="text-sm text-muted-foreground max-w-xs leading-relaxed">
            Don&apos;t know the code? Ask your server for the 6-digit venue code.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}