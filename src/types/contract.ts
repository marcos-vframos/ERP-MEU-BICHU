import type { DocumentSignature } from './petErp'
import type { PaymentMethod } from './finance'

/* ------------------------------------------------------------------ */
/* Fase 4 — Contratos e assinaturas digitais                           */
/* ------------------------------------------------------------------ */

/** Tipo de contrato recorrente oferecido pela empresa */
export type ContractKind = 'plano_saude' | 'mensalidade' | 'hotel_creche' | 'personalizado'

export const CONTRACT_KIND_LABELS: Record<ContractKind, string> = {
  plano_saude: 'Plano de Saúde Pet',
  mensalidade: 'Mensalidade (Banho/Tosa)',
  hotel_creche: 'Hotel/Creche (check-in recorrente)',
  personalizado: 'Personalizado',
}

/** Situação do contrato ao longo do ciclo de vida */
export type ContractStatus = 'ativo' | 'suspenso' | 'cancelado' | 'encerrado'

export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  ativo: 'Ativo',
  suspenso: 'Suspenso',
  cancelado: 'Cancelado',
  encerrado: 'Encerrado',
}

/** Origem da cobrança gerada no financeiro a partir do contrato */
export type ContractChargeOrigin = 'mensalidade' | 'checkin'

/** Cobrança mensal (ou de check-in) vinculada ao contrato */
export interface ContractCharge {
  id: string
  contractId: string
  companyId: string
  /** YYYY-MM-DD da competência (dia de vencimento do mês) */
  periodDate: string
  amount: number
  description: string
  origin: ContractChargeOrigin
  /** Id do lançamento gerado no Financeiro (FinanceEntry.originId) */
  financeEntryId?: string
  createdAt: string // YYYY-MM-DD
}

/** Contrato recorrente assinado digitalmente pelo responsável */
export interface PetContract {
  id: string
  companyId: string
  kind: ContractKind
  /** Nome comercial do plano/serviço contratado */
  planLabel: string
  tutorId: string
  petId: string
  /** Valor mensal cobrado no dia de vencimento */
  monthlyAmount: number
  /** Dia do mês (1–28) em que a cobrança é lançada */
  billingDay: number
  startDate: string // YYYY-MM-DD
  endDate?: string // YYYY-MM-DD
  status: ContractStatus
  notes?: string
  /** Assinatura digital do responsável no momento da criação (imutável) */
  signature?: DocumentSignature
  /** Nome + documento (CPF/CNPJ) do responsável financeiro informados na assinatura */
  responsibleName: string
  responsibleDocument: string
  createdAt: string // YYYY-MM-DD
}

/** Check-in recorrente de hotel/creche registrado dentro de um contrato */
export interface ContractCheckIn {
  id: string
  contractId: string
  companyId: string
  petId: string
  petName: string
  /** Data do check-in (YYYY-MM-DD) */
  checkInDate: string
  amount: number
  /** Id do lançamento gerado no Financeiro */
  financeEntryId?: string
  notes?: string
}

/* ------------------------------------------------------------------ */
/* Fase 4 — CRM / Marketing                                            */
/* ------------------------------------------------------------------ */

/** Campanhas de retorno calculadas a partir dos dados operacionais */
export type CrmCampaignId = 'vacina_vencendo' | 'recompra_racao' | 'cliente_inativo' | 'aniversario'

export interface CrmCampaignMeta {
  id: CrmCampaignId
  label: string
  description: string
  /** Ícone é resolvido na tela (lucide) — aqui só o rótulo do gatilho */
  trigger: string
}

export const CRM_CAMPAIGNS: CrmCampaignMeta[] = [
  {
    id: 'vacina_vencendo',
    label: 'Vacina vencendo/vencida',
    description: 'Pets com dose de vacina vencendo nos próximos 45 dias ou já vencida.',
    trigger: 'Prontuário (vacinas)',
  },
  {
    id: 'recompra_racao',
    label: 'Recompra de ração',
    description: 'Pets com ração habitual cuja última compra passou da data estimada de renovação.',
    trigger: 'Cadastro de recompra do pet',
  },
  {
    id: 'cliente_inativo',
    label: 'Cliente inativo',
    description: 'Tutores sem visita registrada há mais de 60 dias.',
    trigger: 'Histórico de atendimentos',
  },
  {
    id: 'aniversario',
    label: 'Aniversário do pet',
    description: 'Pets que fazem aniversário no mês corrente.',
    trigger: 'Data de nascimento',
  },
]

/** Um cliente-alvo dentro de uma campanha de retorno */
export interface CrmTarget {
  /** Chave única do alvo (petId+tutorId+motivo) para marcar contato feito */
  key: string
  tutorId: string
  tutorName: string
  petId?: string
  petName?: string
  contact: string
  /** Motivo calculado (texto curto com o dado que disparou a campanha) */
  reason: string
  /** Data de referência usada no cálculo (vacina vence, última compra, última visita, nascimento) */
  refDate?: string
}

/** Resposta da pesquisa de satisfação pós-atendimento (demo) */
export interface SatisfactionResponse {
  id: string
  companyId: string
  appointmentId?: string
  petName: string
  tutorName: string
  /** Nota de 1 a 5 */
  rating: 1 | 2 | 3 | 4 | 5
  comment?: string
  date: string // YYYY-MM-DD
}
