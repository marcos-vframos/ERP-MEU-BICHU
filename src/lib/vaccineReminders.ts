/**
 * Regras dos LEMBRETES DE VACINAÇÃO — fila derivada do prontuário.
 * Janela: 45 dias antes do vencimento (motor do CRM em clinicalRules/CrmState).
 */
import type { ClinicalVaccine, PetRecord, TutorContact } from '@/types/petErp'
import type { VaccineReminderRecord } from '@/types/vaccineReminders'

/** Janela canônica (mesma do CRM: VACCINE_WINDOW_DAYS = 45) */
export const VACCINE_REMINDER_WINDOW_DAYS = 45

/** Data YYYY-MM-DD (hoje) */
export const todayISO = () => new Date().toISOString().slice(0, 10)

/** Diferença em dias entre datas ISO (a - b) */
export const daysBetween = (a: string, b: string): number =>
  Math.round((new Date(a).getTime() - new Date(b).getTime()) / 86400000)

/** Situação do lembrete em relação ao vencimento */
export type VaccineReminderUrgency = 'vencida' | 'hoje' | 'vencendo' | 'agendada'

export interface VaccineReminderEntry {
  /** Id estável do lembrete (pet + vacina) */
  id: string
  companyId: string
  petId: string
  petName: string
  tutorId: string
  tutorName: string
  tutorPhone: string
  vaccineId: string
  vaccineName: string
  appliedAt: string
  dueDate: string
  daysToDue: number
  urgency: VaccineReminderUrgency
  /** Registro de envio (quando já marcado como enviado) */
  record?: VaccineReminderRecord
}

/** Constrói a fila de lembretes a partir das vacinas do prontuário */
export const buildVaccineReminderQueue = (opts: {
  companyId: string
  vaccines: ClinicalVaccine[]
  pets: PetRecord[]
  tutors: TutorContact[]
  records: VaccineReminderRecord[]
  windowDays: number
  today: string
}): VaccineReminderEntry[] => {
  const { companyId, vaccines, pets, tutors, records, windowDays, today } = opts
  const entries: VaccineReminderEntry[] = []

  for (const vac of vaccines) {
    const pet = pets.find((p) => p.id === vac.petId)
    if (!pet || !pet.authorizedCompanies.includes(companyId)) continue
    const tutor = tutors.find((t) => t.id === pet.tutorId)
    if (!tutor) continue

    const daysToDue = daysBetween(vac.nextDueDate, today)
    const inWindow = daysToDue <= windowDays
    if (!inWindow) continue

    const urgency: VaccineReminderUrgency =
      daysToDue < 0
        ? 'vencida'
        : daysToDue === 0
          ? 'hoje'
          : daysToDue <= windowDays
            ? 'vencendo'
            : 'agendada'

    entries.push({
      id: `${pet.id}_${vac.id}`,
      companyId,
      petId: pet.id,
      petName: pet.name,
      tutorId: tutor.id,
      tutorName: tutor.name,
      tutorPhone: tutor.phone,
      vaccineId: vac.id,
      vaccineName: vac.name,
      appliedAt: vac.appliedAt,
      dueDate: vac.nextDueDate,
      daysToDue,
      urgency,
      record: records.find(
        (r) => r.companyId === companyId && r.petId === pet.id && r.vaccineId === vac.id,
      ),
    })
  }

  // Vencidas primeiro, depois as mais próximas do vencimento
  return entries.sort((a, b) => a.daysToDue - b.daysToDue)
}
