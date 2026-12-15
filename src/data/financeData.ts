import type { FinanceEntry } from '@/types/finance'
import type { BusinessCompany } from '@/types/petErp'

/** Empresa clínica demo (referência dos lançamentos) */
const CLINIC_COMPANY_ID = 'comp_clinica'

/** ID da unidade principal usada nos lançamentos demo */
const CLINIC_UNIT_PREFIX = 'unit'

/* ------------------------------------------------------------------ */
/* Lançamentos demo: contas a pagar e a receber da empresa clínica     */
/* ------------------------------------------------------------------ */

const iso = (daysFromNow: number) => {
  const d = new Date()
  d.setDate(d.getDate() + daysFromNow)
  return d.toISOString().slice(0, 10)
}

const rawEntries: Array<
  Pick<FinanceEntry, 'id' | 'kind' | 'party' | 'category' | 'description' | 'amount' | 'origin'> & {
    dueOffset: number
    paid?: boolean
    professionalId?: string
    professionalName?: string
    originId?: string
  }
> = [
  // ---- Receitas geradas por atendimentos concluídos (amarração) ----
  {
    id: 'fin_apt_101',
    kind: 'receita',
    party: 'Marina Duarte',
    category: 'Consulta',
    description: 'Consulta clínica — Thor',
    amount: 180,
    origin: 'atendimento',
    originId: 'apt_101',
    dueOffset: -6,
    paid: true,
    professionalId: 'prof_ana',
    professionalName: 'Dra. Ana Beatriz',
  },
  {
    id: 'fin_apt_102',
    kind: 'receita',
    party: 'Rodrigo Alencar',
    category: 'Vacina',
    description: 'Aplicação de vacina V10 — Mel',
    amount: 120,
    origin: 'atendimento',
    originId: 'apt_102',
    dueOffset: -3,
    paid: true,
    professionalId: 'prof_ana',
    professionalName: 'Dra. Ana Beatriz',
  },
  {
    id: 'fin_apt_103',
    kind: 'receita',
    party: 'Camila Ferraz',
    category: 'Exames',
    description: 'Hemograma completo — Pipoca',
    amount: 210,
    origin: 'atendimento',
    originId: 'apt_103',
    dueOffset: 2,
    professionalId: 'prof_carlos',
    professionalName: 'Dr. Carlos Nobre',
  },
  {
    id: 'fin_apt_104',
    kind: 'receita',
    party: 'Marina Duarte',
    category: 'Cirurgia',
    description: 'Procedimento cirúrgico — Thor',
    amount: 1250,
    origin: 'atendimento',
    originId: 'apt_104',
    dueOffset: -12,
    professionalId: 'prof_ana',
    professionalName: 'Dra. Ana Beatriz',
  },
  // ---- Receita gerada por venda do PDV (amarração venda ↔ caixa) ----
  {
    id: 'fin_sale_1',
    kind: 'receita',
    party: 'PDV — Loja Sede',
    category: 'Venda de produtos',
    description: 'Venda balcão: ração Premium Dog 15kg + coleira',
    amount: 289.9,
    origin: 'venda_pdv',
    originId: 'rsale_demo_1',
    dueOffset: -1,
    paid: true,
  },
  {
    id: 'fin_sale_2',
    kind: 'receita',
    party: 'PDV — Loja Sede',
    category: 'Venda de produtos',
    description: 'Venda balcão: areia sanitária + brinquedo',
    amount: 74.5,
    origin: 'venda_pdv',
    originId: 'rsale_demo_2',
    dueOffset: 0,
  },
  // ---- Despesas: fornecedores e custos fixos ----
  {
    id: 'fin_exp_1',
    kind: 'despesa',
    party: 'Distribuidora PetForte',
    category: 'Ração e insumos',
    description: 'Compra de ração e insumos para revenda',
    amount: 1450,
    origin: 'manual',
    dueOffset: 5,
  },
  {
    id: 'fin_exp_2',
    kind: 'despesa',
    party: 'Imobiliária Central',
    category: 'Aluguel',
    description: 'Aluguel da unidade sede',
    amount: 3200,
    origin: 'manual',
    dueOffset: -2,
  },
  {
    id: 'fin_exp_3',
    kind: 'despesa',
    party: 'Energia Elétrica S/A',
    category: 'Utilidades',
    description: 'Conta de energia — mês corrente',
    amount: 687.35,
    origin: 'manual',
    dueOffset: 8,
    paid: true,
  },
  {
    id: 'fin_exp_4',
    kind: 'despesa',
    party: 'Vacinas VetLine',
    category: 'Medicamentos',
    description: 'Reposição de vacinas e medicamentos',
    amount: 930,
    origin: 'manual',
    dueOffset: -9,
  },
]

/**
 * Lançamentos demo da empresa clínica. Valores relativos a hoje para que o
 * estado "vencido" fique sempre visível na demonstração.
 */
export const DEMO_FINANCE_ENTRIES: FinanceEntry[] = rawEntries.map((e) => ({
  id: e.id,
  companyId: CLINIC_COMPANY_ID,
  kind: e.kind,
  party: e.party,
  category: e.category,
  description: e.description,
  amount: e.amount,
  dueDate: iso(e.dueOffset),
  status: e.paid ? 'pago' : 'aberto',
  paidAt: e.paid ? iso(e.dueOffset) : undefined,
  paymentMethod: e.paid ? 'pix' : undefined,
  origin: e.origin,
  originId: e.originId,
  professionalId: e.professionalId,
  professionalName: e.professionalName,
  createdAt: iso(-15),
}))

/** Prefixo dos ids de unidade da empresa clínica (para filtrar lançamentos) */
export const FINANCE_UNIT_PREFIX = CLINIC_UNIT_PREFIX

/** Percentual de comissão padrão por profissional (mapa editável) */
export const DEMO_COMMISSION_PERCENTS: Record<string, number> = {
  prof_ana: 10,
  prof_carlos: 8,
}
