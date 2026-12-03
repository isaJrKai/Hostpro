'use client'

import { useState, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { useOnboardingStore } from '@/store/onboarding'
import { useAppConfig } from '@/store/app-config'
import { useNavigation } from '@/store/navigation'
import { StepBusinessType } from './StepBusinessType'
import { StepBusinessInfo } from './StepBusinessInfo'
import { StepLocation } from './StepLocation'
import { StepConfirmation } from './StepConfirmation'
import { ArrowLeft, ArrowRight, Loader2, Wine } from 'lucide-react'
import { toast } from 'sonner'
import { motion, AnimatePresence } from 'framer-motion'
import { apiFetch } from '@/lib/api-client'
import { useAuth, type AuthSession } from '@/store/auth'

const STEPS = [
  { title: 'Business Type', component: StepBusinessType },
  { title: 'Business Info', component: StepBusinessInfo },
  { title: 'Location', component: StepLocation },
  { title: 'Confirm', component: StepConfirmation },
]

export function OnboardingWizard() {
  const [error, setError] = useState<string | null>(null)
  const {
    step,
    businessType,
    businessName,
    currency,
    timezone,
    language,
    locationName,
    locationEmail,
    locationPhone,
    locationAddress,
    isSubmitting,
    setStep,
    setIsSubmitting,
    reset,
  } = useOnboardingStore()

  const { setConfig } = useAppConfig()
  const { setSession } = useAuth()
  const { setCurrentPage } = useNavigation()

  const validateStep = useCallback((): boolean => {
    setError(null)

    switch (step) {
      case 0:
        if (!businessType) {
          setError('Please select a business type')
          return false
        }
        return true
      case 1:
        if (!businessName.trim() || businessName.trim().length < 2) {
          setError('Business name must be at least 2 characters')
          return false
        }
        return true
      case 2:
        if (!locationName.trim() || locationName.trim().length < 2) {
          setError('Location name must be at least 2 characters')
          return false
        }
        if (locationEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(locationEmail)) {
          setError('Please enter a valid email address')
          return false
        }
        return true
      default:
        return true
    }
  }, [step, businessType, businessName, locationName, locationEmail])

  const handleNext = useCallback(() => {
    if (!validateStep()) return
    setStep(step + 1)
  }, [validateStep, step, setStep])

  const handleBack = useCallback(() => {
    setError(null)
    if (step > 0) setStep(step - 1)
  }, [step, setStep])

  const handleSubmit = useCallback(async () => {
    setError(null)
    setIsSubmitting(true)

    try {
      const payload = {
        businessType,
        businessName: businessName.trim(),
        currency,
        timezone,
        language,
        locationName: locationName.trim(),
        locationAddress: locationAddress.trim() || null,
        locationPhone: locationPhone.trim() || null,
        locationEmail: locationEmail.trim() || null,
      }

      const res = await apiFetch('/api/venues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || data.details?.[0]?.message || 'Failed to create business')
      }

      const data = await res.json()
      const switchRes = await apiFetch('/api/venues/switch', {
        method: 'POST',
        body: JSON.stringify({ businessId: data.business.id }),
      })
      if (!switchRes.ok) throw new Error('Venue created, but could not activate it. Select it from the venue switcher.')
      const switchData = await switchRes.json()
      setSession(switchData.session as AuthSession)

      setConfig({
        business: {
          id: data.business.id,
          name: data.business.name,
          type: data.business.type,
          currency,
          timezone,
          language,
          logoUrl: null,
          primaryLocation: null,
        },
        navigation: data.navigation,
      })

      reset()
      toast.success('Your new venue is ready.')
      setCurrentPage('dashboard')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong'
      setError(message)
      toast.error(message)
    } finally {
      setIsSubmitting(false)
    }
  }, [
    businessType, businessName, currency, timezone, language,
    locationName, locationAddress, locationPhone, locationEmail,
    setIsSubmitting, setConfig, reset, setCurrentPage,
  ])

  const safeStep = Math.min(Math.max(0, step), STEPS.length - 1)
  const CurrentStepComponent = STEPS[safeStep].component
  const isLastStep = safeStep === STEPS.length - 1
  const isFirstStep = safeStep === 0

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-amber-50 via-white to-orange-50 dark:from-gray-950 dark:via-gray-900 dark:to-gray-950">
      <div className="flex-shrink-0 border-b bg-background/80 backdrop-blur-sm">
        <div className="max-w-2xl mx-auto px-4 py-4 sm:py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-white">
                <Wine className="h-4 w-4" />
              </div>
              <span className="font-bold text-lg tracking-tight">HostPro</span>
            </div>
            <span className="text-sm text-muted-foreground">
              Step {step + 1} of {STEPS.length}
            </span>
          </div>

          <div className="mt-4 flex gap-1.5">
            {STEPS.map((s, i) => (
              <div
                key={s.title}
                className="h-1.5 flex-1 rounded-full transition-all duration-300"
                aria-label={`${s.title} - ${i < step ? 'completed' : i === step ? 'current' : 'upcoming'}`}
                role="progressbar"
                aria-valuenow={i === step ? 50 : i < step ? 100 : 0}
                aria-valuemin={0}
                aria-valuemax={100}
                style={{
                  backgroundColor: i <= step ? 'var(--color-amber-500)' : 'var(--color-muted)',
                }}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-2xl">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
            >
              <CurrentStepComponent />
            </motion.div>
          </AnimatePresence>

          {error && (
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-center text-sm text-destructive mt-4 font-medium"
              role="alert"
            >
              {error}
            </motion.p>
          )}

          <div className="flex items-center justify-between mt-8 max-w-md mx-auto">
            <Button
              variant="outline"
              onClick={handleBack}
              disabled={isFirstStep || isSubmitting}
              className="gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Back</span>
            </Button>

            {isLastStep ? (
              <Button
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="gap-2 bg-amber-500 hover:bg-amber-600 text-white min-w-[180px]"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating...
                  </>
                ) : (
                  'Create Venue'
                )}
              </Button>
            ) : (
              <Button
                onClick={handleNext}
                className="gap-2 bg-amber-500 hover:bg-amber-600 text-white"
              >
                <span>Continue</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </div>

      <footer className="flex-shrink-0 py-4 text-center">
        <p className="text-xs text-muted-foreground">
          &copy; {new Date().getFullYear()} HostPro. All rights reserved.
        </p>
      </footer>
    </div>
  )
}