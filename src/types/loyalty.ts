/**
 * Tipos e regras do módulo FIDELIDADE DE CLIENTES (estado em memória, sem banco).
 *
 * Regra de pontuação: cada venda concluída no PDV e cada serviço concluído
 * (atendimento com status 'completed') gera pontos para o tutor do cliente:
 *   pontos = floor(valor gasto em R$ ÷ pointsPerBrl)   (padrão: 1 ponto por R$ 10)
 * Níveis: Bronze (0+), Prata (corte configurável) e Ouro (corte configurável),
 * avaliados pelos pontos ACUMULADOS (resgates debitam o saldo, não o nível).
 */

import type { BusinessSegment } from '@/types/petErp'

export type LoyaltyTierId = 'bronze' | 'prata' | 'ouro'

/** Nível vigente de um cliente (metadados usados pela UI e pelo ranking) */
export interface LoyaltyTier {
  id: LoyaltyTierId
  label: string
  icon: string
  order: number
}

export interface LoyaltyTierDef {
  id: LoyaltyTierId
  label: string
  /** Pontos acumulados mínimos para atingir o nível */
  minPoints: number
  perk: string
}

/** Cortes padrão dos níveis (editáveis por empresa na área Fidelidade) */
export const DEFAULT_LOYALTY_TIERS: LoyaltyTierDef[] = [
  { id: 'bronze', label: 'Bronze', minPoints: 0, perk: 'Petisco de boas-vindas na visita' },
  { id: 'prata', label: 'Prata', minPoints: 200, perk: 'Prioridade na agenda de banho' },
  { id: 'ouro', label: 'Ouro', minPoints: 600, perk: 'Brinde no mês de aniversário do pet' },
]

/** Regra de pontuação editável pelo gerente/proprietário (por empresa, em memória) */
export interface LoyaltyConfig {
  /** R$ gastos por ponto emitido — 10 = 1 ponto a cada R$ 10 */
  pointsPerBrl: number
  /** Corte de pontos acumulados do nível Prata */
  silverCut: number
  /** Corte de pontos acumulados do nível Ouro */
  goldCut: number
}

export const DEFAULT_LOYALTY_CONFIG: LoyaltyConfig = {
  pointsPerBrl: 10,
  silverCut: 200,
  goldCut: 600,
}

/** Níveis derivados da configuração vigente da empresa */
export const tiersFromConfig = (config: LoyaltyConfig): LoyaltyTierDef[] => [
  { ...DEFAULT_LOYALTY_TIERS[0], minPoints: 0 },
  { ...DEFAULT_LOYALTY_TIERS[1], minPoints: config.silverCut },
  { ...DEFAULT_LOYALTY_TIERS[2], minPoints: config.goldCut },
]

/** Conta de fidelidade de um tutor numa empresa (estado em memória, sem banco) */
export interface LoyaltyAccount {
  id: string
  companyId: string
  tutorId: string
  /** Saldo atual de pontos (resgates debitam) */
  points: number
  createdAt: string // YYYY-MM-DD
}

export type LoyaltyPointsSource = 'venda_pdv' | 'servico_concluido'

/** Lançamento de pontos (crédito) para o tutor */
export interface LoyaltyPointsEntry {
  id: string
  companyId: string
  tutorId: string
  tutorName: string
  points: number
  source: LoyaltyPointsSource
  /** Id da venda do PDV ou do atendimento concluído (idempotência da premiação) */
  sourceId: string
  reason: string
  date: string // YYYY-MM-DD HH:mm
}

/** Benefício resgatável com pontos (catálogo demo por empresa) */
export interface LoyaltyBenefit {
  id: string
  companyId: string
  label: string
  description: string
  costPoints: number
  active: boolean
  /** Segmentos em que o benefício aparece (opcional: todos) */
  segments?: BusinessSegment[]
}

/** Resgate realizado (histórico do tutor) */
export interface LoyaltyRedemption {
  id: string
  companyId: string
  tutorId: string
  /** Opcional: a UI resolve o nome a partir do tutorId */
  tutorName?: string
  benefitId: string
  benefitLabel: string
  costPoints: number
  date: string // YYYY-MM-DD HH:mm
  status: 'concluido'
  /** Opcional: a idempotência do resgate é por tutor+benefício+dia */
  idempotencyKey?: string
}

export interface LoyaltyRedemptionResult {
  success: boolean
  message: string
  /** true quando o resgate já existia e o registro original foi devolvido */
  duplicate?: boolean
  redemption?: LoyaltyRedemption
}

/** Segmentos em que o módulo de fidelidade faz sentido (liga por padrão) */
export const LOYALTY_DEFAULT_SEGMENTS: BusinessSegment[] = ['clinica', 'petshop']
