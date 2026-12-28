import { z } from 'zod'
import { supabase } from '@/lib/supabase/client'

export const financeRoles = ['owner', 'admin', 'manager', 'finance']
const id = z.string().min(1),
  date = z.iso.date(),
  cents = z.number().int().nonnegative()
const stamp = z.string().refine((v) => Number.isFinite(Date.parse(v)))
const title = z
  .object({
    id,
    direction: z.enum(['payable', 'receivable']),
    source: z.enum(['manual', 'purchase']),
    description: z.string(),
    counterparty: z.string(),
    reference: z.string(),
    amountCents: cents.positive(),
    settledCents: cents,
    openCents: cents,
    dueDate: date,
    status: z.enum(['open', 'partial', 'settled', 'cancelled']),
    createdAt: stamp,
    cancelReason: z.string().nullable(),
  })
  .refine((t) =>
    t.status === 'cancelled'
      ? t.openCents === 0 && t.settledCents === 0
      : t.amountCents === t.openCents + t.settledCents,
  )
const movement = z.object({
  id,
  titleId: id,
  direction: z.enum(['in', 'out']),
  kind: z.enum(['settlement', 'reversal']),
  amountCents: cents.positive(),
  paidOn: date,
  method: z.enum(['cash', 'pix', 'card', 'transfer', 'other']),
  reference: z.string(),
  description: z.string(),
  counterparty: z.string(),
  reversalOf: id.nullable(),
  reversed: z.boolean(),
  reason: z.string().nullable(),
  createdAt: stamp,
})
const workspace = z
  .object({
    asOf: date,
    from: date.nullable(),
    to: date.nullable(),
    titles: z.array(title),
    movements: z.array(movement),
    totals: z.object({
      payableCents: cents,
      receivableCents: cents,
      overduePayableCents: cents,
      overdueReceivableCents: cents,
      inflowCents: cents,
      outflowCents: cents,
      netCents: z.number().int(),
    }),
  })
  .refine((w) => {
    const t = w.totals
    const open = (direction: string, overdue = false) =>
      w.titles.reduce(
        (n, x) =>
          n + (x.direction === direction && (!overdue || x.dueDate < w.asOf) ? x.openCents : 0),
        0,
      )
    const cash = (direction: string) =>
      w.movements.reduce((n, x) => n + (x.direction === direction ? x.amountCents : 0), 0)
    return (
      t.netCents === t.inflowCents - t.outflowCents &&
      t.inflowCents === cash('in') &&
      t.outflowCents === cash('out') &&
      t.payableCents === open('payable') &&
      t.receivableCents === open('receivable') &&
      t.overduePayableCents === open('payable', true) &&
      t.overdueReceivableCents === open('receivable', true)
    )
  })
export type Ledger = z.infer<typeof workspace>
export type Title = z.infer<typeof title>
export type Movement = z.infer<typeof movement>
export type Period = { from: string; to: string } | null
export type Action = 'title.create' | 'title.cancel' | 'title.settle' | 'settlement.reverse'
export type Command = {
  action: Action | 'cost.record'
  payload: Record<string, string | number>
  key: string
}

const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: string,
  args: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { code?: string } | null }>
const messages: Record<string, string> = {
  PGRST202: 'Recurso indisponível no servidor.',
  PGRST301: 'Sessão expirada. Entre novamente.',
  '42501': 'Confira a unidade, seu acesso financeiro e a autenticação em duas etapas.',
  '23505': 'Essa referência ou operação já foi registrada. Confira o histórico.',
  '23503': 'Registro indisponível nesta unidade.',
  '23514': 'O saldo ou a situação mudou. Atualize e confira a conta.',
  '22023': 'Revise os valores, a referência, as datas e a situação da conta.',
  '22P02': 'Formato inválido. Confira os campos.',
  '22003': 'Valor fora dos limites permitidos.',
  P0002: 'Registro não encontrado na unidade.',
  '40001':
    'Outra pessoa alterou os dados. Confira os valores atualizados antes de editar novamente.',
  '40P01': 'Houve uma alteração simultânea. Atualize e tente novamente.',
}
export class Rejected extends Error {
  constructor(public code: string) {
    super(messages[code])
  }
}
async function call(name: string, args: Record<string, unknown>) {
  const result = await rpc('erp_finance_' + name + '_v1', args)
  if (result.error) {
    const code = result.error.code
    if (code && Object.hasOwn(messages, code)) throw new Rejected(code)
    throw new Error('Falha na comunicação com o financeiro.')
  }
  return result.data
}
export async function loadFinance(unitId: string, period: Period = null) {
  const data = workspace.parse(
    await call('query', { p_unit_id: unitId, p_action: 'workspace', p_payload: period ?? {} }),
  )
  if (data.from !== (period?.from ?? null) || data.to !== (period?.to ?? null))
    throw new Error('Período divergente.')
  return data
}
const status = z.discriminatedUnion('found', [
  z.object({
    found: z.literal(true),
    id,
    kind: z.enum(['title.create', 'title.cancel', 'title.settle', 'settlement.reverse']),
  }),
  z.object({ found: z.literal(false), abandoned: z.boolean().optional() }),
])
export async function checkFinance(unit: string, key: string, close = false) {
  const value = close
    ? await call('reconcile', { p_unit_id: unit, p_key: key })
    : await call('query', { p_unit_id: unit, p_action: 'command.status', p_payload: { key } })
  const v = status.parse(value)
  if (v.found) return 'confirmed'
  return 'abandoned' in v && v.abandoned ? 'abandoned' : 'pending'
}
export async function execute(unit: string, c: Command) {
  const args = { p_unit_id: unit, p_payload: c.payload, p_idempotency_key: c.key }
  if (c.action === 'cost.record') {
    z.object({ id, revision: z.literal(Number(c.payload.expectedRevision) + 1) }).parse(
      await call('cost', args),
    )
  } else {
    z.object({ id, kind: z.literal(c.action) }).parse(
      await call('command', { ...args, p_action: c.action }),
    )
  }
}
const amounts = {
  grossCents: cents,
  voucherCents: cents,
  redeemedCents: cents,
  earnedCents: cents,
  paidCents: cents,
}
const balanced = (a: {
  grossCents: number
  voucherCents: number
  redeemedCents: number
  paidCents: number
}) => a.grossCents === a.voucherCents + a.redeemedCents + a.paidCents
const receipt = z
  .object({
    id,
    reference: z.string(),
    date,
    ...amounts,
    directCents: cents.nullable(),
    otherCents: cents.nullable(),
    revision: cents,
    reason: z.string().nullable(),
  })
  .refine(balanced)
  .refine(
    (r) =>
      (r.revision === 0) === (r.directCents === null) &&
      (r.directCents === null) === (r.otherCents === null),
  )
const report = z
  .object({
    total: cents,
    covered: cents,
    ...amounts,
    contributionCents: z.number().int().nullable(),
    entries: z.array(receipt).max(50),
  })
  .refine(balanced)
  .refine(
    (r) =>
      r.covered <= r.total &&
      (r.contributionCents !== null) === (r.total > 0 && r.total === r.covered),
  )
export type Receipt = z.infer<typeof receipt>
export type Report = z.infer<typeof report>
export async function discounts(unitId: string, period: Period, offset: number) {
  return report.parse(
    await call('discounts', {
      p_unit_id: unitId,
      p_from: period?.from ?? null,
      p_to: period?.to ?? null,
      p_offset: offset,
    }),
  )
}
