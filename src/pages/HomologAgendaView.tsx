import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Link } from 'react-router-dom'
import { CalendarDays, ChevronLeft, ChevronRight, LogOut, RefreshCw, Search } from 'lucide-react'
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
import { ClinicalWorkspace } from '@/components/clinical/ClinicalWorkspace'
import { PurchaseWorkspace } from '@/components/purchase/PurchaseWorkspace'
import { CrmWorkspace } from '@/components/crm/CrmWorkspace'
import { RegistryDirectory } from '@/components/agenda/RegistryDirectory'
import { StaffDirectory } from '@/components/agenda/StaffDirectory'
import { ServiceCatalogDirectory } from '@/components/agenda/ServiceCatalogDirectory'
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

export function HomologAgendaView() {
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
      if (authError) setError('Não foi possível entrar. Confira suas credenciais de homologação.')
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
  return (
    <main className="erp-page min-h-screen bg-background text-foreground p-4 sm:p-6">
      <div className="mx-auto max-w-[1500px] space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-primary" />
              <h1 className="text-xl font-semibold">Meu Bichu Work</h1>
              <span className="rounded-full border px-2 py-0.5 text-xs">Homologação</span>
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              Ambiente de homologação · Os módulos disponíveis na sua unidade usam o banco
              autorizado.
            </p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" onClick={toggleTheme}>
              {theme === 'carbon-grid' ? 'Modo claro' : 'Modo escuro'}
            </Button>
            <Button variant="outline" asChild>
              <Link to="/demo">Laboratório demo separado</Link>
            </Button>
            {session && (
              <Button variant="outline" onClick={() => setMfaOpen((open) => !open)}>
                Autenticação em duas etapas
              </Button>
            )}
            {session && (
              <Button variant="outline" onClick={() => void logout()} disabled={busy}>
                <LogOut className="mr-2 h-4 w-4" />
                Sair
              </Button>
            )}
          </div>
        </header>
        <ErrorNotice message={error} />
        {initializing ? (
          <p role="status">Verificando sessão...</p>
        ) : session ? (
          <>
            <p className="text-sm text-muted-foreground">Conta autenticada: {session.user.email}</p>
            {mfaOpen && (
              <AccountMfa
                key={session.user.id}
                onVerified={() => setAccessRevision((r) => r + 1)}
              />
            )}
            <AuthorizedAgenda
              key={session.user.id + ':' + accessRevision}
              userId={session.user.id}
            />
          </>
        ) : (
          <Card className="mx-auto mt-10 max-w-md">
            <CardHeader>
              <CardTitle>Entrar na homologação</CardTitle>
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
type RealSection = 'agenda' | 'registry' | 'clinical' | 'purchase' | 'staff' | 'services' | 'crm'
function AuthorizedAgenda({ userId }: { userId: string }) {
  const [units, setUnits] = useState<HomologUnit[]>([])
  const [unitId, setUnitId] = useState('')
  const [section, setSection] = useState<RealSection>(() => {
    const area = new URLSearchParams(window.location.search).get('area')
    return area === 'cadastro'
      ? 'registry'
      : area === 'clinica'
        ? 'clinical'
        : area === 'compras'
          ? 'purchase'
          : area === 'crm'
            ? 'crm'
            : area === 'equipe'
            ? 'staff'
            : area === 'servicos'
              ? 'services'
              : 'agenda'
  })
  const [registryBusy, setRegistryBusy] = useState(false)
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
  const clinicalAccess = unit?.roles.some((r) => r === 'vet' || r === 'vet_assistant')
  const purchaseAccess = unit?.roles.some((r) =>
    ['owner', 'admin', 'manager', 'buyer', 'stockkeeper', 'finance'].includes(r),
  )
  const managementAccess = unit?.roles.some((r) => ['owner', 'admin', 'manager'].includes(r))
  const selectedSection =
    (section === 'clinical' && !clinicalAccess) ||
    (section === 'purchase' && !purchaseAccess) ||
    (['staff', 'services', 'crm'].includes(section) && !managementAccess)
      ? 'agenda'
      : section
  const [navOpen, setNavOpen] = useState(true)
  return (
    <>
      <ErrorNotice message={error} />
      {loading ? (
        <p role="status">Carregando unidades autorizadas...</p>
      ) : (
        <div className="flex items-center gap-3 flex-wrap">
          <Label htmlFor="homolog-unit">Empresa e unidade</Label>
          <select
            id="homolog-unit"
            className={selectClass + ' max-w-md'}
            value={unitId}
            disabled={registryBusy}
            onChange={(e) => {
              setUnitId(e.target.value)
              setSection('agenda')
            }}
          >
            <option value="" disabled>
              Selecione uma unidade
            </option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.companyName} — {u.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {unit ? (
        <div className="space-y-5">
          <p className="text-sm text-muted-foreground">
            Perfis autorizados:{' '}
            {unit.roles.includes('owner') ? 'Proprietário' : unit.roles.join(', ')}
          </p>
          {!managementAccess && unit.roles.includes('reception') && (
            <p className="text-sm text-muted-foreground">
              Acesso de recepção: para administrar sua empresa, confirme a autenticação em duas
              etapas e selecione uma unidade onde você tenha vínculo de proprietário.
            </p>
          )}
          <div className="flex justify-between items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={navOpen}
              aria-controls="real-nav"
              onClick={() => setNavOpen((previous) => !previous)}
            >
              {navOpen ? 'Recolher menu' : 'Expandir menu'}
            </Button>
            <Button variant="link" asChild>
              <Link to="/demo">Explorar ERP completo (demo)</Link>
            </Button>
          </div>
          <div className={navOpen ? 'lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-6' : ''}>
            {navOpen && (
              <nav
                id="real-nav"
                aria-label="Áreas de homologação"
                className="flex gap-2 overflow-x-auto pb-3 lg:flex-col lg:overflow-visible lg:pb-0 lg:sticky lg:top-4 lg:self-start"
              >
                {[
                  { id: 'agenda', label: 'Agenda', allowed: true },
                  { id: 'registry', label: 'Tutores e animais', allowed: true },
                  { id: 'staff', label: 'Equipe', allowed: managementAccess },
                  { id: 'services', label: 'Serviços', allowed: managementAccess },
                  { id: 'clinical', label: 'Prontuário e internação', allowed: clinicalAccess },
                  { id: 'purchase', label: 'Compras', allowed: purchaseAccess },
                  { id: 'crm', label: 'CRM e fidelidade', allowed: managementAccess },
                ]
                  .filter((entry) => entry.allowed)
                  .map((entry) => (
                    <Button
                      key={entry.id}
                      variant={selectedSection === entry.id ? 'default' : 'ghost'}
                      className="shrink-0 lg:justify-start"
                      aria-current={selectedSection === entry.id ? 'page' : undefined}
                      disabled={registryBusy}
                      onClick={() => setSection(entry.id as RealSection)}
                    >
                      {entry.label}
                    </Button>
                  ))}
                {managementAccess && (
                  <p className="hidden lg:block text-xs text-muted-foreground px-3 pt-4">
                    Financeiro completo, PDV e outros módulos: integração em andamento. Explore-os
                    na demonstração separada.
                  </p>
                )}
              </nav>
            )}
            <div className="min-w-0 space-y-4">
              {section === 'purchase' && !purchaseAccess && (
                <p role="status" className="text-muted-foreground text-sm">
                  Área de compras restrita aos perfis autorizados desta unidade.
                </p>
              )}
              {section === 'clinical' && !clinicalAccess && (
                <p role="status" className="text-muted-foreground text-sm">
                  Área clínica restrita ao perfil Veterinário ou Auxiliar autorizado.
                </p>
              )}
              {section === 'crm' && !managementAccess && (
                <p role="status" className="text-muted-foreground text-sm">
                  CRM restrito aos perfis administrativos autorizados desta unidade.
                </p>
              )}
              {['staff', 'services'].includes(section) && !managementAccess && (
                <p role="status" className="text-muted-foreground text-sm">
                  Cadastro de equipe e serviços exige vínculo administrativo e autenticação em duas
                  etapas.
                </p>
              )}
              {selectedSection === 'agenda' ? (
                <UnitAgenda key={userId + ':' + unit.id} unit={unit} userId={userId} />
              ) : selectedSection === 'staff' ? (
                <StaffDirectory
                  key={userId + ':' + unit.id}
                  unit={unit}
                  onBusyChange={setRegistryBusy}
                />
              ) : selectedSection === 'services' ? (
                <ServiceCatalogDirectory
                  key={userId + ':' + unit.id}
                  unit={unit}
                  onBusyChange={setRegistryBusy}
                />
              ) : selectedSection === 'clinical' ? (
                <ClinicalWorkspace
                  key={userId + ':' + unit.id}
                  unit={unit}
                  onBusyChange={setRegistryBusy}
                />
              ) : selectedSection === 'crm' ? (
                <CrmWorkspace
                  key={userId + ':' + unit.id}
                  unitId={unit.id}
                  actorId={userId}
                  roles={unit.roles}
                  timezone={unit.timezone}
                  onBusyChange={setRegistryBusy}
                />
              ) : selectedSection === 'purchase' ? (
                <PurchaseWorkspace
                  key={userId + ':' + unit.id}
                  unitId={unit.id}
                  actorId={userId}
                  roles={unit.roles}
                  onBusyChange={setRegistryBusy}
                />
              ) : (
                <RegistryDirectory
                  key={userId + ':' + unit.id}
                  unit={unit}
                  onBusyChange={setRegistryBusy}
                />
              )}
            </div>
          </div>
        </div>
      ) : !loading && !error ? (
        <p>
          Nenhuma unidade autorizada nesta sessão. Acessos administrativos exigem autenticação em
          duas etapas e vínculo ativo.
        </p>
      ) : null}
    </>
  )
}
function UnitAgenda({ unit, userId }: { unit: HomologUnit; userId: string }) {
  const [date, setDate] = useState(() => unitToday(unit.timezone))
  const days = useMemo(() => getWeek(date), [date])
  const dayKey = days.join(',')
  const [appointments, setAppointments] = useState<AgendamentoV1[]>([])
  const [catalog, setCatalog] = useState<HomologCatalog | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [staffFilter, setStaffFilter] = useState('')
  const [search, setSearch] = useState('')
  const [highlightedServices, setHighlightedServices] = useState<string[]>([])
  const moveLock = useRef(false)
  const [moving, setMoving] = useState(false)
  const [moveError, setMoveError] = useState('')
  const [booking, setBooking] = useState<{ date: string; time: string } | null>(null)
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
  }, [unit, refresh])
  const filtered = appointments.filter((a) => !staffFilter || a.staffId === staffFilter)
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
        <div className="flex flex-wrap gap-2" aria-label="Destacar procedimentos">
          {catalog?.services.map((service) => (
            <Button
              key={service.id}
              size="sm"
              variant={highlightedServices.includes(service.service_type) ? 'default' : 'outline'}
              aria-pressed={highlightedServices.includes(service.service_type)}
              onClick={() =>
                setHighlightedServices((old) =>
                  old.includes(service.service_type)
                    ? old.filter((x) => x !== service.service_type)
                    : [...old, service.service_type],
                )
              }
            >
              <span
                className={`mr-2 h-2 w-2 rounded-full ${colors[service.service_type] ?? 'bg-primary'}`}
              />
              {service.name}
            </Button>
          ))}
          {highlightedServices.length > 0 && (
            <Button size="sm" variant="ghost" onClick={() => setHighlightedServices([])}>
              Limpar destaque
            </Button>
          )}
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
            weekDays={days}
            selectedDate={date}
            weekAppointments={filtered}
            onSelectDay={setDate}
            onOpenBooking={(time, day) => {
              if (catalog) setBooking({ date: day, time })
            }}
            onSelectAppointment={(id) => setDetail(appointments.find((a) => a.id === id) ?? null)}
            getDotColor={(s) => colors[s] ?? 'bg-primary'}
            highlightedServices={highlightedServices}
            onMoveAppointment={(id, slot, day) => void moveAppointment(id, slot, day)}
            canMoveAppointment={(a) => !moving && ['confirmed', 'rescheduled'].includes(a.status)}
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
  booking: { date: string; time: string }
  api: Api
  onCatalogUpdated: (catalog: HomologCatalog) => void
  onClose: () => void
  onSuccess: () => void
}) {
  const [tutor, setTutor] = useState(catalog.tutors[0]?.id ?? '')
  const [tutorSearch, setTutorSearch] = useState('')
  const visibleTutors = catalog.tutors.filter(
    (t) =>
      matchesSearch(tutorSearch, t.name, t.phone ?? '') ||
      catalog.pets.some((p) => p.tutor_id === t.id && matchesSearch(tutorSearch, p.name)),
  )
  const [pet, setPet] = useState(catalog.pets.find((p) => p.tutor_id === tutor)?.id ?? '')
  const [serviceId, setService] = useState(catalog.services[0]?.id ?? '')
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
  const makePayload = (): Omit<CriarAgendamentoPayloadV1, 'idempotencyKey'> | null => {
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
      const res = await api.createAgendamento(intention.current.payload)
      if (!res.success) throw Error(res.message)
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
          <DialogDescription>{unit.name} · Dados de homologação</DialogDescription>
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
  appointment: a,
  catalog,
  api,
  onClose,
  onSuccess,
}: {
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
  const [service, setService] = useState(a.service)
  const [staff, setStaff] = useState(a.staffId)
  const [duration, setDuration] = useState(a.durationMinutes)
  const serviceRecord = catalog?.services.find((s) => s.service_type === service)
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
      const result = await api.updateStatus({
        appointmentId: a.id,
        action,
        params:
          action === 'reschedule'
            ? {
                newDate: date,
                newTime: time,
                reason,
                ...(service !== a.service ? { newService: service } : {}),
                ...(staff !== a.staffId ? { newStaffId: staff } : {}),
                ...(duration !== a.durationMinutes ? { newDurationMinutes: duration } : {}),
              }
            : { reason },
      })
      if (!result.success) throw Error(result.message)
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
              <Button variant="outline" disabled={busy} onClick={() => void update('no_show')}>
                Registrar falta
              </Button>
              <Button variant="destructive" disabled={busy} onClick={() => void update('cancel')}>
                Cancelar
              </Button>
            </>
          )}
          {a.status === 'in_progress' && (
            <Button disabled={busy} onClick={() => void update('complete')}>
              Concluir atendimento
            </Button>
          )}
        </div>
        {scheduled && (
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
                      const next = catalog.services.find((s) => s.service_type === e.target.value)
                      if (!next) return
                      setService(next.service_type)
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
                    {catalog.services.map((s) => (
                      <option key={s.id} value={s.service_type}>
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
