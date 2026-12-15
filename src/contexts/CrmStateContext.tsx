import React, { useMemo, useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import type { CrmCampaignId, CrmTarget, SatisfactionResponse } from '@/types/contract'
import { DEMO_SATISFACTION_RESPONSES } from '@/data/contractData'

/* ------------------------------------------------------------------ */
/* Fase 4 — CRM: campanhas de retorno calculadas dos dados operacionais */
/* ------------------------------------------------------------------ */

/** Janela (em dias) para considerar vacina "vencendo/vencida" */
export const VACCINE_WINDOW_DAYS = 45
/** Dias sem visita para o cliente ser considerado inativo */
export const INACTIVE_DAYS = 60
/** Dias estimados de duração de um saco de ração (recompra) */
export const FOOD_CYCLE_DAYS = 35

interface CrmStateContextType {
  /** Alvos calculados por campanha a partir dos dados reais (vacinas, pets, agenda) */
  campaignTargets: (campaign: CrmCampaignId) => CrmTarget[]
  /** Contatos marcados como feitos (estado local da sessão) */
  doneKeys: Set<string>
  toggleContactDone: (key: string) => void
  /** Pesquisa de satisfação da empresa ativa */
  satisfaction: SatisfactionResponse[]
  satisfactionAverage: number
  satisfactionDistribution: Record<1 | 2 | 3 | 4 | 5, number>
}

const CrmStateContext = React.createContext<CrmStateContextType | undefined>(undefined)

const todayISO = () => new Date().toISOString().slice(0, 10)

const daysBetween = (fromISO: string, toISO: string) =>
  Math.floor((new Date(toISO).getTime() - new Date(fromISO).getTime()) / 86400000)

/** Alvos de campanha calculados dos dados do AppState */
const buildTargets = (
  campaign: CrmCampaignId,
  data: {
    companyId: string
    pets: {
      id: string
      tutorId: string
      name: string
      birthDate: string
      usualFoodBrand?: string
      usualFoodWeightKg?: number
      lastPurchaseDate?: string
      authorizedCompanies: string[]
    }[]
    tutors: { id: string; name: string; phone: string }[]
    vaccines: { id: string; petId: string; name: string; nextDueDate: string }[]
    appointments: {
      companyId: string
      tutorId: string
      petId: string
      petName: string
      date: string
    }[]
  },
): CrmTarget[] => {
  const { companyId, pets, tutors, vaccines, appointments } = data
  const companyPets = pets.filter((p) => p.authorizedCompanies.includes(companyId))
  const tutorById = (id: string) => tutors.find((t) => t.id === id)

  if (campaign === 'vacina_vencendo') {
    const today = todayISO()
    const limit = new Date(new Date().getTime() + VACCINE_WINDOW_DAYS * 86400000)
      .toISOString()
      .slice(0, 10)
    return companyPets.flatMap((pet) => {
      const doses = vaccines.filter((v) => v.petId === pet.id)
      // usa a dose com próximo vencimento mais distante (o regime atual do pet)
      const upcoming = doses.slice().sort((a, b) => (a.nextDueDate < b.nextDueDate ? 1 : -1))[0]
      if (!upcoming || upcoming.nextDueDate > limit) return []
      const tutor = tutorById(pet.tutorId)
      if (!tutor) return []
      const late = upcoming.nextDueDate < today
      return [
        {
          key: `vacina_vencendo:${pet.id}:${upcoming.id}`,
          tutorId: tutor.id,
          tutorName: tutor.name,
          petId: pet.id,
          petName: pet.name,
          contact: tutor.phone,
          reason: late
            ? `${upcoming.name} venceu em ${upcoming.nextDueDate}`
            : `${upcoming.name} vence em ${upcoming.nextDueDate}`,
          refDate: upcoming.nextDueDate,
        },
      ]
    })
  }

  if (campaign === 'recompra_racao') {
    const today = todayISO()
    return companyPets.flatMap((pet) => {
      if (!pet.usualFoodBrand || !pet.lastPurchaseDate) return []
      const elapsed = daysBetween(pet.lastPurchaseDate, today)
      if (elapsed < FOOD_CYCLE_DAYS) return []
      const tutor = tutorById(pet.tutorId)
      if (!tutor) return []
      const kg = pet.usualFoodWeightKg ? ` (${pet.usualFoodWeightKg} kg)` : ''
      return [
        {
          key: `recompra_racao:${pet.id}`,
          tutorId: tutor.id,
          tutorName: tutor.name,
          petId: pet.id,
          petName: pet.name,
          contact: tutor.phone,
          reason: `${pet.usualFoodBrand}${kg} — última compra em ${pet.lastPurchaseDate} (${elapsed} dias)`,
          refDate: pet.lastPurchaseDate,
        },
      ]
    })
  }

  if (campaign === 'cliente_inativo') {
    const companyAppointments = appointments.filter((a) => a.companyId === companyId)
    return tutors
      .filter((tutor) => companyAppointments.some((a) => a.tutorId === tutor.id))
      .flatMap((tutor) => {
        const lastVisit = companyAppointments
          .filter((a) => a.tutorId === tutor.id)
          .map((a) => a.date)
          .sort()
          .at(-1)
        if (!lastVisit) return []
        const elapsed = daysBetween(lastVisit, todayISO())
        if (elapsed < INACTIVE_DAYS) return []
        const pet = companyPets.find((p) => p.tutorId === tutor.id)
        return [
          {
            key: `cliente_inativo:${tutor.id}`,
            tutorId: tutor.id,
            tutorName: tutor.name,
            petId: pet?.id,
            petName: pet?.name,
            contact: tutor.phone,
            reason: `Última visita em ${lastVisit} (${elapsed} dias)`,
            refDate: lastVisit,
          },
        ]
      })
  }

  // aniversário: pets que fazem aniversário no mês corrente
  const now = new Date()
  return companyPets.flatMap((pet) => {
    const [y, m, d] = pet.birthDate.split('-').map(Number)
    if (m !== now.getMonth() + 1) return []
    const tutor = tutorById(pet.tutorId)
    if (!tutor) return []
    const turns = now.getFullYear() - y
    return [
      {
        key: `aniversario:${pet.id}`,
        tutorId: tutor.id,
        tutorName: tutor.name,
        petId: pet.id,
        petName: pet.name,
        contact: tutor.phone,
        reason: `Faz ${turns} ano(s) em ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`,
        refDate: pet.birthDate,
      },
    ]
  })
}

export const CrmStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentCompany, tutors, pets, vaccines, appointments } = useAppState()

  const companyId = currentCompany.id

  const [doneKeys, setDoneKeys] = useState<Set<string>>(new Set())
  const [satisfaction] = useState<SatisfactionResponse[]>(DEMO_SATISFACTION_RESPONSES)

  const companySatisfaction = useMemo(
    () => satisfaction.filter((s) => s.companyId === companyId),
    [satisfaction, companyId],
  )

  const campaignTargets = React.useCallback(
    (campaign: CrmCampaignId) =>
      buildTargets(campaign, {
        companyId,
        pets,
        tutors,
        vaccines,
        appointments,
      }),
    [companyId, pets, tutors, vaccines, appointments],
  )

  const toggleContactDone = (key: string) =>
    setDoneKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const satisfactionDistribution = useMemo(() => {
    const dist: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
    companySatisfaction.forEach((s) => {
      dist[s.rating] += 1
    })
    return dist
  }, [companySatisfaction])

  const satisfactionAverage = useMemo(() => {
    if (companySatisfaction.length === 0) return 0
    const total = companySatisfaction.reduce((sum, s) => sum + s.rating, 0)
    return Math.round((total / companySatisfaction.length) * 10) / 10
  }, [companySatisfaction])

  const value: CrmStateContextType = {
    campaignTargets,
    doneKeys,
    toggleContactDone,
    satisfaction: companySatisfaction,
    satisfactionAverage,
    satisfactionDistribution,
  }

  return <CrmStateContext.Provider value={value}>{children}</CrmStateContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useCrmState = () => {
  const ctx = React.useContext(CrmStateContext)
  if (!ctx) throw new Error('useCrmState deve ser usado dentro de CrmStateProvider')
  return ctx
}
