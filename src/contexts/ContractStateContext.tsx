import React, { useMemo, useState } from 'react'
import { useToast } from '@/hooks/use-toast'
import { useAppState } from '@/contexts/AppStateContext'
import type {
  ContractCharge,
  ContractCheckIn,
  ContractKind,
  ContractStatus,
  PetContract,
} from '@/types/contract'
import { DEMO_CONTRACTS, DEMO_CONTRACT_CHARGES, DEMO_CONTRACT_CHECKINS } from '@/data/contractData'

/* ------------------------------------------------------------------ */
/* Fase 4 — Contratos: estado global + cobrança mensal automática      */
/* ------------------------------------------------------------------ */

export interface CreateContractInput {
  kind: ContractKind
  planLabel: string
  tutorId: string
  petId: string
  monthlyAmount: number
  billingDay: number
  startDate: string
  endDate?: string
  notes?: string
  responsibleName: string
  responsibleDocument: string
}

export interface ContractApiResult {
  success: boolean
  message: string
}

interface ContractStateContextType {
  contracts: PetContract[]
  charges: ContractCharge[]
  checkIns: ContractCheckIn[]
  createContract: (input: CreateContractInput) => ContractApiResult
  setContractStatus: (contractId: string, status: ContractStatus) => ContractApiResult
  registerCheckIn: (
    contractId: string,
    data?: { amount?: number; notes?: string; petName?: string },
  ) => ContractApiResult
  /** Histórico de cobranças de um contrato (mais recente primeiro) */
  chargesForContract: (contractId: string) => ContractCharge[]
  checkInsForContract: (contractId: string) => ContractCheckIn[]
  /** Gera as cobranças do mês corrente para contratos ativos sem cobrança (demo) */
  ensureMonthlyCharges: () => void
}

const ContractStateContext = React.createContext<ContractStateContextType | undefined>(undefined)

const todayISO = () => new Date().toISOString().slice(0, 10)

/** Data de competência do próximo vencimento (dia do contrato no mês corrente) */
const periodDateFor = (billingDay: number, ref: Date = new Date()): string => {
  const day = Math.min(Math.max(billingDay, 1), 28)
  return new Date(ref.getFullYear(), ref.getMonth(), day).toISOString().slice(0, 10)
}

export const ContractStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentCompany, currentProfile, addFinanceEntry } = useAppState()
  const { toast } = useToast()

  const [contracts, setContracts] = useState<PetContract[]>(DEMO_CONTRACTS)
  const [charges, setCharges] = useState<ContractCharge[]>(DEMO_CONTRACT_CHARGES)
  const [checkIns, setCheckIns] = useState<ContractCheckIn[]>(DEMO_CONTRACT_CHECKINS)

  const companyId = currentCompany.id

  const companyContracts = useMemo(
    () => contracts.filter((c) => c.companyId === companyId),
    [contracts, companyId],
  )
  const companyCharges = useMemo(
    () => charges.filter((c) => c.companyId === companyId),
    [charges, companyId],
  )
  const companyCheckIns = useMemo(
    () => checkIns.filter((c) => c.companyId === companyId),
    [checkIns, companyId],
  )

  /** Lança a cobrança no Financeiro (Contas a Receber) e devolve o id do lançamento */
  const launchFinanceEntry = (
    contract: PetContract,
    charge: Omit<ContractCharge, 'financeEntryId'>,
  ): string => {
    const entry = addFinanceEntry({
      companyId: contract.companyId,
      kind: 'receita',
      party: contract.responsibleName,
      category: 'Contratos e planos',
      description: charge.description,
      amount: charge.amount,
      dueDate: charge.periodDate,
      origin: 'manual',
      originId: charge.id,
    })
    return entry.id
  }

  /** Cobrança mensal automática: contratos ativos sem cobrança na competência corrente */
  const ensureMonthlyCharges = () => {
    const active = contracts.filter(
      (c) => c.status === 'ativo' && (!c.endDate || c.endDate >= todayISO()),
    )
    let launched = 0
    active.forEach((contract) => {
      const periodDate = periodDateFor(contract.billingDay)
      const already = charges.some(
        (ch) => ch.contractId === contract.id && ch.periodDate === periodDate,
      )
      if (already) return
      const charge: ContractCharge = {
        id: `chg_${contract.id}_${periodDate}`,
        contractId: contract.id,
        companyId: contract.companyId,
        periodDate,
        amount: contract.monthlyAmount,
        description: `${contract.planLabel} — competência ${periodDate.slice(0, 7)}`,
        origin: 'mensalidade',
        createdAt: todayISO(),
      }
      const financeEntryId = launchFinanceEntry(contract, charge)
      setCharges((prev) => [...prev, { ...charge, financeEntryId }])
      launched += 1
    })
    if (launched > 0) {
      toast({
        title: 'Cobranças mensais geradas',
        description: `${launched} cobrança(s) lançada(s) em Contas a Receber para a competência corrente.`,
      })
    }
  }

  const createContract = (input: CreateContractInput): ContractApiResult => {
    if (!input.tutorId || !input.petId) {
      return { success: false, message: 'Selecione o tutor e o pet do contrato.' }
    }
    if (!input.planLabel.trim()) {
      return { success: false, message: 'Informe o plano/serviço contratado.' }
    }
    if (!(input.monthlyAmount > 0)) {
      return { success: false, message: 'Informe o valor mensal do contrato.' }
    }
    if (!input.responsibleName.trim() || !input.responsibleDocument.trim()) {
      return {
        success: false,
        message: 'Assinatura exige nome e documento (CPF/CNPJ) do responsável.',
      }
    }

    const contract: PetContract = {
      id: `ctr_${Date.now()}`,
      companyId,
      kind: input.kind,
      planLabel: input.planLabel.trim(),
      tutorId: input.tutorId,
      petId: input.petId,
      monthlyAmount: input.monthlyAmount,
      billingDay: Math.min(Math.max(input.billingDay, 1), 28),
      startDate: input.startDate,
      endDate: input.endDate,
      status: 'ativo',
      notes: input.notes,
      responsibleName: input.responsibleName.trim(),
      responsibleDocument: input.responsibleDocument.trim(),
      // Assinatura digital no momento da criação: nome + documento + carimbo ISO
      signature: {
        professionalName: input.responsibleName.trim(),
        credential: `CPF/CNPJ ${input.responsibleDocument.trim()}`,
        signedAt: new Date().toISOString(),
      },
      createdAt: todayISO(),
    }

    setContracts((prev) => [contract, ...prev])

    // Dados demo: já gera as cobranças do mês corrente ao criar (contrato nasce ativo)
    const periodDate = periodDateFor(contract.billingDay)
    const charge: ContractCharge = {
      id: `chg_${contract.id}_${periodDate}`,
      contractId: contract.id,
      companyId: contract.companyId,
      periodDate,
      amount: contract.monthlyAmount,
      description: `${contract.planLabel} — competência ${periodDate.slice(0, 7)}`,
      origin: 'mensalidade',
      createdAt: todayISO(),
    }
    const financeEntryId = launchFinanceEntry(contract, charge)
    setCharges((prev) => [...prev, { ...charge, financeEntryId }])

    toast({
      title: 'Contrato criado e assinado',
      description: `${contract.planLabel} — cobrança da competência ${periodDate.slice(0, 7)} lançada em Contas a Receber.`,
    })
    return { success: true, message: 'Contrato criado com assinatura digital.' }
  }

  const setContractStatus = (contractId: string, status: ContractStatus): ContractApiResult => {
    const target = contracts.find((c) => c.id === contractId)
    if (!target) return { success: false, message: 'Contrato não encontrado.' }
    setContracts((prev) => prev.map((c) => (c.id === contractId ? { ...c, status } : c)))
    toast({
      title: 'Status do contrato atualizado',
      description: `${target.planLabel}: ${status}.`,
    })
    return { success: true, message: 'Status atualizado.' }
  }

  /** Check-in recorrente de hotel/creche: gera a cobrança correspondente no financeiro (petName opcional) */
  const registerCheckIn = (
    contractId: string,
    data?: { amount?: number; notes?: string },
  ): ContractApiResult => {
    const contract = contracts.find((c) => c.id === contractId)
    if (!contract) return { success: false, message: 'Contrato não encontrado.' }
    if (contract.kind !== 'hotel_creche') {
      return {
        success: false,
        message: 'Check-in recorrente vale apenas para contratos de hotel/creche.',
      }
    }
    if (contract.status !== 'ativo') {
      return {
        success: false,
        message: 'Contrato não está ativo — reative para registrar check-ins.',
      }
    }
    const amount = data?.amount && data.amount > 0 ? data.amount : contract.monthlyAmount
    const checkInDate = todayISO()
    const checkIn: ContractCheckIn = {
      id: `chk_${Date.now()}`,
      contractId,
      companyId: contract.companyId,
      petId: contract.petId,
      petName: data?.petName ?? '',
      checkInDate,
      amount,
      notes: data?.notes,
    }
    const description = `${contract.planLabel} — check-in ${checkInDate}`
    const entry = addFinanceEntry({
      companyId: contract.companyId,
      kind: 'receita',
      party: contract.responsibleName,
      category: 'Contratos e planos',
      description,
      amount,
      dueDate: checkInDate,
      origin: 'manual',
      originId: checkIn.id,
    })
    setCheckIns((prev) => [{ ...checkIn, financeEntryId: entry.id }, ...prev])
    toast({
      title: 'Check-in registrado',
      description: `${description} — cobrança lançada em Contas a Receber.`,
    })
    return { success: true, message: 'Check-in registrado e cobrado.' }
  }

  const chargesForContract = (contractId: string) =>
    charges
      .filter((c) => c.contractId === contractId)
      .sort((a, b) => (a.periodDate < b.periodDate ? 1 : -1))

  const checkInsForContract = (contractId: string) =>
    checkIns
      .filter((c) => c.contractId === contractId)
      .sort((a, b) => (a.checkInDate < b.checkInDate ? 1 : -1))

  const value: ContractStateContextType = {
    contracts: companyContracts,
    charges: companyCharges,
    checkIns: companyCheckIns,
    createContract,
    setContractStatus,
    registerCheckIn,
    chargesForContract,
    checkInsForContract,
    ensureMonthlyCharges,
  }

  return <ContractStateContext.Provider value={value}>{children}</ContractStateContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useContractState = () => {
  const ctx = React.useContext(ContractStateContext)
  if (!ctx) throw new Error('useContractState deve ser usado dentro de ContractStateProvider')
  return ctx
}
