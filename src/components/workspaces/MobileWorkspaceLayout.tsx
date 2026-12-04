'use client'

import React, { type ReactNode } from 'react'
import { useNavigation, type Page } from '@/store/navigation'
import { useAuth } from '@/store/auth'
import { cn } from '@/lib/utils'
import { LogOut } from 'lucide-react'

interface TabDef {
  page: Page
  label: string
  icon: React.ElementType
}

interface MobileWorkspaceLayoutProps {
  tabs: TabDef[]
  children: ReactNode
  title?: string
  headerRight?: ReactNode
}

export function MobileWorkspaceLayout({ tabs, children, title, headerRight }: MobileWorkspaceLayoutProps) {
  const { currentPage, setCurrentPage } = useNavigation()
  const { session, logout } = useAuth()

  // Set initial page to first tab if current page isn't in tabs
  React.useEffect(() => {
    if (!tabs.some((t) => t.page === currentPage)) {
      setCurrentPage(tabs[0].page)
    }
  }, [tabs, currentPage, setCurrentPage])

  const activeTab = tabs.find((t) => t.page === currentPage) || tabs[0]

  return (
    <div className="h-dvh flex flex-col bg-background">
      {/* Header */}
      <header className="flex-shrink-0 flex h-14 items-center gap-3 border-b border-white/35 bg-background/90 backdrop-blur-md px-4 dark:border-white/10">
        <div className="flex-1 min-w-0">
          <h1 className="text-base font-semibold truncate">
            {title || activeTab.label}
          </h1>
          {session && (
            <p className="text-xs text-muted-foreground truncate">
              {session.name}
            </p>
          )}
        </div>
        {headerRight}
        <button
          onClick={logout}
          className="h-9 w-9 flex items-center justify-center rounded-lg hover:bg-accent transition-colors text-muted-foreground hover:text-foreground"
          title="Sign out"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </header>

      {/* Content */}
      <main className="flex-1 overflow-auto">
        {children}
      </main>

      {/* Bottom tabs */}
      <nav className="flex-shrink-0 border-t border-white/35 bg-background/92 backdrop-blur-md safe-area-bottom dark:border-white/10">
        <div className="flex">
          {tabs.map((tab) => {
            const Icon = tab.icon
            const isActive = currentPage === tab.page
            return (
              <button
                key={tab.page}
                onClick={() => setCurrentPage(tab.page)}
                className={cn(
                  'flex-1 flex flex-col items-center justify-center gap-0.5 py-2.5 px-1 transition-colors min-h-[56px]',
                  isActive ? 'text-foreground' : 'text-muted-foreground hover:text-foreground/80'
                )}
              >
                <Icon className={cn('h-5 w-5', isActive && 'stroke-[2]')} strokeWidth={isActive ? 2.5 : 1.5} />
                <span className={cn('text-[10px] leading-tight', isActive && 'font-medium')}>{tab.label}</span>
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}