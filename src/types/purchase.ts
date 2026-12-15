/* ------------------------------------------------------------------ */
/* Fase 3 — Compras: fornecedores, pedidos de compra e recompra        */
/* ------------------------------------------------------------------ */

/** Fornecedor cadastrável (rações, farmácia veterinária, distribuidor pet…) */
export interface Supplier {
  id: string
  companyId: string
  name: string
  cnpj: string
  phone: string
  email: string
  /** Tipos de produto que o fornecedor entrega (casam com categorias/segurança) */
  supplies: string[]
  notes?: string
}

export type PurchaseStatus = 'rascunho' | 'enviado' | 'recebido' | 'cancelado'

export const PURCHASE_STATUS_LABELS: Record<PurchaseStatus, string> = {
  rascunho: 'Rascunho',
  enviado: 'Enviado',
  recebido: 'Recebido',
  cancelado: 'Cancelado',
}

/** Item de um pedido de compra: item de estoque + quantidade + preço unitário */
export interface PurchaseOrderItem {
  /** id do item de estoque (StockItem da clínica ou RetailProduct do varejo) */
  catalogItemId: string
  catalogItemName: string
  unit: string
  quantity: number
  unitPrice: number
  /** Unidade (clínica) ou loja (varejo) de destino — obrigatório no varejo multi-loja */
  locationId?: string
}

/** Pedido de compra com ciclo rascunho → enviado → recebido (ou cancelado) */
export interface PurchaseOrder {
  id: string
  companyId: string
  number: string
  supplierId: string
  items: PurchaseOrderItem[]
  status: PurchaseStatus
  createdAt: string // YYYY-MM-DD
  sentAt?: string
  receivedAt?: string
  notes?: string
}

/** Total do pedido (soma quantidade × preço unitário) */
export const purchaseOrderTotal = (order: Pick<PurchaseOrder, 'items'>): number =>
  Math.round(order.items.reduce((acc, i) => acc + i.quantity * i.unitPrice, 0) * 100) / 100

/** Sugestão de recompra derivada do estoque abaixo do mínimo */
export interface ReorderSuggestion {
  /** id do item de estoque ou do produto de varejo */
  catalogItemId: string
  catalogItemName: string
  /** Loja de destino (varejo) ou unidade (clínica) */
  locationId: string
  locationName: string
  currentQuantity: number
  minQuantity: number
  /** Quantidade sugerida para voltar ao nível-alvo (2× o mínimo) */
  suggestedQuantity: number
  unitPrice: number
  unit: string
  /** 'critico' = saldo zero ou abaixo de metade do mínimo; 'atencao' = abaixo do mínimo */
  priority: 'critico' | 'atencao'
}

/** Linha da Curva ABC por valor consumido (vendas + consumo clínico) */
export interface AbcLine {
  catalogItemId: string
  label: string
  /** Valor consumido no período demo */
  value: number
  /** Participação % no total consumido */
  sharePercent: number
  /** Participação acumulada % */
  cumulativePercent: number
  class: 'A' | 'B' | 'C'
}

/** Classificação ABC padrão: A até 80% acumulado, B até 95%, C o resto */
export const classifyAbc = (cumulativePercent: number): AbcLine['class'] => {
  if (cumulativePercent <= 80) return 'A'
  if (cumulativePercent <= 95) return 'B'
  return 'C'
}
