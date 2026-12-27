import { supabase } from '@/lib/supabase/client'
import type { ServiceType } from '@/types/petErp'
import type { HomologUnit } from './homologCatalog'

export const catalogServiceTypes: { value: ServiceType; label: string }[] = [
  { value: 'consulta', label: 'Consulta' },
  { value: 'retorno', label: 'Retorno' },
  { value: 'cirurgia', label: 'Cirurgia' },
  { value: 'banho', label: 'Banho' },
  { value: 'tosa', label: 'Tosa' },
  { value: 'banho_e_tosa', label: 'Banho e tosa' },
  { value: 'daycare', label: 'Creche' },
  { value: 'hospedagem', label: 'Hospedagem' },
  { value: 'passeio', label: 'Passeio' },
  { value: 'adestramento', label: 'Adestramento' },
]

export type ServiceCatalogEntry = {
  id: string
  name: string
  service_type: string
  price_cents: number
  duration_minutes: number
  max_duration_minutes: number
  capacity: number
}

export async function loadServiceCatalog(unit: HomologUnit): Promise<ServiceCatalogEntry[]> {
  const [services, lanes] = await Promise.all([
    supabase
      .from('erp_services')
      .select('id,name,service_type,price_cents,duration_minutes,max_duration_minutes')
      .eq('company_id', unit.companyId)
      .eq('unit_id', unit.id)
      .eq('active', true)
      .order('name'),
    supabase
      .from('erp_service_lanes')
      .select('service_id')
      .eq('company_id', unit.companyId)
      .eq('unit_id', unit.id)
      .eq('active', true),
  ])
  if (services.error || lanes.error)
    throw Error('Não foi possível carregar os serviços da unidade.')
  const count = new Map<string, number>()
  for (const lane of lanes.data) count.set(lane.service_id, (count.get(lane.service_id) || 0) + 1)
  return services.data.map((entry) => ({
    ...entry,
    capacity: count.get(entry.id) || 0,
  }))
}

export type ServiceDraft = {
  type: ServiceType
  name: string
  priceCents: number
  duration: number
  capacity: number
}

export function parseServicePrice(value: string): number | null {
  const match = /^(\d{1,10})(?:[,.](\d{1,2}))?$/.exec(value.trim())
  if (!match) return null
  const cents = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'))
  return Number.isSafeInteger(cents) && cents <= 999999999999 ? cents : null
}

export async function registerService(
  unit: HomologUnit,
  draft: ServiceDraft,
  command: string,
): Promise<string> {
  const args = {
    p_company: unit.companyId,
    p_unit: unit.id,
    p_type: draft.type,
    p_name: draft.name,
    p_price_cents: draft.priceCents,
    p_duration: draft.duration,
    p_capacity: draft.capacity,
    p_command: command,
  }
  const rpc = supabase.rpc.bind(supabase) as unknown as (
    name: 'erp_register_service_v1',
    args: Record<string, string | number>,
  ) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>
  const { data, error } = await rpc('erp_register_service_v1', args)
  if (error) {
    if (error.code === '42501')
      throw Error(
        'Sem permissão para cadastrar serviços nesta unidade. Verifique seu perfil e a autenticação em duas etapas.',
      )
    if (error.code === '22023') throw Error('Revise nome, preço, duração e capacidade do serviço.')
    if (error.code === '23505')
      throw Error(
        'O tipo de serviço já está ativo ou a chave de cadastro já foi usada. Recarregue a lista.',
      )
    throw Error('Não foi possível confirmar o cadastro. Tente novamente sem alterar os dados.')
  }
  if (
    !data ||
    typeof data !== 'object' ||
    !('serviceId' in data) ||
    typeof data.serviceId !== 'string'
  )
    throw Error('Resposta de cadastro inválida. Tente novamente sem alterar os dados.')
  return data.serviceId
}
