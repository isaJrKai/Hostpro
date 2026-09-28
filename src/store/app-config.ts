import { create } from 'zustand'
import type { NavItemDef, BusinessTypeId } from '@/lib/business-types'

interface BusinessInfo {
  id: string
  name: string
  type: BusinessTypeId
  currency: string
  timezone: string
  language: string
  logoUrl: string | null
  primaryLocation: {
    id: string
    name: string
    address: string | null
    phone: string | null
    email: string | null
  } | null
}

interface AppConfigState {
  isLoaded: boolean
  isOnboarded: boolean | null
  business: BusinessInfo | null
  navigation: NavItemDef[]
  setConfig: (data: {
    business: BusinessInfo
    navigation: NavItemDef[]
  }) => void
  setNotOnboarded: () => void
}

export const useAppConfig = create<AppConfigState>()((set) => ({
  isLoaded: false,
  isOnboarded: null,
  business: null,
  navigation: [],
  setConfig: (data) =>
    set({
      isLoaded: true,
      isOnboarded: true,
      business: data.business,
      navigation: data.navigation,
    }),
  setNotOnboarded: () =>
    set({
      isLoaded: true,
      isOnboarded: false,
      business: null,
      navigation: [],
    }),
}))