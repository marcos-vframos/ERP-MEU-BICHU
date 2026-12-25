import { supabase } from '@/lib/supabase/client'
import type { HomologUnit } from './homologCatalog'
export type RegistryDetails = Record<string, string>
export type RegistryTutor = {
  id: string
  name: string
  phone: string
  details: RegistryDetails
  revision: number
}
export type RegistryPet = {
  id: string
  name: string
  tutorId: string
  species: string
  details: RegistryDetails
  revision: number
}
export type RegistryData = { tutors: RegistryTutor[]; pets: RegistryPet[] }
export type RegistryInput = {
  entity: 'tutor' | 'pet'
  id: string | null
  tutorId: string | null
  name: string
  phone: string | null
  species: string | null
  details: RegistryDetails
  revision: number | null
}
type RpcResult = { data: unknown; error: { code?: string; message: string } | null }
const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: 'erp_registry_list_v1' | 'erp_registry_save_v1',
  args: Record<string, unknown>,
) => PromiseLike<RpcResult>
function check(error: RpcResult['error']) {
  if (!error) return
  if (error.code === '42501') throw Error('Sem permissão para gerenciar cadastros desta unidade.')
  if (error.code === '23505')
    throw Error(
      'Cadastro duplicado ou chave já utilizada. Verifique a lista antes de tentar novamente.',
    )
  if (error.code === '40001')
    throw Error('Cadastro alterado por outra pessoa. Recarregue a lista antes de editar.')
  if (error.code === '22023') throw Error('Revise os campos informados.')
  throw Error('Não foi possível confirmar a operação. Tente novamente com os mesmos dados.')
}
function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}
function validBase(x: unknown): x is RegistryTutor | RegistryPet {
  return (
    isRecord(x) &&
    typeof x.id === 'string' &&
    typeof x.name === 'string' &&
    Number.isInteger(x.revision) &&
    isRecord(x.details) &&
    Object.values(x.details).every((v) => typeof v === 'string')
  )
}
export async function loadRegistry(unit: HomologUnit): Promise<RegistryData> {
  const { data, error } = await rpc('erp_registry_list_v1', {
    p_company: unit.companyId,
    p_unit: unit.id,
  })
  check(error)
  if (
    !isRecord(data) ||
    !Array.isArray(data.tutors) ||
    !Array.isArray(data.pets) ||
    !data.tutors.every((t) => validBase(t) && 'phone' in t && typeof t.phone === 'string') ||
    !data.pets.every(
      (p) =>
        validBase(p) &&
        'tutorId' in p &&
        typeof p.tutorId === 'string' &&
        'species' in p &&
        ['canino', 'felino', 'outro'].includes(p.species),
    )
  )
    throw Error('Resposta de cadastro inválida.')
  return { tutors: data.tutors as RegistryTutor[], pets: data.pets as RegistryPet[] }
}
export async function saveRegistry(
  unit: HomologUnit,
  input: RegistryInput,
  command: string,
): Promise<{ id: string; revision: number }> {
  const { data, error } = await rpc('erp_registry_save_v1', {
    p_company: unit.companyId,
    p_unit: unit.id,
    p_entity: input.entity,
    p_id: input.id,
    p_tutor: input.tutorId,
    p_name: input.name,
    p_phone: input.phone,
    p_species: input.species,
    p_details: input.details,
    p_revision: input.revision,
    p_command: command,
  })
  check(error)
  if (
    !isRecord(data) ||
    typeof data.id !== 'string' ||
    typeof data.revision !== 'number' ||
    !Number.isInteger(data.revision)
  )
    throw Error('Resposta de cadastro inválida. Tente novamente sem alterar os dados.')
  return { id: data.id, revision: data.revision }
}
