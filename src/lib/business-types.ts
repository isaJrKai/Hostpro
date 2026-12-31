import type { Page } from '@/store/navigation'

export const BUSINESS_TYPES = [
  {
    id: 'BAR',
    label: 'Bar',
    description: 'Manage drinks, tabs, and bar operations',
    icon: 'Wine' as const,
  },
  {
    id: 'RESTAURANT',
    label: 'Restaurant',
    description: 'Full dining service with tables, kitchen, and menu management',
    icon: 'UtensilsCrossed' as const,
  },
  {
    id: 'HOTEL',
    label: 'Hotel',
    description: 'Room management, reservations, housekeeping, and guest services',
    icon: 'BedDouble' as const,
  },
  {
    id: 'SHORT_STAY',
    label: 'Airbnb / Short-stay',
    description: 'Manage furnished homes, holiday rentals, nightly rates, availability, and guest reservations',
    icon: 'Home' as const,
  },
  {
    id: 'HOTEL_RESTAURANT',
    label: 'Hotel + Restaurant',
    description: 'Combined hotel and dining operations under one roof',
    icon: 'Building2' as const,
  },
  {
    id: 'HOTEL_RESTAURANT_BAR',
    label: 'Hotel + Restaurant + Bar',
    description: 'Full hospitality suite with rooms, dining, and bar service',
    icon: 'Hotel' as const,
  },
] as const

export type BusinessTypeId = (typeof BUSINESS_TYPES)[number]['id']

export const OUTLET_MAP: Record<BusinessTypeId, { type: 'BAR' | 'RESTAURANT' | 'HOTEL'; name: string }[]> = {
  BAR: [{ type: 'BAR', name: 'Main Bar' }],
  RESTAURANT: [{ type: 'RESTAURANT', name: 'Main Restaurant' }],
  HOTEL: [{ type: 'HOTEL', name: 'Main Hotel' }],
  SHORT_STAY: [{ type: 'HOTEL', name: 'Main Short-stay Property' }],
  HOTEL_RESTAURANT: [
    { type: 'HOTEL', name: 'Hotel' },
    { type: 'RESTAURANT', name: 'Restaurant' },
  ],
  HOTEL_RESTAURANT_BAR: [
    { type: 'HOTEL', name: 'Hotel' },
    { type: 'RESTAURANT', name: 'Restaurant' },
    { type: 'BAR', name: 'Bar' },
  ],
}

export interface NavItemDef {
  page: Page
  label: string
  group: string
}

const BAR_PAGES: NavItemDef[] = [
  { page: 'dashboard', label: 'Dashboard', group: 'Main' },
  { page: 'pos', label: 'POS / Orders', group: 'Main' },
  { page: 'tables', label: 'Tables', group: 'Main' },
  { page: 'kitchen-display', label: 'Kitchen Display', group: 'Main' },
  { page: 'menu', label: 'Menu', group: 'Management' },
  { page: 'staff', label: 'Staff', group: 'Management' },
  { page: 'billing', label: 'Billing', group: 'Management' },
  { page: 'inventory', label: 'Inventory', group: 'Operations' },
  { page: 'settings', label: 'Settings', group: 'Management' },
  { page: 'reports', label: 'Reports', group: 'Analytics' },
  { page: 'leaderboard', label: 'Leaderboard', group: 'Analytics' },
  { page: 'feedback', label: 'Feedback', group: 'Analytics' },
  { page: 'customer-display', label: 'Customer Display', group: 'Displays' },
]

const RESTAURANT_PAGES: NavItemDef[] = [
  { page: 'dashboard', label: 'Dashboard', group: 'Main' },
  { page: 'pos', label: 'POS / Orders', group: 'Main' },
  { page: 'tables', label: 'Tables', group: 'Main' },
  { page: 'kitchen-display', label: 'Kitchen Display', group: 'Main' },
  { page: 'menu', label: 'Menu', group: 'Management' },
  { page: 'staff', label: 'Staff', group: 'Management' },
  { page: 'billing', label: 'Billing', group: 'Management' },
  { page: 'inventory', label: 'Inventory', group: 'Operations' },
  { page: 'settings', label: 'Settings', group: 'Management' },
  { page: 'reports', label: 'Reports', group: 'Analytics' },
  { page: 'leaderboard', label: 'Leaderboard', group: 'Analytics' },
  { page: 'feedback', label: 'Feedback', group: 'Analytics' },
  { page: 'customer-display', label: 'Customer Display', group: 'Displays' },
]

const HOTEL_PAGES: NavItemDef[] = [
  { page: 'dashboard', label: 'Dashboard', group: 'Main' },
  { page: 'rooms', label: 'Rooms', group: 'Management' },
  { page: 'short-stays', label: 'Short stays', group: 'Hotel' },
  { page: 'reservations', label: 'Reservations', group: 'Hotel' },
  { page: 'housekeeping', label: 'Housekeeping', group: 'Hotel' },
  { page: 'staff', label: 'Staff', group: 'Management' },
  { page: 'billing', label: 'Billing', group: 'Management' },
  { page: 'inventory', label: 'Inventory', group: 'Operations' },
  { page: 'settings', label: 'Settings', group: 'Management' },
  { page: 'reports', label: 'Reports', group: 'Analytics' },
  { page: 'feedback', label: 'Feedback', group: 'Analytics' },
]

const COMBINED_PAGES: NavItemDef[] = [
  { page: 'dashboard', label: 'Dashboard', group: 'Main' },
  { page: 'pos', label: 'POS / Orders', group: 'Main' },
  { page: 'tables', label: 'Tables', group: 'Main' },
  { page: 'kitchen-display', label: 'Kitchen Display', group: 'Main' },
  { page: 'rooms', label: 'Rooms', group: 'Management' },
  { page: 'reservations', label: 'Reservations', group: 'Hotel' },
  { page: 'housekeeping', label: 'Housekeeping', group: 'Hotel' },
  { page: 'menu', label: 'Menu', group: 'Management' },
  { page: 'staff', label: 'Staff', group: 'Management' },
  { page: 'billing', label: 'Billing', group: 'Management' },
  { page: 'inventory', label: 'Inventory', group: 'Operations' },
  { page: 'settings', label: 'Settings', group: 'Management' },
  { page: 'reports', label: 'Reports', group: 'Analytics' },
  { page: 'leaderboard', label: 'Leaderboard', group: 'Analytics' },
  { page: 'feedback', label: 'Feedback', group: 'Analytics' },
  { page: 'customer-display', label: 'Customer Display', group: 'Displays' },
]

const SHORT_STAY_PAGES: NavItemDef[] = [
  { page: 'dashboard', label: 'Dashboard', group: 'Main' },
  { page: 'short-stays', label: 'Properties', group: 'Management' },
  { page: 'reservations', label: 'Reservations', group: 'Management' },
  { page: 'staff', label: 'Staff', group: 'Management' },
  { page: 'billing', label: 'Billing', group: 'Management' },
  { page: 'settings', label: 'Settings', group: 'Management' },
  { page: 'reports', label: 'Reports', group: 'Analytics' },
]

export const NAVIGATION_MAP: Record<BusinessTypeId, NavItemDef[]> = {
  BAR: BAR_PAGES,
  RESTAURANT: RESTAURANT_PAGES,
  HOTEL: HOTEL_PAGES,
  SHORT_STAY: SHORT_STAY_PAGES,
  HOTEL_RESTAURANT: COMBINED_PAGES,
  HOTEL_RESTAURANT_BAR: COMBINED_PAGES,
}

export const CURRENCY_OPTIONS = [
  { value: 'USD', label: 'USD ($)', symbol: '$' },
  { value: 'EUR', label: 'EUR (\u20AC)', symbol: '\u20AC' },
  { value: 'GBP', label: 'GBP (\u00A3)', symbol: '\u00A3' },
  { value: 'KES', label: 'KES (KSh)', symbol: 'KSh' },
  { value: 'TZS', label: 'TZS (TSh)', symbol: 'TSh' },
  { value: 'UGX', label: 'UGX (USh)', symbol: 'USh' },
  { value: 'NGN', label: 'NGN (\u20A6)', symbol: '\u20A6' },
  { value: 'ZAR', label: 'ZAR (R)', symbol: 'R' },
  { value: 'AED', label: 'AED (AED)', symbol: 'AED' },
  { value: 'INR', label: 'INR (\u20B9)', symbol: '\u20B9' },
] as const

export const TIMEZONE_OPTIONS = [
  { value: 'Africa/Kampala', label: 'Uganda Time (EAT)' },
  { value: 'UTC', label: 'UTC' },
  { value: 'Africa/Nairobi', label: 'East Africa Time (EAT)' },
  { value: 'Africa/Lagos', label: 'West Africa Time (WAT)' },
  { value: 'Africa/Johannesburg', label: 'South Africa Standard Time' },
  { value: 'Africa/Cairo', label: 'Eastern European Time (EET)' },
  { value: 'Europe/London', label: 'Greenwich Mean Time (GMT)' },
  { value: 'Europe/Paris', label: 'Central European Time (CET)' },
  { value: 'Asia/Dubai', label: 'Gulf Standard Time (GST)' },
  { value: 'Asia/Kolkata', label: 'India Standard Time (IST)' },
  { value: 'America/New_York', label: 'Eastern Time (ET)' },
  { value: 'America/Los_Angeles', label: 'Pacific Time (PT)' },
] as const

export const LANGUAGE_OPTIONS = [
  { value: 'en', label: 'English' },
  { value: 'sw', label: 'Swahili' },
  { value: 'fr', label: 'French' },
  { value: 'ar', label: 'Arabic' },
  { value: 'es', label: 'Spanish' },
  { value: 'hi', label: 'Hindi' },
] as const