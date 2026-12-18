/**
 * Contrato tipado da futura API v1 de Agenda (ERP Meu Bichu).
 *
 * Este módulo é APENAS o contrato — nenhuma chamada de rede acontece aqui.
 * A agenda hoje opera 100% com estado local/demo (AppStateContext + src/data/);
 * quando o backend da API v1 existir (responsabilidade do ChatGPT), o adapter
 * HTTP em `agendaApi.ts` implementa estas interfaces sem alterar as telas.
 *
 * Mapeamento com os tipos de domínio reais (`src/types/petErp.ts`):
 *   Agendamento   → AppointmentRecord
 *   Slot          → faixa de horário (data + HH:mm + duração)
 *   Disponibilidade → lista de slots livres/ocupados de um profissional
 *   Conflito      → sobreposição de intervalos no mesmo profissional/unidade
 */

import type { AppointmentRecord, AppointmentStatus, ServiceType } from '@/types/petErp'

/** Entidade agendamento da API v1 (espelha o AppointmentRecord do app) */
export type AgendamentoV1 = AppointmentRecord

/** Status de agendamento aceitos pela API v1 (mesmos do domínio) */
export type AgendamentoStatusV1 = AppointmentStatus

/** Ações de ciclo de vida suportadas pela API v1 (espelham updateAppointmentStatus) */
export type AgendamentoAcaoV1 = 'start' | 'complete' | 'cancel' | 'no_show' | 'reschedule'

/** Payload de criação de agendamento (espelha a assinatura de createAppointment) */
export interface CriarAgendamentoPayloadV1 {
  tutorId: string
  petId: string
  service: ServiceType
  staffId: string
  unitId: string
  /** Data ISO YYYY-MM-DD */
  date: string
  /** Horário HH:mm */
  timeSlot: string
  durationMinutes: number
  notes: string
  /** Chave de idempotência opcional (a API gera uma quando ausente) */
  idempotencyKey?: string
}

/** Parâmetros de atualização de status (reagendar exige nova data/hora) */
export interface AtualizarStatusPayloadV1 {
  appointmentId: string
  action: AgendamentoAcaoV1
  params?: { newDate?: string; newTime?: string; reason?: string }
}

/** Slot de horário da grade de agenda (API v1) */
export interface SlotV1 {
  /** Data ISO YYYY-MM-DD */
  date: string
  /** Início HH:mm */
  startTime: string
  /** Duração em minutos */
  durationMinutes: number
  /** Profissional dono do slot */
  staffId: string
  /** Unidade do slot */
  unitId: string
  /** Livre = pode ser reservado; ocupado = já existe agendamento ativo */
  status: 'livre' | 'ocupado'
}

/** Consulta de disponibilidade de um profissional em um período */
export interface ConsultarDisponibilidadePayloadV1 {
  staffId: string
  unitId: string
  /** Data ISO YYYY-MM-DD (dia único por consulta) */
  date: string
  /** Duração pretendida (minutos) para cálculo dos slots */
  durationMinutes: number
  /** Horário de abertura da agenda, HH:mm */
  opensAt: string
  /** Horário de fechamento da agenda, HH:mm */
  closesAt: string
}

/** Resposta de disponibilidade: slots gerados + conflitos detectados */
export interface DisponibilidadeV1 {
  staffId: string
  unitId: string
  date: string
  slots: SlotV1[]
}

/** Conflito detectado: sobreposição com um agendamento existente */
export interface ConflitoV1 {
  /** Agendamento ativo que causou o conflito */
  agendamento: AgendamentoV1
  /** Janela conflitante em minutos do dia */
  janela: { inicioMin: number; fimMin: number }
}

/** Resposta genérica da API v1 (espelha o formato retornado hoje pelo estado local) */
export interface ApiResultV1<T = undefined> {
  success: boolean
  message: string
  /** Presente em criações e leituras */
  data?: T
}

/** Contrato da API v1 de Agenda — a ser implementado pelo adapter HTTP futuramente */
export interface AgendaApiV1 {
  /** Lista agendamentos (filtros opcionais por empresa/unidade/data/profissional) */
  listAgendamentos(filtros?: {
    companyId?: string
    unitId?: string
    date?: string
    staffId?: string
  }): Promise<ApiResultV1<AgendamentoV1[]>>

  /** Cria um agendamento (idempotente; valida conflito antes de confirmar) */
  createAgendamento(payload: CriarAgendamentoPayloadV1): Promise<ApiResultV1<AgendamentoV1>>

  /** Aplica ação de ciclo de vida (iniciar, concluir, cancelar, falta, reagendar) */
  updateStatus(payload: AtualizarStatusPayloadV1): Promise<ApiResultV1>

  /** Consulta slots livres/ocupados de um profissional em uma data */
  getDisponibilidade(
    payload: ConsultarDisponibilidadePayloadV1,
  ): Promise<ApiResultV1<DisponibilidadeV1>>

  /** Verifica conflito de uma janela candidata SEM criar o agendamento */
  checkConflito(payload: {
    companyId: string
    unitId: string
    staffId: string
    date: string
    timeSlot: string
    durationMinutes: number
  }): Promise<ApiResultV1<ConflitoV1[]>>
}
