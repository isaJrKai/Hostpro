'use client'

import Link from 'next/link'
import { Building2, UserCheck, Smartphone, Compass } from 'lucide-react'

interface EntryScreenProps {
  onSelectIdentity: (identity: 'business-signin' | 'business-register' | 'staff' | 'customer') => void
}

export function EntryScreen({ onSelectIdentity }: EntryScreenProps) {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Logo area */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 pb-8">
        {/* Brand mark */}
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-foreground text-background mb-6">
          <Building2 className="h-8 w-8" strokeWidth={1.5} />
        </div>

        {/* Brand name */}
        <h1 className="text-2xl font-semibold tracking-tight text-foreground mb-1">
          HostPro
        </h1>
        <p className="text-sm text-muted-foreground mb-12">
          Hospitality Operating System
        </p>

        <Link href="/discover" className="mb-8 inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary">
          <Compass className="h-4 w-4" /> Explore hotels, restaurants and bars <span aria-hidden="true">↗</span>
        </Link>

        {/* Three identity cards */}
        <div className="w-full max-w-sm space-y-3">
          <IdentityCard
            icon={<Building2 className="h-5 w-5" strokeWidth={1.5} />}
            title="Business"
            description="Manage your hospitality business"
            actions={
              <div className="flex gap-2 mt-4">
                <button
                  onClick={() => onSelectIdentity('business-signin')}
                  className="flex-1 h-11 rounded-lg bg-foreground text-background text-sm font-medium transition-colors hover:bg-foreground/90"
                >
                  Sign In
                </button>
                <button
                  onClick={() => onSelectIdentity('business-register')}
                  className="flex-1 h-11 rounded-lg border border-border text-sm font-medium transition-colors hover:bg-accent"
                >
                  Create Business
                </button>
              </div>
            }
          />

          <IdentityCard
            icon={<UserCheck className="h-5 w-5" strokeWidth={1.5} />}
            title="Staff"
            description="Access your assigned workspace"
            actions={
              <button
                onClick={() => onSelectIdentity('staff')}
                className="w-full h-11 mt-4 rounded-lg border border-border text-sm font-medium transition-colors hover:bg-accent"
              >
                Sign In
              </button>
            }
          />

          <IdentityCard
            icon={<Smartphone className="h-5 w-5" strokeWidth={1.5} />}
            title="Customer"
            description="Browse menus, order, reserve and pay"
            actions={
              <button
                onClick={() => onSelectIdentity('customer')}
                className="w-full h-11 mt-4 rounded-lg border border-border text-sm font-medium transition-colors hover:bg-accent"
              >
                Continue
              </button>
            }
          />
        </div>
      </div>

      {/* Footer */}
      <div className="px-6 py-4 text-center">
        <p className="text-xs text-muted-foreground">
          HostPro — Hospitality Operating System
        </p>
      </div>
    </div>
  )
}

function IdentityCard({
  icon,
  title,
  description,
  actions,
}: {
  icon: React.ReactNode
  title: string
  description: string
  actions: React.ReactNode
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 transition-colors hover:border-foreground/20">
      <div className="flex items-start gap-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent text-foreground">
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          <p className="text-sm text-muted-foreground mt-0.5">{description}</p>
        </div>
      </div>
      {actions}
    </div>
  )
}