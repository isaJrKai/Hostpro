'use client'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useOnboardingStore } from '@/store/onboarding'
import { MapPin, Phone, Mail, Building } from 'lucide-react'

export function StepLocation() {
  const {
    locationName,
    setLocationName,
    locationAddress,
    setLocationAddress,
    locationPhone,
    setLocationPhone,
    locationEmail,
    setLocationEmail,
  } = useOnboardingStore()

  return (
    <div className="space-y-8">
      <div className="text-center space-y-2">
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
          My Business Location
        </h2>
        <p className="text-muted-foreground text-sm sm:text-base">
          Where is your primary location?
        </p>
      </div>

      <div className="max-w-md mx-auto space-y-5">
        <div className="space-y-2">
          <Label htmlFor="locationName">Location Name</Label>
          <div className="relative">
            <Building className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              id="locationName"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              placeholder="e.g. Downtown Branch"
              className="pl-10"
              autoComplete="organization-title"
              required
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="locationAddress">Address <span className="text-muted-foreground font-normal">(optional)</span></Label>
          <div className="relative">
            <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              id="locationAddress"
              value={locationAddress}
              onChange={(e) => setLocationAddress(e.target.value)}
              placeholder="e.g. 123 Main Street, Nairobi"
              className="pl-10"
              autoComplete="street-address"
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="locationPhone">Phone <span className="text-muted-foreground font-normal">(optional)</span></Label>
          <div className="relative">
            <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              id="locationPhone"
              value={locationPhone}
              onChange={(e) => setLocationPhone(e.target.value)}
              placeholder="e.g. +254 700 123 456"
              className="pl-10"
              type="tel"
              autoComplete="tel"
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="locationEmail">Email <span className="text-muted-foreground font-normal">(optional)</span></Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              id="locationEmail"
              value={locationEmail}
              onChange={(e) => setLocationEmail(e.target.value)}
              placeholder="e.g. info@mybusiness.com"
              className="pl-10"
              type="email"
              autoComplete="email"
            />
          </div>
        </div>
      </div>
    </div>
  )
}