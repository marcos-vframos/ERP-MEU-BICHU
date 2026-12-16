import type { FinanceEntry } from '@/types/finance'
import type { AppointmentRecord, ServiceType } from '@/types/petErp'

/**
 * PIX no balcão (módulo varejo/PDV) — camada SIMULADA.
 *
 * Não há gateway conectado: a cobrança real é PLANEJADA. O fluxo registra a
 * intenção (chave copia-e-cola gerada localmente, valor) e leva a marcação de
 * "aguardando pagamento" → "confirmado"; a baixa no Financeiro usa a MESMA
 * idempotência das demais formas de pagamento (receita vinculada à venda,
 * originId = id da venda).
 */

/** Chave copia-e-cola simulada (padrão EMV truncado, só para demonstração) */
export const buildPixCopyPasteCode = (saleId: string, total: number): string =>
  `00020126PIX-SIMULADO-${saleId.toUpperCase()}5204000053039865802BR5909${saleId
    .slice(-6)
    .toUpperCase()}6009SAO PAULO54${String(total.toFixed(2)).length}${total.toFixed(2)}6304DEMO`

export interface PixChargeRecord {
  id: string
  /** Id da venda do PDV que originou a cobrança (idempotência: 1 venda = 1 PIX) */
  saleId: string
  companyId: string
  storeId: string
  amount: number
  /** Código copia-e-cola simulado */
  copyPasteCode: string
  status: 'aguardando' | 'confirmado'
  requestedAt: string // YYYY-MM-DD HH:mm
  confirmedAt?: string
  confirmedBy?: string
  /** Receita lançada no Financeiro (originId = saleId — nunca duplica) */
  financeEntryId?: string
}

/** Entrada da receita de venda do PDV (financeiro) a partir de uma confirmação PIX */
export const pixFinanceEntryFor = (
  charge: PixChargeRecord,
  base: {
    party: string
    description: string
  },
): Omit<FinanceEntry, 'id'> & { id: string } => ({
  id: `fin_sale_${charge.saleId}`,
  companyId: charge.companyId,
  kind: 'receita',
  party: base.party,
  category: 'Venda de produtos',
  description: base.description,
  amount: charge.amount,
  dueDate: (charge.confirmedAt ?? charge.requestedAt).slice(0, 10),
  status: 'aberto',
  origin: 'venda_pdv',
  originId: charge.saleId,
  createdAt: (charge.confirmedAt ?? charge.requestedAt).slice(0, 10),
})

/* ------------------------------------------------------------------ */
/* Agendamento online — fila de solicitações do tutor                  */
/* ------------------------------------------------------------------ */

export type OnlineBookingStatus = 'pendente' | 'aceita' | 'recusada'

/**
 * Solicitação de agendamento feita pelo tutor (face pública simulada — sem
 * backend, o envio real é camada planejada; aqui é dado demo + fila no Balcão).
 */
export interface OnlineBookingRequest {
  id: string
  companyId: string
  unitId: string
  tutorId: string
  tutorName: string
  tutorPhone: string
  petId: string
  petName: string
  service: ServiceType
  serviceLabel: string
  /** Profissional pretendido pelo tutor */
  staffId: string
  staffName: string
  date: string // YYYY-MM-DD
  timeSlot: string // HH:mm
  durationMinutes: number
  notes: string
  status: OnlineBookingStatus
  requestedAt: string // YYYY-MM-DD HH:mm
  /** Preenchidos ao ACEITAR (converte em agendamento real — idempotente) */
  appointmentId?: string
  acceptedAt?: string
  acceptedBy?: string
  /** Preenchidos ao RECUSAR (com motivo) */
  rejectionReason?: string
  rejectedAt?: string
  rejectedBy?: string
}

/** Conversão de uma solicitação aceita em agendamento real (registro de agenda) */
export interface OnlineBookingConversion {
  request: OnlineBookingRequest
  appointment: AppointmentRecord
}
