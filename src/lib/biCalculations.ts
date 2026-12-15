import type { AppointmentRecord, BusinessCompany, ServiceType } from '@/types/petErp'
import type { FinanceEntry } from '@/types/finance'
import type { RetailSale } from '@/types/petErp'
import { DEMO_SERVICES } from '@/data/demoData'

/* ------------------------------------------------------------------ */
/* Fase 5 — BI consolidado: cálculos puros sobre os dados existentes   */
/* (agenda, PDV e Financeiro) — sem fontes de verdade duplicadas       */
/* ------------------------------------------------------------------ */

/** Janela da grade da agenda (igual à AgendaWeekGrid: 08:00–21:00) */
export const AGENDA_START_HOUR = 8
export const AGENDA_END_HOUR = 21

const NON_BLOCKING_STATUS = ['cancelled', 'no_show', 'rescheduled']

/** Minutos ocupados de um agendamento dentro da janela da grade */
export const appointmentOccupiedMinutes = (apt: AppointmentRecord): number => {
  if (NON_BLOCKING_STATUS.includes(apt.status)) return 0
  const [h, m] = apt.timeSlot.split(':').map(Number)
  const start = (h || 0) * 60 + (m || 0)
  const windowStart = AGENDA_START_HOUR * 60
  const windowEnd = AGENDA_END_HOUR * 60
  const from = Math.max(start, windowStart)
  const to = Math.min(start + apt.durationMinutes, windowEnd)
  return Math.max(0, to - from)
}

export interface ProfessionalOccupancy {
  staffId: string
  staffName: string
  /** Minutos ocupados com atendimentos ativos na semana */
  busyMinutes: number
  /** Minutos disponíveis na janela da grade na semana (7 dias) */
  capacityMinutes: number
  /** Percentual de ocupação (0–100) */
  occupancyPercent: number
  appointmentsCount: number
}

/** Ocupação por profissional a partir dos agendamentos da semana (unidade ativa) */
export const buildOccupancyByProfessional = (
  weekAppointments: AppointmentRecord[],
  staffOptions: { id: string; name: string }[],
): ProfessionalOccupancy[] => {
  const capacityPerStaff = (AGENDA_END_HOUR - AGENDA_START_HOUR) * 60 * 7
  const byStaff = new Map<string, { name: string; busy: number; count: number }>()

  staffOptions.forEach((s) => byStaff.set(s.id, { name: s.name, busy: 0, count: 0 }))

  weekAppointments.forEach((apt) => {
    const minutes = appointmentOccupiedMinutes(apt)
    const current = byStaff.get(apt.staffId) ?? { name: apt.staffName, busy: 0, count: 0 }
    current.busy += minutes
    current.count += 1
    byStaff.set(apt.staffId, current)
  })

  return [...byStaff.entries()]
    .map(([staffId, info]) => ({
      staffId,
      staffName: info.name,
      busyMinutes: info.busy,
      capacityMinutes: capacityPerStaff,
      occupancyPercent: capacityPerStaff > 0 ? (info.busy / capacityPerStaff) * 100 : 0,
      appointmentsCount: info.count,
    }))
    .sort((a, b) => b.occupancyPercent - a.occupancyPercent)
}

export interface TicketMetric {
  /** Chave da dimensão (unitId / companyId / 'total') */
  key: string
  label: string
  revenue: number
  orders: number
  /** Ticket médio = receita / nº de cupons (0 quando sem vendas) */
  averageTicket: number
}

const ticketOf = (key: string, label: string, revenue: number, orders: number): TicketMetric => ({
  key,
  label,
  revenue,
  orders,
  averageTicket: orders > 0 ? revenue / orders : 0,
})

/**
 * Ticket médio por unidade: PDV (vendas concluídas, por storeId) + receitas
 * do Financeiro (por unidade quando o cupom tem unidade — demo: por empresa).
 * Cupons = vendas do PDV + lançamentos de receita originados de atendimento.
 */
export const buildTicketByUnit = (
  company: BusinessCompany,
  sales: RetailSale[],
  financeEntries: FinanceEntry[],
): TicketMetric[] => {
  const unitMetrics = new Map<string, { revenue: number; orders: number }>()

  company.units.forEach((u) => unitMetrics.set(u.id, { revenue: 0, orders: 0 }))

  // Vendas do PDV da empresa (cupons concluídos, atribuídos à loja/unidade)
  sales
    .filter((s) => s.companyId === company.id && s.status === 'concluida')
    .forEach((s) => {
      const slot = unitMetrics.get(s.storeId) ?? { revenue: 0, orders: 0 }
      slot.revenue += s.total
      slot.orders += 1
      unitMetrics.set(s.storeId, slot)
    })

  // Receitas do Financeiro com origem em atendimento (também são "cupons")
  financeEntries
    .filter((f) => f.companyId === company.id && f.kind === 'receita' && f.origin === 'atendimento')
    .forEach((f) => {
      // Atendimento pertence à unidade do agendamento de origem quando rastreável;
      // na demo cai na unidade ativa da empresa (primeira)
      const fallbackUnit = company.units[0]?.id
      if (!fallbackUnit) return
      const slot = unitMetrics.get(fallbackUnit) ?? { revenue: 0, orders: 0 }
      slot.revenue += f.amount
      slot.orders += 1
      unitMetrics.set(fallbackUnit, slot)
    })

  return company.units
    .map((u) => {
      const slot = unitMetrics.get(u.id) ?? { revenue: 0, orders: 0 }
      return ticketOf(u.id, u.name, slot.revenue, slot.orders)
    })
    .filter((m) => m.orders > 0)
}

/** Ticket médio consolidado da empresa (todas as unidades + PDV + financeiro) */
export const buildCompanyTicket = (
  company: BusinessCompany,
  sales: RetailSale[],
  financeEntries: FinanceEntry[],
): TicketMetric => {
  const pdv = sales.filter((s) => s.companyId === company.id && s.status === 'concluida')
  const atendimentos = financeEntries.filter(
    (f) => f.companyId === company.id && f.kind === 'receita' && f.origin === 'atendimento',
  )
  const revenue =
    pdv.reduce((sum, s) => sum + s.total, 0) + atendimentos.reduce((sum, f) => sum + f.amount, 0)
  return ticketOf(company.id, company.name, revenue, pdv.length + atendimentos.length)
}

/** Ticket médio por empresa (comparativo entre empresas) */
export const buildTicketByCompany = (
  companies: BusinessCompany[],
  sales: RetailSale[],
  financeEntries: FinanceEntry[],
): TicketMetric[] =>
  companies.map((c) => buildCompanyTicket(c, sales, financeEntries)).filter((m) => m.orders > 0)

export interface ServiceMixLine {
  serviceId: ServiceType
  label: string
  count: number
  /** Participação no total de agendamentos (%) */
  countPercent: number
  revenue: number
  /** Participação na receita (%) */
  revenuePercent: number
}

/** Mix de serviços: participação por nº de agendamentos e por receita */
export const buildServiceMix = (
  appointments: AppointmentRecord[],
): { lines: ServiceMixLine[]; totalAppointments: number; totalRevenue: number } => {
  const byService = new Map<ServiceType, { count: number; revenue: number; label: string }>()
  let totalAppointments = 0
  let totalRevenue = 0

  appointments
    .filter((a) => !NON_BLOCKING_STATUS.includes(a.status))
    .forEach((apt) => {
      const slot = byService.get(apt.service) ?? { count: 0, revenue: 0, label: apt.serviceLabel }
      slot.count += 1
      slot.revenue += apt.price
      slot.label = apt.serviceLabel || slot.label
      byService.set(apt.service, slot)
      totalAppointments += 1
      totalRevenue += apt.price
    })

  const lines: ServiceMixLine[] = [...byService.entries()]
    .map(([serviceId, slot]) => ({
      serviceId,
      label: slot.label || DEMO_SERVICES.find((s) => s.id === serviceId)?.label || serviceId,
      count: slot.count,
      countPercent: totalAppointments > 0 ? (slot.count / totalAppointments) * 100 : 0,
      revenue: slot.revenue,
      revenuePercent: totalRevenue > 0 ? (slot.revenue / totalRevenue) * 100 : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue)

  return { lines, totalAppointments, totalRevenue }
}
