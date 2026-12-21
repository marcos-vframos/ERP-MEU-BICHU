/**
 * Validadores de conteúdo do adapter HTTP da agenda (CICLO 009).
 *
 * Cada método do `AgendaApiV1` valida que o payload retornado corresponde ao
 * esperado para ele — além do envelope `ApiResultV1` genérico. Defeito 6 da
 * auditoria (PR #5): um `data` divergente (ex.: lista de agendamentos no lugar
 * de disponibilidade) não pode ser apresentado como sucesso.
 *
 * Validadores PROFUNDOS apenas nas formas de resposta (o servidor manda);
 * payloads ENVIADOS seguem os tipos do contrato (`types.ts`), que já garantem
 * a forma no TypeScript — sem duplicar validação de saída.
 */

import type { AgendamentoV1, ApiResultV1, ConflitoV1, DisponibilidadeV1, SlotV1 } from './types'

/** Falha fechada quando o conteúdo diverge do esperado para o método. */
export const AGENDA_API_CONTENT_MESSAGE =
  'A API de agenda retornou um conteúdo inesperado. Tente novamente em instantes.'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function isString(value: unknown): value is string {
  return typeof value === 'string'
}

export function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/** HH:mm (o domínio usa este formato em date/timeSlot) */
function isTimeSlot(value: unknown): value is string {
  return isString(value) && /^\d{2}:\d{2}$/.test(value)
}

/** YYYY-MM-DD (datas ISO do domínio) */
export function isIsoDate(value: unknown): value is string {
  return isString(value) && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isString)
}

/** `AgendamentoV1` (= `AppointmentRecord`) — todos os campos obrigatórios do domínio */
export function isAgendamentoV1(value: unknown): value is AgendamentoV1 {
  if (!isRecord(value)) return false
  return (
    isString(value.id) &&
    isString(value.companyId) &&
    isString(value.unitId) &&
    isString(value.tutorId) &&
    isString(value.tutorName) &&
    isString(value.tutorPhone) &&
    isString(value.petId) &&
    isString(value.petName) &&
    isString(value.service) &&
    isString(value.serviceLabel) &&
    isString(value.staffId) &&
    isString(value.staffName) &&
    isIsoDate(value.date) &&
    isTimeSlot(value.timeSlot) &&
    isNumber(value.durationMinutes) &&
    isString(value.status) &&
    isString(value.notes) &&
    isNumber(value.price) &&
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
    isNumber(value.durationMinutes) &&
    isString(value.staffId) &&
    isString(value.unitId) &&
    (value.status === 'livre' || value.status === 'ocupado')
  )
}

export function isDisponibilidadeV1(value: unknown): value is DisponibilidadeV1 {
  if (!isRecord(value)) return false
  return (
    isString(value.staffId) &&
    isString(value.unitId) &&
    isIsoDate(value.date) &&
    Array.isArray(value.slots) &&
    value.slots.every(isSlotV1)
  )
}

export function isConflitoList(value: unknown): value is ConflitoV1[] {
  if (!Array.isArray(value)) return false
  return value.every((c) => {
    if (!isRecord(c)) return false
    return (
      isAgendamentoV1(c.agendamento) &&
      isRecord(c.janela) &&
      isNumber(c.janela.inicioMin) &&
      isNumber(c.janela.fimMin)
    )
  })
}

/**
 * Valida o `data` de um resultado conforme o método chamado. `undefined` é
 * aceito apenas nos métodos cujo contrato não promete `data` (updateStatus).
 */
export function validateContentForMethod<T>(
  method:
    | 'listAgendamentos'
    | 'createAgendamento'
    | 'updateStatus'
    | 'getDisponibilidade'
    | 'checkConflito',
  result: ApiResultV1<unknown>,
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
            ? isDisponibilidadeV1(data)
            : data !== undefined && isConflitoList(data)
  if (ok) return result as ApiResultV1<T>
  return { success: false, message: AGENDA_API_CONTENT_MESSAGE }
}
