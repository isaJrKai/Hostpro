'use client'

import { Wine, UtensilsCrossed, BedDouble, Building2, Hotel } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { BusinessTypeId } from '@/lib/business-types'
import { BUSINESS_TYPES } from '@/lib/business-types'
import { useOnboardingStore } from '@/store/onboarding'

const ICON_MAP = {
  Wine,
  UtensilsCrossed,
  BedDouble,
  Building2,
  Hotel,
} as const

export function StepBusinessType() {
  const { businessType, setBusinessType } = useOnboardingStore()

  return (
    <div className="space-y-8">
      <div className="text-center space-y-2">
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
          What type of business are you?
        </h2>
        <p className="text-muted-foreground text-sm sm:text-base">
          Select the option that best describes your business
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 max-w-3xl mx-auto">
        {BUSINESS_TYPES.map((bt) => {
          const Icon = ICON_MAP[bt.icon]
          const isSelected = businessType === bt.id
          return (
            <button
              key={bt.id}
              type="button"
              onClick={() => setBusinessType(bt.id as BusinessTypeId)}
              aria-pressed={isSelected}
              className={cn(
                'relative flex flex-col items-start gap-3 rounded-xl border-2 p-5 text-left transition-all duration-200',
                'hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2',
                isSelected
                  ? 'border-amber-500 bg-amber-50 shadow-sm dark:bg-amber-950/20'
                  : 'border-border bg-card hover:border-amber-300 dark:hover:border-amber-700',
              )}
            >
              <div
                className={cn(
                  'flex h-11 w-11 items-center justify-center rounded-lg transition-colors',
                  isSelected
                    ? 'bg-amber-500 text-white'
                    : 'bg-muted text-muted-foreground',
                )}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p
                  className={cn(
                    'font-semibold text-sm',
                    isSelected ? 'text-amber-700 dark:text-amber-400' : 'text-foreground',
                  )}
                >
                  {bt.label}
                </p>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                  {bt.description}
                </p>
              </div>
              {isSelected && (
                <div className="absolute top-3 right-3 h-5 w-5 rounded-full bg-amber-500 flex items-center justify-center">
                  <svg
                    className="h-3 w-3 text-white"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={3}
                    aria-hidden="true"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                </div>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}