import { supabase } from '@/lib/supabase/client'
import type { ServiceType } from '@/types/petErp'

export type HomologUnit = {
  id: string
  companyId: string
  name: string
  companyName: string
  timezone: string
  roles: string[]
}
const SERVICE_TYPES = new Set<string>([
  'banho',
  'tosa',
  'banho_e_tosa',
  'consulta',
  'retorno',
  'cirurgia',
  'daycare',
  'hospedagem',
  'passeio',
  'adestramento',
])

export async function loadAuthorizedUnits(userId: string): Promise<HomologUnit[]> {
  const [members, companies, units] = await Promise.all([
    supabase
      .from('erp_memberships')
      .select('company_id,unit_id,role')
      .eq('user_id', userId)
      .eq('active', true),
    supabase.from('erp_companies').select('id,name').eq('active', true),
    supabase
      .from('erp_units')
      .select('id,company_id,name,timezone_name')
      .eq('active', true)
      .order('name'),
  ])
  if (members.error || companies.error || units.error)
    throw Error('Não foi possível carregar os acessos autorizados.')
  return units.data.flatMap((u) => {
    const company = companies.data.find((c) => c.id === u.company_id)
    const allowed = members.data.some(
      (m) => m.company_id === u.company_id && (m.unit_id === u.id || m.unit_id === null),
    )
    return company && allowed
      ? [
          {
            id: u.id,
            companyId: u.company_id,
            name: u.name,
            companyName: company.name,
            timezone: u.timezone_name,
            roles: members.data
              .filter(
                (m) => m.company_id === u.company_id && (m.unit_id === u.id || m.unit_id === null),
              )
              .map((m) => m.role),
          },
        ]
      : []
  })
}
export async function loadUnitCatalog(unit: HomologUnit) {
  const [tutors, pets, staff, staffUnits, services, staffServices] = await Promise.all([
    supabase
      .from('erp_tutors')
      .select('id,name,phone')
      .eq('company_id', unit.companyId)
      .eq('unit_id', unit.id)
      .eq('active', true)
      .order('name'),
    supabase
      .from('erp_pets')
      .select('id,tutor_id,name,species')
      .eq('company_id', unit.companyId)
      .eq('unit_id', unit.id)
      .eq('active', true)
      .order('name'),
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
      .select('id,service_type,name,duration_minutes,max_duration_minutes,price_cents')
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
  if (
    tutors.error ||
    pets.error ||
    staff.error ||
    staffUnits.error ||
    services.error ||
    staffServices.error
  )
    throw Error('Não foi possível carregar os cadastros da unidade.')
  return {
    tutors: tutors.data,
    pets: pets.data.filter((p) => tutors.data.some((t) => t.id === p.tutor_id)),
    staff: staff.data.filter((s) => staffUnits.data.some((x) => x.staff_id === s.id)),
    services: services.data
      .filter((s) => SERVICE_TYPES.has(s.service_type))
      .map((s) => ({ ...s, service_type: s.service_type as ServiceType })),
    staffServices: staffServices.data,
  }
}
export type HomologCatalog = Awaited<ReturnType<typeof loadUnitCatalog>>
