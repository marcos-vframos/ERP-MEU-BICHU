import { supabase } from '@/lib/supabase/client'
import { z } from 'zod'

const identifier = z.string().min(1)
const text = z
  .string()
  .nullish()
  .transform((value) => value ?? '')
const amount = z.number().finite().nonnegative()
const positive = z.number().finite().positive()
const supplier = z.object({
  id: identifier,
  name: z.string(),
  document: text,
  phone: text,
  email: text,
})
const product = z.object({
  id: identifier,
  name: z.string(),
  sku: z.string(),
  unit: z.string(),
  minQuantity: amount,
  referenceCost: amount,
})
const quote = z.object({
  id: identifier,
  supplierId: identifier,
  productId: identifier,
  quantity: positive,
  unitCost: amount,
  createdAt: z.string(),
})
const orderItem = z
  .object({
    id: identifier,
    productId: identifier,
    quantity: positive,
    unitCost: amount,
    receivedQuantity: amount,
  })
  .refine((item) => item.receivedQuantity <= item.quantity)
const order = z.object({
  id: identifier,
  supplierId: identifier,
  status: z.enum(['draft', 'approved', 'partially_received', 'received', 'cancelled']),
  items: z.array(orderItem),
  createdAt: z.string(),
  notes: text,
})
const workspaceSchema = z.object({
  suppliers: z.array(supplier),
  products: z.array(product),
  quotes: z.array(quote),
  orders: z.array(order),
  stockBasis: z.literal('physical').optional(),
  stock: z.array(
    z.object({
      productId: identifier,
      quantity: amount,
      expiredQuantity: amount.optional(),
      unknownQuantity: amount.optional(),
    }),
  ),
  canReadPayables: z.boolean(),
  payables: z.array(
    z.object({
      id: identifier,
      orderId: identifier,
      amount,
      createdAt: z.string(),
      dueDate: z.string(),
    }),
  ),
  abc: z.array(z.object({ productId: identifier, value: amount })),
})
export type PurchaseWorkspaceData = z.infer<typeof workspaceSchema>
export type PurchaseOrderData = z.infer<typeof order>
export type PurchaseLineInput = { productId: string; quantity: number; unitCost: number }
export type ReceiveLineInput = { itemId: string; quantity: number }
export type PurchaseCommands = {
  'supplier.create': { name: string; document: string; phone: string; email: string }
  'product.create': {
    name: string
    sku: string
    unit: string
    minQuantity: number
    referenceCost: number
  }
  'quote.create': { supplierId: string; productId: string; quantity: number; unitCost: number }
  'order.create': { supplierId: string; items: PurchaseLineInput[]; notes?: string }
  'order.approve': { orderId: string }
  'order.cancel': { orderId: string }
  'order.receive': { orderId: string; items: ReceiveLineInput[]; dueDate?: string }
}
export type PurchaseAction = keyof PurchaseCommands
export type PurchaseIntent = {
  [K in PurchaseAction]: { action: K; payload: PurchaseCommands[K] }
}[PurchaseAction]

const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: string,
  args: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>

export class PurchaseApiError extends Error {
  readonly uncertain: boolean
  constructor(message: string, uncertain = false) {
    super(message)
    this.uncertain = uncertain
    this.name = 'PurchaseApiError'
  }
}
async function call(name: string, args: Record<string, unknown>): Promise<unknown> {
  let response: Awaited<ReturnType<typeof rpc>>
  try {
    response = await rpc(name, args)
  } catch {
    throw new PurchaseApiError('Conexão interrompida. Não foi possível confirmar a operação.', true)
  }
  if (response.error) {
    const messages: Record<string, string> = {
      PGRST202: 'Módulo de compras indisponível nesta versão do servidor.',
      PGRST301: 'Sessão de acesso inválida. Entre novamente.',
      '42501': 'Seu perfil não possui permissão para esta operação nesta unidade.',
      '23505': 'Já existe um registro com esses dados.',
      '23503': 'O registro selecionado não está disponível nesta unidade.',
      '23514': 'A operação não é compatível com o estado atual do pedido.',
      '22023': 'Revise os dados, quantidades e valores informados.',
      '22P02': 'Formato dos dados inválido.',
      '22003': 'Quantidade ou valor fora do limite permitido.',
      P0002: 'O registro não existe nesta unidade.',
      '40001':
        'Houve uma alteração simultânea. Atualize a tela e confira antes de tentar novamente.',
      '40P01': 'Houve uma alteração simultânea. Atualize os dados e tente novamente.',
    }
    const message = messages[response.error.code ?? '']
    // Um erro conhecido do banco significa que a transação não foi aplicada. Erro
    // desconhecido (rede/gateway, resposta perdida) não permite presumir rollback.
    throw new PurchaseApiError(
      message ?? 'Não foi possível confirmar a operação de compras.',
      !message,
    )
  }
  return response.data
}
export async function loadPurchases(unitId: string): Promise<PurchaseWorkspaceData> {
  const response = await call('erp_purchase_query_v1', {
    p_unit_id: unitId,
    p_action: 'workspace',
    p_payload: {},
  })
  const parsed = workspaceSchema.safeParse(response)
  if (!parsed.success)
    throw new PurchaseApiError(
      'Resposta do módulo de compras inválida. Nenhum dado foi substituído.',
    )
  return parsed.data
}
export async function purchaseCommandStatus(unitId: string, key: string): Promise<boolean> {
  const response = await call('erp_purchase_query_v1', {
    p_unit_id: unitId,
    p_action: 'command.status',
    p_payload: { key },
  })
  const parsed = z
    .discriminatedUnion('found', [
      z.object({ found: z.literal(false) }),
      z.object({
        found: z.literal(true),
        id: identifier,
        kind: z.enum([
          'supplier.create',
          'product.create',
          'quote.create',
          'order.create',
          'order.approve',
          'order.cancel',
          'order.receive',
        ]),
      }),
    ])
    .safeParse(response)
  if (!parsed.success) throw new PurchaseApiError('Confirmação de operação inválida.', true)
  return parsed.data.found
}
export async function executePurchase(
  unitId: string,
  intent: PurchaseIntent,
  idempotencyKey: string,
): Promise<string> {
  const response = await call('erp_purchase_command_v1', {
    p_unit_id: unitId,
    p_action: intent.action,
    p_payload: intent.payload,
    p_idempotency_key: idempotencyKey,
  })
  const parsed = z.object({ id: identifier, kind: z.literal(intent.action) }).safeParse(response)
  if (!parsed.success)
    throw new PurchaseApiError(
      'O servidor não confirmou o registro. Reenvie a mesma operação para conferir.',
      true,
    )
  return parsed.data.id
}

const receivingSlot = z.object({
  id: identifier,
  order_id: identifier,
  start_at: z.string(),
  minutes: positive,
  dock: z.string(),
  notes: text,
  state: z.enum(['booked', 'unloading', 'checked', 'cancelled']),
  fiscal_reference: z.string().nullable(),
})
export type ReceivingSlot = z.infer<typeof receivingSlot>
const fiscalDocument = z.object({
  direction: z.enum(['recebida', 'venda']),
  reference: z.string(),
  recorded_at: z.string(),
  source_id: identifier,
})
export type LocalFiscalDocument = z.infer<typeof fiscalDocument>
export async function receivingList(unitId: string) {
  return z.array(receivingSlot).parse(
    await call('erp_receiving_dock_v1', {
      p_unit_id: unitId,
      p_action: 'list',
      p_payload: {},
    }),
  )
}
export async function receivingCommand(
  unitId: string,
  action: 'book' | 'unload' | 'finish' | 'cancel',
  payload: Record<string, unknown>,
) {
  return receivingSlot.parse(
    await call('erp_receiving_dock_v1', {
      p_unit_id: unitId,
      p_action: action,
      p_payload: payload,
    }),
  )
}
export async function localFiscalDocuments(unitId: string, reference: string) {
  return z.array(fiscalDocument).parse(
    await call('erp_receiving_dock_v1', {
      p_unit_id: unitId,
      p_action: 'documents',
      p_payload: { reference },
    }),
  )
}
