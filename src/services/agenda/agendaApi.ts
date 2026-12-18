/**
 * Pontos de encaixe para a futura API v1 de Agenda — SEM chamadas de rede.
 *
 * Estado atual (honesto): a agenda opera 100% com estado local/demo
 * (`AppStateContext` + `src/data/demoData.ts`). Este módulo NÃO simula
 * integração: não há fetch, não há endpoint, não há backend. Ele apenas
 * concentra:
 *
 *   1. `LOCAL_AGENDA_SOURCE` — etiqueta da fonte de dados em uso hoje;
 *   2. `slotToMinutes` — conversão HH:mm → minutos do dia (regra pura);
 *   3. `findAgendaConflicts` — regra de conflito (sobreposição de intervalos
 *      do mesmo profissional/unidade/data), extraída 1:1 da checagem hoje
 *      executada em `createAppointment` (AppStateContext);
 *   4. `buildLocalAgendaAdapter` — adapter que implementa o contrato
 *      `AgendaApiV1` sobre o estado local, para uso FUTURO quando a API v1
 *      existir. Não é chamado por nenhuma tela no momento.
 *
 * Quando o backend da API v1 ficar pronto (responsabilidade do ChatGPT),
 * cria-se um `HttpAgendaApiV1` que implementa a MESMA interface
 * `AgendaApiV1` com chamadas reais — e as telas passam a receber a
 * implementação por injeção, sem mudar de comportamento.
 */

import type {
  AgendamentoV1,
  AgendaApiV1,
  ApiResultV1,
  ConflitoV1,
  ConsultarDisponibilidadePayloadV1,
  CriarAgendamentoPayloadV1,
  DisponibilidadeV1,
  SlotV1,
} from './types'

/** Fonte de dados da agenda hoje: estado local/demo (nenhuma rede envolvida) */
export const LOCAL_AGENDA_SOURCE = 'local-demo (AppStateContext + src/data)' as const

/** Fonte futura, ainda inexistente — documenta o alvo sem declará-la pronta */
export const REMOTE_AGENDA_SOURCE_V1 = 'API v1 de agenda (não implementada)' as const

/** Converte "HH:mm" em minutos do dia (regra pura, sem dependência) */
export function slotToMinutes(slot: string): number {
  const [h, m] = slot.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

/** Status que NÃO reservam a janela do profissional */
const NON_BLOCKING_STATUSES = ['cancelled', 'no_show']

/**
 * Regra de conflito da agenda (idêntica à aplicada hoje no
 * `createAppointment`): sobreposição real de intervalos
 * [inicio, fim) entre agendamentos ativos do mesmo profissional,
 * na mesma unidade e na mesma data.
 */
export function findAgendaConflicts(
  appointments: AgendamentoV1[],
  candidate: {
    companyId: string
    unitId: string
    staffId: string
    date: string
    timeSlot: string
    durationMinutes: number
  },
): ConflitoV1[] {
  const startMin = slotToMinutes(candidate.timeSlot)
  const endMin = startMin + candidate.durationMinutes

  return appointments
    .filter((a) => {
      if (a.companyId !== candidate.companyId) return false
      if (a.unitId !== candidate.unitId) return false
      if (a.date !== candidate.date) return false
      if (a.staffId !== candidate.staffId) return false
      if (NON_BLOCKING_STATUSES.includes(a.status)) return false
      const aStart = slotToMinutes(a.timeSlot)
      const aEnd = aStart + a.durationMinutes
      return aStart < endMin && startMin < aEnd
    })
    .map((a) => ({
      agendamento: a,
      janela: { inicioMin: startMin, fimMin: endMin },
    }))
}

/** Mensagem de conflito idêntica à exibida hoje pelo fluxo local */
export const AGENDA_CONFLICT_MESSAGE =
  'Conflito de horário: Este profissional já possui atendimento reservado nesta vaga.'

/**
 * Adapter do contrato `AgendaApiV1` sobre o estado local/demo.
 *
 * PONTO DE ENCAIXE: hoje NENHUMA tela usa este adapter — a agenda segue
 * operando via `AppStateContext` exatamente como antes. Ele existe para que
 * a troca futura (estado local → HTTP) seja uma substituição de
 * implementação da interface `AgendaApiV1`, sem alterar telas.
 *
 * `getAppointments` injeta o estado atual (leitura viva do contexto);
 * `create` e `updateStatus` delegam às ações do contexto — na prática, o
 * contexto continua sendo a fonte da verdade até a API v1 existir.
 */
export interface LocalAgendaAdapterDeps {
  getAppointments: () => AgendamentoV1[]
  create: (payload: CriarAgendamentoPayloadV1) => {
    success: boolean
    message: string
    appointment?: AgendamentoV1
  }
  updateStatus: (payload: {
    appointmentId: string
    action: 'start' | 'complete' | 'cancel' | 'no_show' | 'reschedule'
    params?: { newDate?: string; newTime?: string; reason?: string }
  }) => { success: boolean; message: string }
}

export function buildLocalAgendaAdapter(deps: LocalAgendaAdapterDeps): AgendaApiV1 {
  return {
    async listAgendamentos(filtros) {
      let items = deps.getAppointments()
      if (filtros?.companyId) items = items.filter((a) => a.companyId === filtros.companyId)
      if (filtros?.unitId) items = items.filter((a) => a.unitId === filtros.unitId)
      if (filtros?.date) items = items.filter((a) => a.date === filtros.date)
      if (filtros?.staffId) items = items.filter((a) => a.staffId === filtros.staffId)
      return { success: true, message: 'ok', data: items }
    },

    async createAgendamento(payload) {
      const res = deps.create(payload)
      return { success: res.success, message: res.message, data: res.appointment }
    },

    async updateStatus(payload) {
      const res = deps.updateStatus(payload)
      return { success: res.success, message: res.message }
    },

    async getDisponibilidade(payload: ConsultarDisponibilidadePayloadV1) {
      const slots: SlotV1[] = buildDaySlots(payload, deps.getAppointments())
      const result: DisponibilidadeV1 = {
        staffId: payload.staffId,
        unitId: payload.unitId,
        date: payload.date,
        slots,
      }
      return { success: true, message: 'ok', data: result }
    },

    async checkConflito(payload) {
      const conflicts = findAgendaConflicts(deps.getAppointments(), payload)
      return { success: true, message: 'ok', data: conflicts }
    },
  }
}

/**
 * Gera os slots do dia para a consulta de disponibilidade, marcando
 * livre/ocupado conforme os agendamentos ativos injetados.
 */
function buildDaySlots(
  payload: ConsultarDisponibilidadePayloadV1,
  appointments: AgendamentoV1[],
): SlotV1[] {
  const start = slotToMinutes(payload.opensAt)
  const end = slotToMinutes(payload.closesAt)
  const step = payload.durationMinutes
  const activeForDay = appointments.filter(
    (a) =>
      a.staffId === payload.staffId &&
      a.unitId === payload.unitId &&
      a.date === payload.date &&
      !NON_BLOCKING_STATUSES.includes(a.status),
  )

  const slots: SlotV1[] = []
  for (let cursor = start; cursor + step <= end; cursor += step) {
    const hh = String(Math.floor(cursor / 60)).padStart(2, '0')
    const mm = String(cursor % 60).padStart(2, '0')
    const startTime = `${hh}:${mm}`
    const slotEnd = cursor + step
    const occupied = activeForDay.some((a) => {
      const aStart = slotToMinutes(a.timeSlot)
      const aEnd = aStart + a.durationMinutes
      return aStart < slotEnd && cursor < aEnd
    })
    slots.push({
      date: payload.date,
      startTime,
      durationMinutes: step,
      staffId: payload.staffId,
      unitId: payload.unitId,
      status: occupied ? 'ocupado' : 'livre',
    })
  }
  return slots
}
