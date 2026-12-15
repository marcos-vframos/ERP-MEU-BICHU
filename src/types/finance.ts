import type { MeuBichuConnectorType, MeuBichuScope } from './petErp'

/* ------------------------------------------------------------------ */
/* Fase 2 — Financeiro: contas a pagar/receber, caixa e comissões      */
/* ------------------------------------------------------------------ */

/** Natureza do lançamento */
export type FinanceEntryKind = 'receita' | 'despesa'

/** Status de quitação (baixa manual); "vencido" é derivado do vencimento */
export type FinanceEntryStatus = 'aberto' | 'pago'

/** Origem do lançamento (amarração venda/caixa/relatório) */
export type FinanceOrigin = 'venda_pdv' | 'atendimento' | 'manual'

/** Forma de pagamento apenas REGISTRADA — sem gateway/cobrança real */
export type PaymentMethod = 'pix' | 'cartao' | 'dinheiro' | 'transferencia'

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: 'Pix',
  cartao: 'Cartão',
  dinheiro: 'Dinheiro',
  transferencia: 'Transferência',
}

/** Lançamento financeiro (conta a pagar ou a receber) */
export interface FinanceEntry {
  id: string
  companyId: string
  kind: FinanceEntryKind
  /** Fornecedor (despesa) ou tutor/cliente (receita) */
  party: string
  /** Categoria livre: aluguel, ração, consulta, vacina… */
  category: string
  description: string
  amount: number
  dueDate: string // YYYY-MM-DD
  status: FinanceEntryStatus
  paidAt?: string // YYYY-MM-DD
  paymentMethod?: PaymentMethod
  origin: FinanceOrigin
  /** Vínculo com a venda do PDV ou o atendimento que gerou o lançamento */
  originId?: string
  /** Profissional que gerou a receita (base de comissão) */
  professionalId?: string
  professionalName?: string
  createdAt: string // YYYY-MM-DD
}

/** Percentual de comissão por profissional (padrão 10%) */
export type CommissionPercentMap = Record<string, number>

export const DEFAULT_COMMISSION_PERCENT = 10

/** Situação exibida: aberto com vencimento passado = vencido */
export type FinanceDisplayStatus = 'aberto' | 'pago' | 'vencido'

export const financeDisplayStatus = (entry: FinanceEntry, today: string): FinanceDisplayStatus => {
  if (entry.status === 'pago') return 'pago'
  return entry.dueDate < today ? 'vencido' : 'aberto'
}

export const FINANCE_STATUS_LABELS: Record<FinanceDisplayStatus, string> = {
  aberto: 'Aberto',
  pago: 'Pago',
  vencido: 'Vencido',
}

/** Comissão de profissional sobre receita gerada (alta clínica / venda) */
export interface CommissionEntry {
  id: string
  companyId: string
  professionalId: string
  professionalName: string
  /** Atendimento que gerou a comissão (quando origem = alta/atendimento) */
  appointmentId?: string
  /** Venda do PDV que gerou a comissão (quando houver regra de loja) */
  saleId?: string
  /** Valor-base sobre o qual o percentual incide */
  baseAmount: number
  percent: number
  amount: number
  status: FinanceEntryStatus
  paidAt?: string // YYYY-MM-DD
  createdAt: string // YYYY-MM-DD
}

export const COMMISSION_STATUS_LABELS: Record<FinanceEntryStatus, string> = {
  aberto: 'A pagar',
  pago: 'Paga',
}

/** Data que entra no caixa: baixa (quando pago) ou vencimento (quando aberto) */
export const financeCashDate = (entry: FinanceEntry): string => entry.paidAt ?? entry.dueDate

/* ------------------------------------------------------------------ */
/* Fase 2 — Modelo de documentos clínicos por empresa                  */
/* ------------------------------------------------------------------ */

/** Modelo de impressão de documentos clínicos, editável por empresa */
export interface DocumentTemplate {
  /** URL da logo (imagem) impressa no cabeçalho */
  logoUrl: string
  /** Texto do cabeçalho (abaixo/ao lado da logo) */
  headerText: string
  /** Texto do rodapé (responsável técnico, endereço, avisos…) */
  footerText: string
  /** Margem da página em mm */
  marginMm: number
  /** Inclui o bloco de assinatura digital no documento impresso */
  showSignature: boolean
}

export const DEFAULT_DOCUMENT_TEMPLATE: DocumentTemplate = {
  logoUrl: '',
  headerText: '',
  footerText: '',
  marginMm: 20,
  showSignature: true,
}

export const makeDefaultTemplate = (
  companyName: string,
  companyAddress?: string,
): DocumentTemplate => ({
  ...DEFAULT_DOCUMENT_TEMPLATE,
  headerText: companyName,
  footerText: companyAddress ? `${companyName} — ${companyAddress}` : companyName,
})

/* Rexport leve para não espalhar imports do petErp em telas de documentos */
export type { MeuBichuConnectorType, MeuBichuScope }
