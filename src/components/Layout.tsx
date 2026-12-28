import React from 'react'
import { useIsMobile } from '@/hooks/use-mobile'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { useAppTheme } from '@/contexts/ThemeContext'
import {
  ArrowLeft,
  ChevronRight,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PawPrint,
  Sun,
} from 'lucide-react'

export interface NavItem {
  id: string
  label: string
  icon: React.ComponentType<{ className?: string }>
}

interface LayoutProps {
  view?: string
  setView?: (view: string) => void
  navItems?: NavItem[]
  setMobileMenuOpen?: (open: boolean) => void
  mobileDrawerOpen?: boolean
  setMobileDrawerOpen?: (open: boolean) => void
  toolbar?: React.ReactNode
  navigationLocked?: boolean
  navHeader?: React.ReactNode
  navFooter?: React.ReactNode
  children?: React.ReactNode
}

const clinical = new Set([
  'atendimento-clinico',
  'painel-profissional',
  'prontuario-clinico',
  'internacao',
])
const management = new Set([
  'equipe',
  'servicos',
  'meu-bichu',
  'compras',
  'contratos',
  'crm',
  'bi',
  'rh',
  'gestao-acessos',
  'comercial',
])
const groupFor = (id: string) =>
  clinical.has(id)
    ? 'Clínica'
    : management.has(id)
      ? 'Gestão'
      : id.startsWith('petshop-')
        ? 'Varejo'
        : ''

const Layout: React.FC<LayoutProps> = ({
  view,
  setView,
  navItems,
  setMobileMenuOpen,
  mobileDrawerOpen,
  setMobileDrawerOpen,
  toolbar,
  navigationLocked,
  navHeader,
  navFooter,
  children,
}) => {
  const isMobile = useIsMobile()
  const { theme, toggleTheme } = useAppTheme()
  const [collapsed, setCollapsed] = React.useState(false)
  const [groups, setGroups] = React.useState<Record<string, boolean>>({})
  const [previous, setPrevious] = React.useState<string[]>([])
  const prior = React.useRef(view)
  const goingBack = React.useRef(false)
  React.useEffect(() => {
    if (prior.current === view) return
    const old = prior.current
    prior.current = view
    if (goingBack.current) {
      goingBack.current = false
      return
    }
    if (old) setPrevious((history) => [...history.slice(-19), old])
    if (view) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [view])

  if (!navItems) return <main className="flex flex-col min-h-dvh">{children}</main>
  const compact = collapsed && !isMobile
  const select = (id: string) => {
    setView?.(id)
    setMobileDrawerOpen?.(false)
  }
  const unique = navItems.filter((item, i) => navItems.findIndex((x) => x.id === item.id) === i)
  const backIndex = previous.findLastIndex(
    (id) => id !== view && unique.some((item) => item.id === id),
  )
  const renderItem = (item: NavItem) => {
    const Icon = item.icon
    return (
      <button
        type="button"
        disabled={navigationLocked}
        key={item.id}
        data-clinical={clinical.has(item.id) || undefined}
        aria-label={item.label}
        title={compact ? item.label : undefined}
        onClick={() => select(item.id)}
        aria-current={view === item.id ? 'page' : undefined}
        className={cn(
          'erp-nav-item flex items-center gap-3 min-h-10 rounded-lg px-3 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          compact && 'justify-center px-0',
          view === item.id
            ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
            : 'text-muted-foreground hover:bg-accent hover:text-foreground',
        )}
      >
        <Icon className="h-[18px] w-[18px] shrink-0" />
        {!compact && <span className="truncate">{item.label}</span>}
      </button>
    )
  }
  const nav = (
    <nav aria-label="Navegação principal" className="flex flex-col gap-1.5 px-2">
      {unique.filter((i) => !groupFor(i.id) && i.id !== 'configuracoes').map(renderItem)}
      {['Clínica', 'Varejo', 'Gestão'].map((group) => {
        const members = unique.filter((i) => groupFor(i.id) === group)
        if (!members.length) return null
        if (compact) return <React.Fragment key={group}>{members.map(renderItem)}</React.Fragment>
        const open = groups[group] ?? true
        return (
          <div key={group} className="mt-2">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setGroups((old) => ({ ...old, [group]: !open }))}
              className="erp-nav-item flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              {group}
              <ChevronRight
                className={cn(
                  'h-4 w-4 transition-transform motion-reduce:transition-none',
                  open && 'rotate-90',
                )}
              />
            </button>
            <div
              className={cn(
                'erp-group grid transition-[grid-template-rows,opacity] duration-200',
                open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
              )}
              inert={!open}
            >
              <div className="overflow-hidden flex flex-col gap-1 pl-2">
                {members.map(renderItem)}
              </div>
            </div>
          </div>
        )
      })}
      {unique.filter((i) => i.id === 'configuracoes').map(renderItem)}
    </nav>
  )

  const sidebarBody = (
    <div className="flex h-full flex-col">
      <div className={cn('flex items-center gap-2 px-4 pt-5 pb-2', compact && 'flex-col px-1')}>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
          <PawPrint className="h-5 w-5" />
        </span>
        {!compact && <span className="text-base font-bold tracking-tight">Meu Bichu Work</span>}
        {!isMobile && (
          <Button
            variant="ghost"
            size="icon"
            className={cn('h-8 w-8', !compact && 'ml-auto')}
            aria-label={compact ? 'Expandir menu' : 'Recolher menu'}
            onClick={() => setCollapsed(!collapsed)}
          >
            {compact ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>
        )}
      </div>
      {!compact && <div className="shrink-0">{navHeader}</div>}
      <div className="flex-1 overflow-y-auto py-4 erp-sidebar">{nav}</div>
      {!compact && <div className="shrink-0">{navFooter}</div>}
    </div>
  )

  return (
    <div className="flex min-h-dvh bg-background">
      {!isMobile && (
        <aside
          className={cn(
            'erp-sidebar sticky top-0 h-dvh shrink-0 bg-sidebar text-sidebar-foreground transition-[width] duration-200',
            compact ? 'w-[68px]' : 'w-60',
          )}
        >
          {sidebarBody}
        </aside>
      )}
      {isMobile && (
        <Sheet open={mobileDrawerOpen ?? false} onOpenChange={setMobileDrawerOpen}>
          <SheetContent side="left" className="w-64 p-0 bg-sidebar">
            <SheetHeader className="sr-only">
              <SheetTitle>Menu de navegação</SheetTitle>
            </SheetHeader>
            {sidebarBody}
          </SheetContent>
        </Sheet>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-16 items-center gap-2 px-4 md:px-7 py-2 bg-background">
          {isMobile && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Abrir menu de navegação"
              onClick={() => {
                setMobileDrawerOpen?.(true)
                setMobileMenuOpen?.(true)
              }}
            >
              <Menu />
            </Button>
          )}
          {backIndex >= 0 && (
            <Button
              variant="ghost"
              size="sm"
              disabled={navigationLocked}
              aria-label="Voltar"
              onClick={() => {
                goingBack.current = true
                setView?.(previous[backIndex])
                setPrevious(previous.slice(0, backIndex))
              }}
            >
              <ArrowLeft /> <span className="hidden sm:inline">Voltar</span>
            </Button>
          )}
          <span className="hidden lg:block text-xs text-muted-foreground truncate">
            {unique.find((i) => i.id === view)?.label}
          </span>
          <div className="ml-auto flex flex-1 justify-end items-center gap-1.5 min-w-0">
            {toolbar}
            <Button
              variant="secondary"
              size={isMobile ? 'icon' : 'sm'}
              className="shrink-0"
              aria-label={theme === 'carbon-grid' ? 'Modo claro' : 'Modo escuro'}
              onClick={toggleTheme}
            >
              {theme === 'carbon-grid' ? <Sun /> : <Moon />}
              <span className="hidden sm:inline">
                {theme === 'carbon-grid' ? 'Modo claro' : 'Modo escuro'}
              </span>
            </Button>
          </div>
        </header>
        <main className="erp-page flex-1 min-w-0 px-4 pb-8 md:px-7 md:pb-10">{children}</main>
      </div>
    </div>
  )
}
export default Layout
