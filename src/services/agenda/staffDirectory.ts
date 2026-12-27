import { supabase } from '@/lib/supabase/client'
import type { HomologUnit } from './homologCatalog'

export type StaffDirectoryData = {
  staff: { id: string; name: string; serviceIds: string[] }[]
  services: { id: string; name: string }[]
}

export async function loadStaffDirectory(unit: HomologUnit): Promise<StaffDirectoryData> {
  const [staff, staffUnits, services, links] = await Promise.all([
    supabase
      .from('erp_staff')
      .select('id,name')
      .eq('company_id', unit.companyId)
      .eq('active', true)
      .order('name'),
    supabase
      .from('erp_staff_units')
      .select('staff_id')
      .eq('company_id', unit.companyId)
      .eq('unit_id', unit.id)
      .eq('active', true),
    supabase
      .from('erp_services')
      .select('id,name')
      .eq('company_id', unit.companyId)
      .eq('unit_id', unit.id)
      .eq('active', true)
      .order('name'),
    supabase
      .from('erp_staff_services')
      .select('staff_id,service_id')
      .eq('company_id', unit.companyId)
      .eq('unit_id', unit.id),
  ])
  if (staff.error || staffUnits.error || services.error || links.error)
    throw Error('Não foi possível carregar os profissionais da unidade.')
  const allowed = new Set(staffUnits.data.map((s) => s.staff_id))
  const availableServices = new Set(services.data.map((s) => s.id))
  return {
    staff: staff.data
      .filter((s) => allowed.has(s.id))
      .map((s) => ({
        ...s,
        serviceIds: links.data
          .filter((l) => l.staff_id === s.id && availableServices.has(l.service_id))
          .map((l) => l.service_id),
      })),
    services: services.data,
  }
}

type RegisterStaffArgs = {
  p_company: string
  p_unit: string
  p_name: string
  p_services: string[]
  p_command: string
}

export class StaffRegistrationError extends Error {
  constructor(
    message: string,
    readonly uncertain: boolean,
  ) {
    super(message)
    this.name = 'StaffRegistrationError'
  }
}

export async function registerStaff(
  unit: HomologUnit,
  name: string,
  serviceIds: string[],
  command: string,
): Promise<string> {
  const rpc = supabase.rpc.bind(supabase) as unknown as (
    name: 'erp_register_staff_v1',
    args: RegisterStaffArgs,
  ) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>
  const { data, error } = await rpc('erp_register_staff_v1', {
    p_company: unit.companyId,
    p_unit: unit.id,
    p_name: name,
    p_services: serviceIds,
    p_command: command,
  })
  if (error) {
    if (error.code === '42501')
      throw new StaffRegistrationError(
        'Sem permissão para cadastrar profissionais nesta unidade. Verifique o perfil e a autenticação em duas etapas.',
        false,
      )
    if (error.code === '22023')
      throw new StaffRegistrationError('Revise o nome e os serviços selecionados.', false)
    if (error.code === '23505')
      throw new StaffRegistrationError(
        'Chave de cadastro já utilizada. Recarregue a lista e verifique o registro.',
        false,
      )
    throw new StaffRegistrationError(
      'Não foi possível confirmar o cadastro. Tente novamente sem alterar os dados.',
      true,
    )
  }
  if (!data || typeof data !== 'object' || !('staffId' in data) || typeof data.staffId !== 'string')
    throw Error('Resposta de cadastro inválida. Tente novamente sem alterar os dados.')
  return data.staffId
}
