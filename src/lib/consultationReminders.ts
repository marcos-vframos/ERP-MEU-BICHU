/**
 * LEMBRETES DE CONSULTA — fila derivada da AGENDA (padrão vaccineReminders).
 *
 * Cada atendimento marcado (hoje ou futuro, não cancelado) vira um lembrete
 * de consulta para o tutor. O envio real via WhatsApp é camada SIMULADA —
 * o "marcar como enviado" registra o despacho, sem envio de verdade.
 * A idempotência vive na chave appointmentId (mesma consulta = mesmo lembrete).
 */
import type { AppointmentRecord } from '@/types/petErp'

export const CONSULTATION_REMINDER_CHANNEL = 'whatsapp' as const

export type ConsultationReminderUrgency = 'hoje' | 'amanha' | 'futura'

/** Linha da fila de lembretes de consulta, derivada de um agendamento */
export interface ConsultationReminderEntry {
  id: string
  appointmentId: string
  petId: string
  petName: string
  tutorId: string
  tutorName: string
  tutorPhone: string
  serviceLabel: string
  date: string // YYYY-MM-DD
  timeSlot: string // HH:mm
  daysToAppointment: number
  urgency: ConsultationReminderUrgency
}

/** Registro de despacho SIMULADO de um lembrete de consulta */
export interface ConsultationReminderRecord {
  id: string
  companyId: string
  appointmentId: string
  status: 'sent'
  channel: typeof CONSULTATION_REMINDER_CHANNEL
  sentAt: string
  sentBy: string
}

/** Id estável por agendamento — a fila nunca cria dois lembretes da mesma consulta */
export const consultationEntryId = (appointmentId: string) => `crem_${appointmentId}`

export const buildConsultationReminderQueue = ({
  companyId,
  appointments,
  today,
}: {
  companyId: string
  appointments: AppointmentRecord[]
  today: string
}): ConsultationReminderEntry[] =>
  appointments
    .filter(
      (a) =>
        a.companyId === companyId &&
        a.date >= today &&
        !(a.status as string).toLowerCase().includes('cancel'),
    )
    .map((a) => {
      const days = Math.round(
        (new Date(`${a.date}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) /
          86400000,
      )
      const urgency: ConsultationReminderUrgency =
        days === 0 ? 'hoje' : days === 1 ? 'amanha' : 'futura'
      return {
        id: consultationEntryId(a.id),
        appointmentId: a.id,
        petId: a.petId,
        petName: a.petName,
        tutorId: a.tutorId,
        tutorName: a.tutorName,
        tutorPhone: a.tutorPhone,
        serviceLabel: a.serviceLabel,
        date: a.date,
        timeSlot: a.timeSlot,
        daysToAppointment: days,
        urgency,
      }
    })
    .sort((x, y) =>
      x.date === y.date ? x.timeSlot.localeCompare(y.timeSlot) : x.date.localeCompare(y.date),
    )
