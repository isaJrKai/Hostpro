import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { BusinessTypeId } from '@/lib/business-types'

interface OnboardingState {
  step: number
  businessType: BusinessTypeId | null
  businessName: string
  currency: string
  timezone: string
  language: string
  locationName: string
  locationAddress: string
  locationPhone: string
  locationEmail: string
  isSubmitting: boolean
  setStep: (step: number) => void
  setBusinessType: (type: BusinessTypeId) => void
  setBusinessName: (name: string) => void
  setCurrency: (currency: string) => void
  setTimezone: (timezone: string) => void
  setLanguage: (language: string) => void
  setLocationName: (name: string) => void
  setLocationAddress: (address: string) => void
  setLocationPhone: (phone: string) => void
  setLocationEmail: (email: string) => void
  setIsSubmitting: (submitting: boolean) => void
  reset: () => void
}

const initialState = {
  step: 0,
  businessType: null,
  businessName: '',
  currency: 'UGX',
  timezone: 'Africa/Kampala',
  language: 'en',
  locationName: '',
  locationAddress: '',
  locationPhone: '',
  locationEmail: '',
  isSubmitting: false,
}

export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set) => ({
      ...initialState,
      setStep: (step) => set({ step }),
      setBusinessType: (businessType) => set({ businessType }),
      setBusinessName: (businessName) => set({ businessName }),
      setCurrency: (currency) => set({ currency }),
      setTimezone: (timezone) => set({ timezone }),
      setLanguage: (language) => set({ language }),
      setLocationName: (locationName) => set({ locationName }),
      setLocationAddress: (locationAddress) => set({ locationAddress }),
      setLocationPhone: (locationPhone) => set({ locationPhone }),
      setLocationEmail: (locationEmail) => set({ locationEmail }),
      setIsSubmitting: (isSubmitting) => set({ isSubmitting }),
      reset: () => set(initialState),
    }),
    {
      name: 'hostpro-onboarding',
      partialize: (state) => ({
        step: state.step,
        businessType: state.businessType,
        businessName: state.businessName,
        currency: state.currency,
        timezone: state.timezone,
        language: state.language,
        locationName: state.locationName,
        locationAddress: state.locationAddress,
        locationPhone: state.locationPhone,
        locationEmail: state.locationEmail,
      }),
    },
  ),
)