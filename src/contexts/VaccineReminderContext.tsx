/**
 * LEMBRETES DE VACINAÇÃO AUTOMÁTICOS — fila por pet, marcar-envio simulado.
 *
 * Estado em MEMÓRIA (padrão RetailStateContext). A fila é DERIVADA do
 * prontuário: cada ClinicalVaccine com nextDueDate dentro da janela de 45
 * dias (ou vencida) vira um lembrete. O envio real (WhatsApp) é planejado —
 * o "marcar como enviado" registra o DESPACHO SIMULADO, sem envio real.
 * Idempotente: marcar duas vezes NÃO duplica (retorna o registro anterior).
 */
import React, { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useAppState } from '@/contexts/AppStateContext'
import type { VaccineReminderRecord } from '@/types/vaccineReminders'
import { DEMO_VACCINE_REMINDER_RECORDS } from '@/data/vaccineReminderData'
import {
  VACCINE_REMINDER_WINDOW_DAYS,
  buildVaccineReminderQueue,
  type VaccineReminderEntry,
} from '@/lib/vaccineReminders'

interface VaccineReminderContextType {
  /** Fila de lembretes derivada do prontuário (janela de 45 dias) */
  queue: VaccineReminderEntry[]
  /** Registros de envio da empresa ativa (histórico) */
  records: VaccineReminderRecord[]

  /** Marca lembrete como enviado (canal simulado) — idempotente */
  markAsSent: (
    petId: string,
    vaccineId: string,
    channel: VaccineReminderRecord['channel'],
  ) => { success: boolean; message: string }

  /** True quando já existe registro de envio para o lembrete */
  isSent: (petId: string, vaccineId: string) => boolean

  /** Janela configurada (dias antes do vencimento), fixa = 45 */
  windowDays: number
}

const VaccineReminderContext = createContext<VaccineReminderContextType | undefined>(undefined)

const nowStamp = () => new Date().toISOString().slice(0, 16).replace('T', ' ')

export const VaccineReminderProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentCompany, pets, tutors, vaccines } = useAppState()
  const companyId = currentCompany.id

  const [allRecords, setAllRecords] = useState<VaccineReminderRecord[]>(
    DEMO_VACCINE_REMINDER_RECORDS,
  )

  /** Fila derivada do prontuário (memoizada) — janela de 45 dias */
  const queue = useMemo(
    () =>
      buildVaccineReminderQueue({
        companyId,
        vaccines,
        pets,
        tutors,
        records: allRecords,
        windowDays: VACCINE_REMINDER_WINDOW_DAYS,
        today: new Date().toISOString().slice(0, 10),
      }),
    [companyId, vaccines, pets, tutors, allRecords],
  )

  /** Registros de envio da empresa ativa (mais recentes primeiro) */
  const records = useMemo(
    () =>
      allRecords
        .filter((r) => r.companyId === companyId)
        .sort((a, b) => (a.sentAt < b.sentAt ? 1 : -1)),
    [allRecords, companyId],
  )

  /** Já existe registro deste lembrete? (idempotência) */
  const findRecord = useCallback(
    (petId: string, vaccineId: string) =>
      allRecords.find(
        (r) => r.companyId === companyId && r.petId === petId && r.vaccineId === vaccineId,
      ),
    [allRecords, companyId],
  )

  const isSent = useCallback(
    (petId: string, vaccineId: string) => findRecord(petId, vaccineId) !== undefined,
    [findRecord],
  )

  /**
   * Marca como ENVIADO (despacho SIMULADO). IDEMPOTENTE: se já existe registro
   * para o par pet+vacina na empresa, retorna o resultado anterior sem duplicar.
   */
  const markAsSent = useCallback(
    (petId: string, vaccineId: string, channel: VaccineReminderRecord['channel']) => {
      const existing = findRecord(petId, vaccineId)
      if (existing) {
        return {
          success: true,
          message: `Lembrete já registrado como enviado em ${existing.sentAt} via ${existing.channel} (não duplicado).`,
        }
      }
      const pet = pets.find((p) => p.id === petId)
      if (!pet) return { success: false, message: 'Pet não encontrado.' }
      const record: VaccineReminderRecord = {
        id: `vrem_${Date.now()}`,
        companyId,
        petId,
        vaccineId,
        status: 'sent',
        channel,
        sentAt: nowStamp(),
        sentBy: 'Recepção (despacho simulado)',
      }
      setAllRecords((prev) => [record, ...prev])
      toast.info(
        `Despacho SIMULADO: lembrete de ${pet.name} marcado como enviado via ${channel}. Nenhum envio real foi feito (integração planejada).`,
      )
      return {
        success: true,
        message: `Lembrete marcado como enviado (despacho simulado via ${channel}).`,
      }
    },
    [findRecord, pets, companyId],
  )

  return (
    <VaccineReminderContext.Provider
      value={{ queue, records, markAsSent, isSent, windowDays: VACCINE_REMINDER_WINDOW_DAYS }}
    >
      {children}
    </VaccineReminderContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useVaccineReminderState = () => {
  const ctx = useContext(VaccineReminderContext)
  if (!ctx)
    throw new Error('useVaccineReminderState deve ser usado dentro de VaccineReminderProvider')
  return ctx
}
