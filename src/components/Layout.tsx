import React from 'react'
import { useIsMobile } from '@/hooks/use-mobile'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { CompanySwitcher } from '@/components/CompanySwitcher'

export interface NavItem {
  id: string
  label: string
  icon: React.ComponentType<{ className?: string }>
}

interface LayoutProps {
  view?: string
  setView?: (view: string) => void
  navItems?: NavItem[]
  mobileMenuOpen?: boolean
  setMobileMenuOpen?: (open: boolean) => void
  mobileDrawerOpen?: boolean
  setMobileDrawerOpen?: (open: boolean) => void
  navHeader?: React.ReactNode
  navFooter?: React.ReactNode
  children?: React.ReactNode
}

/* Layout do ERP: barra lateral com navegação por módulos (desktop),
   gaveta deslizante no mobile. Quando usado sem props, cai no comportamento
   simples deOutlet do template. */
const Layout: React.FC<LayoutProps> = ({
  view,
  setView,
  navItems,
  _mobileMenuOpen,
  setMobileMenuOpen,
  mobileDrawerOpen,
  setMobileDrawerOpen,
  navHeader,
  navFooter,
  children,
}) => {
  const isMobile = useIsMobile()

  if (!navItems) {
    return <main className="flex flex-col min-h-dvh">{children}</main>
  }

  const nav = (
    <nav aria-label="Navegação principal" className="flex flex-col gap-1 px-2">
      {navItems.map((item) => {
        const Icon = item.icon
        const active = view === item.id
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setView?.(item.id)}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              active
                ? 'bg-primary/10 text-primary'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{item.label}</span>
          </button>
        )
      })}
    </nav>
  )

  const sidebarBody = (
    <div className="flex h-full flex-col">
      <div className="shrink-0 border-b">{navHeader}</div>
      <div className="flex-1 overflow-y-auto py-3">{nav}</div>
      <div className="shrink-0 border-t">{navFooter}</div>
    </div>
  )

  return (
    <div className="flex min-h-dvh bg-background">
      {/* Barra lateral fixa (desktop) */}
      {!isMobile && (
        <aside className="sticky top-0 h-dvh w-60 shrink-0 border-r bg-sidebar">
          {sidebarBody}
        </aside>
      )}

      {/* Gaveta de navegação (mobile) */}
      {isMobile && (
        <Sheet open={mobileDrawerOpen ?? false} onOpenChange={setMobileDrawerOpen}>
          <SheetContent side="left" className="w-64 p-0">
            <SheetHeader className="sr-only">
              <SheetTitle>Menu de navegação</SheetTitle>
            </SheetHeader>
            {sidebarBody}
          </SheetContent>
        </Sheet>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barra superior (mobile): botão de menu + título da seção */}
        {isMobile && (
          <header className="sticky top-0 z-20 flex h-12 items-center gap-2 border-b bg-background px-3">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Abrir menu de navegação"
              onClick={() => {
                setMobileDrawerOpen?.(true)
                setMobileMenuOpen?.(true)
              }}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <line x1="4" x2="20" y1="6" y2="6" />
                <line x1="4" x2="20" y1="12" y2="12" />
                <line x1="4" x2="20" y1="18" y2="18" />
              </svg>
            </Button>
            <span className="text-sm font-semibold truncate">
              {navItems.find((i) => i.id === view)?.label}
            </span>
            <div className="ml-auto">
              <CompanySwitcher variant="mobile" />
            </div>
          </header>
        )}

        <main className="flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  )
}

export default Layout
