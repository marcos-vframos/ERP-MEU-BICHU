/**
 * LEMBRETES DE VACINAÇÃO AUTOMÁTICOS — tipos.
 *
 * A fila é derivada do prontuário (ClinicalVaccine): cada vacina com
 * nextDueDate dentro da janela de 45 dias (ou vencida) gera um lembrete
 * por pet. O ENVIO É SIMULADO (canal planejado: WhatsApp) — a integração
 * real não existe; o despacho fica na camada simulada como o resto do ERP.
 */
import type { ClinicalVaccine, PetRecord, TutorContact } from '@/types/petErp'

/** Registro de envio de um lembrete (estado em memória, por empresa) */
export interface VaccineReminderRecord {
  id: string
  companyId: string
  petId: string
  vaccineId: string
  status: 'sent'
  channel: VaccineReminderChannel
  sentAt: string // YYYY-MM-DD HH:mm
  sentBy: string
}

/** Situação da vacina na janela de lembrete */
export type VaccineDueStatus = 'vencida' | 'vencendo' | 'agendada'

/** Um lembrete da fila, por pet + vacina */
export interface VaccineReminder {
  id: string
  companyId: string
  petId: string
  tutorId: string
  vaccineName: string
  nextDueDate: string // YYYY-MM-DD
  /** Preenchido quando o lembrete foi marcado como enviado (simulado) */
  sentAt?: string
  sentChannel?: VaccineReminderChannel
  sentBy?: string
}

/** Canal de envio SIMULADO (WhatsApp é o planejado; envio real depende de integração) */
export type VaccineReminderChannel = 'whatsapp' | 'sms' | 'email'

export const VACCINE_REMINDER_CHANNEL_LABELS: Record<VaccineReminderChannel, string> = {
  whatsapp: 'WhatsApp (simulado)',
  sms: 'SMS (simulado)',
  email: 'E-mail (simulado)',
}

/** Pet + tutor envolvidos no lembrete (dados derivados do prontuário) */
export interface VaccineReminderTarget {
  vaccine: ClinicalVaccine
  pet: PetRecord
  tutor: TutorContact
  dueStatus: VaccineDueStatus
  daysUntilDue: number
}
