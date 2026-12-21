/**
 * CICLO 014 — catálogo REAL de cadastros para o modo HOMOLOGAÇÃO da agenda.
 *
 * No modo HOMOLOGAÇÃO o formulário de criação NÃO pode usar os dados demo
 * (`tutors`/`pets`/`demoProfiles`/`DEMO_SERVICES` do estado local): o backend
 * real valida as chaves estrangeiras e rejeitaria o POST. Este hook carrega
 * tutores, pets, equipe e serviços diretamente do Supabase
 * (`erp_tutors`/`erp_pets`/`erp_staff`/`erp_services` + vínculos
 * `erp_staff_units`), respeitando o RLS da sessão — nada de IDs inventados.
 *
 * Escopo: quando os IDs de empresa/unidade da tela existem na base real, o
 * catálogo é recortado por eles; se o recorte local não produz nada (os IDs
 * demo não existirem na base de homologação), usa TODO o escopo que o RLS
 * devolveu — isso é recorte de exibição, nunca fallback para dados demo.
 *
 * Erros (rede/RLS/permissão) sobem como erro real — sem fallback silencioso.
 */

import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import type { ServiceType } from '@/types/petErp'

/** Opções normalizadas do formulário (mesma forma em DEMO e HOMOLOGAÇÃO). */
export interface FormTutorOption {
  id: string
  name: string
  phone: string
}

export interface FormPetOption {
  id: string
  tutorId: string
  name: string
  species: string
  breed: string
}

export interface FormStaffOption {
  id: string
  name: string
  roleLabel: string
}

export interface FormServiceOption {
  id: string
  serviceType: ServiceType
  label: string
  durationMinutes: number
  price: number
  /** Empresa/unidade REAIS do serviço (usadas no payload de criação). */
  companyId: string
  unitId: string
}

export interface HomologCatalogState {
  loading: boolean
  error: string | null
  tutors: FormTutorOption[]
  pets: FormPetOption[]
  staff: FormStaffOption[]
  services: FormServiceOption[]
  reload: () => void
}

/** service_type desconhecido na base real cai em 'consulta' (enum do domínio). */
function coerceServiceType(raw: string): ServiceType {
  const known: readonly ServiceType[] = [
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
  ]
  return (known as readonly string[]).includes(raw) ? (raw as ServiceType) : 'consulta'
}

const EMPTY = {
  tutors: [] as FormTutorOption[],
  pets: [] as FormPetOption[],
  staff: [] as FormStaffOption[],
  services: [] as FormServiceOption[],
}

type CatalogData = typeof EMPTY

function scopeBy<T>(rows: T[], matches: (row: T) => boolean): T[] {
  const scoped = rows.filter(matches)
  return scoped.length > 0 ? scoped : rows
}

export function useHomologCatalog(
  enabled: boolean,
  companyId: string,
  unitId: string,
): HomologCatalogState {
  const [data, setData] = useState<CatalogData>(EMPTY)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    if (!enabled) return
    let active = true
    setLoading(true)
    setError(null)
    void (async () => {
      try {
        const [tutorsRes, petsRes, staffRes, staffUnitsRes, servicesRes] = await Promise.all([
          supabase
            .from('erp_tutors')
            .select('id, company_id, unit_id, name, phone')
            .eq('active', true)
            .order('name'),
          supabase
            .from('erp_pets')
            .select('id, tutor_id, name, species')
            .eq('active', true)
            .order('name'),
          supabase
            .from('erp_staff')
            .select('id, company_id, name')
            .eq('active', true)
            .order('name'),
          supabase
            .from('erp_staff_units')
            .select('staff_id, company_id, unit_id')
            .eq('active', true),
          supabase
            .from('erp_services')
            .select('id, company_id, unit_id, service_type, name, duration_minutes, price_cents')
            .eq('active', true)
            .order('name'),
        ])

        const firstError = [
          tutorsRes.error,
          petsRes.error,
          staffRes.error,
          staffUnitsRes.error,
          servicesRes.error,
        ].find(Boolean)
        if (firstError) throw new Error(firstError.message)

        const allTutors = (tutorsRes.data ?? []) as {
          id: string
          company_id: string
          unit_id: string
          name: string
          phone: string
        }[]
        const allPets = (petsRes.data ?? []) as {
          id: string
          tutor_id: string
          name: string
          species: string
        }[]
        const allStaff = (staffRes.data ?? []) as {
          id: string
          company_id: string
          name: string
        }[]
        const allStaffUnits = (staffUnitsRes.data ?? []) as {
          staff_id: string
          company_id: string
          unit_id: string
        }[]
        const allServices = (servicesRes.data ?? []) as {
          id: string
          company_id: string
          unit_id: string
          service_type: string
          name: string
          duration_minutes: number
          price_cents: number
        }[]

        // Recorte preferencial pela empresa/unidade ativa (IDs demo presentes
        // na base real); sem correspondência, usa o escopo devolvido pelo RLS.
        const scopedTutors = scopeBy(
          allTutors,
          (t) => t.company_id === companyId || t.unit_id === unitId,
        )
        const scopedTutorIds = new Set(scopedTutors.map((t) => t.id))
        const scopedPets = scopeBy(allPets, (p) => scopedTutorIds.has(p.tutor_id))
        const scopedStaffUnitKeys = new Set(
          allStaffUnits
            .filter((su) => su.company_id === companyId || su.unit_id === unitId)
            .map((su) => su.staff_id),
        )
        const scopedStaff = scopeBy(allStaff, (s) => scopedStaffUnitKeys.has(s.id))
        const scopedServices = scopeBy(
          allServices,
          (s) => s.company_id === companyId || s.unit_id === unitId,
        )

        if (!active) return
        setData({
          tutors: scopedTutors.map((t) => ({ id: t.id, name: t.name, phone: t.phone })),
          pets: scopedPets.map((p) => ({
            id: p.id,
            tutorId: p.tutor_id,
            name: p.name,
            species: p.species,
            breed: '',
          })),
          // erp_staff não tem cargo: rótulo neutro (sem dado inventado).
          staff: scopedStaff.map((s) => ({ id: s.id, name: s.name, roleLabel: 'Equipe' })),
          services: scopedServices.map((s) => ({
            id: s.id,
            serviceType: coerceServiceType(s.service_type),
            label: s.name,
            durationMinutes: s.duration_minutes,
            price: s.price_cents / 100,
            companyId: s.company_id,
            unitId: s.unit_id,
          })),
        })
      } catch (err) {
        if (!active) return
        setData(EMPTY)
        setError(
          err instanceof Error && err.message
            ? err.message
            : 'Falha ao carregar os cadastros reais da base de homologação.',
        )
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [enabled, companyId, unitId, tick])

  return { loading, error, ...data, reload }
}
