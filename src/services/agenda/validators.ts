/**
 * Validadores de conteúdo do adapter HTTP da agenda (CICLOS 009, 010 e 011).
 *
 * Cada método do `AgendaApiV1` valida que o payload retornado corresponde ao
 * esperado para ele — além do envelope `ApiResultV1` genérico. Defeito 6 da
 * auditoria (PR #5): um `data` divergente (ex.: lista de agendamentos no lugar
 * de disponibilidade) não pode ser apresentado como sucesso.
 *
 * CICLO 010 (reauditoria, PR #5 comentário 7916232247): validação PROFUNDA
 * das respostas — UUIDs reais, datas e horários EXISTENTES no calendário,
 * enums do domínio (`ServiceType`, `AppointmentStatus`), duração inteira
 * positiva e preço >= 0. E a resposta de disponibilidade é validada por
 * COERÊNCIA com os parâmetros solicitados (staffId/unitId/date e janela de
 * slots dentro de opensAt–closesAt, sem sobreposição e com duração coerente).
 *
 * Validadores PROFUNDOS apenas nas formas de resposta (o servidor manda);
 * payloads ENVIADOS seguem os tipos do contrato (`types.ts`), que já garantem
 * a forma no TypeScript — sem duplicar validação de saída.
 */

import type { AppointmentStatus, ServiceType } from '@/types/petErp'
import type {
  AgendamentoV1,
  AgendaApiMethodV1,
  ApiResultV1,
  ConflitoV1,
  DisponibilidadeV1,
  SlotV1,
} from './types'

/** Falha fechada quando o conteúdo diverge do esperado para o método. */
export const AGENDA_API_CONTENT_MESSAGE =
  'A API de agenda retornou um conteúdo inesperado. Tente novamente em instantes.'

const APPOINTMENT_STATUSES: readonly AppointmentStatus[] = [
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
  'no_show',
  'rescheduled',
]

const SERVICE_TYPES: readonly ServiceType[] = [
  'banho',
  'tosa',
  'banho_e_tosa',
  'consulta',
  'retorno',
  'cirurgia',
  'daycare',
  'hospedagem',
  'passeio',
  'adestramento',
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function isString(value: unknown): value is string {
  return typeof value === 'string'
}

export function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/** UUID v7 (o backend da agenda v1 gera UUIDs versão 7). */
export function isUuidV7(value: unknown): value is string {
  return (
    isString(value) &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  )
}

/** UUID canônico do PostgreSQL. O gateway aceita identificadores sem exigir versão ou variante. */
export function isUuid(value: unknown): value is string {
  return (
    isString(value) && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  )
}

/**
 * Compara dois UUIDs sem distinção de maiúsculas/minúsculas (o domínio pode
 * trazer caixa diferente entre solicitação e resposta).
 */
export function sameUuid(a: unknown, b: unknown): boolean {
  return isUuid(a) && isUuid(b) && a.toLowerCase() === b.toLowerCase()
}

/**
 * Chave de idempotência válida: string NÃO vazia depois de trim (rejeita
 * string só de espaços), até 200 caracteres.
 */
export function isValidIdempotencyKeyShape(value: unknown): value is string {
  if (!isString(value)) return false
  const trimmed = value.trim()
  return trimmed.length > 0 && value.length <= 200
}

/** HH:mm com HORA e MINUTO REAIS (00–23 / 00–59) — não só o formato. */
function isTimeSlot(value: unknown): value is string {
  if (!isString(value) || !/^\d{2}:\d{2}$/.test(value)) return false
  const [h, m] = value.split(':')
  return Number(h) <= 23 && Number(m) <= 59
}

/** YYYY-MM-DD que existe no calendário (fev 29 só em ano bissexto). */
export function isIsoDate(value: unknown): value is string {
  if (!isString(value) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

/** Duração em minutos: inteira e positiva. */
function isDurationMinutes(value: unknown): value is number {
  return isNumber(value) && Number.isInteger(value) && value > 0
}

/** Preço em R$: número finito >= 0. */
function isPrice(value: unknown): value is number {
  return isNumber(value) && value >= 0
}

/** `status` deve ser um dos enums do domínio (`AppointmentStatus`). */
function isAppointmentStatus(value: unknown): value is AppointmentStatus {
  return isString(value) && (APPOINTMENT_STATUSES as readonly string[]).includes(value)
}

/** `service` deve ser um dos enums do domínio (`ServiceType`). */
function isServiceType(value: unknown): value is ServiceType {
  return isString(value) && (SERVICE_TYPES as readonly string[]).includes(value)
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isString)
}

/** `AgendamentoV1` (= `AppointmentRecord`) — todos os campos obrigatórios do domínio */
export function isAgendamentoV1(value: unknown): value is AgendamentoV1 {
  if (!isRecord(value)) return false
  return (
    isUuid(value.id) &&
    isUuid(value.companyId) &&
    isUuid(value.unitId) &&
    isUuid(value.tutorId) &&
    isString(value.tutorName) &&
    isString(value.tutorPhone) &&
    isUuid(value.petId) &&
    isString(value.petName) &&
    isServiceType(value.service) &&
    isString(value.serviceLabel) &&
    isUuid(value.staffId) &&
    isString(value.staffName) &&
    isIsoDate(value.date) &&
    isTimeSlot(value.timeSlot) &&
    isDurationMinutes(value.durationMinutes) &&
    isAppointmentStatus(value.status) &&
    isString(value.notes) &&
    isPrice(value.price) &&
    (value.historyLog === undefined || isStringArray(value.historyLog))
  )
}

export function isAgendamentoList(value: unknown): value is AgendamentoV1[] {
  return Array.isArray(value) && value.every(isAgendamentoV1)
}

export function isSlotV1(value: unknown): value is SlotV1 {
  if (!isRecord(value)) return false
  return (
    isIsoDate(value.date) &&
    isTimeSlot(value.startTime) &&
    isDurationMinutes(value.durationMinutes) &&
    isUuid(value.staffId) &&
    isUuid(value.unitId) &&
    (value.status === 'livre' || value.status === 'ocupado')
  )
}

/** Minutos do dia de um HH:mm (auxiliar de coerência da disponibilidade). */
export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

/**
 * Coerência da resposta de disponibilidade com o payload solicitado
 * (CICLO 011 — correção 4 da reauditoria, comentário 7918885549):
 * staffId/unitId/date iguais aos pedidos (comparação de UUID sem distinção de
 * caixa) e a GRADE COMPLETA esperada —
 * - QUANTIDADE: exatamente floor((closesAt−opensAt)/duração) slots (a resposta
 *   traz livres E ocupados — o `status` do SlotV1 distingue — então faltar
 *   slot é divergência, não agenda cheia);
 * - ALINHAMENTO: cada slot i começa EXATAMENTE em opensAt + i·duração
 *   (elimina de uma vez slots desalinhados, fora da janela, lacunas na
 *   sequência, repetições e sobreposições);
 * - DURAÇÃO: cada slot com EXATAMENTE a duração solicitada.
 */
export function isCoerenteComSolicitacao(
  disponibilidade: DisponibilidadeV1,
  solicitacao: {
    staffId: string
    unitId: string
    date: string
    durationMinutes: number
    opensAt: string
    closesAt: string
  },
): boolean {
  if (
    !sameUuid(disponibilidade.staffId, solicitacao.staffId) ||
    !sameUuid(disponibilidade.unitId, solicitacao.unitId) ||
    disponibilidade.date !== solicitacao.date
  ) {
    return false
  }
  const openMin = timeToMinutes(solicitacao.opensAt)
  const closeMin = timeToMinutes(solicitacao.closesAt)
  if (closeMin <= openMin) return false
  const duration = solicitacao.durationMinutes
  if (!Number.isInteger(duration) || duration <= 0) return false

  // QUANTIDADE: a grade esperada para a janela solicitada.
  const expectedCount = Math.floor((closeMin - openMin) / duration)
  if (disponibilidade.slots.length !== expectedCount) return false

  const ordered = [...disponibilidade.slots].sort(
    (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime),
  )
  for (let i = 0; i < ordered.length; i++) {
    const slot = ordered[i]
    if (!sameUuid(slot.staffId, solicitacao.staffId)) return false
    if (!sameUuid(slot.unitId, solicitacao.unitId)) return false
    if (slot.date !== solicitacao.date) return false
    // Duração: cada slot tem EXATAMENTE a duração solicitada (divergente →
    // falha de conteúdo).
    if (slot.durationMinutes !== duration) return false
    // ALINHAMENTO + SEQUÊNCIA: o slot i começa em opensAt + i·duração —
    // desalinhado, fora da janela, lacuna, repetição ou sobreposição falham.
    if (timeToMinutes(slot.startTime) !== openMin + i * duration) return false
  }
  return true
}

export function isDisponibilidadeV1(
  value: unknown,
  solicitacao?: {
    staffId: string
    unitId: string
    date: string
    durationMinutes: number
    opensAt: string
    closesAt: string
  },
): value is DisponibilidadeV1 {
  if (!isRecord(value)) return false
  const base =
    isString(value.staffId) &&
    isString(value.unitId) &&
    isIsoDate(value.date) &&
    Array.isArray(value.slots) &&
    value.slots.every(isSlotV1)
  if (!base) return false
  if (solicitacao && !isCoerenteComSolicitacao(value as unknown as DisponibilidadeV1, solicitacao))
    return false
  return true
}

export function isConflitoList(value: unknown): value is ConflitoV1[] {
  if (!Array.isArray(value)) return false
  return value.every((c) => {
    if (!isRecord(c)) return false
    return (
      isAgendamentoV1(c.agendamento) &&
      isRecord(c.janela) &&
      isNumber(c.janela.inicioMin) &&
      isNumber(c.janela.fimMin) &&
      c.janela.fimMin > c.janela.inicioMin
    )
  })
}

/**
 * Valida o `data` de um resultado conforme o método chamado. `undefined` é
 * aceito apenas nos métodos cujo contrato não promete `data` (updateStatus).
 *
 * `getDisponibilidade` recebe opcionalmente o payload ENVIADO para validar a
 * COERÊNCIA da resposta com os parâmetros solicitados (item 5 da reauditoria).
 */
export function validateContentForMethod<T>(
  method: AgendaApiMethodV1,
  result: ApiResultV1<unknown>,
  solicitacao?: {
    staffId: string
    unitId: string
    date: string
    durationMinutes: number
    opensAt: string
    closesAt: string
  },
): ApiResultV1<T> {
  if (!result.success) {
    // Falha do servidor: o conteúdo segue como veio (pode trazer ConflitoV1[]
    // no 409, por exemplo) — a validação de forma só se aplica a sucesso.
    return result as ApiResultV1<T>
  }
  const data = result.data
  const ok =
    method === 'updateStatus'
      ? data === undefined
      : method === 'listAgendamentos'
        ? data !== undefined && isAgendamentoList(data)
        : method === 'createAgendamento'
          ? isAgendamentoV1(data)
          : method === 'getDisponibilidade'
            ? isDisponibilidadeV1(data, solicitacao)
            : data !== undefined && isConflitoList(data)
  if (ok) return result as ApiResultV1<T>
  return { success: false, message: AGENDA_API_CONTENT_MESSAGE }
}
