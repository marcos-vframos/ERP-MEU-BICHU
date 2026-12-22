import { SEGMENT_MATRIX } from '@/data/demoData'
import { BusinessCompany, BusinessSegment, ServiceType } from '@/types/petErp'

/**
 * Serviços habilitados a partir da matriz de segmentos ativos da empresa.
 * Regra: a união dos serviços típicos de cada segmento ativo, cruzada com os
 * serviços declarados em `company.services` quando esta lista não é vazia.
 * Assim uma clínica mostra consultas/retornos/cirurgias, o varejo não mostra
 * consultas médicas e uma empresa com vários segmentos mostra todos.
 */
export const getServicesForSegments = (
  activeSegments: BusinessSegment[],
  companyServices: ServiceType[],
): ServiceType[] => {
  const fromSegments = [...new Set(activeSegments.flatMap((seg) => SEGMENT_SERVICES[seg] ?? []))]
  // O varejo pode oferecer serviços estéticos declarados explicitamente.
  if (activeSegments.includes('petshop')) {
    for (const service of companyServices) {
      if (SEGMENT_SERVICES.banho_tosa.includes(service) && !fromSegments.includes(service))
        fromSegments.push(service)
    }
  }
  if (companyServices.length === 0) return fromSegments
  return companyServices.filter((s) => fromSegments.includes(s))
}

/** Serviços típicos por segmento (união quando a empresa tem vários ativos) */
export const SEGMENT_SERVICES: Record<BusinessSegment, ServiceType[]> = {
  clinica: ['consulta', 'retorno', 'cirurgia'],
  // Varejo não agenda serviços operacionais de grade: mostra os que a loja
  // oferecer (ex.: banho/tosa em pet shop com estética) via company.services
  petshop: [],
  banho_tosa: ['banho', 'tosa', 'banho_e_tosa'],
  creche: ['daycare', 'adestramento'],
  hotel: ['hospedagem', 'daycare'],
  passeios: ['passeio', 'adestramento'],
}

/**
 * Rótulo de seção de cadastro de pet disponível para um segmento.
 */
export const SEGMENT_PET_SECTIONS: Record<BusinessSegment, PetSectionKind | null> = {
  clinica: 'clinico',
  petshop: 'recompra',
  banho_tosa: 'estetica',
  creche: 'comportamento',
  hotel: 'comportamento',
  passeios: 'comportamento',
}

export type PetSectionKind = 'clinico' | 'recompra' | 'estetica' | 'comportamento'

/** Seções condicionais do cadastro de pet para a lista de segmentos ativos (sem duplicatas) */
export const getPetSectionsForSegments = (activeSegments: BusinessSegment[]): PetSectionKind[] => {
  const kinds = activeSegments
    .map((seg) => SEGMENT_PET_SECTIONS[seg])
    .filter((k): k is PetSectionKind => k !== null)
  return Array.from(new Set(kinds))
}

/** Ordena os segmentos ativos conforme a ordem canônica da matriz */
export const sortSegments = (activeSegments: BusinessSegment[]): BusinessSegment[] =>
  [...activeSegments].sort(
    (a, b) =>
      SEGMENT_MATRIX.findIndex((s) => s.id === a) - SEGMENT_MATRIX.findIndex((s) => s.id === b),
  )

/** Filtra uma lista de serviços pelos habilitados para a empresa/segmentos ativos */
export const filterServicesForCompany = (
  services: ServiceType[],
  company: Pick<BusinessCompany, 'services' | 'activeSegments'>,
  activeSegmentsOverride?: BusinessSegment[],
): ServiceType[] => {
  const segments = activeSegmentsOverride ?? company.activeSegments
  const allowed = getServicesForSegments(segments, company.services)
  return services.filter((s) => allowed.includes(s))
}
