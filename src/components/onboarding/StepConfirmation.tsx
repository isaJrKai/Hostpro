'use client'

import { useOnboardingStore } from '@/store/onboarding'
import { BUSINESS_TYPES, CURRENCY_OPTIONS, TIMEZONE_OPTIONS, LANGUAGE_OPTIONS } from '@/lib/business-types'
import { CheckCircle2, Building2, MapPin, Wine, UtensilsCrossed, BedDouble, Building2 as Building2Icon, Hotel } from 'lucide-react'

const ICON_MAP = {
  Wine,
  UtensilsCrossed,
  BedDouble,
  Building2: Building2Icon,
  Hotel,
} as const

export function StepConfirmation() {
  const {
    businessType,
    businessName,
    currency,
    timezone,
    language,
    locationName,
  } = useOnboardingStore()

  const bt = BUSINESS_TYPES.find((b) => b.id === businessType)
  const Icon = businessType ? ICON_MAP[bt!.icon] : Building2
  const currencyLabel = CURRENCY_OPTIONS.find((c) => c.value === currency)?.label ?? currency
  const timezoneLabel = TIMEZONE_OPTIONS.find((t) => t.value === timezone)?.label ?? timezone
  const languageLabel = LANGUAGE_OPTIONS.find((l) => l.value === language)?.label ?? language

  return (
    <div className="space-y-8">
      <div className="text-center space-y-2">
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
          Review & Confirm
        </h2>
        <p className="text-muted-foreground text-sm sm:text-base">
          Here&apos;s a summary of your business setup
        </p>
      </div>

      <div className="max-w-md mx-auto">
        <div className="rounded-xl border bg-card p-6 space-y-5">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-amber-500 text-white shrink-0">
              <Icon className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="font-bold text-lg truncate">{businessName || 'Untitled Business'}</p>
              <p className="text-sm text-muted-foreground">{bt?.label ?? 'Not selected'}</p>
            </div>
          </div>

          <div className="h-px bg-border" />

          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Business Type</p>
                <p className="text-sm font-medium">{bt?.label ?? 'Not selected'}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Building2 className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Business Name</p>
                <p className="text-sm font-medium">{businessName || '\u2014'}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <MapPin className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Primary Location</p>
                <p className="text-sm font-medium">{locationName || '\u2014'}</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-1">
              <div className="rounded-lg bg-muted/50 p-3 text-center">
                <p className="text-xs text-muted-foreground">Currency</p>
                <p className="text-sm font-medium mt-1">{currencyLabel.split(' ')[0]}</p>
              </div>
              <div className="rounded-lg bg-muted/50 p-3 text-center">
                <p className="text-xs text-muted-foreground">Timezone</p>
                <p className="text-sm font-medium mt-1">{timezoneLabel.split(' ')[0]}</p>
              </div>
              <div className="rounded-lg bg-muted/50 p-3 text-center">
                <p className="text-xs text-muted-foreground">Language</p>
                <p className="text-sm font-medium mt-1">{languageLabel}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}