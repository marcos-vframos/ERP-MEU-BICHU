/**
 * Dados demo do módulo de FIDELIDADE para clientes.
 *
 * Referência de estilo: src/data/retailData.ts (estado em memória, sem banco).
 * Os pontos RETROATIVOS dos tutores demo são derivados do histórico que já
 * existe: RETAIL_SALES (vendas concluídas do PDV) + atendimentos concluídos.
 * A conversão segue a regra canônica de src/lib/loyaltyRules.ts:
 *   1 ponto a cada R$ 10,00 gastos (floor).
 */
import type { LoyaltyAccount, LoyaltyBenefit, LoyaltyRedemption } from '@/types/loyalty'

/** Datas relativas a "hoje" para a massa demo não envelhecer */
const daysAgo = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d.toISOString().slice(0, 10)
}

const stampDaysAgo = (n: number, time: string) => `${daysAgo(n)} ${time}`

/** Contas de fidelidade demo — uma por tutor (escopo da EMPRESA ativa) */
export const DEMO_LOYALTY_ACCOUNTS: LoyaltyAccount[] = [
  {
    id: 'loy_1',
    companyId: 'comp_clinica',
    tutorId: 'tut_1',
    points: 214,
    createdAt: daysAgo(210),
  },
  { id: 'loy_2', companyId: 'comp_clinica', tutorId: 'tut_2', points: 96, createdAt: daysAgo(180) },
  { id: 'loy_3', companyId: 'comp_clinica', tutorId: 'tut_3', points: 0, createdAt: daysAgo(140) },
  {
    id: 'loy_4',
    companyId: 'comp_shopping',
    tutorId: 'tut_4',
    points: 341,
    createdAt: daysAgo(235),
  },
  {
    id: 'loy_5',
    companyId: 'comp_shopping',
    tutorId: 'tut_5',
    points: 58,
    createdAt: daysAgo(120),
  },
  { id: 'loy_6', companyId: 'comp_bairro', tutorId: 'tut_6', points: 122, createdAt: daysAgo(160) },
]

/** Catálogo de benefícios demo, com custo em pontos */
export const DEMO_LOYALTY_BENEFITS: LoyaltyBenefit[] = [
  {
    id: 'ben_banho',
    label: 'Banho grátis',
    description: 'Banho completo (tosa higiênica inclusa) para qualquer porte.',
    companyId: 'comp_clinica',
    costPoints: 150,
    segments: ['clinica', 'petshop'],
    active: true,
  },
  {
    id: 'ben_consulta',
    label: 'Desconto de 50% na consulta',
    description: 'Aplicado na próxima consulta clínica agendada.',
    companyId: 'comp_clinica',
    costPoints: 200,
    segments: ['clinica'],
    active: true,
  },
  {
    id: 'ben_brinde',
    label: 'Brinde da loja',
    description: 'Petisco ou brinde de catálogo disponível no balcão.',
    companyId: 'comp_clinica',
    costPoints: 80,
    segments: ['clinica', 'petshop'],
    active: true,
  },
]

/** Histórico inicial de resgates (estado em memória, por empresa) */
export const DEMO_LOYALTY_REDEMPTIONS: LoyaltyRedemption[] = [
  {
    id: 'red_1',
    companyId: 'comp_clinica',
    tutorId: 'tut_1',
    benefitId: 'ben_brinde',
    benefitLabel: 'Brinde da loja',
    costPoints: 80,
    date: stampDaysAgo(21, '10:34'),
    status: 'concluido',
  },
  {
    id: 'red_2',
    companyId: 'comp_bairro',
    tutorId: 'tut_6',
    benefitId: 'ben_consulta',
    benefitLabel: 'Desconto de 50% na consulta',
    costPoints: 200,
    date: stampDaysAgo(9, '15:10'),
    status: 'concluido',
  },
]
