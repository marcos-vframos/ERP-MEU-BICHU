import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { Session } from '@supabase/supabase-js'
import { useSearchParams } from 'react-router-dom'
import Layout from '@/components/Layout'
import { workAreas, navItemById, type WorkArea } from '@/lib/navCatalog'
import { loadFinance, financeRoles } from '@/services/finance/financeApi'
import {
  PawPrint,
  ShieldCheck,
  Moon,
  Sun,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  LogOut,
  RefreshCw,
  Search,
} from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { useAppTheme } from '@/contexts/ThemeContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { AgendaWeekGrid } from '@/components/agenda/AgendaWeekGrid'
import { AccountMfa } from '@/components/AccountMfa'
import { loadStock, stockReadRoles } from '@/services/stock/stockApi'
import { QuickRegistration } from '@/components/agenda/QuickRegistration'
import { GRID_START, GRID_END, slotToMinutes } from '@/components/agenda/agendaGridLayout'
import { buildHomologAgendaApi } from '@/services/agenda/agendaMode'
import {
  loadAuthorizedUnits,
  loadUnitCatalog,
  type HomologUnit,
  type HomologCatalog,
} from '@/services/agenda/homologCatalog'
import { prepareBookingIntent, type BookingIntent } from '@/services/agenda/bookingIntent'
import type {
  AgendamentoV1,
  AgendamentoAcaoV1,
  SlotV1,
  CriarAgendamentoPayloadV1,
} from '@/services/agenda/types'
import { AGENDA_CONFLICT_MESSAGE } from '@/services/agenda/agendaApi'

// Os módulos funcionais só são baixados após a navegação e o acesso autorizado.
const PosWorkspace = lazy(() =>
  import('@/components/pdv/PosWorkspace').then((m) => ({ default: m.PosWorkspace })),
)
const BusinessReport = lazy(() =>
  import('@/components/BusinessReport').then((m) => ({ default: m.BusinessReport })),
)
const FinanceWorkspace = lazy(() =>
  import('@/components/finance/FinanceWorkspace').then((m) => ({ default: m.FinanceWorkspace })),
)
const ClinicalWorkspace = lazy(() =>
  import('@/components/clinical/ClinicalWorkspace').then((m) => ({ default: m.ClinicalWorkspace })),
)
const PurchaseWorkspace = lazy(() =>
  import('@/components/purchase/PurchaseWorkspace').then((m) => ({ default: m.PurchaseWorkspace })),
)
const CrmWorkspace = lazy(() =>
  import('@/components/crm/CrmWorkspace').then((m) => ({ default: m.CrmWorkspace })),
)
const StockWorkspace = lazy(() =>
  import('@/components/stock/StockWorkspace').then((m) => ({ default: m.StockWorkspace })),
)
const RegistryDirectory = lazy(() =>
  import('@/components/agenda/RegistryDirectory').then((m) => ({ default: m.RegistryDirectory })),
)
const StaffDirectory = lazy(() =>
  import('@/components/agenda/StaffDirectory').then((m) => ({ default: m.StaffDirectory })),
)
const ServiceCatalogDirectory = lazy(() =>
  import('@/components/agenda/ServiceCatalogDirectory').then((m) => ({
    default: m.ServiceCatalogDirectory,
  })),
)

class AreaLoadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="space-y-3 rounded-xl bg-card p-4">
        <p>
          Não foi possível abrir esta área. Confira a conexão e recarregue para tentar novamente.
        </p>
        <p className="text-sm text-muted-foreground">
          Se havia uma operação em andamento, confira o registro antes de repetir.
        </p>
        <Button variant="secondary" onClick={() => window.location.reload()}>
          Recarregar ERP
        </Button>
      </div>
    )
  }
}

const normalizeSearch = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('pt-BR')
const matchesSearch = (query: string, ...values: string[]) =>
  values.some((value) => normalizeSearch(value).includes(normalizeSearch(query)))

const validAgendaWindow = (time: string, duration: number) => {
  const start = slotToMinutes(time)
  return (
    Number.isInteger(duration) &&
    duration >= 1 &&
    duration <= 600 &&
    start >= GRID_START &&
    start + duration <= GRID_END
  )
}

const localDate = (date: Date) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
const unitToday = (tz: string) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
function getWeek(day: string) {
  const date = new Date(day + 'T12:00:00'),
    sunday = new Date(date)
  sunday.setDate(date.getDate() - date.getDay())
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(sunday)
    d.setDate(d.getDate() + i)
    return localDate(d)
  })
}
const colors: Record<string, string> = {
  banho: 'bg-blue-500',
  tosa: 'bg-rose-500',
  banho_e_tosa: 'bg-purple-500',
  consulta: 'bg-emerald-500',
  retorno: 'bg-teal-500',
  cirurgia: 'bg-orange-500',
  daycare: 'bg-amber-500',
  hospedagem: 'bg-cyan-500',
}
const statusLabels: Record<string, string> = {
  confirmed: 'Confirmado',
  in_progress: 'Em atendimento',
  completed: 'Concluído',
  cancelled: 'Cancelado',
  no_show: 'Falta',
  rescheduled: 'Reagendado',
}
const selectClass = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm'
const errorText = (err: unknown) =>
  err instanceof Error ? err.message : 'Operação indisponível. Tente novamente.'
function ErrorNotice({ message }: { message: string }) {
  return message ? (
    <p
      role="alert"
      className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
    >
      {message}
    </p>
  ) : null
}

export function WorkView() {
  const { theme, toggleTheme } = useAppTheme()
  const [session, setSession] = useState<Session | null>(null)
  const [mfaOpen, setMfaOpen] = useState(false)
  const [accessRevision, setAccessRevision] = useState(0)
  const [initializing, setInitializing] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let mounted = true
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_evt, next) => {
      if (mounted) {
        setSession(next)
        if (!next) setMfaOpen(false)
        setInitializing(false)
      }
    })
    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])
  async function login(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })
      if (authError) setError('Não foi possível entrar. Confira suas credenciais.')
    } catch {
      setError('Falha de conexão com a autenticação.')
    } finally {
      setPassword('')
      setBusy(false)
    }
  }
  async function logout() {
    setBusy(true)
    setError('')
    try {
      const { error: e } = await supabase.auth.signOut({ scope: 'local' })
      if (e) throw e
      setSession(null)
    } catch {
      setError('Não foi possível encerrar a sessão. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }
  if (session && !initializing)
    return (
      <AuthorizedWork
        key={session.user.id + ':' + accessRevision}
        userId={session.user.id}
        email={session.user.email ?? ''}
        onLogout={() => void logout()}
        loggingOut={busy}
        sessionError={error}
        onVerified={() => {
          setMfaOpen(false)
          setAccessRevision((r) => r + 1)
        }}
        mfaOpen={mfaOpen}
        toggleMfa={() => setMfaOpen((open) => !open)}
      />
    )
  return (
    <main className="erp-page min-h-dvh bg-background text-foreground p-4 sm:p-6">
      <div className="mx-auto max-w-[1440px]">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-foreground">
              <PawPrint className="size-5" />
            </span>
            <h1 className="text-lg font-semibold tracking-tight">Meu Bichu Work</h1>
          </div>
          <Button variant="secondary" size="sm" onClick={toggleTheme}>
            {theme === 'carbon-grid' ? 'Modo claro' : 'Modo escuro'}
          </Button>
        </header>
        {initializing ? (
          <p role="status" className="mt-10 text-center">
            Verificando sessão...
          </p>
        ) : (
          <Card className="erp-reveal mx-auto mt-[12vh] max-w-md border-none rounded-2xl shadow-sm">
            <CardHeader>
              <CardTitle>Entrar no ERP</CardTitle>
              <p className="text-sm text-muted-foreground">
                Acesse sua empresa com o e-mail cadastrado.
              </p>
              <ErrorNotice message={error} />
            </CardHeader>
            <CardContent>
              <form onSubmit={login} className="space-y-4">
                <div className="space-y-1">
                  <Label htmlFor="homolog-email">E-mail</Label>
                  <Input
                    id="homolog-email"
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="homolog-password">Senha</Label>
                  <Input
                    id="homolog-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                <Button className="w-full" disabled={busy} type="submit">
                  {busy ? 'Entrando...' : 'Entrar'}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </main>
  )
}
type WorkProps = {
  userId: string
  email: string
  onLogout: () => void
  loggingOut: boolean
  sessionError: string
  mfaOpen: boolean
  toggleMfa: () => void
  onVerified: () => void
}
const roleLabels: Record<string, string> = {
  owner: 'Proprietário',
  admin: 'Administrador',
  manager: 'Gerente',
  reception: 'Recepção',
  finance: 'Financeiro',
  vet: 'Veterinário',
  vet_assistant: 'Auxiliar veterinário',
  buyer: 'Comprador',
  stockkeeper: 'Estoquista',
  bather: 'Banhista',
  groomer: 'Tosador',
  attendant: 'Atendente',
  cashier: 'Caixa',
  trainer: 'Adestrador',
  monitor: 'Monitor',
  caregiver: 'Cuidador',
  delivery: 'Entregador',
  driver: 'Motorista',
}
const canSchedule = (unit: HomologUnit) =>
  unit.roles.some((role) => ['owner', 'admin', 'manager', 'reception'].includes(role))
const areas = Object.keys(workAreas) as WorkArea[]
function AuthorizedWork({
  userId,
  email,
  onLogout,
  loggingOut,
  sessionError,
  mfaOpen,
  toggleMfa,
  onVerified,
}: WorkProps) {
  const { theme, toggleTheme } = useAppTheme()
  const [units, setUnits] = useState<HomologUnit[]>([])
  const [unitId, setUnitId] = useState('')
  const [params, setParams] = useSearchParams()
  const [mobile, setMobile] = useState(false)
  const requested = areas.find((area) => area === params.get('area')) ?? 'inicio'
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void loadAuthorizedUnits(userId)
      .then((items) => {
        if (active) {
          setUnits(items)
          setUnitId((items.find((item) => item.roles.includes('owner')) ?? items[0])?.id ?? '')
        }
      })
      .catch((e) => {
        if (active) setError(errorText(e))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [userId])
  const unit = units.find((u) => u.id === unitId)
  const [registryBusy, setRegistryBusy] = useState(false)
  const mfa = mfaOpen && <AccountMfa key={userId} onVerified={onVerified} />
  const account = (
    <>
      <Button
        variant="ghost"
        size="icon"
        title="Autenticação em duas etapas"
        aria-label="Autenticação em duas etapas"
        aria-expanded={mfaOpen}
        disabled={registryBusy || loggingOut}
        onClick={toggleMfa}
      >
        <ShieldCheck />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        title="Sair"
        aria-label="Sair"
        disabled={registryBusy || loggingOut}
        onClick={onLogout}
      >
        <LogOut />
      </Button>
    </>
  )
  if (!unit)
    return (
      <main className="mx-auto max-w-lg space-y-5 p-5 sm:pt-16">
        <header className="flex items-center gap-1">
          <PawPrint className="size-5 text-primary" />
          <h1 className="mr-auto text-lg font-semibold">Meu Bichu Work</h1>
          <Button
            variant="ghost"
            size="icon"
            aria-label={theme === 'carbon-grid' ? 'Modo claro' : 'Modo escuro'}
            onClick={toggleTheme}
          >
            {theme === 'carbon-grid' ? <Sun /> : <Moon />}
          </Button>
        </header>
        <p className="break-all text-sm text-muted-foreground">{email}</p>
        <ErrorNotice message={sessionError || error} />
        {loading ? (
          <p role="status">Carregando unidades autorizadas...</p>
        ) : error ? (
          <Button onClick={() => window.location.reload()}>Tentar novamente</Button>
        ) : (
          <p>
            Nenhuma unidade autorizada nesta sessão. Para acessar sua empresa, confirme a
            autenticação em duas etapas.
          </p>
        )}
        <div className="flex gap-2 flex-wrap">
          <Button onClick={toggleMfa} aria-expanded={mfaOpen}>
            <ShieldCheck />
            Autenticação em duas etapas
          </Button>
          <Button variant="secondary" disabled={loggingOut} onClick={onLogout}>
            Sair
          </Button>
        </div>
        {mfa}
      </main>
    )

  const management = unit.roles.some((r) => ['owner', 'admin', 'manager'].includes(r))
  const scheduling = canSchedule(unit)
  const readSchedule =
    scheduling ||
    unit.roles.some((r) =>
      [
        'vet',
        'vet_assistant',
        'bather',
        'groomer',
        'trainer',
        'monitor',
        'caregiver',
        'delivery',
        'driver',
      ].includes(r),
    )
  const allowed: Record<WorkArea, boolean> = {
    inicio: true,
    agenda: readSchedule,
    atendimento: readSchedule,
    cadastro: scheduling,
    equipe: management,
    servicos: management,
    crm: management,
    pdv: management,
    configuracoes: true,
    clinica: unit.roles.some((r) => r === 'vet' || r === 'vet_assistant'),
    compras: management || unit.roles.some((r) => ['stockkeeper', 'buyer', 'finance'].includes(r)),
    estoque: unit.roles.some((r) => stockReadRoles.includes(r)),
    bi: management,
    financeiro: unit.roles.some((r) => financeRoles.includes(r)),
  }
  const section = allowed[requested] ? requested : 'inicio'
  const items = areas
    .filter((id) => allowed[id])
    .map((id) => ({
      id: workAreas[id].item,
      label: workAreas[id].label,
      icon: navItemById(workAreas[id].item)?.icon ?? PawPrint,
    }))
  const open = (id: WorkArea) => {
    if (!registryBusy && allowed[id])
      setParams(id === 'inicio' ? {} : { area: id }, { replace: true })
  }
  const denied: Partial<Record<WorkArea, string>> = {
    compras: 'Área de compras restrita aos perfis autorizados desta unidade.',
    estoque: 'Estoque restrito aos perfis autorizados desta unidade.',
    clinica: 'Área clínica restrita ao perfil Veterinário ou Auxiliar autorizado.',
    crm: 'CRM restrito aos perfis administrativos autorizados desta unidade.',
    pdv: 'Ponto de venda restrito à gestão da unidade.',
    financeiro: 'Financeiro restrito aos perfis autorizados desta unidade.',
  }
  const common = {
    unitId: unit.id,
    actorId: userId,
    timezone: unit.timezone,
    onBusyChange: setRegistryBusy,
  }
  const profiles = 'Perfis autorizados: ' + unit.roles.map((r) => roleLabels[r] ?? r).join(', ')
  return (
    <Layout
      key={unit.id}
      view={workAreas[section].item}
      navItems={items}
      navigationLocked={registryBusy}
      mobileDrawerOpen={mobile}
      setMobileDrawerOpen={setMobile}
      setView={(item) => {
        const area = areas.find((id) => workAreas[id].item === item)
        if (area) open(area)
      }}
      navHeader={
        <div className="px-4 pt-3 text-sm [overflow-wrap:anywhere]">
          <p className="font-semibold">{unit.companyName}</p>
          <p className="text-muted-foreground">{unit.name}</p>
        </div>
      }
      navFooter={
        <div className="px-4 pb-5 text-xs text-muted-foreground [overflow-wrap:anywhere]">
          {email}
          <p className="mt-1">{unit.roles.map((r) => roleLabels[r] ?? r).join(', ')}</p>
        </div>
      }
      toolbar={
        <>
          <select
            aria-label="Empresa e unidade"
            title={unit.companyName + ' — ' + unit.name}
            className="h-10 min-w-0 max-w-sm flex-1 truncate rounded-xl bg-muted px-2 text-sm font-medium"
            value={unitId}
            disabled={registryBusy}
            onChange={(e) => {
              setUnitId(e.target.value)
              setParams({}, { replace: true })
              setMobile(false)
            }}
          >
            {units.map((u) => (
              <option value={u.id} key={u.id}>
                {u.companyName} — {u.name}
              </option>
            ))}
          </select>
          {account}
        </>
      }
    >
      <div className="space-y-4 pt-2">
        <p className="sr-only">{profiles}</p>
        <ErrorNotice message={sessionError} />
        {mfa}
        {!management && unit.roles.includes('reception') && (
          <p className="text-sm text-muted-foreground">
            Acesso de recepção. Para administrar sua empresa, confirme a autenticação em duas etapas
            e selecione sua unidade.
          </p>
        )}
        {!allowed[requested] && (
          <p role="status" className="rounded-xl bg-muted p-3 text-sm">
            {denied[requested] ?? 'Área restrita aos perfis autorizados desta unidade.'}
          </p>
        )}
        <div key={section} className="erp-reveal min-w-0">
          <AreaLoadBoundary>
            <Suspense
              fallback={
                <p role="status" className="rounded-xl bg-muted p-3 text-sm">
                  Carregando área...
                </p>
              }
            >
              {section === 'inicio' ? (
                <WorkDashboard unit={unit} userId={userId} allowed={allowed} open={open} />
              ) : section === 'agenda' ? (
                <UnitAgenda
                  unit={unit}
                  userId={userId}
                  initialPetId={params.get('animal') ?? undefined}
                  initialServiceId={params.get('procedimento') ?? undefined}
                  initialStaffId={params.get('profissional') ?? undefined}
                />
              ) : section === 'atendimento' ? (
                <DailyQueue unit={unit} userId={userId} />
              ) : section === 'equipe' ? (
                <StaffDirectory
                  unit={unit}
                  onBusyChange={setRegistryBusy}
                  onAgenda={(staffId) => setParams({ area: 'agenda', profissional: staffId })}
                />
              ) : section === 'servicos' ? (
                <ServiceCatalogDirectory
                  unit={unit}
                  onBusyChange={setRegistryBusy}
                  onBook={
                    canSchedule(unit)
                      ? (serviceId) => setParams({ area: 'agenda', procedimento: serviceId })
                      : undefined
                  }
                />
              ) : section === 'clinica' ? (
                <ClinicalWorkspace
                  unit={unit}
                  onBusyChange={setRegistryBusy}
                  initialPetId={params.get('animal') ?? undefined}
                />
              ) : section === 'crm' ? (
                <CrmWorkspace {...common} roles={unit.roles} />
              ) : section === 'estoque' ? (
                <StockWorkspace {...common} />
              ) : section === 'bi' ? (
                <BusinessReport unitId={unit.id} timezone={unit.timezone} />
              ) : section === 'pdv' ? (
                <PosWorkspace {...common} unitName={unit.companyName + ' — ' + unit.name} />
              ) : section === 'financeiro' ? (
                <FinanceWorkspace {...common} />
              ) : section === 'compras' ? (
                <PurchaseWorkspace {...common} roles={unit.roles} />
              ) : section === 'cadastro' ? (
                <RegistryDirectory
                  unit={unit}
                  onBusyChange={setRegistryBusy}
                  onBook={
                    canSchedule(unit)
                      ? (petId) => setParams({ area: 'agenda', animal: petId })
                      : undefined
                  }
                  onHistory={
                    allowed.clinica
                      ? (petId) => setParams({ area: 'clinica', animal: petId })
                      : undefined
                  }
                />
              ) : (
                <section className="max-w-xl space-y-5">
                  <h2 className="text-2xl font-semibold tracking-tight">Configurações</h2>
                  <div className="space-y-2 rounded-xl bg-card p-5 text-sm [overflow-wrap:anywhere]">
                    <h3 className="font-semibold">{unit.companyName}</h3>
                    <p>
                      {unit.name} · {unit.timezone}
                    </p>
                    <p>{email}</p>
                    <p>{profiles}</p>
                  </div>
                  <Button variant="secondary" onClick={toggleTheme}>
                    {theme === 'carbon-grid' ? 'Ativar tema claro' : 'Ativar tema escuro'}
                  </Button>
                  <div>
                    <Button onClick={toggleMfa}>
                      {mfaOpen ? 'Fechar autenticação' : 'Gerenciar autenticação em duas etapas'}
                    </Button>
                  </div>
                  <Button variant="ghost" disabled={loggingOut} onClick={onLogout}>
                    Encerrar sessão
                  </Button>
                </section>
              )}
            </Suspense>
          </AreaLoadBoundary>
        </div>
      </div>
    </Layout>
  )
}
type DailyProps = { unit: HomologUnit; userId: string }
function useDaily({ unit, userId }: DailyProps, date: string, refresh: number, enabled: boolean) {
  const [rows, setRows] = useState<AgendamentoV1[] | null>(null)
  const [error, setError] = useState('')
  const api = useMemo(() => buildHomologAgendaApi(userId), [userId])
  useEffect(() => {
    if (!enabled) return
    let live = true
    setRows(null)
    setError('')
    void api
      .listAgendamentos({ companyId: unit.companyId, unitId: unit.id, date })
      .then((r) => {
        if (!live) return
        if (!r.success) throw Error(r.message)
        const data = r.data ?? []
        if (
          data.some(
            (x) => x.companyId !== unit.companyId || x.unitId !== unit.id || x.date !== date,
          )
        )
          throw Error('Resposta divergente da consulta.')
        setRows([...data].sort((a, b) => a.timeSlot.localeCompare(b.timeSlot)))
      })
      .catch(() => {
        if (live)
          setError('Não foi possível consultar os atendimentos. Atualize para tentar novamente.')
      })
    return () => {
      live = false
    }
  }, [unit, api, date, refresh, enabled])
  return { rows, error, api }
}
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
function WorkDashboard({
  unit,
  userId,
  allowed,
  open,
}: DailyProps & { allowed: Record<WorkArea, boolean>; open: (area: WorkArea) => void }) {
  const [refresh, reload] = useState(0)
  const date = unitToday(unit.timezone)
  const { rows, error } = useDaily({ unit, userId }, date, refresh, allowed.agenda)
  const [stock, setStock] = useState<string[]>()
  const [finance, setFinance] = useState<string[]>()
  useEffect(() => {
    let live = true
    setStock(undefined)
    setFinance(undefined)
    if (allowed.estoque)
      void loadStock(unit.id)
        .then((data) => {
          if (live)
            setStock([
              String(
                data.products.filter((p) => p.quantity - p.expiredQuantity < p.minQuantity).length,
              ),
              'Produtos abaixo do mínimo',
              data.lots.filter((l) => l.discountPercent > 0 && l.quantity > 0).length +
                ' lotes próximos do vencimento',
            ])
        })
        .catch(() => {
          if (live) setStock(['Indisponível', 'Consultar estoque'])
        })
    if (allowed.financeiro)
      void loadFinance(unit.id, null)
        .then(({ totals: t }) => {
          if (live)
            setFinance([
              brl.format(t.receivableCents / 100),
              'A receber',
              brl.format(t.payableCents / 100) + ' a pagar',
            ])
        })
        .catch(() => {
          if (live) setFinance(['Indisponível', 'Consultar financeiro'])
        })
    return () => {
      live = false
    }
  }, [allowed.estoque, allowed.financeiro, unit.id, refresh])
  const waiting = rows?.filter((x) =>
    ['confirmed', 'rescheduled', 'in_progress'].includes(x.status),
  )
  const metrics: [WorkArea, string[] | undefined][] = [
    [
      'atendimento',
      error
        ? ['Indisponível', 'Atendimentos']
        : waiting
          ? [
              String(waiting.length),
              'Atendimentos em aberto',
              String(rows?.filter((x) => x.status === 'completed').length) + ' concluídos hoje',
            ]
          : undefined,
    ],
    ['estoque', stock],
    ['financeiro', finance],
  ]
  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Área de Trabalho</h1>
          <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
            {unit.name} ·{' '}
            {new Intl.DateTimeFormat('pt-BR', {
              dateStyle: 'full',
              timeZone: unit.timezone,
            }).format(new Date())}
          </p>
        </div>
        {allowed.pdv && <Button onClick={() => open('pdv')}>Nova venda</Button>}
        <Button variant="secondary" size="sm" onClick={() => reload((r) => r + 1)}>
          <RefreshCw /> Atualizar painel
        </Button>
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        {metrics
          .filter(([id]) => allowed[id])
          .map(([id, data]) => (
            <button
              key={id}
              type="button"
              onClick={() => open(id)}
              className="min-w-0 rounded-2xl bg-card p-5 text-left transition hover:-translate-y-0.5 hover:shadow-md motion-reduce:transform-none"
            >
              <span className="flex items-center justify-between gap-2 text-sm font-medium text-primary">
                {workAreas[id].label}
                <ChevronRight className="size-4" />
              </span>
              <strong className="mt-4 block text-2xl tracking-tight tabular-nums [overflow-wrap:anywhere]">
                {data?.[0] ?? '…'}
              </strong>
              <span className="block text-sm">{data?.[1] ?? 'Consultando…'}</span>
              <span className="mt-1 block text-xs text-muted-foreground">{data?.[2]}</span>
            </button>
          ))}
      </div>
      {allowed.agenda && (
        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Agenda de hoje</h2>
            <Button size="sm" onClick={() => open('agenda')}>
              <CalendarDays /> Abrir agenda
            </Button>
          </div>
          <ErrorNotice message={error} />
          {!error && waiting?.length === 0 && (
            <p className="py-4 text-sm text-muted-foreground">Nenhum atendimento em aberto hoje.</p>
          )}
          {waiting?.slice(0, 5).map((a) => (
            <button
              key={a.id}
              type="button"
              className="flex w-full items-center gap-4 rounded-xl bg-muted/50 p-3 text-left text-sm hover:bg-accent"
              onClick={() => open('atendimento')}
            >
              <strong>{a.timeSlot}</strong>
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                {a.petName} · {a.serviceLabel}
                <span className="block text-muted-foreground">
                  {a.staffName} · {statusLabels[a.status]}
                </span>
              </span>
              <ChevronRight className="size-4" />
            </button>
          ))}
        </section>
      )}
      <section>
        <h2 className="mb-3 text-lg font-semibold">Acesso rápido</h2>
        <div className="flex flex-wrap gap-2">
          {areas
            .filter((id) => allowed[id] && id !== 'inicio')
            .map((id) => {
              const Icon = navItemById(workAreas[id].item)?.icon ?? PawPrint
              return (
                <Button
                  key={id}
                  variant="secondary"
                  aria-label={'Abrir área de ' + workAreas[id].label}
                  onClick={() => open(id)}
                >
                  <Icon />
                  {workAreas[id].label}
                </Button>
              )
            })}
        </div>
      </section>
    </section>
  )
}
function DailyQueue({ unit, userId }: DailyProps) {
  const [date, setDate] = useState(() => unitToday(unit.timezone))
  const [refresh, reload] = useState(0)
  const [search, setSearch] = useState('')
  const [detail, setDetail] = useState<AgendamentoV1 | null>(null)
  const { rows, api, error } = useDaily({ unit, userId }, date, refresh, true)
  const visible = rows?.filter((a) =>
    matchesSearch(search, a.petName, a.staffName, a.tutorName, a.serviceLabel),
  )
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Atendimento</h1>
      <div className="flex flex-wrap gap-2">
        <Input
          type="date"
          aria-label="Data dos atendimentos"
          className="w-40"
          value={date}
          onChange={(e) => {
            if (e.target.value) setDate(e.target.value)
          }}
        />
        <Button variant="secondary" onClick={() => reload((v) => v + 1)}>
          <RefreshCw /> Atualizar
        </Button>
        <Input
          className="min-w-0 sm:max-w-sm"
          type="search"
          placeholder="Buscar tutor, animal, serviço ou profissional"
          aria-label="Buscar atendimento"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <ErrorNotice message={error} />
      {!error && (!visible || !visible.length) && (
        <p role="status">
          {visible ? 'Nenhum atendimento encontrado.' : 'Consultando atendimentos…'}
        </p>
      )}
      {visible?.map((a) => (
        <button
          key={a.id}
          onClick={() => setDetail(a)}
          className="flex w-full flex-wrap items-center gap-3 rounded-xl bg-card p-4 text-left text-sm hover:bg-accent"
        >
          <strong>{a.timeSlot}</strong>
          <span className="min-w-0 flex-[1_1_15rem] [overflow-wrap:anywhere]">
            {a.petName} · {a.tutorName}
            <span className="block text-muted-foreground">
              {a.serviceLabel} · {a.staffName}
            </span>
          </span>
          <span>{statusLabels[a.status]}</span>
          <ChevronRight className="size-4" />
        </button>
      ))}
      {detail && (
        <StatusDialog
          appointment={detail}
          api={api}
          catalog={null}
          canManage={canSchedule(unit)}
          onClose={() => setDetail(null)}
          onSuccess={() => {
            setDetail(null)
            reload((v) => v + 1)
          }}
        />
      )}
    </section>
  )
}
function UnitAgenda({
  unit,
  userId,
  initialPetId,
  initialServiceId,
  initialStaffId,
}: {
  unit: HomologUnit
  userId: string
  initialPetId?: string
  initialServiceId?: string
  initialStaffId?: string
}) {
  const canManage = canSchedule(unit)
  const [date, setDate] = useState(() => unitToday(unit.timezone))
  const days = useMemo(() => getWeek(date), [date])
  const dayKey = days.join(',')
  const [appointments, setAppointments] = useState<AgendamentoV1[]>([])
  const [catalog, setCatalog] = useState<HomologCatalog | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [staffFilter, setStaffFilter] = useState(initialStaffId ?? '')
  const [search, setSearch] = useState('')
  const [procedureFilter, setProcedureFilter] = useState('')
  const moveLock = useRef(false)
  const [moving, setMoving] = useState(false)
  const [moveError, setMoveError] = useState('')
  const [booking, setBooking] = useState<{
    date: string
    time: string
    petId?: string
    serviceId?: string
  } | null>(() =>
    canManage && (initialPetId || initialServiceId)
      ? {
          date: unitToday(unit.timezone),
          time: '08:00',
          petId: initialPetId,
          serviceId: initialServiceId,
        }
      : null,
  )
  const [detail, setDetail] = useState<AgendamentoV1 | null>(null)
  const api = useMemo(() => buildHomologAgendaApi(userId), [userId])
  const reload = useCallback(() => setRefresh((x) => x + 1), [])
  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setAppointments([])
    void Promise.all(
      dayKey
        .split(',')
        .map((day) =>
          api.listAgendamentos({ companyId: unit.companyId, unitId: unit.id, date: day }),
        ),
    )
      .then((results) => {
        if (!active) return
        const failed = results.find((r) => !r.success)
        if (failed) throw Error(failed.message)
        const rows = results.flatMap((r) => r.data ?? [])
        if (rows.some((a) => a.companyId !== unit.companyId || a.unitId !== unit.id))
          throw Error('Resposta fora da unidade selecionada.')
        setAppointments(rows)
      })
      .catch((e) => {
        if (active) setError(errorText(e))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [api, unit, dayKey, refresh])
  useEffect(() => {
    let active = true
    setCatalog(null)
    if (!canManage) return
    void loadUnitCatalog(unit)
      .then((c) => {
        if (active) setCatalog(c)
      })
      .catch((e) => {
        if (active) setError(errorText(e))
      })
    return () => {
      active = false
    }
  }, [unit, refresh, canManage])
  const procedures = [...new Set(appointments.map((a) => a.serviceLabel))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR'),
  )
  const filtered = appointments.filter(
    (a) =>
      (!staffFilter || a.staffId === staffFilter) &&
      (!procedureFilter || a.serviceLabel === procedureFilter),
  )
  const searchActive = normalizeSearch(search).length > 0
  const searchResults = filtered.filter((a) =>
    matchesSearch(search, a.tutorName, a.petName, a.staffName, a.serviceLabel),
  )
  async function moveAppointment(id: string, time: string, day: string) {
    const appointment = appointments.find((a) => a.id === id)
    if (
      !appointment ||
      moveLock.current ||
      !['confirmed', 'rescheduled'].includes(appointment.status)
    )
      return
    if (appointment.date === day && appointment.timeSlot === time) return
    moveLock.current = true
    setMoving(true)
    setMoveError('')
    setNotice('')
    try {
      const result = await api.updateStatus({
        appointmentId: id,
        action: 'reschedule',
        params: { newDate: day, newTime: time },
      })
      if (!result.success) throw Error(result.message)
      setNotice('Agendamento movido e confirmado na base real.')
      reload()
    } catch (e) {
      setMoveError(errorText(e))
      reload()
    } finally {
      moveLock.current = false
      setMoving(false)
    }
  }
  function shift(delta: number) {
    const next = new Date(date + 'T12:00:00')
    next.setDate(next.getDate() + delta * 7)
    setDate(localDate(next))
  }
  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <CardTitle className="text-base">
            Calendário da semana {days[0].split('-').reverse().join('/')} —{' '}
            {days[6].split('-').reverse().join('/')}
          </CardTitle>
          <div className="flex gap-2 items-center">
            <Button
              variant="outline"
              size="icon"
              aria-label="Semana anterior"
              onClick={() => shift(-1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Input
              aria-label="Data da agenda"
              type="date"
              className="w-36"
              value={date}
              onChange={(e) => {
                if (e.target.value) setDate(e.target.value)
              }}
            />
            <Button
              variant="outline"
              size="icon"
              aria-label="Próxima semana"
              onClick={() => shift(1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="icon" aria-label="Recarregar" onClick={reload}>
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {canManage && (
            <>
              <select
                aria-label="Filtrar profissional"
                className={selectClass + ' max-w-xs'}
                value={staffFilter}
                onChange={(e) => setStaffFilter(e.target.value)}
              >
                <option value="">Todos os profissionais</option>
                {catalog?.staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <Button
                disabled={!catalog || loading || !!error}
                onClick={() => setBooking({ date, time: '08:00' })}
              >
                Novo agendamento
              </Button>
            </>
          )}
          <span className="text-sm text-muted-foreground">
            {filtered.length} agendamentos na semana
          </span>
        </div>
        <div className="relative max-w-md">
          <Search
            aria-hidden="true"
            className="absolute left-3 top-3 h-4 w-4 text-muted-foreground"
          />
          <Input
            type="search"
            className="pl-9"
            aria-label="Buscar agendamentos por nome"
            placeholder="Buscar tutor, animal ou profissional nesta semana"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="max-w-md space-y-1">
          <Label htmlFor="agenda-procedure">Procedimento</Label>
          <select
            id="agenda-procedure"
            className={selectClass}
            value={procedureFilter}
            onChange={(event) => setProcedureFilter(event.target.value)}
          >
            <option value="">Todos os procedimentos da semana</option>
            {procedureFilter && !procedures.includes(procedureFilter) && (
              <option value={procedureFilter}>{procedureFilter}</option>
            )}
            {procedures.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <ErrorNotice message={error} />
        <ErrorNotice message={moveError} />
        {moving && (
          <p role="status" className="text-sm">
            Confirmando movimentação...
          </p>
        )}
        {notice && (
          <p role="status" className="text-sm text-green-600">
            {notice}
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {searchActive && !loading && !error && (
          <section aria-label="Resultados da busca na agenda" className="space-y-2">
            <p role="status" className="text-sm text-muted-foreground">
              {searchResults.length} resultado(s) nesta semana. A grade continua exibindo os
              horários ocupados.
            </p>
            {searchResults.map((a) => (
              <button
                key={a.id}
                type="button"
                className="w-full rounded-lg bg-muted/40 p-3 text-left transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => setDetail(a)}
              >
                <strong>{a.petName}</strong> · {a.tutorName} · {a.staffName}
                <span className="block text-sm text-muted-foreground">
                  {a.date.split('-').reverse().join('/')} às {a.timeSlot} · {a.serviceLabel}
                </span>
              </button>
            ))}
          </section>
        )}
        {loading ? (
          <p role="status">Carregando agendamentos...</p>
        ) : error ? null : (
          <AgendaWeekGrid
            bookingEnabled={canManage}
            weekDays={days}
            selectedDate={date}
            weekAppointments={filtered}
            onSelectDay={setDate}
            onOpenBooking={(time, day) => {
              if (catalog) setBooking({ date: day, time })
            }}
            onSelectAppointment={(id) => setDetail(appointments.find((a) => a.id === id) ?? null)}
            getDotColor={(s) => colors[s] ?? 'bg-primary'}
            onMoveAppointment={(id, slot, day) => void moveAppointment(id, slot, day)}
            canMoveAppointment={(a) =>
              canManage && !moving && ['confirmed', 'rescheduled'].includes(a.status)
            }
          />
        )}
        {!searchActive && filtered.length > 0 && (
          <div>
            <h3 className="mb-2 font-medium text-sm">Todos os registros da semana</h3>
            <div className="divide-y rounded-md border">
              {filtered.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className="w-full text-left flex flex-wrap items-center justify-between gap-2 p-3 hover:bg-muted/50"
                  onClick={() => setDetail(a)}
                >
                  <span>
                    <strong>{a.petName}</strong> · {a.serviceLabel} · {a.staffName}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {a.date} {a.timeSlot} · {a.durationMinutes} min ·{' '}
                    {statusLabels[a.status] ?? a.status}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </CardContent>
      {booking && catalog && (
        <BookingDialog
          key={booking.date + booking.time}
          unit={unit}
          catalog={catalog}
          booking={booking}
          api={api}
          onCatalogUpdated={setCatalog}
          onClose={() => setBooking(null)}
          onSuccess={() => {
            setBooking(null)
            setNotice('Agendamento confirmado na base real.')
            reload()
          }}
        />
      )}
      {detail && (
        <StatusDialog
          canManage={canManage}
          appointment={detail}
          catalog={catalog}
          api={api}
          onClose={() => setDetail(null)}
          onSuccess={() => {
            setDetail(null)
            setNotice('Status atualizado na base real.')
            reload()
          }}
        />
      )}
    </Card>
  )
}
type Api = ReturnType<typeof buildHomologAgendaApi>
function BookingDialog({
  unit,
  catalog,
  booking,
  api,
  onCatalogUpdated,
  onClose,
  onSuccess,
}: {
  unit: HomologUnit
  catalog: HomologCatalog
  booking: { date: string; time: string; petId?: string; serviceId?: string }
  api: Api
  onCatalogUpdated: (catalog: HomologCatalog) => void
  onClose: () => void
  onSuccess: () => void
}) {
  const initialPet = catalog.pets.find((item) => item.id === booking.petId)
  const [tutor, setTutor] = useState(initialPet?.tutor_id ?? catalog.tutors[0]?.id ?? '')
  const [tutorSearch, setTutorSearch] = useState('')
  const visibleTutors = catalog.tutors.filter(
    (t) =>
      matchesSearch(tutorSearch, t.name, t.phone ?? '') ||
      catalog.pets.some((p) => p.tutor_id === t.id && matchesSearch(tutorSearch, p.name)),
  )
  const [pet, setPet] = useState(
    initialPet?.id ?? catalog.pets.find((p) => p.tutor_id === tutor)?.id ?? '',
  )
  const [serviceId, setService] = useState(
    catalog.services.find((item) => item.id === booking.serviceId)?.id ??
      catalog.services[0]?.id ??
      '',
  )
  const service = catalog.services.find((s) => s.id === serviceId)
  const staffOptions = catalog.staff.filter((s) =>
    catalog.staffServices.some((x) => x.staff_id === s.id && x.service_id === serviceId),
  )
  const [staff, setStaff] = useState(staffOptions[0]?.id ?? '')
  const [date, setDate] = useState(booking.date)
  const [time, setTime] = useState(booking.time)
  const [duration, setDuration] = useState(service?.duration_minutes ?? 60)
  const [notes, setNotes] = useState('')
  const [slots, setSlots] = useState<SlotV1[]>([])
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [registrationBusy, setRegistrationBusy] = useState(false)
  const [registrationActive, setRegistrationActive] = useState(false)
  const registrationLock = useRef(false)
  const registrationFormLock = useRef(false)
  const lock = useRef(false)
  const intention = useRef<BookingIntent | null>(null)
  const makePayload = ():
    | (Omit<CriarAgendamentoPayloadV1, 'idempotencyKey'> & { serviceId: string })
    | null => {
    if (
      !service ||
      !catalog.tutors.some((t) => t.id === tutor) ||
      !catalog.pets.some((p) => p.id === pet && p.tutor_id === tutor) ||
      !staffOptions.some((s) => s.id === staff) ||
      !date ||
      !time ||
      !validAgendaWindow(time, duration) ||
      duration > service.max_duration_minutes
    )
      return null
    return {
      tutorId: tutor,
      petId: pet,
      service: service.service_type,
      serviceId: service.id,
      staffId: staff,
      unitId: unit.id,
      date,
      timeSlot: time,
      durationMinutes: duration,
      notes,
    }
  }
  async function check() {
    if (registrationLock.current || registrationFormLock.current) return
    const p = makePayload()
    if (!p) {
      setError(
        'Preencha os cadastros e escolha uma duração de 1 a 600 min dentro do horário de 08h a 22h.',
      )
      return
    }
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    setMessage('')
    setSlots([])
    try {
      const [available, conflict] = await Promise.all([
        api.getDisponibilidade({
          staffId: staff,
          unitId: unit.id,
          date,
          durationMinutes: duration,
          opensAt: '08:00',
          closesAt: '22:00',
        }),
        api.checkConflito({
          companyId: unit.companyId,
          unitId: unit.id,
          staffId: staff,
          date,
          timeSlot: time,
          durationMinutes: duration,
        }),
      ])
      if (!available.success || !conflict.success)
        throw Error(!available.success ? available.message : conflict.message)
      setSlots(available.data?.slots ?? [])
      setMessage(
        conflict.data?.length
          ? AGENDA_CONFLICT_MESSAGE
          : 'Nenhum conflito no horário consultado. A reserva só é garantida após confirmação.',
      )
    } catch (e) {
      setError(errorText(e))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (lock.current || registrationLock.current || registrationFormLock.current) return
    const p = makePayload()
    if (!p) {
      setError(
        'Preencha os cadastros e escolha uma duração de 1 a 600 min dentro do horário de 08h a 22h.',
      )
      return
    }
    lock.current = true
    setBusy(true)
    setError('')
    setMessage('')
    try {
      intention.current = prepareBookingIntent(p, intention.current)
      const { data, error } = await supabase.rpc('erp_agenda_create_v1', {
        p_unit: p.unitId,
        p_tutor: p.tutorId,
        p_pet: p.petId,
        p_staff: p.staffId,
        p_service_type: p.serviceId,
        p_date: p.date,
        p_time: p.timeSlot,
        p_duration: p.durationMinutes,
        p_notes: p.notes,
        p_key: intention.current.payload.idempotencyKey,
      })
      if (
        error ||
        !data ||
        typeof data !== 'object' ||
        Array.isArray(data) ||
        data.success !== true
      )
        throw Error(error?.message ?? 'Falha ao agendar.')
      intention.current = null
      onSuccess()
    } catch (e) {
      setError(errorText(e))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  const changeService = (id: string) => {
    setService(id)
    setDuration(catalog.services.find((s) => s.id === id)?.duration_minutes ?? 60)
    setStaff(
      catalog.staff.find((s) =>
        catalog.staffServices.some((x) => x.staff_id === s.id && x.service_id === id),
      )?.id ?? '',
    )
    setSlots([])
    setMessage('')
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !lock.current && !registrationLock.current) onClose()
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Novo agendamento</DialogTitle>
          <DialogDescription>{unit.name}</DialogDescription>
        </DialogHeader>
        <ErrorNotice message={error} />
        <QuickRegistration
          unit={unit}
          tutorId={tutor}
          catalog={catalog}
          disabled={busy}
          onBusyChange={(next) => {
            registrationLock.current = next
            setRegistrationBusy(next)
          }}
          onActiveChange={(next) => {
            registrationFormLock.current = next
            setRegistrationActive(next)
          }}
          onRegistered={async (tutorId, petId) => {
            const updated = await loadUnitCatalog(unit)
            if (
              !updated.tutors.some((t) => t.id === tutorId) ||
              !updated.pets.some((p) => p.id === petId && p.tutor_id === tutorId)
            )
              throw Error('Cadastro ainda não disponível no catálogo desta unidade.')
            onCatalogUpdated(updated)
            setTutorSearch('')
            setTutor(tutorId)
            setPet(petId)
            setSlots([])
            setMessage('')
          }}
        />
        <form onSubmit={submit} className="space-y-3">
          <fieldset disabled={registrationActive || registrationBusy || busy} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="real-tutor-search">Buscar tutor ou animal</Label>
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="absolute left-3 top-3 h-4 w-4 text-muted-foreground"
                />
                <Input
                  id="real-tutor-search"
                  type="search"
                  className="pl-9"
                  placeholder="Digite o nome do tutor ou pet"
                  value={tutorSearch}
                  onChange={(e) => {
                    setTutorSearch(e.target.value)
                    setTutor('')
                    setPet('')
                    setSlots([])
                    setMessage('')
                  }}
                />
              </div>
              <p role="status" className="text-xs text-muted-foreground">
                {visibleTutors.length} tutor(es) encontrado(s)
              </p>
              <Label htmlFor="real-tutor">Tutor</Label>
              <select
                id="real-tutor"
                className={selectClass}
                value={tutor}
                onChange={(e) => {
                  setTutor(e.target.value)
                  setPet(
                    catalog.pets.find(
                      (p) => p.tutor_id === e.target.value && matchesSearch(tutorSearch, p.name),
                    )?.id ??
                      catalog.pets.find((p) => p.tutor_id === e.target.value)?.id ??
                      '',
                  )
                }}
                required
              >
                <option value="">Selecione</option>
                {visibleTutors.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="real-pet">Pet</Label>
              <select
                id="real-pet"
                className={selectClass}
                value={pet}
                onChange={(e) => setPet(e.target.value)}
                required
              >
                <option value="">Selecione</option>
                {catalog.pets
                  .filter((p) => p.tutor_id === tutor)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="real-service">Serviço</Label>
              <select
                id="real-service"
                className={selectClass}
                value={serviceId}
                onChange={(e) => changeService(e.target.value)}
                required
              >
                <option value="">Selecione</option>
                {catalog.services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} —{' '}
                    {(s.price_cents / 100).toLocaleString('pt-BR', {
                      style: 'currency',
                      currency: 'BRL',
                    })}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="real-staff">Profissional</Label>
              <select
                id="real-staff"
                className={selectClass}
                value={staff}
                onChange={(e) => {
                  setStaff(e.target.value)
                  setSlots([])
                  setMessage('')
                }}
                required
              >
                <option value="">Selecione</option>
                {staffOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label htmlFor="real-date">Data</Label>
                <Input
                  id="real-date"
                  type="date"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value)
                    setSlots([])
                    setMessage('')
                  }}
                  required
                />
              </div>
              <div>
                <Label htmlFor="real-time">Horário</Label>
                <Input
                  id="real-time"
                  type="time"
                  value={time}
                  onChange={(e) => {
                    setTime(e.target.value)
                    setMessage('')
                  }}
                  required
                />
              </div>
            </div>
            <div>
              <Label htmlFor="real-duration">Duração (min)</Label>
              <Input
                id="real-duration"
                type="number"
                min={1}
                max={Math.min(600, service?.max_duration_minutes ?? 600)}
                step={1}
                value={duration}
                onChange={(e) => {
                  setDuration(Number(e.target.value))
                  setSlots([])
                  setMessage('')
                }}
                required
              />
            </div>
            <div>
              <Label htmlFor="real-notes">Observações</Label>
              <Input
                id="real-notes"
                value={notes}
                maxLength={2000}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void check()}>
              Consultar disponibilidade e conflito
            </Button>
            {message && (
              <p role="status" className="text-xs">
                {message}
              </p>
            )}
            <div className="flex flex-wrap gap-1">
              {slots.map((s) => (
                <Button
                  key={s.startTime}
                  type="button"
                  size="sm"
                  variant={s.startTime === time ? 'default' : 'outline'}
                  disabled={s.status === 'ocupado' || busy}
                  onClick={() => {
                    setTime(s.startTime)
                    setMessage('')
                  }}
                >
                  {s.startTime}
                </Button>
              ))}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
                Fechar
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? 'Processando...' : 'Confirmar agendamento'}
              </Button>
            </DialogFooter>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  )
}
function StatusDialog({
  canManage,
  appointment: a,
  catalog,
  api,
  onClose,
  onSuccess,
}: {
  canManage: boolean
  appointment: AgendamentoV1
  catalog: HomologCatalog | null
  api: Api
  onClose: () => void
  onSuccess: () => void
}) {
  const [date, setDate] = useState(a.date),
    [time, setTime] = useState(a.timeSlot),
    [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const [service, setService] = useState(() => {
    const matches = catalog?.services.filter(
      (s) => s.name === a.serviceLabel && s.service_type === a.service,
    )
    return matches?.length === 1 ? (matches[0]?.id ?? '') : ''
  })
  const [staff, setStaff] = useState(a.staffId)
  const [duration, setDuration] = useState(a.durationMinutes)
  const serviceRecord = catalog?.services.find((s) => s.id === service)
  const staffOptions =
    catalog?.staff.filter((s) =>
      catalog.staffServices.some((x) => x.staff_id === s.id && x.service_id === serviceRecord?.id),
    ) ?? []
  const lock = useRef(false)
  async function update(action: AgendamentoAcaoV1) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      if (action === 'reschedule' && catalog) {
        if (!serviceRecord) throw Error('Selecione o procedimento.')
        const { data, error } = await supabase.rpc('erp_agenda_update_status_v1', {
          p_appointment: a.id,
          p_action: action,
          p_date: date,
          p_time: time,
          p_reason: reason,
          p_service_type: serviceRecord.id,
          p_staff: staff,
          p_duration: duration,
        })
        if (
          error ||
          !data ||
          typeof data !== 'object' ||
          Array.isArray(data) ||
          data.success !== true
        )
          throw Error(error?.message ?? 'Falha ao reagendar.')
      } else {
        const result = await api.updateStatus({
          appointmentId: a.id,
          action,
          params: action === 'reschedule' ? { newDate: date, newTime: time, reason } : { reason },
        })
        if (!result.success) throw Error(result.message)
      }
      onSuccess()
    } catch (e) {
      setError(errorText(e))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  const scheduled = ['confirmed', 'rescheduled'].includes(a.status)
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {a.petName} · {a.serviceLabel}
          </DialogTitle>
          <DialogDescription>
            {a.date} às {a.timeSlot} · {a.durationMinutes} min ·{' '}
            {statusLabels[a.status] ?? a.status}
          </DialogDescription>
        </DialogHeader>
        <ErrorNotice message={error} />
        <p className="text-sm">
          {a.tutorName} · {a.staffName}
        </p>
        {(scheduled || a.status === 'in_progress') && (
          <>
            <Label htmlFor="status-reason">Motivo / observações</Label>
            <Input
              id="status-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
            />
          </>
        )}
        <div className="flex flex-wrap gap-2">
          {scheduled && (
            <>
              <Button disabled={busy} onClick={() => void update('start')}>
                Iniciar atendimento
              </Button>
              {canManage && (
                <>
                  <Button variant="outline" disabled={busy} onClick={() => void update('no_show')}>
                    Registrar falta
                  </Button>
                  <Button
                    variant="destructive"
                    disabled={busy}
                    onClick={() => void update('cancel')}
                  >
                    Cancelar
                  </Button>
                </>
              )}
            </>
          )}
          {a.status === 'in_progress' && (
            <Button disabled={busy} onClick={() => void update('complete')}>
              Concluir atendimento
            </Button>
          )}
        </div>
        {scheduled && canManage && catalog && (
          <div className="grid grid-cols-2 gap-2">
            {catalog && (
              <>
                <div className="col-span-2">
                  <Label htmlFor="status-service">Procedimento</Label>
                  <select
                    id="status-service"
                    className={selectClass}
                    value={service}
                    disabled={busy}
                    onChange={(e) => {
                      const next = catalog.services.find((s) => s.id === e.target.value)
                      if (!next) return
                      setService(next.id)
                      setStaff(
                        catalog.staff.find((s) =>
                          catalog.staffServices.some(
                            (x) => x.staff_id === s.id && x.service_id === next.id,
                          ),
                        )?.id ?? '',
                      )
                      setDuration(next.duration_minutes)
                    }}
                  >
                    <option value="" disabled>
                      Selecione o procedimento
                    </option>
                    {catalog.services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label htmlFor="status-staff">Profissional</Label>
                  <select
                    id="status-staff"
                    className={selectClass}
                    value={staff}
                    disabled={busy}
                    onChange={(e) => setStaff(e.target.value)}
                  >
                    <option value="">Selecione</option>
                    {staffOptions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label htmlFor="status-duration">Duração (min)</Label>
                  <Input
                    id="status-duration"
                    type="number"
                    min={1}
                    max={Math.min(600, serviceRecord?.max_duration_minutes ?? 600)}
                    step={1}
                    disabled={busy}
                    value={duration}
                    onChange={(e) => setDuration(Number(e.target.value))}
                  />
                </div>
              </>
            )}
            <div>
              <Label htmlFor="status-date">Nova data</Label>
              <Input
                id="status-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="status-time">Novo horário (08h–22h)</Label>
              <Input
                id="status-time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </div>
            <Button
              className="col-span-2"
              variant="outline"
              disabled={
                busy ||
                !date ||
                !time ||
                !staff ||
                !validAgendaWindow(time, duration) ||
                duration > Math.min(600, serviceRecord?.max_duration_minutes ?? 600) ||
                (!!catalog && !staffOptions.some((s) => s.id === staff))
              }
              onClick={() => void update('reschedule')}
            >
              Salvar alterações / reagendar
            </Button>
            {!validAgendaWindow(time, duration) && (
              <p className="col-span-2 text-sm text-destructive" role="alert">
                O atendimento completo deve caber entre 08h e 22h, com duração de 1 a 600 minutos.
              </p>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
