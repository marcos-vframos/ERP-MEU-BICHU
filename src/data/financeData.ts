import type { CommissionEntry, FinanceEntry } from '@/types/finance'

/** Empresa clínica demo (referência dos lançamentos) */
const CLINIC_COMPANY_ID = 'comp_clinica'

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
    party: 'Patrícia Alvarenga Silva',
    category: 'Consulta Clínica',
    description: 'Atendimento — Consulta Clínica (Pipoca)',
    amount: 220,
    origin: 'atendimento',
    originId: 'apt_101',
    dueOffset: -6,
    paid: true,
    professionalId: 'prof_vet',
    professionalName: 'Dr. Lucas Sampaio',
  },
  {
    id: 'fin_apt_105',
    kind: 'receita',
    party: 'Fernando Rocha Peixoto',
    category: 'Tosa',
    description: 'Atendimento — Tosa (Simba)',
    amount: 152.3,
    origin: 'atendimento',
    originId: 'apt_105',
    dueOffset: -2,
    paid: true,
    professionalId: 'prof_groomer',
    professionalName: 'Fabiana Vasconcelos',
  },
  // ---- Receitas geradas por vendas do PDV (amarração venda ↔ caixa) ----
  {
    id: 'fin_sale_1',
    kind: 'receita',
    party: 'PDV — Loja Sede',
    category: 'Venda de produtos',
    description: 'Venda no PDV (cupom demo 1)',
    amount: 291.37,
    origin: 'venda_pdv',
    originId: 'rsale_demo_1',
    dueOffset: -1,
    paid: true,
  },
  // ---- Despesas: fornecedores e custos fixos ----
  {
    id: 'fin_exp_1',
    kind: 'despesa',
    party: 'Distribuidora PetForte',
    category: 'Ração e insumos',
    description: 'Compra de ração e insumos para revenda',
    amount: 1450.83,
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
    amount: 929.14,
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

/** Comissões demo dos atendimentos concluídos da clínica */
export const DEMO_COMMISSIONS: CommissionEntry[] = [
  {
    id: 'com_apt_101',
    companyId: CLINIC_COMPANY_ID,
    professionalId: 'prof_vet',
    professionalName: 'Dr. Lucas Sampaio',
    appointmentId: 'apt_101',
    baseAmount: 220,
    percent: 10,
    amount: 22,
    status: 'pago',
    paidAt: iso(-4),
    createdAt: iso(-6),
  },
  {
    id: 'com_apt_105',
    companyId: CLINIC_COMPANY_ID,
    professionalId: 'prof_groomer',
    professionalName: 'Fabiana Vasconcelos',
    appointmentId: 'apt_105',
    baseAmount: 152.3,
    percent: 8,
    amount: 12.18,
    status: 'aberto',
    createdAt: iso(-2),
  },
]

/** Percentual de comissão padrão por profissional (mapa editável) */
export const DEMO_COMMISSION_PERCENTS: Record<string, number> = {
  prof_vet: 10,
  prof_groomer: 8,
  prof_bather: 5,
}
