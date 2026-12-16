/**
 * FIDELIDADE PARA CLIENTES — pontuação, níveis, benefícios e resgates.
 *
 * Estado em MEMÓRIA seguindo o padrão do RetailStateContext. Não persiste nada
 * além do estado da sessão (dados demo, sem banco). O ganho de pontos acontece
 * em DOIS caminhos:
 *  1. REATIVO — o PDV chama scoreSale() ao concluir venda; marca o ID como
 *     pontuado e credita na conta do tutor (se reconhecido pelo nome).
 *  2. RETROATIVO — o histórico existente de vendas/serviços é pontuado uma
 *     única vez ao ENTRAR na área Fidelidade (scoreHistoryOnce), evitando
 *     começar zerado sem duplicar lançamentos.
 */
import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useAppState } from '@/contexts/AppStateContext'
import type {
  LoyaltyAccount,
  LoyaltyBenefit,
  LoyaltyRedemption,
  LoyaltyTierId,
} from '@/types/loyalty'
import {
  DEMO_LOYALTY_ACCOUNTS,
  DEMO_LOYALTY_BENEFITS,
  DEMO_LOYALTY_REDEMPTIONS,
} from '@/data/loyaltyData'
import {
  DEFAULT_POINTS_PER_BRL,
  DEFAULT_TIER_THRESHOLDS,
  buildLoyaltyAccount,
  pointsForSpent,
  type ConsolidatedLoyaltyAccount,
} from '@/lib/loyaltyRules'
import { RETAIL_SALES } from '@/data/retailData'

interface LoyaltyStateContextType {
  /** Regra editável (gerente/proprietário) — estado em memória */
  pointsPerBrl: number
  tierThresholds: Record<LoyaltyTierId, number>
  updateLoyaltyRule: (data: {
    pointsPerBrl: number
    tierThresholds: Record<LoyaltyTierId, number>
  }) => void

  /** Catálogo de benefícios (demo) */
  benefits: LoyaltyBenefit[]

  /** Conta consolidada de um tutor na empresa ativa (com pontos retroativos) */
  accountForTutor: (tutorId: string) => ConsolidatedLoyaltyAccount | null

  /** Todos os tutores com conta, ordenados por pontos (ranking) */
  ranking: ConsolidatedLoyaltyAccount[]

  /** Resgates da empresa ativa (histórico) */
  redemptions: LoyaltyRedemption[]

  /** Resgata um benefício (idempotente por par tutor+benefício+dia) */
  redeemBenefit: (tutorId: string, benefitId: string) => { success: boolean; message: string }

  /**
   * Pontua retroativamente o histórico existente (uma única vez por sessão),
   * creditando nas contas demo o que já foi ganho em vendas e serviços.
   */
  scoreHistoryOnce: () => void

  /** Marca venda PDV como pontuada (chamado pelo checkout do PDV) */
  scoreSale: (sale: { id: string; tutorName?: string; total: number; companyId: string }) => void

  /** Marca atendimento concluído como pontuado (alta do serviço) */
  scoreService: (apt: {
    id: string
    tutorId: string
    serviceLabel: string
    price: number
    petName: string
    companyId: string
  }) => void
}

const LoyaltyStateContext = createContext<LoyaltyStateContextType | undefined>(undefined)

const nowStamp = () => new Date().toISOString().slice(0, 16).replace('T', ' ')

export const LoyaltyStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentCompany, tutors, pets, appointments } = useAppState()

  const companyId = currentCompany.id

  // --- Regra editável (memória) ---
  const [pointsPerBrl, setPointsPerBrl] = useState<number>(DEFAULT_POINTS_PER_BRL)
  const [tierThresholds, setTierThresholds] =
    useState<Record<LoyaltyTierId, number>>(DEFAULT_TIER_THRESHOLDS)

  // --- Dados demo (estado em memória, escopo empresa) ---
  const [allAccounts, setAllAccounts] = useState<LoyaltyAccount[]>(DEMO_LOYALTY_ACCOUNTS)
  const [allRedemptions, setAllRedemptions] =
    useState<LoyaltyRedemption[]>(DEMO_LOYALTY_REDEMPTIONS)
  const [benefits] = useState<LoyaltyBenefit[]>(DEMO_LOYALTY_BENEFITS)

  // IDs de eventos JÁ pontuados nesta sessão (idempotência dos ganhos)
  const [scoredSaleIds, setScoredSaleIds] = useState<Set<string>>(new Set())
  const [scoredServiceIds, setScoredServiceIds] = useState<Set<string>>(new Set())

  // Conta demo do tutor na empresa ativa (ou conta implícita zerada)
  const rawAccountFor = useCallback(
    (tutorId: string): LoyaltyAccount => {
      const existing = allAccounts.find((a) => a.tutorId === tutorId && a.companyId === companyId)
      if (existing) return existing
      return {
        id: `loy_${tutorId}`,
        companyId,
        tutorId,
        points: 0,
        createdAt: new Date().toISOString().slice(0, 10),
      }
    },
    [allAccounts, companyId],
  )

  /** Consolidado com ganhos retroativos e nível calculado */
  const accountForTutor = useCallback(
    (tutorId: string): ConsolidatedLoyaltyAccount | null => {
      const tutor = tutors.find((t) => t.id === tutorId)
      if (!tutor) return null
      const tutorPets = pets.filter((p) => p.tutorId === tutorId)
      const petIds = new Set(tutorPets.map((p) => p.id))
      // Vendas do PDV desta empresa com o nome do tutor (histórico existente)
      const sales = RETAIL_SALES.filter(
        (s) => s.companyId === companyId && s.status === 'concluida' && s.tutorName,
      ).map((s) => ({ id: s.id, tutorName: s.tutorName, total: s.total, date: s.date }))
      // Atendimentos concluídos (alta) dos pets do tutor nesta empresa
      const appts = appointments
        .filter(
          (a) =>
            a.companyId === companyId &&
            a.status === 'completed' &&
            (tutorPets.some((p) => p.id === a.petId) || a.tutorId === tutorId),
        )
        .map((a) => ({
          id: a.id,
          tutorId: a.tutorId,
          petName: a.petName,
          serviceLabel: a.serviceLabel,
          price: a.price,
          date: a.date,
        }))
      return buildLoyaltyAccount(tutorId, companyId, {
        accounts: allAccounts,
        benefits,
        redemptions: allRedemptions,
        sales,
        scoredSaleIds,
        scoredServiceIds,
        appointments: appts,
        tutorName: tutor.name,
        pointsPerBrl,
        thresholds: tierThresholds,
      })
    },
    [
      tutors,
      pets,
      appointments,
      companyId,
      allAccounts,
      benefits,
      allRedemptions,
      scoredSaleIds,
      scoredServiceIds,
      pointsPerBrl,
      tierThresholds,
    ],
  )

  /** Flag de sessão FORA do estado React (evita loop de re-render) */
  const historyScoredRef = useRef<Record<string, boolean>>({})

  /**
   * Pontua o histórico existente uma única vez (flag de sessão). Soma nas
   * contas demo os pontos das vendas/serviços que ainda não pontuaram e
   * marca todos os IDs como pontuados — chamar de novo é no-op.
   */
  const scoreHistoryOnce = useCallback(() => {
    if (historyScoredRef.current[companyId]) return
    historyScoredRef.current[companyId] = true
    // Vendas PDV demo desta empresa
    const salesToScore = RETAIL_SALES.filter((s) => s.companyId === companyId && s.tutorName)
    // Atendimentos concluídos desta empresa
    const apptsToScore = appointments.filter(
      (a) => a.companyId === companyId && a.status === 'completed' && a.price > 0,
    )

    setAllAccounts((prev) => {
      let next = [...prev]
      const ensure = (tutorId: string): number => {
        const idx = next.findIndex((a) => a.tutorId === tutorId && a.companyId === companyId)
        if (idx >= 0) return idx
        next = [
          ...next,
          {
            id: `loy_${companyId}_${tutorId}`,
            companyId,
            tutorId,
            points: 0,
            createdAt: new Date().toISOString().slice(0, 10),
          },
        ]
        return next.length - 1
      }

      for (const sale of salesToScore) {
        const tutor = tutors.find(
          (t) => t.name.trim().toLowerCase() === (sale.tutorName ?? '').trim().toLowerCase(),
        )
        if (!tutor) continue
        const pts = pointsForSpent(sale.total, pointsPerBrl)
        if (pts <= 0) continue
        const idx = ensure(tutor.id)
        next[idx] = { ...next[idx], points: next[idx].points + pts }
      }
      for (const apt of apptsToScore) {
        const pts = pointsForSpent(apt.price, pointsPerBrl)
        if (pts <= 0) continue
        const idx = ensure(apt.tutorId)
        next[idx] = { ...next[idx], points: next[idx].points + pts }
      }
      return next
    })

    setScoredSaleIds((prev) => {
      const next = new Set(prev)
      salesToScore.forEach((s) => next.add(s.id))
      return next
    })
    setScoredServiceIds((prev) => {
      const next = new Set(prev)
      apptsToScore.forEach((a) => next.add(a.id))
      return next
    })
  }, [companyId, appointments, tutors, pointsPerBrl])

  /** Pontua uma venda fechada no PDV (chamado no checkout) — idempotente por ID */
  const scoreSale = useCallback(
    (sale: { id: string; tutorName?: string; total: number; companyId: string }) => {
      if (sale.companyId !== companyId) return
      setScoredSaleIds((prev) => {
        if (prev.has(sale.id)) return prev
        const next = new Set(prev)
        next.add(sale.id)
        return next
      })
      if (!sale.tutorName) return
      const tutor = tutors.find(
        (t) => t.name.trim().toLowerCase() === sale.tutorName!.trim().toLowerCase(),
      )
      if (!tutor) return
      const pts = pointsForSpent(sale.total, pointsPerBrl)
      if (pts <= 0) return
      setAllAccounts((prev) => {
        const idx = prev.findIndex((a) => a.tutorId === tutor.id && a.companyId === companyId)
        if (idx >= 0) {
          return prev.map((a, i) => (i === idx ? { ...a, points: a.points + pts } : a))
        }
        return [
          ...prev,
          {
            id: `loy_${companyId}_${tutor.id}`,
            companyId,
            tutorId: tutor.id,
            points: pts,
            createdAt: new Date().toISOString().slice(0, 10),
          },
        ]
      })
      toast.info(`Fidelidade: ${tutor.name} ganhou ${pts} ponto(s) por esta venda.`)
    },
    [companyId, tutors, pointsPerBrl],
  )

  /** Pontua um atendimento concluído (alta) — idempotente por ID */
  const scoreService = useCallback(
    (apt: {
      id: string
      tutorId: string
      serviceLabel: string
      price: number
      petName: string
      companyId: string
    }) => {
      if (apt.companyId !== companyId) return
      setScoredServiceIds((prev) => {
        if (prev.has(apt.id)) return prev
        const next = new Set(prev)
        next.add(apt.id)
        return next
      })
      const pts = pointsForSpent(apt.price, pointsPerBrl)
      if (pts <= 0) return
      setAllAccounts((prev) => {
        const idx = prev.findIndex((a) => a.tutorId === apt.tutorId && a.companyId === companyId)
        if (idx >= 0) {
          return prev.map((a, i) => (i === idx ? { ...a, points: a.points + pts } : a))
        }
        return [
          ...prev,
          {
            id: `loy_${companyId}_${apt.tutorId}`,
            companyId,
            tutorId: apt.tutorId,
            points: pts,
            createdAt: new Date().toISOString().slice(0, 10),
          },
        ]
      })
    },
    [companyId, pointsPerBrl],
  )

  /** Resgate de benefício — idempotente: tutor+benefício+dia resgata UMA vez */
  const redeemBenefit = useCallback(
    (tutorId: string, benefitId: string) => {
      const benefit = benefits.find((b) => b.id === benefitId)
      if (!benefit) return { success: false, message: 'Benefício não encontrado.' }
      const tutor = tutors.find((t) => t.id === tutorId)
      if (!tutor) return { success: false, message: 'Tutor não encontrado.' }

      const today = new Date().toISOString().slice(0, 10)
      // IDEMPOTÊNCIA: mesmo tutor + mesmo benefício no mesmo dia → retorna o anterior
      const already = allRedemptions.find(
        (r) =>
          r.tutorId === tutorId &&
          r.benefitId === benefitId &&
          r.companyId === companyId &&
          r.date.slice(0, 10) === today,
      )
      if (already) {
        return {
          success: true,
          message: `Resgate já registrado hoje para ${tutor.name}: ${already.benefitLabel} (não duplicado).`,
        }
      }

      const acc = accountForTutor(tutorId)
      if (!acc) return { success: false, message: 'Tutor sem conta de fidelidade.' }
      if (acc.points < benefit.costPoints) {
        return {
          success: false,
          message: `Pontos insuficientes: ${tutor.name} tem ${acc.points} pt; ${benefit.label} custa ${benefit.costPoints} pt.`,
        }
      }

      const newRedemption: LoyaltyRedemption = {
        id: `red_${Date.now()}`,
        companyId,
        tutorId,
        benefitId,
        benefitLabel: benefit.label,
        costPoints: benefit.costPoints,
        date: nowStamp(),
        status: 'concluido',
      }
      setAllRedemptions((prev) => [newRedemption, ...prev])
      // Debita os pontos
      setAllAccounts((prev) =>
        prev.map((a) =>
          a.tutorId === tutorId && a.companyId === companyId
            ? { ...a, points: Math.max(0, a.points - benefit.costPoints) }
            : a,
        ),
      )
      toast.success(`Resgate concluído: ${benefit.label} para ${tutor.name}.`)
      return { success: true, message: `Resgate de "${benefit.label}" registrado.` }
    },
    [benefits, tutors, companyId, allRedemptions, accountForTutor],
  )

  /** Ranking por pontos (com contas implícitas para todos os tutores da empresa) */
  const ranking = useMemo(() => {
    const companyTutors = tutors.filter((t) =>
      pets.some((p) => p.tutorId === t.id && p.authorizedCompanies.includes(companyId)),
    )
    return companyTutors
      .map((t) => accountForTutor(t.id))
      .filter((a): a is ConsolidatedLoyaltyAccount => a !== null)
      .sort((a, b) => b.points - a.points)
  }, [tutors, pets, companyId, accountForTutor])

  const redemptions = useMemo(
    () =>
      allRedemptions
        .filter((r) => r.companyId === companyId)
        .sort((a, b) => (a.date < b.date ? 1 : -1)),
    [allRedemptions, companyId],
  )

  const updateLoyaltyRule = (data: {
    pointsPerBrl: number
    tierThresholds: Record<LoyaltyTierId, number>
  }) => {
    setPointsPerBrl(Math.max(1, Math.round(data.pointsPerBrl)))
    setTierThresholds(data.tierThresholds)
    toast.success('Regra de fidelidade atualizada.')
  }

  return (
    <LoyaltyStateContext.Provider
      value={{
        pointsPerBrl,
        tierThresholds,
        updateLoyaltyRule,
        benefits,
        accountForTutor,
        ranking,
        redemptions,
        redeemBenefit,
        scoreHistoryOnce,
        scoreSale,
        scoreService,
      }}
    >
      {children}
    </LoyaltyStateContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useLoyaltyState = () => {
  const ctx = useContext(LoyaltyStateContext)
  if (!ctx) throw new Error('useLoyaltyState deve ser usado dentro de LoyaltyStateProvider')
  return ctx
}
