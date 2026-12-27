import { supabase } from '@/lib/supabase/client'
import type { HomologUnit } from './homologCatalog'

export type RegistrationSpecies = 'canino' | 'felino' | 'outro'
export type RegistrationInput = {
  tutorId: string | null
  tutorName: string | null
  phone: string | null
  petName: string
  species: RegistrationSpecies
}
export type RegistrationResult = { tutorId: string; petId: string }

type RegistrationArgs = {
  p_company: string
  p_unit: string
  p_tutor: string | null
  p_tutor_name: string | null
  p_phone: string | null
  p_pet_name: string
  p_species: RegistrationSpecies
  p_command: string
}

/** O schema gerado ainda não inclui o RPC do ciclo 018; limitar a chamada ao novo contrato. */
export async function registerTutorPet(
  unit: HomologUnit,
  input: RegistrationInput,
  command: string,
): Promise<RegistrationResult> {
  const rpc = supabase.rpc.bind(supabase) as unknown as (
    name: 'erp_register_tutor_pet_v1',
    args: RegistrationArgs,
  ) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>
  const { data, error } = await rpc('erp_register_tutor_pet_v1', {
    p_company: unit.companyId,
    p_unit: unit.id,
    p_tutor: input.tutorId,
    p_tutor_name: input.tutorName,
    p_phone: input.phone,
    p_pet_name: input.petName,
    p_species: input.species,
    p_command: command,
  })
  if (error) {
    if (
      error.code === '23505' &&
      /^(Tutor com mesmo|Pet com mesmo|Chave de cadastro)/.test(error.message)
    )
      throw Error(error.message)
    if (error.code === '42501') throw Error('Sem permissão para cadastrar nesta unidade.')
    if (error.code === '22023') throw Error('Revise os dados de cadastro.')
    throw Error('Não foi possível confirmar o cadastro. Tente novamente sem alterar os dados.')
  }
  if (
    !data ||
    typeof data !== 'object' ||
    !('tutorId' in data) ||
    !('petId' in data) ||
    typeof data.tutorId !== 'string' ||
    typeof data.petId !== 'string'
  )
    throw Error('Resposta de cadastro inválida. Tente novamente sem alterar os dados.')
  return { tutorId: data.tutorId, petId: data.petId }
}
