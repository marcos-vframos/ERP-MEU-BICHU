import { supabase } from '@/lib/supabase/client'
import { z } from 'zod'

const id = z.string().min(1)
const quantity = z.number().finite().nonnegative()
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const timestamp = z.string().refine((value) => Number.isFinite(Date.parse(value)))
const productSchema = z.object({
  id,
  name: z.string(),
  sku: z.string(),
  unit: z.string(),
  minQuantity: quantity,
  referenceCost: quantity,
  quantity,
  unknownQuantity: quantity,
  expiredQuantity: quantity,
})
const lotSchema = z.object({
  id,
  productId: id,
  lotCode: z.string().nullable(),
  expiresOn: date.nullable(),
  quantity,
  discountPercent: z.union([z.literal(0), z.literal(10), z.literal(20), z.literal(30)]),
  sourceReceiptItemId: id.nullable(),
  createdAt: timestamp,
})
const movementSchema = z.object({
  id,
  productId: id,
  lotId: id,
  kind: z.string(),
  quantity: z.number().finite(),
  reason: z.string(),
  purpose: z
    .enum(['consumption', 'sale', 'loss', 'damage', 'expired', 'adjustment'])
    .nullable()
    .optional(),
  createdAt: timestamp,
})
const workspaceSchema = z.object({
  canWrite: z.boolean(),
  asOf: date,
  products: z.array(productSchema),
  lots: z.array(lotSchema),
  movements: z.array(movementSchema),
  movementsTruncated: z.boolean(),
})
export type StockWorkspaceData = z.infer<typeof workspaceSchema>
export type StockProduct = z.infer<typeof productSchema>
export type StockLot = z.infer<typeof lotSchema>
export type StockPurpose = 'consumption' | 'sale' | 'loss' | 'damage' | 'expired' | 'adjustment'
export type StockCommands = {
  'stock.in': {
    productId: string
    quantity: number
    reason: string
    lotCode?: string
    expiresOn?: string
  }
  'stock.out': { lotId: string; quantity: number; reason: string; purpose: StockPurpose }
  'lot.assign': {
    lotId: string
    quantity: number
    lotCode: string
    expiresOn: string
    reason: string
  }
}
export type StockAction = keyof StockCommands
export type StockIntent = {
  [K in StockAction]: { action: K; payload: StockCommands[K] }
}[StockAction]

export const stockReadRoles = ['owner', 'admin', 'manager', 'stockkeeper', 'buyer']
const actions = ['stock.in', 'stock.out', 'lot.assign'] as const
const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: string,
  args: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>

export class StockApiError extends Error {
  readonly uncertain: boolean
  constructor(message: string, uncertain = false) {
    super(message)
    this.uncertain = uncertain
    this.name = 'StockApiError'
  }
}

async function call(name: string, args: Record<string, unknown>) {
  let response: Awaited<ReturnType<typeof rpc>>
  try {
    response = await rpc(name, args)
  } catch {
    throw new StockApiError('Conexão interrompida. A confirmação da operação está pendente.', true)
  }
  if (response.error) {
    const messages: Record<string, string> = {
      PGRST202: 'Módulo de estoque indisponível nesta versão do servidor.',
      PGRST301: 'Sessão inválida. Entre novamente.',
      '42501': 'Seu perfil não possui permissão para esta operação nesta unidade.',
      '23505': 'Já existe um registro com estes dados.',
      '23503': 'Produto ou lote não encontrado nesta unidade.',
      '23514': 'Operação incompatível com o lote ou saldo disponível. Atualize os dados.',
      '22023': 'Revise os dados, quantidades, finalidade e validade informados.',
      '22P02': 'Formato inválido.',
      '22003': 'Quantidade fora do limite permitido.',
      P0002: 'Registro não encontrado nesta unidade.',
      '40001': 'O saldo sofreu alteração simultânea. Confira os dados atualizados.',
      '40P01': 'Houve alteração simultânea. Atualize os dados e tente novamente.',
    }
    const message = messages[response.error.code ?? '']
    throw new StockApiError(
      message ?? 'Não foi possível confirmar a operação de estoque.',
      !message,
    )
  }
  return response.data
}
async function query(unitId: string, action: string, payload: Record<string, unknown> = {}) {
  return call('erp_stock_query_v1', { p_unit_id: unitId, p_action: action, p_payload: payload })
}

export async function loadStock(unitId: string): Promise<StockWorkspaceData> {
  const parsed = workspaceSchema.safeParse(await query(unitId, 'workspace'))
  if (!parsed.success)
    throw new StockApiError('Resposta de estoque inválida. Nenhum dado foi substituído.')
  return parsed.data
}
export async function stockCommandStatus(unitId: string, key: string): Promise<boolean> {
  const parsed = z
    .discriminatedUnion('found', [
      z.object({ found: z.literal(false) }),
      z.object({ found: z.literal(true), id, kind: z.enum(actions) }),
    ])
    .safeParse(await query(unitId, 'command.status', { key }))
  if (!parsed.success) throw new StockApiError('Confirmação de estoque inválida.', true)
  return parsed.data.found
}
export async function executeStock(
  unitId: string,
  intent: StockIntent,
  key: string,
): Promise<string> {
  const parsed = z.object({ id, kind: z.literal(intent.action) }).safeParse(
    await call('erp_stock_command_v1', {
      p_unit_id: unitId,
      p_action: intent.action,
      p_payload: intent.payload,
      p_idempotency_key: key,
    }),
  )
  if (!parsed.success)
    throw new StockApiError('Resposta sem confirmação de estoque. Reenvie a mesma operação.', true)
  return parsed.data.id
}

const receiptSchema = z.object({
  number: z.string().regex(/^\d+$/),
  branch: z.string(),
  product: z.string(),
  sku: z.string(),
  unit: z.string(),
  lotCode: z.string().nullable(),
  expiresOn: date.nullable(),
  quantity,
  reason: z.string(),
  purpose: z.string().nullable(),
  createdAt: timestamp,
})
export type StockReceipt = z.infer<typeof receiptSchema>

export async function loadStockReceipt(
  unitId: string,
  reference: string,
): Promise<StockReceipt | null> {
  const parsed = receiptSchema.nullable().safeParse(
    await call('erp_stock_movement_receipt_v1', {
      p_unit_id: unitId,
      p_reference: reference.trim(),
    }),
  )
  if (!parsed.success) throw new StockApiError('Resposta inválida ao consultar a baixa.')
  return parsed.data
}

const batchSchema = z.object({
  number: z.string(),
  createdAt: timestamp,
  reversedAt: timestamp.nullable(),
  reversalReason: z.string().nullable(),
  lines: z.array(receiptSchema),
})
export type StockExchangeBatch = z.infer<typeof batchSchema>
export async function stockExchangeBatch(
  unitId: string,
  action: 'find' | 'record' | 'reverse',
  payload: Record<string, unknown>,
) {
  return batchSchema.nullable().parse(
    await call('erp_stock_exchange_batch_v1', {
      p_unit_id: unitId,
      p_action: action,
      p_payload: payload,
    }),
  )
}

const transferSchema = z.object({
  number: z.string(),
  createdAt: timestamp,
  source: z.string(),
  destination: z.string(),
  name: z.string(),
  sku: z.string(),
  unit: z.string(),
  quantity,
  reason: z.string(),
  lotCode: z.string().nullable(),
  expiresOn: date.nullable(),
})
export type StockTransfer = z.infer<typeof transferSchema>
export async function listStockTransfers(unitId: string) {
  return z
    .array(transferSchema)
    .parse(
      await call('erp_stock_transfer_v1', { p_unit_id: unitId, p_action: 'list', p_payload: {} }),
    )
}
export async function recordStockTransfer(
  unitId: string,
  payload: {
    destinationUnitId: string
    lotId: string
    quantity: number
    reason: string
    commandId: string
  },
) {
  return transferSchema.parse(
    await call('erp_stock_transfer_v1', {
      p_unit_id: unitId,
      p_action: 'record',
      p_payload: payload,
    }),
  )
}

const transformationSchema = z.object({
  number: z.string(),
  createdAt: timestamp,
  source: z.string(),
  target: z.string(),
  inputQuantity: quantity,
  inputUnit: z.string(),
  outputQuantity: quantity,
  outputUnit: z.string(),
  reason: z.string(),
  lotCode: z.string(),
  expiresOn: date.nullable(),
})
export type StockTransformation = z.infer<typeof transformationSchema>
export async function listStockTransformations(unitId: string) {
  return z
    .array(transformationSchema)
    .parse(
      await call('erp_stock_transformation_v1', {
        p_unit_id: unitId,
        p_action: 'list',
        p_payload: {},
      }),
    )
}
export async function recordStockTransformation(
  unitId: string,
  payload: {
    lotId: string
    targetProductId: string
    inputQuantity: number
    outputQuantity: number
    reason: string
    commandId: string
  },
) {
  return transformationSchema.parse(
    await call('erp_stock_transformation_v1', {
      p_unit_id: unitId,
      p_action: 'record',
      p_payload: payload,
    }),
  )
}
