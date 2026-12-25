import { supabase } from '@/lib/supabase/client'
import type { HomologUnit } from '@/services/agenda/homologCatalog'

export type Patient = {
  id: string
  name: string
  tutorId: string
  tutorName: string
  species: string
}
export type Shift = 'manha' | 'tarde' | 'noite'
export type ClinicalNote = {
  id: string
  category: string
  title: string
  body: string
  occurredAt: string
  actorId: string
}
export type Evolution = {
  id: string
  shiftDate: string
  shift: Shift
  observation: string
  appetite: boolean
  hydration: boolean
  recordedAt: string
  actorId: string
}
export type Administration = {
  id: string
  medication: string
  dose: string
  route: string
  administeredAt: string
  shiftDate: string
  shift: Shift
  actorId: string
  notes: string
}
export type Stay = {
  id: string
  reason: string
  therapeuticPlan: string
  admittedAt: string
  dischargedAt: string | null
  status: string
  timezone: string
  admittedBy: string
  dischargedBy: string | null
  evolutions: Evolution[]
  medications: Administration[]
}
export type ClinicalHistory = { patient: Patient; notes: ClinicalNote[]; stays: Stay[] }
export type ClinicalKind = 'note' | 'admission' | 'evolution' | 'medication' | 'discharge'
export type ClinicalPayload = Record<string, string | boolean>
const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: string,
  args: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>
const scope = (unit: HomologUnit) => ({ p_company: unit.companyId, p_unit: unit.id })
function record(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}
const strings = (v: unknown, keys: string[]) =>
  record(v) && keys.every((k) => typeof v[k] === 'string')
const patient = (v: unknown): v is Patient =>
  strings(v, ['id', 'name', 'tutorId', 'tutorName', 'species'])
const validShift = (v: unknown) =>
  record(v) &&
  ['manha', 'tarde', 'noite'].includes(String(v.shift)) &&
  typeof v.shiftDate === 'string'
const note = (v: unknown) =>
  strings(v, ['id', 'category', 'title', 'body', 'occurredAt', 'actorId'])
const evolution = (v: unknown) =>
  record(v) &&
  strings(v, ['id', 'observation', 'recordedAt', 'actorId']) &&
  validShift(v) &&
  typeof v.appetite === 'boolean' &&
  typeof v.hydration === 'boolean'
const medication = (v: unknown) =>
  strings(v, ['id', 'medication', 'dose', 'route', 'administeredAt', 'actorId', 'notes']) &&
  validShift(v)
const stay = (v: unknown) =>
  record(v) &&
  strings(v, [
    'id',
    'reason',
    'therapeuticPlan',
    'admittedAt',
    'status',
    'timezone',
    'admittedBy',
  ]) &&
  (v.dischargedAt === null || typeof v.dischargedAt === 'string') &&
  (v.dischargedBy === null || typeof v.dischargedBy === 'string') &&
  Array.isArray(v.evolutions) &&
  v.evolutions.every(evolution) &&
  Array.isArray(v.medications) &&
  v.medications.every(medication)
async function call(name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await rpc(name, args)
  if (error) {
    const messages: Record<string, string> = {
      '42501': 'Seu perfil não possui acesso clínico nesta unidade.',
      '23505': 'Registro duplicado ou internação já aberta.',
      '22023': 'Revise os dados e horários informados.',
      '23514': 'A operação não é compatível com o estado da internação.',
      '40001': 'Registro alterado; recarregue e tente novamente.',
    }
    throw Error(messages[error.code ?? ''] ?? 'Não foi possível confirmar a operação clínica.')
  }
  return data
}
export async function searchPatients(unit: HomologUnit, query: string): Promise<Patient[]> {
  const data = await call('erp_clinical_search_v1', { ...scope(unit), p_query: query.trim() })
  if (!Array.isArray(data) || !data.every(patient)) throw Error('Resposta clínica inválida.')
  return data
}
export async function loadHistory(unit: HomologUnit, pet: string): Promise<ClinicalHistory> {
  const data = await call('erp_clinical_history_v1', { ...scope(unit), p_pet: pet })
  if (
    !record(data) ||
    !patient(data.patient) ||
    data.patient.id !== pet ||
    !Array.isArray(data.notes) ||
    !data.notes.every(note) ||
    !Array.isArray(data.stays) ||
    !data.stays.every(stay)
  )
    throw Error('Resposta clínica inválida.')
  return data as ClinicalHistory
}
export async function appendClinical(
  unit: HomologUnit,
  pet: string,
  kind: ClinicalKind,
  stayId: string | null,
  payload: ClinicalPayload,
  command: string,
) {
  const data = await call('erp_clinical_append_v1', {
    ...scope(unit),
    p_pet: pet,
    p_kind: kind,
    p_stay: stayId,
    p_payload: payload,
    p_command: command,
  })
  if (!record(data) || typeof data.id !== 'string' || data.kind !== kind)
    throw Error('Resposta clínica inválida; recarregue antes de repetir.')
  return data
}
