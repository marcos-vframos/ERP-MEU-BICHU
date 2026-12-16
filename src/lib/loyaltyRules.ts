/**
 * Regras de FIDELIDADE para clientes — funções puras, sem estado.
 *
 * O fator de conversão e os cortes de nível são EDITÁVEIS pelo gerente/
 * proprietário no painel da área Fidelidade (estado em memória, no
 * LoyaltyStateContext). Estes são os valores PADRÃO do sistema.
 */
import type {
  LoyaltyAccount,
  LoyaltyBenefit,
  LoyaltyRedemption,
  LoyaltyTier,
  LoyaltyTierId,
} from '@/types/loyalty'

/** Conversão padrão: 1 ponto a cada R$ 10 gastos (documentada na UI) */
export const DEFAULT_POINTS_PER_BRL = 10

/** Cortes de nível padrão (pontos acumulados) */
export const DEFAULT_TIER_THRESHOLDS: Record<LoyaltyTierId, number> = {
  bronze: 0,
  prata: 100,
  ouro: 250,
}

/** Níveis com metadados de cor e ordem */
export const LOYALTY_TIERS: Record<
  LoyaltyTierId,
  { id: LoyaltyTierId; label: string; icon: string; order: number }
> = {
  bronze: { id: 'bronze', label: 'Bronze', icon: '🥉', order: 0 },
  prata: { id: 'prata', label: 'Prata', icon: '🥈', order: 1 },
  ouro: { id: 'ouro', label: 'Ouro', icon: '🥇', order: 2 },
}

export type { LoyaltyTierId, LoyaltyTier } from '@/types/loyalty'

/** Nível atual do tutor conforme os pontos acumulados */
export const tierForPoints = (
  points: number,
  thresholds: Record<LoyaltyTierId, number>,
): LoyaltyTier => {
  const sorted = Object.values(LOYALTY_TIERS).sort((a, b) => b.order - a.order)
  for (const tier of sorted) {
    if (points >= thresholds[tier.id]) return tier
  }
  return LOYALTY_TIERS.bronze
}

/** Próximo nível e quantos pontos faltam (null se já é o topo) */
export const nextTierFor = (
  points: number,
  thresholds: Record<LoyaltyTierId, number>,
): { tier: LoyaltyTier; pointsToNext: number } | null => {
  const current = tierForPoints(points, thresholds)
  const sorted = Object.values(LOYALTY_TIERS).sort((a, b) => a.order - b.order)
  const next = sorted.find((t) => t.order > current.order)
  if (!next) return null
  return { tier: next, pointsToNext: Math.max(0, thresholds[next.id] - points) }
}

/** Pontos gerados por um valor gasto (floor: R$ 10 → 1 ponto) */
export const pointsForSpent = (totalBrl: number, pointsPerBrl: number): number => {
  if (totalBrl <= 0 || pointsPerBrl <= 0) return 0
  return Math.floor(totalBrl / pointsPerBrl)
}

/** Fator formatado, ex.: "1 pt / R$ 10" */
export const factorLabel = (pointsPerBrl: number) => `1 pt / R$ ${pointsPerBrl.toFixed(0)}`

/** Formata R$ */
export const fmtBrl = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

/**
 * Conta consolidada de fidelidade de um tutor na empresa ativa.
 * Junto com os pontos da conta demo, soma a pontuação RETROATIVA derivada
 * do histórico existente: vendas do PDV + atendimentos concluídos.
 */
export interface ConsolidatedLoyaltyAccount {
  account: LoyaltyAccount
  points: number
  tier: LoyaltyTier
  next: { tier: LoyaltyTier; pointsToNext: number } | null
  redemptions: LoyaltyRedemption[]
  /** Histórico de ganhos (vendas e serviços concluídos que pontuaram) */
  earns: LoyaltyEarnRecord[]
  spentTotalBrl: number
}

/** Registro de ganho de pontos (venda PDV ou atendimento concluído) */
export interface LoyaltyEarnRecord {
  id: string
  date: string
  kind: 'venda_pdv' | 'servico'
  description: string
  totalBrl: number
  points: number
}

/** Consolidado da conta de um tutor na empresa ativa */
export const buildLoyaltyAccount = (
  tutorId: string,
  companyId: string,
  opts: {
    accounts: LoyaltyAccount[]
    benefits: LoyaltyBenefit[]
    redemptions: LoyaltyRedemption[]
    /** Vendas do PDV concluídas, com nome do tutor como foi cadastrado na venda */
    sales: Array<{ id: string; tutorName?: string; total: number; date: string }>
    /** Vendas do PDV já pontuadas nesta sessão (id da venda) */
    scoredSaleIds: Set<string>
    /** Serviços concluídos (atendimentos com alta) já pontuados */
    scoredServiceIds: Set<string>
    /** Atendimentos concluídos com preço e tutor conhecido */
    appointments: Array<{
      id: string
      tutorId: string
      petName: string
      serviceLabel: string
      price: number
      date: string
    }>
    tutorName: string
    pointsPerBrl: number
    thresholds: Record<LoyaltyTierId, number>
  },
): ConsolidatedLoyaltyAccount => {
  const {
    accounts,
    redemptions,
    sales,
    scoredSaleIds,
    scoredServiceIds,
    appointments,
    tutorName,
    pointsPerBrl,
    thresholds,
  } = opts

  const account =
    accounts.find((a) => a.tutorId === tutorId && a.companyId === companyId) ??
    ({
      id: `loy_${tutorId}`,
      companyId,
      tutorId,
      points: 0,
      createdAt: new Date().toISOString().slice(0, 10),
    } as LoyaltyAccount)

  const normalized = tutorName.trim().toLowerCase()
  const earns: LoyaltyEarnRecord[] = []

  // 1) Vendas PDV concluídas (histórico existente), que ainda não pontuaram
  for (const sale of sales) {
    if (sale.tutorName && sale.tutorName.trim().toLowerCase() === normalized) {
      const pts = pointsForSpent(sale.total, pointsPerBrl)
      const alreadyScored = scoredSaleIds.has(sale.id)
      earns.push({
        id: `earn_sale_${sale.id}`,
        date: sale.date,
        kind: 'venda_pdv',
        description: `Venda PDV #${sale.id}`,
        totalBrl: sale.total,
        points: alreadyScored ? 0 : pts,
      })
    }
  }

  // 2) Atendimentos concluídos (alta) do tutor
  for (const apt of appointments) {
    if (apt.tutorId === tutorId && apt.price > 0) {
      const pts = pointsForSpent(apt.price, pointsPerBrl)
      const alreadyScored = scoredServiceIds.has(apt.id)
      earns.push({
        id: `earn_apt_${apt.id}`,
        date: apt.date,
        kind: 'servico',
        description: `${apt.serviceLabel} • ${apt.petName}`,
        totalBrl: apt.price,
        points: alreadyScored ? 0 : pts,
      })
    }
  }

  // A conta demo guarda os pontos já consolidados; ganhos retroativos ainda
  // não computados entram no total, sem duplicar quando o ID está marcado.
  const retroactive = earns.reduce((acc, e) => acc + e.points, 0)
  const points = account.points + retroactive

  const tutorRedemptions = redemptions
    .filter((r) => r.tutorId === tutorId && r.companyId === companyId)
    .sort((a, b) => (a.date < b.date ? 1 : -1))

  return {
    account,
    points,
    tier: tierForPoints(points, thresholds),
    next: nextTierFor(points, thresholds),
    redemptions: tutorRedemptions,
    earns: earns.sort((a, b) => (a.date < b.date ? 1 : -1)),
    spentTotalBrl: earns.reduce((acc, e) => acc + e.totalBrl, 0),
  }
}
