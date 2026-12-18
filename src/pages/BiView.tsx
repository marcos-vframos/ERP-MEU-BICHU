import React, { useMemo, useState } from 'react'
import { Activity, BarChart3, Building2, PieChart, Receipt, Timer, TrendingUp } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { useAppState } from '@/contexts/AppStateContext'
import { useRetailState } from '@/contexts/RetailStateContext'
import {
  buildCompanyTicket,
  buildOccupancyByProfessional,
  buildServiceMix,
  buildTicketByCompany,
  buildTicketByUnit,
} from '@/lib/biCalculations'

/* ------------------------------------------------------------------ */
/* Helpers de formatação                                               */
/* ------------------------------------------------------------------ */

const fmtBRL = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })

const fmtBRL2 = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

const fmtPct = (v: number) => `${v.toFixed(1).replace('.', ',')}%`

const formatMinutes = (total: number): string => {
  const sign = total < 0 ? '-' : ''
  const abs = Math.abs(Math.round(total))
  const h = Math.floor(abs / 60)
  const m = abs % 60
  return m === 0 ? `${sign}${h}h` : `${sign}${h}h${String(m).padStart(2, '0')}`
}

/** Segunda-feira da semana corrente */
const startOfWeek = (base: Date): Date => {
  const d = new Date(base)
  const day = d.getDay()
  d.setDate(d.getDate() - ((day + 6) % 7))
  d.setHours(0, 0, 0, 0)
  return d
}

const isoDate = (d: Date) => d.toISOString().slice(0, 10)

/* ------------------------------------------------------------------ */
/* Painel: Ocupação por profissional                                   */
/* ------------------------------------------------------------------ */

const OccupancySection: React.FC = () => {
  const { appointments, currentCompany, demoProfiles } = useAppState()
  const [weekStart, setWeekStart] = useState<Date>(() => startOfWeek(new Date()))
  const [staffId, setStaffId] = useState<string>('all')

  const weekEnd = useMemo(() => {
    const d = new Date(weekStart)
    d.setDate(d.getDate() + 6)
    return d
  }, [weekStart])

  const weekAppointments = useMemo(() => {
    const from = isoDate(weekStart)
    const to = isoDate(weekEnd)
    return appointments.filter(
      (a) => a.companyId === currentCompany.id && a.date >= from && a.date <= to,
    )
  }, [appointments, currentCompany.id, weekStart, weekEnd])

  const staffOptions = useMemo(
    () => demoProfiles.map((p) => ({ id: p.id, name: p.name })),
    [demoProfiles],
  )

  const occupancy = useMemo(
    () => buildOccupancyByProfessional(weekAppointments, staffOptions),
    [weekAppointments, staffOptions],
  )

  const filtered = useMemo(
    () => (staffId === 'all' ? occupancy : occupancy.filter((o) => o.staffId === staffId)),
    [occupancy, staffId],
  )

  const maxPercent = Math.max(1, ...filtered.map((o) => o.occupancyPercent))

  const shiftWeek = (days: number) => {
    const d = new Date(weekStart)
    d.setDate(d.getDate() + days)
    setWeekStart(d)
  }

  return (
    <Card>
      <CardHeader className="pb-3 border-b border-border/50">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Timer className="h-4 w-4 text-muted-foreground" /> Ocupação por profissional
            </CardTitle>
            <CardDescription className="text-xs">
              % da grade semanal (08–21h) ocupada com atendimentos — duração real de cada serviço.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={staffId} onValueChange={setStaffId}>
              <SelectTrigger className="h-8 w-[200px] text-xs" aria-label="Filtrar profissional">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os profissionais</SelectItem>
                {staffOptions.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftWeek(-7)}
                className="rounded-md border px-2 py-1 text-xs hover:bg-muted"
                aria-label="Semana anterior"
              >
                ‹
              </button>
              <span className="text-xs tabular-nums text-muted-foreground">
                {isoDate(weekStart).split('-').reverse().slice(0, 2).join('/')} –{' '}
                {isoDate(weekEnd).split('-').reverse().slice(0, 2).join('/')}
              </span>
              <button
                type="button"
                onClick={() => shiftWeek(7)}
                className="rounded-md border px-2 py-1 text-xs hover:bg-muted"
                aria-label="Próxima semana"
              >
                ›
              </button>
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 p-4">
        {filtered.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Nenhum agendamento nesta semana para calcular ocupação.
          </p>
        ) : (
          filtered.map((o) => (
            <div key={o.staffId} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium">{o.staffName}</span>
                <span className="tabular-nums text-muted-foreground">
                  {fmtPct(o.occupancyPercent)} • {o.appointmentsCount} agend. •{' '}
                  {formatMinutes(o.busyMinutes)} ocupadas
                </span>
              </div>
              <div
                className="h-2.5 overflow-hidden rounded-full bg-muted"
                role="meter"
                aria-valuenow={Math.round(o.occupancyPercent)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Ocupação de ${o.staffName}`}
              >
                <div
                  className={cn(
                    'h-full rounded-full',
                    o.occupancyPercent >= 80
                      ? 'bg-emerald-500'
                      : o.occupancyPercent >= 40
                        ? 'bg-amber-500'
                        : 'bg-red-500',
                  )}
                  style={{ width: `${Math.min(100, (o.occupancyPercent / maxPercent) * 100)}%` }}
                />
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/* Painel: Ticket médio                                                */
/* ------------------------------------------------------------------ */

const TicketSection: React.FC = () => {
  const { currentCompany, companies, financeEntries } = useAppState()
  const { retailSales } = useRetailState()

  const byUnit = useMemo(
    () => buildTicketByUnit(currentCompany, retailSales, financeEntries),
    [currentCompany, retailSales, financeEntries],
  )
  const byCompany = useMemo(
    () => buildTicketByCompany(companies, retailSales, financeEntries),
    [companies, retailSales, financeEntries],
  )
  const companyTicket = useMemo(
    () => buildCompanyTicket(currentCompany, retailSales, financeEntries),
    [currentCompany, retailSales, financeEntries],
  )

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Receipt className="h-4 w-4 text-muted-foreground" /> Ticket médio —{' '}
            {currentCompany.name}
          </CardTitle>
          <CardDescription className="text-xs">
            Cupons do PDV + receitas de atendimento do Financeiro.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4">
          <div className="flex flex-wrap items-end gap-6">
            <div>
              <p className="text-xs text-muted-foreground">Ticket médio da empresa</p>
              <p className="text-3xl font-bold tabular-nums">
                {fmtBRL2(companyTicket.averageTicket)}
              </p>
            </div>
            <div className="text-xs text-muted-foreground">
              <p>
                Receita total:{' '}
                <span className="font-medium tabular-nums">{fmtBRL(companyTicket.revenue)}</span>
              </p>
              <p>
                Cupons: <span className="font-medium tabular-nums">{companyTicket.orders}</span>
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {byUnit.length > 1 && (
        <Card>
          <CardHeader className="pb-3 border-b border-border/50">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Building2 className="h-4 w-4 text-muted-foreground" /> Por unidade
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-border/40">
              {byUnit.map((m) => (
                <div key={m.key} className="flex items-center justify-between gap-3 p-3.5 text-sm">
                  <span className="font-medium">{m.label}</span>
                  <span className="text-right text-xs text-muted-foreground">
                    <span className="text-base font-semibold tabular-nums text-foreground">
                      {fmtBRL2(m.averageTicket)}
                    </span>
                    <br />
                    {fmtBRL(m.revenue)} • {m.orders} cupom(ns)
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <TrendingUp className="h-4 w-4 text-muted-foreground" /> Comparativo entre empresas
          </CardTitle>
          <CardDescription className="text-xs">
            Ticket médio consolidado de cada empresa (PDV + atendimento).
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="divide-y divide-border/40">
            {byCompany.map((m) => {
              const isCurrent = m.key === currentCompany.id
              return (
                <div
                  key={m.key}
                  className={cn(
                    'flex items-center justify-between gap-3 p-3.5 text-sm',
                    isCurrent && 'bg-primary/5',
                  )}
                >
                  <span className="font-medium">
                    {m.label}
                    {isCurrent && (
                      <Badge variant="outline" className="ml-2 text-[10px]">
                        ativa
                      </Badge>
                    )}
                  </span>
                  <span className="text-right text-xs text-muted-foreground">
                    <span className="text-base font-semibold tabular-nums text-foreground">
                      {fmtBRL2(m.averageTicket)}
                    </span>
                    <br />
                    {fmtBRL(m.revenue)} • {m.orders} cupom(ns)
                  </span>
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Painel: Mix de serviços                                             */
/* ------------------------------------------------------------------ */

const MixSection: React.FC = () => {
  const { appointments: companyAppointments, currentCompany } = useAppState()
  const [scope, setScope] = useState<'week' | 'all'>('all')

  const scopedAppointments = useMemo(
    () => companyAppointments.filter((a) => a.companyId === currentCompany.id),
    [companyAppointments, currentCompany.id],
  )

  const appointments = useMemo(() => {
    if (scope === 'all') return scopedAppointments
    const from = isoDate(startOfWeek(new Date()))
    const to = new Date(from)
    to.setDate(to.getDate() + 6)
    return scopedAppointments.filter((a) => a.date >= from && a.date <= isoDate(to))
  }, [scopedAppointments, scope])

  const mix = useMemo(() => buildServiceMix(appointments), [appointments])
  const maxRevenue = Math.max(1, ...mix.lines.map((l) => l.revenue))

  return (
    <Card>
      <CardHeader className="pb-3 border-b border-border/50">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <PieChart className="h-4 w-4 text-muted-foreground" /> Mix de serviços
            </CardTitle>
            <CardDescription className="text-xs">
              Participação de cada serviço no total de agendamentos e na receita.
            </CardDescription>
          </div>
          <Tabs value={scope} onValueChange={(v) => setScope(v as 'week' | 'all')}>
            <TabsList className="h-8">
              <TabsTrigger value="week" className="text-xs">
                Semana
              </TabsTrigger>
              <TabsTrigger value="all" className="text-xs">
                Todo o período
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {mix.lines.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            Nenhum agendamento no período selecionado.
          </p>
        ) : (
          <div className="divide-y divide-border/40">
            {mix.lines.map((l) => (
              <div key={l.serviceId} className="space-y-1.5 p-3.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium">{l.label}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {l.count} agend. ({fmtPct(l.countPercent)}) • {fmtBRL(l.revenue)} (
                    {fmtPct(l.revenuePercent)})
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary/70"
                    style={{ width: `${(l.revenue / maxRevenue) * 100}%` }}
                  />
                </div>
              </div>
            ))}
            <div className="flex items-center justify-between p-3.5 text-xs text-muted-foreground">
              <span>Total</span>
              <span className="tabular-nums">
                {mix.totalAppointments} agendamentos • {fmtBRL(mix.totalRevenue)}
              </span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/* Comparativo entre unidades                                          */
/* ------------------------------------------------------------------ */

const UnitComparisonSection: React.FC = () => {
  const { currentCompany, appointments: companyAppointments, financeEntries } = useAppState()
  const { retailSales } = useRetailState()

  const rows = useMemo(() => {
    return currentCompany.units.map((u) => {
      const appts = companyAppointments.filter((a) => a.unitId === u.id)
      const unitSales = retailSales.filter(
        (s) => s.companyId === currentCompany.id && s.storeId === u.id && s.status === 'concluida',
      )
      const revenueAtendimento = financeEntries
        .filter(
          (f) =>
            f.companyId === currentCompany.id && f.kind === 'receita' && f.origin === 'atendimento',
        )
        .reduce((sum, f) => sum + f.amount, 0)
      const revenue =
        appts.reduce((sum, a) => sum + a.price, 0) + unitSales.reduce((sum, s) => sum + s.total, 0)
      const orders = appts.length + unitSales.length
      return {
        id: u.id,
        name: u.name,
        appointments: appts.length,
        sales: unitSales.length,
        revenue,
        revenueAtendimento,
        ticket: orders > 0 ? revenue / orders : 0,
        cancelRate:
          appts.length > 0
            ? (appts.filter((a) => a.status === 'cancelled' || a.status === 'no_show').length /
                appts.length) *
              100
            : 0,
      }
    })
  }, [currentCompany, companyAppointments, financeEntries, retailSales])

  const maxRevenue = Math.max(1, ...rows.map((r) => r.revenue))

  return (
    <Card>
      <CardHeader className="pb-3 border-b border-border/50">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <BarChart3 className="h-4 w-4 text-muted-foreground" /> Comparativo entre unidades —{' '}
          {currentCompany.name}
        </CardTitle>
        <CardDescription className="text-xs">
          Agendamentos, vendas do PDV, receita e taxa de cancelamento por unidade.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 p-4">
        {rows.map((r) => (
          <div key={r.id} className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium">{r.name}</span>
              <span className="tabular-nums text-muted-foreground">
                {r.appointments} agend. • {r.sales} venda(s) • {fmtBRL(r.revenue)} • ticket{' '}
                {fmtBRL2(r.ticket)} • cancel. {fmtPct(r.cancelRate)}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary/70"
                style={{ width: `${(r.revenue / maxRevenue) * 100}%` }}
              />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/* Página BI                                                           */
/* ------------------------------------------------------------------ */

const BiView: React.FC = () => {
  const { currentCompany } = useAppState()
  const lastUpdateLabel = new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex items-center gap-3">
        <Activity className="h-5 w-5 text-muted-foreground" />
        <div>
          <h1 className="text-xl font-semibold tracking-tight">BI consolidado</h1>
          <p className="text-xs text-muted-foreground">
            Indicadores calculados sobre agenda, PDV e Financeiro — {currentCompany.name}
          </p>
          <p className="text-[10px] text-muted-foreground tabular-nums">
            Última atualização {lastUpdateLabel}
          </p>
        </div>
      </div>

      <Tabs defaultValue="ocupacao">
        <TabsList>
          <TabsTrigger value="ocupacao">Ocupação</TabsTrigger>
          <TabsTrigger value="ticket">Ticket médio</TabsTrigger>
          <TabsTrigger value="mix">Mix de serviços</TabsTrigger>
          <TabsTrigger value="unidades">Unidades</TabsTrigger>
        </TabsList>
        <TabsContent value="ocupacao" className="mt-4">
          <OccupancySection />
        </TabsContent>
        <TabsContent value="ticket" className="mt-4">
          <TicketSection />
        </TabsContent>
        <TabsContent value="mix" className="mt-4">
          <MixSection />
        </TabsContent>
        <TabsContent value="unidades" className="mt-4">
          <UnitComparisonSection />
        </TabsContent>
      </Tabs>
    </div>
  )
}

export default BiView
