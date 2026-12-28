import { supabase } from '@/lib/supabase/client'
import { z } from 'zod'

const id = z.string().min(1)
const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)
const cents = count
const percent = z.number().int().min(3).max(10)
const date = z.string().refine((value) => Number.isFinite(Date.parse(value)))
const item = z.object({ name: z.string().min(1), amountCents: cents.positive() })
const previewSchema = z
  .object({
    grossCents: cents,
    voucherDiscountCents: cents,
    cashbackAppliedCents: cents,
    paidCents: cents,
    cashbackEarnedCents: cents,
    cashbackPercent: percent,
    previewToken: z.string().regex(/^[0-9a-f]{64}$/),
  })
  .refine((p) => p.grossCents === p.voucherDiscountCents + p.cashbackAppliedCents + p.paidCents)
const tutor = z.object({
  id,
  name: z.string(),
  pets: z.array(z.object({ id, name: z.string() })),
  consent: z.boolean(),
  purchaseCount: count,
  avgTicketCents: cents,
  avgVisitDays: z.number().finite().nonnegative().nullable(),
  lastPurchaseAt: date.nullable(),
  cashbackBalanceCents: cents,
  cashbackPercent: percent,
  favoriteItems: z.array(z.object({ name: z.string(), count, totalCents: cents })),
})
const purchase = z
  .object({
    id,
    tutorId: id,
    externalRef: z.string(),
    createdAt: date,
    items: z.array(item),
    grossCents: cents,
    voucherDiscountCents: cents,
    cashbackAppliedCents: cents,
    paidCents: cents,
    cashbackEarnedCents: cents,
    cashbackPercent: percent,
  })
  .refine((p) => p.grossCents === p.voucherDiscountCents + p.cashbackAppliedCents + p.paidCents)
const voucher = z.object({
  id,
  tutorId: id,
  tutorName: z.string(),
  petNames: z.array(z.string()),
  discountPercent: percent,
  createdAt: date,
  expiresAt: date,
  status: z.enum(['active', 'expired', 'used', 'cancelled']),
  targetItem: z.string().nullable(),
  reason: z.string(),
  scoreDays: count,
  scoreItemCents: cents,
})
const campaign = z.object({
  id,
  tutorId: id,
  tutorName: z.string(),
  petNames: z.array(z.string()),
  title: z.string(),
  message: z.string(),
  voucherId: id,
  status: z.literal('draft'),
  createdAt: date,
})
const workspaceSchema = z.object({
  creditEnabled: z.boolean(),
  tutors: z.array(tutor),
  purchases: z.array(purchase),
  vouchers: z.array(voucher),
  campaigns: z.array(campaign),
  expiryCampaignsAvailable: z.literal(false),
  historyTruncated: z.boolean(),
})
export type CrmWorkspaceData = z.infer<typeof workspaceSchema>
export type CrmTutor = z.infer<typeof tutor>
export type CrmVoucher = z.infer<typeof voucher>
export type CrmCampaign = z.infer<typeof campaign>
export type CrmPurchaseItem = z.infer<typeof item>
export type CrmPurchasePreview = z.infer<typeof previewSchema>
export type CrmPurchaseInput = { tutorId: string; items: CrmPurchaseItem[]; voucherId?: string }
export type CrmCommands = {
  'consent.set': { tutorId: string; granted: boolean }
  'credit.set': { enabled: boolean }
  'purchase.record': CrmPurchaseInput & {
    externalRef: string
    paidCents: number
    previewToken: string
  }
  'voucher.create': { tutorId: string }
  'voucher.cancel': { voucherId: string }
  'campaign.create': { tutorId: string; voucherId?: string; title?: string }
}
export type CrmAction = keyof CrmCommands
export type CrmIntent = { [K in CrmAction]: { action: K; payload: CrmCommands[K] } }[CrmAction]
const actions: CrmAction[] = [
  'consent.set',
  'credit.set',
  'purchase.record',
  'voucher.create',
  'voucher.cancel',
  'campaign.create',
]
const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: string,
  args: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>
export class CrmApiError extends Error {
  readonly uncertain: boolean
  constructor(message: string, uncertain = false) {
    super(message)
    this.uncertain = uncertain
    this.name = 'CrmApiError'
  }
}
async function call(name: string, args: Record<string, unknown>): Promise<unknown> {
  let response: Awaited<ReturnType<typeof rpc>>
  try {
    response = await rpc(name, args)
  } catch {
    throw new CrmApiError('Conexão interrompida. Não foi possível confirmar a operação.', true)
  }
  if (response.error) {
    const messages: Record<string, string> = {
      PGRST202: 'Módulo de CRM indisponível nesta versão do servidor.',
      PGRST301: 'Sessão de acesso inválida. Entre novamente.',
      '42501':
        'Seu perfil não possui acesso a esta operação ou falta autorização de marketing neste cliente.',
      '23505':
        'Já existe registro com essa referência, ou voucher ativo para o cliente. Atualize os dados.',
      '23503': 'Tutor ou voucher não está disponível nesta unidade.',
      '23514': 'Operação incompatível com os dados atuais. Atualize e revise a solicitação.',
      '22023':
        'Revise os dados, o valor comprovado e os descontos atuais. A operação não foi registrada.',
      '22P02': 'Formato dos dados inválido.',
      '22003': 'Valor fora do limite permitido.',
      P0002: 'Registro não encontrado nesta unidade.',
      '40001': 'Houve alteração simultânea. Atualize antes de repetir.',
      '40P01': 'Houve alteração simultânea. Atualize e tente novamente.',
    }
    const message = messages[response.error.code ?? '']
    throw new CrmApiError(message ?? 'Não foi possível confirmar a operação de CRM.', !message)
  }
  return response.data
}
async function query(unitId: string, action: string, payload: Record<string, unknown> = {}) {
  return call('erp_crm_query_v1', { p_unit_id: unitId, p_action: action, p_payload: payload })
}
export async function loadCrm(unitId: string): Promise<CrmWorkspaceData> {
  const parsed = workspaceSchema.safeParse(await query(unitId, 'workspace'))
  if (!parsed.success)
    throw new CrmApiError('Resposta do CRM inválida; os dados não foram substituídos.')
  return parsed.data
}
export async function previewCrmPurchase(
  unitId: string,
  input: CrmPurchaseInput,
): Promise<CrmPurchasePreview> {
  const parsed = previewSchema.safeParse(await query(unitId, 'purchase.preview', input))
  if (!parsed.success)
    throw new CrmApiError(
      'O servidor não confirmou a simulação de valores. Não registre a compra até conferir.',
    )
  return parsed.data
}
export async function crmCommandStatus(unitId: string, key: string): Promise<boolean> {
  const parsed = z
    .discriminatedUnion('found', [
      z.object({ found: z.literal(false) }),
      z.object({
        found: z.literal(true),
        id,
        kind: z.custom<CrmAction>((v) => actions.includes(v as CrmAction)),
      }),
    ])
    .safeParse(await query(unitId, 'command.status', { key }))
  if (!parsed.success) throw new CrmApiError('Não foi possível reconciliar o registro no servidor.')
  return parsed.data.found
}
export async function executeCrm(unitId: string, intent: CrmIntent, key: string) {
  const parsed = z.object({ id, kind: z.literal(intent.action) }).safeParse(
    await call('erp_crm_command_v1', {
      p_unit_id: unitId,
      p_action: intent.action,
      p_payload: intent.payload,
      p_idempotency_key: key,
    }),
  )
  if (!parsed.success)
    throw new CrmApiError(
      'O servidor não confirmou o registro. Reenvie a mesma operação para conferir.',
      true,
    )
  return parsed.data.id
}

const expiryLead = z.object({
  lotId: id,
  productId: id,
  productName: z.string(),
  sku: z.string(),
  lotCode: z.string().min(1),
  expiresOn: date,
  quantity: z.number().finite().positive(),
  discountPercent: z.union([z.literal(10), z.literal(20), z.literal(30)]),
  tutorId: id,
  tutorName: z.string(),
  petNames: z.array(z.string()),
})
const expiryLeadsSchema = z.object({
  asOf: date,
  truncated: z.boolean(),
  leads: z.array(expiryLead).max(100),
})
export type CrmExpiryLeads = z.infer<typeof expiryLeadsSchema>
export async function loadCrmExpiryLeads(unitId: string): Promise<CrmExpiryLeads> {
  const result = expiryLeadsSchema.safeParse(
    await call('erp_crm_expiry_leads_v1', { p_unit_id: unitId }),
  )
  if (!result.success) throw new CrmApiError('O servidor retornou dados de validade inválidos.')
  return result.data
}
