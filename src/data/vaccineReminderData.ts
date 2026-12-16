/**
 * Dados demo do módulo de LEMBRETES DE VACINAÇÃO (fila por pet).
 *
 * Referência de estilo: src/data/retailData.ts (estado em memória, sem banco).
 * Os registros demo partem do histórico de vacinas do prontuário
 * (ClinicalVaccine, tipos reais com appliedAt/nextDueDate) — a fila em si é
 * construída a partir deles em VaccineReminderView/loyaltyRules.
 */
import type { VaccineReminderRecord } from '@/types/vaccineReminders'

/** Envios demo já registrados (estado em memória, por empresa) */
export const DEMO_VACCINE_REMINDER_RECORDS: VaccineReminderRecord[] = [
  {
    id: 'vrem_1',
    companyId: 'comp_clinica',
    petId: 'pet_3',
    vaccineId: 'vac_2',
    status: 'sent',
    channel: 'whatsapp',
    sentAt: '2026-12-14 09:12',
    sentBy: 'Recepção (demo)',
  },
  {
    id: 'vrem_2',
    companyId: 'comp_clinica',
    petId: 'pet_1',
    vaccineId: 'vac_1',
    status: 'sent',
    channel: 'whatsapp',
    sentAt: '2026-12-13 16:40',
    sentBy: 'Recepção (demo)',
  },
]
