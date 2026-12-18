import React, { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import {
  CONSULTATION_REMINDER_CHANNEL,
  buildConsultationReminderQueue,
  consultationEntryId,
  type ConsultationReminderEntry,
  type ConsultationReminderRecord,
} from '@/lib/consultationReminders'

/**
 * Estado da fila de LEMBRETES DE CONSULTA (padrão VaccineReminderContext).
 * A fila é derivada da agenda; o "marcar como enviado" é um despacho SIMULADO
 * com idempotência pela chave do agendamento — reenviar retorna o mesmo
 * resultado e não cria segundo registro.
 */

export type ConsultationMarkResult = 'created' | 'already'

interface ConsultationReminderState {
  /** Fila completa do período (hoje em diante), enviados ou não */
  queue: ConsultationReminderEntry[]
  /** Linhas ainda sem despacho registrado */
  pending: ConsultationReminderEntry[]
  /** Histórico de despachos simulados (da empresa ativa) */
  records: ConsultationReminderRecord[]
  isSent: (appointmentId: string) => boolean
  markAsSent: (appointmentId: string) => ConsultationMarkResult
}

const ConsultationReminderContext = createContext<ConsultationReminderState | null>(null)

export const ConsultationReminderProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { appointments, currentCompany, currentProfile } = useAppState()
  const [records, setRecords] = useState<ConsultationReminderRecord[]>([])

  const today = useMemo(() => new Date().toISOString().slice(0, 10), [])

  const queue = useMemo(
    () => buildConsultationReminderQueue({ companyId: currentCompany.id, appointments, today }),
    [appointments, currentCompany.id, today],
  )

  const isSent = useCallback(
    (appointmentId: string) => records.some((r) => r.appointmentId === appointmentId),
    [records],
  )

  const pending = useMemo(() => queue.filter((e) => !isSent(e.appointmentId)), [queue, isSent])

  const markAsSent = useCallback(
    (appointmentId: string): ConsultationMarkResult => {
      const entry = queue.find((e) => e.appointmentId === appointmentId)
      if (!entry) return 'already'
      const record: ConsultationReminderRecord = {
        id: consultationEntryId(appointmentId),
        companyId: currentCompany.id,
        appointmentId,
        status: 'sent',
        channel: CONSULTATION_REMINDER_CHANNEL,
        sentAt: new Date().toISOString(),
        sentBy: currentProfile.name,
      }
      let result: ConsultationMarkResult = 'already'
      setRecords((prev) => {
        // Idempotência: mesma consulta nunca gera segundo despacho
        if (prev.some((r) => r.appointmentId === appointmentId)) return prev
        result = 'created'
        return [...prev, record]
      })
      return result
    },
    [queue, currentCompany.id, currentProfile.name],
  )

  const value = useMemo<ConsultationReminderState>(
    () => ({ queue, pending, records, isSent, markAsSent }),
    [queue, pending, records, isSent, markAsSent],
  )

  return (
    <ConsultationReminderContext.Provider value={value}>
      {children}
    </ConsultationReminderContext.Provider>
  )
}

export const useConsultationReminderState = (): ConsultationReminderState => {
  const ctx = useContext(ConsultationReminderContext)
  if (!ctx) {
    throw new Error(
      'useConsultationReminderState deve ser usado dentro de ConsultationReminderProvider',
    )
  }
  return ctx
}
