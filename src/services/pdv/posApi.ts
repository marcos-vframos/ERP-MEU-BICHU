import { loadFinance } from '@/services/finance/financeApi'
import { z } from 'zod'
import { supabase } from '@/lib/supabase/client'
import { loadCrm } from '@/services/crm/crmApi'
import { loadStock } from '@/services/stock/stockApi'

export const methods = {
  cash: 'Dinheiro',
  pix: 'Pix',
  card: 'Cartão',
  transfer: 'Transferência',
  other: 'Outro',
}
const id = z.string().min(1)
const cents = z.number().int().nonnegative()
const sale = z.object({
  id,
  tutorId: id,
  purchaseId: id,
  reference: id,
  voucherDiscountCents: cents,
  cashbackAppliedCents: cents,
  cashbackEarnedCents: cents,
  titleId: id.nullable(),
  settlementId: id.nullable(),
  paidCents: cents,
  grossCents: cents,
  method: z.enum(methodsKeys()),
  createdAt: z.string().refine((s) => Number.isFinite(Date.parse(s))),
})
function methodsKeys() {
  return Object.keys(methods) as Array<keyof typeof methods>
}
const preview = z
  .object({
    grossCents: cents,
    voucherDiscountCents: cents,
    cashbackAppliedCents: cents,
    paidCents: cents,
    cashbackEarnedCents: cents,
    cashbackPercent: z.number().int().min(3).max(10),
    previewToken: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .refine((p) => p.grossCents === p.voucherDiscountCents + p.cashbackAppliedCents + p.paidCents)

export type PosItem = { lotId: string; quantity: number; unitPriceCents: number }
export type Basket = { tutorId: string; items: PosItem[]; voucherId?: string }
export type Quote = z.infer<typeof preview>
export type Receipt = Basket &
  Pick<Quote, 'paidCents' | 'previewToken'> & { method: keyof typeof methods }
export type PosData = Awaited<ReturnType<typeof loadPos>>
const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: string,
  args: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { code?: string } | null }>
export class PosRejected extends Error {}
async function request(
  unitId: string,
  action: string,
  payload: Record<string, unknown>,
  key?: string,
) {
  const { data, error } = await rpc(key ? 'erp_pdv_command_v1' : 'erp_pdv_query_v1', {
    p_unit_id: unitId,
    p_action: action,
    p_payload: payload,
    ...(key ? { p_idempotency_key: key } : {}),
  })
  if (error) {
    const code = error.code ?? ''
    if (code === '42501') throw new PosRejected('Sem autorização para esta operação na unidade.')
    if (['23503', '23514', '22023', '22003', 'P0002', '40001', '40P01', '22P02'].includes(code))
      throw new PosRejected(
        'Revise o saldo, o lote, os valores e os descontos. Atualize os dados antes de tentar novamente.',
      )
    throw new Error('Confirmação indisponível.')
  }
  return data
}
export async function loadPos(unitId: string) {
  const [workspace, crm, stock, ledger] = await Promise.all([
    request(unitId, 'workspace', {}),
    loadCrm(unitId),
    loadStock(unitId),
    loadFinance(unitId).catch(() => null),
  ])
  const { sales } = z.object({ sales: z.array(sale) }).parse(workspace)
  return {
    sales,
    purchases: crm.purchases,
    movements: ledger?.movements ?? null,
    tutors: crm.tutors,
    vouchers: crm.vouchers.filter((v) => v.status === 'active'),
    stock,
  }
}
export async function quotePos(unitId: string, basket: Basket) {
  const result = preview.parse(await request(unitId, 'sale.preview', basket))
  if (result.grossCents !== basket.items.reduce((sum, i) => sum + lineTotal(i), 0))
    throw new Error('Total divergente.')
  return result
}
export async function recordPos(unitId: string, receipt: Receipt, key: string) {
  const result = sale.parse(await request(unitId, 'sale.record', receipt, key))
  if (
    result.paidCents !== receipt.paidCents ||
    result.tutorId !== receipt.tutorId ||
    result.method !== receipt.method
  )
    throw new Error('Confira o registro da venda.')
  return result.id
}
export function lineTotal(item: PosItem) {
  return Math.floor((Math.round(item.quantity * 1000) * item.unitPriceCents + 500) / 1000)
}
export async function checkPos(unitId: string, key: string, close = false) {
  let value: unknown
  if (close) {
    const { data, error } = await rpc('erp_pdv_reconcile_v1', { p_unit_id: unitId, p_key: key })
    if (error) throw new Error('Conciliação indisponível.')
    value = data
  } else value = await request(unitId, 'command.status', { key })
  const status = z
    .discriminatedUnion('found', [
      z.object({ found: z.literal(true), id, kind: z.literal('sale.record') }),
      z.object({ found: z.literal(false), abandoned: z.boolean().optional() }),
    ])
    .parse(value)
  return status.found
    ? 'confirmed'
    : 'abandoned' in status && status.abandoned
      ? 'abandoned'
      : 'pending'
}
