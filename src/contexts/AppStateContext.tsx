import { getServicesForSegments } from '@/lib/segmentServices'
import React, { createContext, useContext, useState } from 'react'
import {
  BusinessCompany,
  BusinessSegment,
  BusinessUnit,
  DemoProfile,
  AppointmentRecord,
  TutorContact,
  PetRecord,
  ClinicalVaccine,
  ClinicalDocument,
  ClinicalExam,
  ClinicalNote,
  CatalogProduct,
  AppointmentStatus,
  ServiceType,
  AnamnesisRecord,
  WeightEntry,
  PrescriptionRecord,
  TutorFeedback,
  TriageRecord,
  ClinicalDischarge,
  ClinicalCareStage,
  CompanyDocumentTemplate,
  DocumentFields,
  HospitalizationBed,
  HospitalizationStay,
  HospitalizationEvolution,
  HospitalizationAdministrationInput,
  ShiftPeriod,
  StockItem,
  TeamMemberStatusMap,
  MeuBichuConnectorType,
  MEU_BICHU_SCOPES_BY_CONNECTOR,
  MeuBichuLink,
  MeuBichuLinkStatus,
  MeuBichuEvent,
  MeuBichuEventKind,
  TreatmentRecord,
  PrescriptionKind,
  DocumentSignature,
  ExamLineAnalysis,
  MeuBichuEventContext,
  SERVICE_FALLBACK_PRICE,
} from '@/types/petErp'
import {
  buildExamAnalysis,
  summarizeExamAnalysis,
  formatExamAnalysis,
  buildMeuBichuSummary,
  makeMeuBichuEvent,
  MEU_BICHU_KIND_SCOPES,
  computeNextSessionDate,
} from '@/lib/clinicalRules'
import type { MeuBichuScope } from '@/types/petErp'
import {
  DEMO_STOCK_ITEMS,
  DEMO_TEAM_STATUS,
  DEMO_MEU_BICHU_LINKS,
  DEMO_MEU_BICHU_EVENTS,
  DEMO_TREATMENTS,
  DEMO_CLINICAL_DOCUMENTS,
} from '@/data/clinicExtras'
import {
  DEMO_COMPANIES,
  DEMO_PROFILES,
  DEMO_APPOINTMENTS,
  DEMO_TUTORS,
  DEMO_PETS,
  DEMO_VACCINES,
  DEMO_EXAMS,
  DEMO_NOTES,
  DEMO_PRODUCTS,
  DEMO_SERVICES,
  DEMO_ANAMNESIS,
  DEMO_WEIGHTS,
  DEMO_PRESCRIPTIONS,
  DEMO_FEEDBACKS,
  DEMO_TRIAGES,
  DEMO_BEDS,
  DEMO_STAYS,
  DEMO_EVOLUTIONS,
} from '@/data/demoData'
import { toast } from 'sonner'
import {
  ALL_ACCESS_ACCOUNTS,
  buildGeneratedAccess,
  buildIndividualSessionProfile,
  generateTemporaryPassword,
  sessionAllowedUnitIds,
  slugifyUsername,
  type AccessAccount,
  type CredentialLoginResult,
  type IndividualCredential,
} from '@/lib/accessControl'
import { defaultModulesForCompany } from '@/lib/companyModules'
import { DEMO_INDIVIDUAL_CREDENTIALS } from '@/data/credentialData'
import {
  type CommissionEntry,
  type CommissionPercentMap,
  type FinanceEntry,
  type PaymentMethod,
  DEFAULT_COMMISSION_PERCENT,
} from '@/types/finance'
import {
  DEMO_FINANCE_ENTRIES,
  DEMO_COMMISSIONS,
  DEMO_COMMISSION_PERCENTS,
} from '@/data/financeData'

interface AppStateContextType {
  // Autenticação e Perfis
  currentProfile: DemoProfile
  setProfile: (profileId: string) => void
  demoProfiles: DemoProfile[]
  /** Perfis fixos + acessos gerados pelo gerente (para o seletor de login) */
  allProfiles: DemoProfile[]

  // Empresa e Unidade ativas
  currentCompany: BusinessCompany
  setCompany: (companyId: string) => void
  currentUnit: BusinessUnit
  setUnit: (unitId: string) => void
  companies: BusinessCompany[]

  // Matriz de segmentos ativos da empresa corrente
  activeSegments: BusinessSegment[]
  hasSegment: (segment: BusinessSegment) => boolean
  toggleSegment: (segment: BusinessSegment) => void

  // Módulos LIGÁVEIS/DESLIGÁVEIS da empresa corrente (Configurações → Módulos)
  /** Estado ligado/desligado por módulo, só da empresa corrente */
  companyModuleToggles: Record<string, boolean>
  hasModule: (moduleId: string) => boolean
  toggleCompanyModule: (moduleId: string) => void

  // Escopo de unidades/empresas da sessão (null = troca livre: proprietário/admin)
  allowedCompanyIds: string[] | null
  allowedUnitIds: string[] | null
  /** true quando esta sessão TEM restrição de unidades definida */
  hasUnitRestriction: boolean
  /** Unidades de uma empresa que a sessão pode ver (null = sem restrição) */
  visibleUnitsForCompany: (companyId: string) => BusinessUnit[]

  // Dados operacionais (núcleo comum a todo segmento)
  appointments: AppointmentRecord[]
  tutors: TutorContact[]
  pets: PetRecord[]
  vaccines: ClinicalVaccine[]
  exams: ClinicalExam[]
  clinicalNotes: ClinicalNote[]
  products: CatalogProduct[]

  // Dados clínicos (módulo clínica veterinária)
  anamnesisRecords: AnamnesisRecord[]
  weightEntries: WeightEntry[]
  prescriptions: PrescriptionRecord[]
  tutorFeedbacks: TutorFeedback[]
  triages: TriageRecord[]
  discharges: ClinicalDischarge[]
  beds: HospitalizationBed[]
  stays: HospitalizationStay[]
  evolutions: HospitalizationEvolution[]

  // Estoque (módulo clínica)
  stockItems: StockItem[]
  consumeStock: (stockItemId: string, quantity: number) => boolean
  /** Ajuste manual local (+ entra, − sai) para a tela Estoque */
  adjustStock: (stockItemId: string, delta: number) => boolean

  // Equipe (módulo clínica)
  teamStatus: TeamMemberStatusMap
  toggleTeamMemberActive: (profileId: string) => void

  // Canal Meu Bichu (despacho simulado)
  meuBichuEvents: MeuBichuEvent[]
  meuBichuLinks: MeuBichuLink[]
  dispatchMeuBichuEvent: (
    kind: MeuBichuEventKind,
    petId: string,
    context: MeuBichuEventContext,
  ) => void
  markMeuBichuDelivered: (eventId: string) => void
  setMeuBichuLinkStatus: (linkId: string, status: MeuBichuLinkStatus) => void
  /** Conector de destino escolhido para o próximo despacho (fila por escopo) */
  meuBichuTargetConnector: MeuBichuConnectorType
  setMeuBichuTargetConnector: (connector: MeuBichuConnectorType) => void

  // Tratamentos receitados (prontuário → área Tratamentos)
  treatments: TreatmentRecord[]

  // Credencial clínica do profissional logado
  canEditClinical: boolean
  clinicalLicense: string | null

  // Painel do profissional: documentos clínicos e registro por atendimento
  clinicalDocuments: ClinicalDocument[]
  addClinicalDocument: (data: {
    petId: string
    appointmentId?: string
    kind: ClinicalDocument['kind']
    title: string
    content: string
    fields?: DocumentFields
  }) => boolean
  signClinicalDocument: (documentId: string) => boolean
  shareClinicalDocument: (documentId: string, withProfileId: string) => boolean
  /** Modelo de documento da empresa corrente (logo, cabeçalho, rodapé, margens) */
  documentTemplate: CompanyDocumentTemplate
  updateDocumentTemplate: (template: Partial<CompanyDocumentTemplate>) => void
  resetDocumentTemplate: () => void
  recordAppointmentProcedures: (data: {
    appointmentId: string
    procedures: string[]
    evolution: string
  }) => boolean

  // Pet focado no prontuário clínico (navegação de outras telas)
  focusedPetId: string | null
  focusPetInRecord: (petId: string) => void
  clearFocusedPet: () => void

  // Fluxo de atendimento clínico: fila → triagem → consulta → alta/reinternação
  registerTriage: (data: {
    appointmentId: string
    petId: string
    temperatureC: number
    heartRateBpm: number
    respiratoryRateBpm: number
    capillaryRefillTime: string
    mucousMembranes: TriageRecord['mucousMembranes']
    painScore: number
    chiefComplaint: string
    priority: TriageRecord['priority']
  }) => boolean
  startClinicalConsultation: (appointmentId: string) => void
  concludeClinicalCare: (
    appointmentId: string,
    stage: 'alta' | 'reinternacao',
    reason: string,
  ) => boolean
  getCareStage: (appointmentId: string) => ClinicalCareStage
  careStages: Record<string, ClinicalCareStage>

  // Prontuário clínico estendido
  addAnamnesis: (data: {
    petId: string
    appointmentId?: string
    chiefComplaint: string
    appetite: AnamnesisRecord['appetite']
    waterIntake: AnamnesisRecord['waterIntake']
    vomiting: boolean
    diarrhea: boolean
    lethargy: boolean
    medicationsInUse: string
    environmentNotes: string
  }) => boolean
  addWeightEntry: (data: { petId: string; weightKg: number; bcs: number }) => boolean
  addPrescription: (data: {
    petId: string
    appointmentId?: string
    kind: PrescriptionKind
    medication: string
    dose: string
    frequency: string
    durationDays: number
    instructions: string
    treatmentSessions?: number
    treatmentPeriodicity?: string
    stockItemId?: string
    stockQuantity?: number
  }) => boolean
  addTutorFeedback: (data: {
    petId: string
    appointmentId?: string
    summary: string
    homeCareInstructions: string
    returnWarning: string
  }) => boolean
  addExamResult: (data: {
    petId: string
    title: string
    laboratory: string
    resultsSummary: string
    status: 'normal' | 'alterado' | 'pendente'
  }) => boolean

  // Análise regrada de exames (faixas de referência + discrepâncias)
  analyzeExamResults: (
    petId: string,
    resultsText: string,
  ) => {
    analysis: ExamLineAnalysis[]
    summary: string
    formattedSummary: string
  }

  // Internação
  admitToBed: (data: {
    bedId: string
    petId: string
    reason: string
    therapeuticPlan: string
  }) => boolean
  dischargeFromBed: (stayId: string) => void
  addEvolution: (data: {
    stayId: string
    shift: ShiftPeriod
    observation: string
    appetite: boolean
    hydration: boolean
    shiftDate: string
    medicationAdministrations: HospitalizationAdministrationInput[]
  }) => boolean

  // Gestão de acessos (Fase 1): estado de liberação/revogação em memória
  accessGrants: Record<string, boolean>
  grantAccess: (profileId: string) => void
  revokeAccess: (profileId: string) => void
  /** Gera novo acesso (perfil provisório + credencial) — usado pela área do Gerente */
  generateAccess: (role: string, name: string) => { username: string; password: string } | null
  /** Contas de acesso geradas em memória (disponíveis para login) */
  generatedAccounts: AccessAccount[]
  /** Valida credencial contra acessos fixos + gerados */
  loginWithCredentials: (username: string, password: string) => AccessAccount | null
  /** Abre a sessão de uma credencial individual validada (o usuário vira "a pessoa") */
  loginAsIndividual: (credential: IndividualCredential) => void
  /** Sessão atual quando o login foi por credencial individual; null em perfil demo */
  individualSession: IndividualCredential | null

  // Logins individuais com perfis acumuláveis (peça 1 da segmentação de acessos)
  individualCredentials: IndividualCredential[]
  /** Cria credencial individual vinculada a uma pessoa da equipe com perfis acumulados */
  createIndividualCredential: (data: {
    personId: string | null
    personName: string
    personRoleLabel: string
    profileIds: string[]
    username?: string
  }) => IndividualCredential | null
  /** Revoga/libera a credencial individual (bloqueia o login no próximo acesso) */
  setIndividualCredentialActive: (credentialId: string, active: boolean) => void
  /** Valida usuário+senha: perfis demo OU credencial individual ativa */
  loginUnified: (username: string, password: string) => CredentialLoginResult | null
  /** Perfis demo + sessões individuais (para o seletor rápido) */
  loginProfiles: DemoProfile[]

  // Ações da Agenda e Atendimentos
  createAppointment: (data: {
    tutorId: string
    petId: string
    service: ServiceType
    staffId: string
    unitId: string
    date: string
    timeSlot: string
    durationMinutes: number
    notes: string
    idempotencyKey?: string
  }) => { success: boolean; message: string; appointment?: AppointmentRecord }

  updateAppointmentStatus: (
    appointmentId: string,
    action: 'start' | 'complete' | 'cancel' | 'no_show' | 'reschedule',
    params?: {
      newDate?: string
      newTime?: string
      reason?: string
      newService?: ServiceType
      newStaffId?: string
      newDurationMinutes?: number
    },
  ) => { success: boolean; message: string }

  // Cadastro rápido 360°
  /** Consentimento LGPD: registra o aceite EXPLÍCITO do tutor (checkbox na tela) */
  grantConsent: (tutorId: string, scopes: string[], origin: string) => boolean

  registerTutorAndPet: (data: {
    existingTutorId?: string
    consentChecked?: boolean
    tutorName: string
    tutorPhone: string
    tutorEmail: string
    tutorDocument: string
    tutorAddress: string
    petName: string
    species: 'canino' | 'felino' | 'outro'
    breed: string
    gender: 'macho' | 'femea'
    birthDate: string
    weightKg: number
    bcs: number
    coatDescription: string
    allergies?: string
    /** Seção clínica (segmento clínica veterinária) */
    isSterilized?: boolean
    /** Seção de recompra (segmento varejo/pet shop) */
    usualFoodBrand?: string
    usualFoodWeightKg?: number
    feedingNotes?: string
    lastPurchaseDate?: string
  }) => { tutor: TutorContact; pet: PetRecord }

  // Prontuário
  addClinicalNote: (data: {
    petId: string
    title: string
    body: string
    category: 'anamnese' | 'exame_fisico' | 'prescricao' | 'evolucao' | 'rotina'
  }) => boolean

  addVaccine: (data: {
    petId: string
    name: string
    appliedAt: string
    nextDueDate: string
    batch: string
  }) => boolean

  // Financeiro (Fase 2): contas, baixa manual e comissões
  financeEntries: FinanceEntry[]
  commissions: CommissionEntry[]
  commissionPercents: CommissionPercentMap
  addFinanceEntry: (data: {
    companyId: string
    kind: FinanceEntry['kind']
    party: string
    category: string
    description: string
    amount: number
    dueDate: string
    status?: FinanceEntry['status']
    paymentMethod?: PaymentMethod
    origin?: FinanceEntry['origin']
    originId?: string
    professionalId?: string
    professionalName?: string
  }) => FinanceEntry
  settleFinanceEntry: (
    entryId: string,
    data?: { paidAt?: string; paymentMethod?: PaymentMethod },
  ) => boolean
  reopenFinanceEntry: (entryId: string) => boolean
  payCommission: (commissionId: string) => boolean
  setCommissionPercent: (professionalId: string, percent: number) => void
  /** Lança a receita de uma venda do PDV (chamado pelo RetailStateContext) */
  registerSaleRevenue: (sale: {
    id: string
    companyId: string
    total: number
    operatorName: string
    tutorName?: string
    date: string
  }) => FinanceEntry
}

const AppStateContext = createContext<AppStateContextType | undefined>(undefined)

const IDEMPOTENCY_STORAGE_KEY = 'meubichu_idempotency_cache'

/** Hora civil da demo, sem converter para UTC. */
export function clinicalLocalDateTime(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function clinicalShiftWindow(
  day: string,
  shift: ShiftPeriod,
): { start: Date; end: Date } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null
  const start = new Date(day + 'T00:00')
  if (Number.isNaN(start.getTime()) || clinicalLocalDateTime(start).slice(0, 10) !== day)
    return null
  start.setHours(shift === 'manha' ? 6 : shift === 'tarde' ? 12 : 18)
  const end = new Date(start)
  end.setHours(end.getHours() + (shift === 'noite' ? 12 : 6))
  return { start, end }
}

const demoClinicScope = { companyId: 'comp_clinica', unitId: 'unit_clinica_matriz' }
const scopedDemoClinicRecords = <T extends object>(records: T[]): T[] =>
  records.map((record) => ({ ...demoClinicScope, ...record }))

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentProfile, setCurrentProfile] = useState<DemoProfile>(DEMO_PROFILES[0])
  const [currentCompanyId, setCurrentCompanyId] = useState<string>(DEMO_COMPANIES[0].id)
  const [currentUnitId, setCurrentUnitId] = useState<string>(DEMO_COMPANIES[0].units[0].id)

  const [appointments, setAppointments] = useState<AppointmentRecord[]>(DEMO_APPOINTMENTS)
  const [tutors, setTutors] = useState<TutorContact[]>(DEMO_TUTORS)
  const [pets, setPets] = useState<PetRecord[]>(DEMO_PETS)
  const [vaccines, setVaccines] = useState<ClinicalVaccine[]>(() =>
    scopedDemoClinicRecords(DEMO_VACCINES),
  )
  const [exams, setExamsState] = useState<ClinicalExam[]>(() => scopedDemoClinicRecords(DEMO_EXAMS))
  const [clinicalNotes, setClinicalNotes] = useState<ClinicalNote[]>(() =>
    scopedDemoClinicRecords(DEMO_NOTES).map((note) =>
      note.id === 'note_3'
        ? { ...note, companyId: 'comp_grooming', unitId: 'unit_grooming_itaim' }
        : note,
    ),
  )
  const [products] = useState<CatalogProduct[]>(DEMO_PRODUCTS)

  // Dados do módulo clínica veterinária
  const [anamnesisRecords, setAnamnesisRecords] = useState<AnamnesisRecord[]>(() =>
    scopedDemoClinicRecords(DEMO_ANAMNESIS),
  )
  const [weightEntries, setWeightEntries] = useState<WeightEntry[]>(() =>
    scopedDemoClinicRecords(DEMO_WEIGHTS),
  )
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecord[]>(() =>
    scopedDemoClinicRecords(DEMO_PRESCRIPTIONS),
  )
  const [tutorFeedbacks, setTutorFeedbacks] = useState<TutorFeedback[]>(() =>
    scopedDemoClinicRecords(DEMO_FEEDBACKS),
  )
  const [triages, setTriages] = useState<TriageRecord[]>(DEMO_TRIAGES)
  const [discharges, setDischarges] = useState<ClinicalDischarge[]>([])
  const [beds] = useState<HospitalizationBed[]>(DEMO_BEDS)
  const [stays, setStays] = useState<HospitalizationStay[]>(DEMO_STAYS)
  const [evolutions, setEvolutions] = useState<HospitalizationEvolution[]>(DEMO_EVOLUTIONS)

  // Trilha operacional do fluxo clínico por agendamento
  const [careStages, setCareStages] = useState<Record<string, ClinicalCareStage>>({
    apt_101: 'triagem',
    apt_102: 'consulta',
  })

  // Estoque, equipe, vínculos e eventos do canal Meu Bichu (módulos clínicos)
  const [stockItems, setStockItems] = useState<StockItem[]>(DEMO_STOCK_ITEMS)
  const [teamStatus, setTeamStatus] = useState<TeamMemberStatusMap>(DEMO_TEAM_STATUS)
  const [meuBichuLinks, setMeuBichuLinks] = useState<MeuBichuLink[]>(DEMO_MEU_BICHU_LINKS)
  const [meuBichuEvents, setMeuBichuEvents] = useState<MeuBichuEvent[]>(DEMO_MEU_BICHU_EVENTS)
  const [treatments, setTreatments] = useState<TreatmentRecord[]>(() =>
    scopedDemoClinicRecords(DEMO_TREATMENTS),
  )
  // Documentos clínicos do painel do profissional (raio-x, laudo, encaminhamento…)
  const [clinicalDocuments, setClinicalDocuments] = useState<ClinicalDocument[]>(() =>
    scopedDemoClinicRecords(DEMO_CLINICAL_DOCUMENTS),
  )
  // Conector de destino escolhido no painel Meu Bichu (fila classificada por escopo)
  const [meuBichuTargetConnector, setMeuBichuTargetConnector] =
    useState<MeuBichuConnectorType>('erp_app')

  // Financeiro (Fase 2): contas a pagar/receber, comissões e percentuais
  const [financeEntries, setFinanceEntries] = useState<FinanceEntry[]>(DEMO_FINANCE_ENTRIES)
  const [commissions, setCommissions] = useState<CommissionEntry[]>(DEMO_COMMISSIONS)
  const [commissionPercents, setCommissionPercents] =
    useState<CommissionPercentMap>(DEMO_COMMISSION_PERCENTS)

  // Módulos LIGÁVEIS/DESLIGÁVEIS por empresa (peça 2 da segmentação).
  // Estado inicial derivado do segmento de cada empresa via defaultModulesForCompany.
  const [companyModuleTogglesByCompany, setCompanyModuleTogglesByCompany] = useState<
    Record<string, Record<string, boolean>>
  >(() => {
    const initial: Record<string, Record<string, boolean>> = {}
    for (const comp of DEMO_COMPANIES) {
      initial[comp.id] = defaultModulesForCompany(comp.activeSegments)
    }
    return initial
  })
  const petById = (petId: string) => pets.find((p) => p.id === petId)

  // Escopo classificador do evento (define quais conectores o recebem)
  const kindScope = (kind: MeuBichuEventKind): MeuBichuScope => MEU_BICHU_KIND_SCOPES[kind]
  // Conectores de destino conforme o escopo do evento
  const connectorsForScope = (scope: MeuBichuScope): MeuBichuConnectorType[] =>
    (Object.keys(MEU_BICHU_SCOPES_BY_CONNECTOR) as MeuBichuConnectorType[]).filter((c) =>
      MEU_BICHU_SCOPES_BY_CONNECTOR[c].includes(scope),
    )

  // Baixa de saldo do estoque (manual ou por aplicação/prescrição)
  const consumeStock = (stockItemId: string, quantity: number) => {
    const item = stockItems.find((i) => i.id === stockItemId)
    if (!item) {
      toast.error('Item de estoque não encontrado para baixa.')
      return false
    }
    if (item.quantity < quantity) {
      toast.error(
        `Saldo insuficiente de ${item.name}: há ${item.quantity} ${item.unit}(s), pedido ${quantity}.`,
      )
      return false
    }
    setStockItems((prev) =>
      prev.map((i) => (i.id === stockItemId ? { ...i, quantity: i.quantity - quantity } : i)),
    )
    toast.success(`Baixa de ${quantity} ${item.unit}(s) de ${item.name} realizada no estoque.`)
    return true
  }

  // Ajuste manual de quantidade (entrada ou saída pontual na tela Estoque)
  const adjustStock = (stockItemId: string, delta: number) => {
    if (!Number.isFinite(delta) || delta === 0) {
      toast.error('Informe uma quantidade diferente de zero.')
      return false
    }
    const item = stockItems.find((i) => i.id === stockItemId)
    if (!item) {
      toast.error('Item de estoque não encontrado.')
      return false
    }
    if (item.quantity + delta < 0) {
      toast.error(`Ajuste inválido: ${item.name} tem ${item.quantity} ${item.unit}(s) em saldo.`)
      return false
    }
    setStockItems((prev) =>
      prev.map((i) => (i.id === stockItemId ? { ...i, quantity: i.quantity + delta } : i)),
    )
    toast.success(
      `${item.name}: ${delta > 0 ? '+' : ''}${delta} ${item.unit}(s) — novo saldo ${item.quantity + delta}.`,
    )
    return true
  }

  const toggleTeamMemberActive = (profileId: string) => {
    setTeamStatus((prev) => ({ ...prev, [profileId]: !prev[profileId] }))
  }

  // Despacho simulado: monta evento endereçado à área correta do Meu Bichu
  const dispatchMeuBichuEvent = (
    kind: MeuBichuEventKind,
    petId: string,
    context: MeuBichuEventContext,
  ) => {
    const pet = pets.find((p) => p.id === petId)
    if (!pet) return
    const tutor = tutors.find((t) => t.id === pet.tutorId)
    const link = meuBichuLinks.find(
      (l) => l.companyId === currentCompany.id && l.tutorId === pet.tutorId,
    )
    if (!link || link.status !== 'vinculado') {
      toast.info(
        `${tutor?.name ?? 'Tutor'} ainda não está vinculado ao Meu Bichu: evento registrado apenas no prontuário.`,
      )
      return
    }
    const event = makeMeuBichuEvent({
      companyId: currentCompany.id,
      petId,
      tutorId: tutor?.id ?? pet.tutorId,
      // 'pet'/'tutor' não fazem parte de MakeMeuBichuEventInput
      // (o evento carrega apenas ids + resumo legível)
      kind,
      summary: buildMeuBichuSummary(kind, pet.name, tutor?.name ?? '', context),
      scope: kindScope(kind),
      targetConnectors: connectorsForScope(kindScope(kind)),
    })
    setMeuBichuEvents((prev) => [event, ...prev])
  }

  /* ---------------------------------------------------------------- */
  /* Painel do profissional: procedimentos e documentos por atendimento */
  /* ---------------------------------------------------------------- */

  // Registra procedimentos realizados no atendimento + evolução textual
  const recordAppointmentProcedures = (data: {
    appointmentId: string
    procedures: string[]
    evolution: string
  }) => {
    const apt = appointments.find((a) => a.id === data.appointmentId)
    if (!apt) {
      toast.error('Atendimento não encontrado para registrar procedimentos.')
      return false
    }

    setAppointments((prev) =>
      prev.map((a) =>
        a.id === data.appointmentId
          ? {
              ...a,
              historyLog: [
                ...(a.historyLog || []),
                `${new Date().toISOString().slice(0, 16).replace('T', ' ')} - Procedimentos registrados por ${currentProfile.name}: ${data.procedures.join(', ')}`,
              ],
            }
          : a,
      ),
    )

    // A nota cai no prontuário por pet (com vínculo ao atendimento)
    setClinicalNotes((prev) => [
      {
        id: `note_${Date.now()}`,
        companyId: apt.companyId,
        unitId: apt.unitId,
        petId: apt.petId,
        appointmentId: apt.id,
        authorName: currentProfile.name,
        authorRole: currentProfile.roleLabel,
        authorLicense: currentProfile.licenseNumber,
        date: new Date().toISOString().slice(0, 10),
        title: `Procedimentos do atendimento — ${apt.serviceLabel}`,
        body: data.evolution || 'Sem evolução textual.',
        procedures: data.procedures,
        category: data.procedures.some((p) => p.toLowerCase().includes('consulta'))
          ? 'evolucao'
          : 'rotina',
      } satisfies ClinicalNote,
      ...prev,
    ])

    // Escopo "procedimentos" no canal Meu Bichu (visível também ao profissional de saúde)
    if (data.procedures.length > 0) {
      dispatchMeuBichuEvent('procedimento_registrado', apt.petId, {
        companyName: currentCompany.name,
        petName: apt.petName,
        procedures: data.procedures,
        professionalName: currentProfile.name,
        evolution: data.evolution,
      })
    }

    toast.success('Procedimentos registrados no painel do profissional e no prontuário.')
    return true
  }

  // Cria/anexa documento clínico (raio-x, laudo, encaminhamento…) por pet
  const addClinicalDocument = (data: {
    petId: string
    appointmentId?: string
    kind: ClinicalDocument['kind']
    title: string
    content: string
    fields?: DocumentFields
  }) => {
    if (!data.title.trim()) {
      toast.error('Informe um título para o documento.')
      return false
    }
    const doc: ClinicalDocument = {
      companyId: currentCompany.id,
      unitId: currentUnit.id,
      id: `doc_${Date.now()}`,
      petId: data.petId,
      appointmentId: data.appointmentId,
      authorName: currentProfile.name,
      authorRole: currentProfile.roleLabel,
      authorLicense: currentProfile.licenseNumber,
      date: new Date().toISOString().slice(0, 10),
      kind: data.kind,
      title: data.title,
      content: data.content,
      fields: data.fields,
      sharedWith: [],
    }
    setClinicalDocuments((prev) => [doc, ...prev])

    // Encaminhamentos viram evento com escopo próprio no canal Meu Bichu
    if (data.kind === 'encaminhamento') {
      dispatchMeuBichuEvent('encaminhamento_emitido', data.petId, {
        companyName: currentCompany.name,
        petName: pets.find((p) => p.id === data.petId)?.name,
        documentTitle: data.title,
        documentKind: 'encaminhamento',
        documentSummary: data.content,
        professionalName: currentProfile.name,
      })
    }

    toast.success(`Documento "${data.title}" anexado ao repositório do pet.`)
    return true
  }

  // Assinatura digital: grava profissional + credencial + carimbo de data/hora.
  // Documento assinado vira imutável (sem edição de conteúdo).
  const signClinicalDocument = (documentId: string) => {
    if (!canEditClinical) {
      toast.error('Assinatura exige CRMV ativo.')
      return false
    }
    const doc = clinicalDocuments.find((d) => d.id === documentId)
    if (!doc) {
      toast.error('Documento não encontrado.')
      return false
    }
    if (doc.signature) {
      toast.error('Documento já assinado — não pode ser assinado novamente.')
      return false
    }
    const license = clinicalLicense ?? currentProfile.licenseNumber ?? 'CRMV não informado'
    const signature: DocumentSignature = {
      professionalName: currentProfile.name,
      credential: license,
      signedAt: new Date().toISOString(),
    }
    setClinicalDocuments((prev) => prev.map((d) => (d.id === documentId ? { ...d, signature } : d)))
    toast.success(`Documento assinado digitalmente por ${currentProfile.name} (${license}).`)
    return true
  }

  // Credencial clínica: sem CRMV ativo, o profissional só tem leitura
  const canEditClinical = Boolean(
    currentProfile.licenseNumber ||
    currentProfile.profession === 'vet' ||
    currentProfile.role === 'owner',
  )
  const clinicalLicense = currentProfile.licenseNumber ?? null

  // Compartilha um documento com um profissional de saúde (app do veterinário)
  const shareClinicalDocument = (documentId: string, withProfileId: string) => {
    const target = DEMO_PROFILES.find((p) => p.id === withProfileId)
    if (!target) {
      toast.error('Profissional de destino não encontrado.')
      return false
    }
    setClinicalDocuments((prev) =>
      prev.map((d) =>
        d.id === documentId && !d.sharedWith.includes(target.name)
          ? { ...d, sharedWith: [...d.sharedWith, target.name] }
          : d,
      ),
    )
    toast.success(`Documento compartilhado com ${target.name}.`)
    return true
  }

  const markMeuBichuDelivered = (eventId: string) => {
    setMeuBichuEvents((prev) =>
      prev.map((e) => (e.id === eventId ? { ...e, status: 'delivered' as const } : e)),
    )
    toast.success('Evento marcado como "Visto pelo tutor".')
  }

  const setMeuBichuLinkStatus = (linkId: string, status: MeuBichuLinkStatus) => {
    setMeuBichuLinks((prev) => prev.map((l) => (l.id === linkId ? { ...l, status } : l)))
    toast.success(`Vínculo atualizado: ${status}.`)
  }

  // Pet focado no prontuário clínico: permite navegar de outra tela
  // (ex.: Tutores e Pets → "Acessar Prontuário Clínico") já com o pet selecionado
  const [focusedPetId, setFocusedPetId] = useState<string | null>(null)
  const focusPetInRecord = (petId: string) => setFocusedPetId(petId)
  const clearFocusedPet = () => setFocusedPetId(null)

  // Idempotência local: mapa de chaves executadas
  const [idempotencyMap, setIdempotencyMap] = useState<Record<string, any>>(() => {
    try {
      const stored = localStorage.getItem(IDEMPOTENCY_STORAGE_KEY)
      return stored ? JSON.parse(stored) : {}
    } catch {
      return {}
    }
  })

  const saveIdempotent = (key: string, result: any) => {
    setIdempotencyMap((prev) => {
      const next = { ...prev, [key]: result }
      try {
        localStorage.setItem(IDEMPOTENCY_STORAGE_KEY, JSON.stringify(next))
      } catch {
        /* ignore */
      }
      return next
    })
  }

  const currentCompany = DEMO_COMPANIES.find((c) => c.id === currentCompanyId) ?? DEMO_COMPANIES[0]

  const currentUnit =
    currentCompany.units.find((u) => u.id === currentUnitId) ?? currentCompany.units[0]

  const companyModuleToggles = companyModuleTogglesByCompany[currentCompany.id] ?? {}
  const hasModule = (moduleId: string) => companyModuleToggles[moduleId] !== false
  const toggleCompanyModule = (moduleId: string) => {
    setCompanyModuleTogglesByCompany((prev) => {
      const current = prev[currentCompany.id] ?? {}
      return {
        ...prev,
        [currentCompany.id]: { ...current, [moduleId]: !(current[moduleId] !== false) },
      }
    })
  }

  // Segmentos ativos da empresa corrente: controla navegação e indicadores
  const [segmentOverrides, setSegmentOverrides] = useState<
    Partial<Record<string, BusinessSegment[]>>
  >({})
  const activeSegments = segmentOverrides[currentCompany.id] ?? currentCompany.activeSegments

  const hasSegment = (segment: BusinessSegment) => activeSegments.includes(segment)

  const toggleSegment = (segment: BusinessSegment) => {
    setSegmentOverrides((prev) => {
      const base = prev[currentCompany.id] ?? currentCompany.activeSegments
      const next = base.includes(segment) ? base.filter((s) => s !== segment) : [...base, segment]
      return { ...prev, [currentCompany.id]: next }
    })
    toast.success('Matriz de segmentos atualizada para esta empresa (sessão de demonstração).')
  }

  // Modelo de documento por empresa (logo, cabeçalho, rodapé, margens).
  // Persistido em localStorage por empresa (sessão demo).
  const DOCUMENT_TEMPLATE_KEY = 'erp_document_templates_v1'
  const [documentTemplates, setDocumentTemplates] = useState<
    Record<string, CompanyDocumentTemplate>
  >(() => {
    try {
      const stored = localStorage.getItem(DOCUMENT_TEMPLATE_KEY)
      return stored ? (JSON.parse(stored) as Record<string, CompanyDocumentTemplate>) : {}
    } catch {
      return {}
    }
  })
  const defaultDocumentTemplate: CompanyDocumentTemplate = {
    headerText: currentCompany.name,
    footerText: `${currentCompany.name} • Documento clínico veterinário`,
    marginMm: 14,
  }
  const documentTemplate = documentTemplates[currentCompany.id] ?? defaultDocumentTemplate
  const updateDocumentTemplate = (template: Partial<CompanyDocumentTemplate>) => {
    setDocumentTemplates((prev) => {
      const next = {
        ...prev,
        [currentCompany.id]: {
          ...(prev[currentCompany.id] ?? defaultDocumentTemplate),
          ...template,
        },
      }
      try {
        localStorage.setItem(DOCUMENT_TEMPLATE_KEY, JSON.stringify(next))
      } catch {
        /* ignore */
      }
      return next
    })
    toast.success('Modelo de documento da empresa atualizado.')
  }
  const resetDocumentTemplate = () => {
    setDocumentTemplates((prev) => {
      const next = { ...prev }
      delete next[currentCompany.id]
      try {
        localStorage.setItem(DOCUMENT_TEMPLATE_KEY, JSON.stringify(next))
      } catch {
        /* ignore */
      }
      return next
    })
    toast.success('Modelo de documento restaurado ao padrão.')
  }

  const handleSetCompany = (companyId: string) => {
    const comp = DEMO_COMPANIES.find((c) => c.id === companyId)
    if (comp) {
      // Restrição de unidades da sessão (Tarefa 4): primeira unidade PERMITIDA
      // da empresa, nunca uma unidade fora do escopo do funcionário
      const allowedUnits = visibleUnitsForCompany(comp.id)
      const target = allowedUnits[0] ?? comp.units[0]
      setCurrentCompanyId(comp.id)
      setCurrentUnitId(target.id)
      toast.info(`Empresa selecionada: ${comp.name}`)
    }
  }

  const handleSetUnit = (unitId: string) => {
    // Procura a unidade em qualquer empresa (a troca de empresa + unidade
    // acontece no mesmo clique, antes do re-render com a nova empresa)
    const owner = DEMO_COMPANIES.find((c) => c.units.some((u) => u.id === unitId))
    const un = owner?.units.find((u) => u.id === unitId)
    if (un && owner) {
      // Gate: unidade fora do escopo da sessão não muda o contexto
      if (allowedUnitIds && !allowedUnitIds.includes(un.id)) {
        toast.error('Esta unidade não está no seu escopo de acesso.')
        return
      }
      if (owner.id !== currentCompanyId) setCurrentCompanyId(owner.id)
      setCurrentUnitId(un.id)
      toast.info(`Unidade ativa: ${un.name}`)
    }
  }

  // Gestão de acessos (Fase 1): liberação/revogação/geração em memória
  const [accessGrants, setAccessGrants] = useState<Record<string, boolean>>({
    prof_reception: true,
    prof_vet: true,
    prof_bather: true,
    prof_groomer: true,
    fin_marcos: true,
  })
  const [generatedProfiles, setGeneratedProfiles] = useState<DemoProfile[]>([])
  const [generatedAccounts, setGeneratedAccounts] = useState<AccessAccount[]>([])

  // Logins individuais com perfis acumuláveis (CREDENCIAL → PESSOA → PERFIS)
  const [individualCredentials, setIndividualCredentials] = useState<IndividualCredential[]>(
    DEMO_INDIVIDUAL_CREDENTIALS,
  )
  /** Sessão aberta por uma credencial individual (pessoa + perfis acumulados) */
  const [individualSession, setIndividualSession] = useState<IndividualCredential | null>(null)

  // Escopo de unidades da sessão (Tarefa 4): credencial individual vê só as unidades
  // dela; sessão sem credencial (perfis demo, gerados, financeiro, proprietário) troca livre.
  const allowedUnitIds = sessionAllowedUnitIds(
    individualSession ? { type: 'individual', credential: individualSession } : null,
  )
  const hasUnitRestriction = allowedUnitIds !== null
  // Empresas que a sessão pode abrir: as que contêm pelo menos uma unidade permitida
  // (null = sem restrição → todas as empresas)
  const allowedCompanyIds = allowedUnitIds
    ? DEMO_COMPANIES.filter((c) => c.units.some((u) => allowedUnitIds.includes(u.id))).map(
        (c) => c.id,
      )
    : null
  // Unidades visíveis de uma empresa (seletor): filtra pela restrição da sessão
  const visibleUnitsForCompany = (companyId: string): BusinessUnit[] => {
    const comp = DEMO_COMPANIES.find((c) => c.id === companyId)
    if (!comp) return []
    if (!allowedUnitIds) return comp.units
    const visible = comp.units.filter((u) => allowedUnitIds.includes(u.id))
    // Comportamento seguro: sem nenhuma unidade permitida, não restringe
    return visible.length > 0 ? visible : comp.units
  }

  const createIndividualCredential = (data: {
    personId: string | null
    personName: string
    personRoleLabel: string
    profileIds: string[]
    username?: string
  }): IndividualCredential | null => {
    if (!data.personName.trim()) return null
    if (data.profileIds.length === 0) return null
    const base = data.personName.trim()
    const username =
      data.username?.trim() || `${slugifyUsername(base) || `colaborador.${Date.now()}`}`
    const credential: IndividualCredential = {
      id: `cred_${Date.now()}`,
      personId: data.personId,
      personName: base,
      personRoleLabel: data.personRoleLabel,
      username,
      password: generateTemporaryPassword(),
      profileIds: [...data.profileIds],
      active: true,
      createdAt: new Date().toISOString().slice(0, 10),
      companyId: currentCompany.id,
      unitId: currentUnit.id,
    }
    setIndividualCredentials((prev) => [...prev, credential])
    return credential
  }

  const setIndividualCredentialActive = (credentialId: string, active: boolean) => {
    setIndividualCredentials((prev) =>
      prev.map((c) => (c.id === credentialId ? { ...c, active } : c)),
    )
    // Revogar credencial individual fecha a sessão aberta por ela
    if (!active) {
      setIndividualSession((prev) => (prev && prev.id === credentialId ? null : prev))
    }
  }

  /**
   * Login unificado: resolve primeiro perfis demo/gerados e financeiro dedicado,
   * depois credenciais individuais com perfis acumulados.
   */
  const loginUnified = (username: string, password: string): CredentialLoginResult | null => {
    const demo = loginWithCredentials(username, password)
    if (demo) return { type: 'demo', account: demo }
    const u = username.trim().toLowerCase()
    const cred = individualCredentials.find(
      (c) => c.username.toLowerCase() === u && c.password === password && c.active,
    )
    if (!cred) return null
    return { type: 'individual', credential: cred }
  }

  const grantAccess = (profileId: string) => {
    setAccessGrants((prev) => ({ ...prev, [profileId]: true }))
  }

  const revokeAccess = (profileId: string) => {
    setAccessGrants((prev) => ({ ...prev, [profileId]: false }))
  }

  const generateAccess = (role: string, name: string) => {
    if (!name.trim()) return null
    const access = buildGeneratedAccess(role, name.trim(), currentCompany.id, currentUnit.id)
    setGeneratedProfiles((prev) => [...prev, access.profile])
    setGeneratedAccounts((prev) => [...prev, access.account])
    setAccessGrants((prev) => ({ ...prev, [access.profile.id]: true }))
    return { username: access.account.username, password: access.account.password }
  }

  const loginWithCredentials = (username: string, password: string): AccessAccount | null => {
    const all = [...ALL_ACCESS_ACCOUNTS, ...generatedAccounts]
    const u = username.trim().toLowerCase()
    const found = all.find((a) => a.username.toLowerCase() === u && a.password === password)
    // Acesso revogado pelo gerente/admin não entra
    if (!found || accessGrants[found.profileId] === false) return null
    return found
  }

  /** Abre a sessão de uma credencial individual: o usuário vira "a pessoa" */
  const loginAsIndividual = (cred: IndividualCredential) => {
    setIndividualSession(cred)
    const prof = buildIndividualSessionProfile(cred)
    setCurrentProfile(prof)
    const targetCompany = DEMO_COMPANIES.find((c) => c.id === cred.companyId)
    if (targetCompany) {
      setCurrentCompanyId(targetCompany.id)
      // Restrição de unidades: nunca cair numa unidade fora do escopo da credencial
      const allowed = sessionAllowedUnitIds({ type: 'individual', credential: cred })
      const units = allowed
        ? targetCompany.units.filter((u) => allowed.includes(u.id))
        : targetCompany.units
      setCurrentUnitId((units[0] ?? targetCompany.units[0]).id)
    }
    toast.success(`Bem-vindo(a), ${cred.personName} — perfis: ${prof.roleLabel}`)
  }

  const handleSetProfile = (profileId: string) => {
    // Sessão de credencial individual encerra ao trocar para um perfil demo
    if (
      profileId === 'prof_owner' ||
      profileId.startsWith('prof_') ||
      profileId.startsWith('gen_') ||
      profileId === 'fin_marcos'
    ) {
      setIndividualSession(null)
    }
    const prof = [...DEMO_PROFILES, ...generatedProfiles].find((p) => p.id === profileId)
    if (prof) {
      setCurrentProfile(prof)
      // Ajusta empresa correspondente ao perfil se compatível
      const targetCompany = DEMO_COMPANIES.find((c) => c.id === prof.companyId)
      if (targetCompany) {
        setCurrentCompanyId(targetCompany.id)
        setCurrentUnitId(prof.unitId)
      }
      toast.success(`Acesso com perfil: ${prof.name} (${prof.roleLabel})`)
    }
  }

  // Criação de agendamento com checagem de conflito e idempotência
  const createAppointment = (data: {
    tutorId: string
    petId: string
    service: ServiceType
    staffId: string
    unitId: string
    date: string
    timeSlot: string
    durationMinutes: number
    notes: string
    idempotencyKey?: string
  }) => {
    const minutes = /^([01]\d|2[0-3]):[0-5]\d$/.test(data.timeSlot)
      ? Number(data.timeSlot.slice(0, 2)) * 60 + Number(data.timeSlot.slice(3))
      : -1
    if (
      !Number.isInteger(data.durationMinutes) ||
      data.durationMinutes < 1 ||
      data.durationMinutes > 600 ||
      minutes < 480 ||
      minutes + data.durationMinutes > 1320
    ) {
      return {
        success: false,
        message: 'Duração ou horário fora da grade de 08:00 a 22:00 (máximo 600 min).',
      }
    }
    if (
      !pets.some((p) => p.id === data.petId && p.tutorId === data.tutorId) ||
      !tutors.some((t) => t.id === data.tutorId)
    ) {
      return { success: false, message: 'Selecione um tutor e seu animal.' }
    }
    if (!getServicesForSegments(activeSegments, currentCompany.services).includes(data.service)) {
      return { success: false, message: 'Serviço não habilitado para esta empresa.' }
    }
    // 1. Checagem de idempotência
    const idempotencyKey =
      data.idempotencyKey ||
      `book_${currentCompany.id}_${data.unitId}_${data.date}_${data.timeSlot}_${data.petId}`

    if (idempotencyMap[idempotencyKey]) {
      const cached = idempotencyMap[idempotencyKey]
      toast.info('Ação já executada anteriormente. Retornando resultado idempotente.')
      return cached
    }

    // 2. Checagem de conflito (sobreposição de duração com outro atendimento do mesmo profissional)
    const slotToMinutes = (slot: string) => {
      const [h, m] = slot.split(':').map(Number)
      return (h || 0) * 60 + (m || 0)
    }
    const startMin = slotToMinutes(data.timeSlot)
    const endMin = startMin + data.durationMinutes
    const hasConflict = appointments.some((a) => {
      if (a.companyId !== currentCompany.id) return false
      if (a.unitId !== data.unitId) return false
      if (a.date !== data.date) return false
      if (a.staffId !== data.staffId) return false
      if (['cancelled', 'no_show'].includes(a.status)) return false
      const aStart = slotToMinutes(a.timeSlot)
      const aEnd = aStart + a.durationMinutes
      // sobreposição real de intervalos [aStart, aEnd) x [startMin, endMin)
      return aStart < endMin && startMin < aEnd
    })

    if (hasConflict) {
      const failRes = {
        success: false,
        message:
          'Conflito de horário: Este profissional já possui atendimento reservado nesta vaga.',
      }
      toast.error(failRes.message)
      return failRes
    }

    const tutor = tutors.find((t) => t.id === data.tutorId)
    const pet = pets.find((p) => p.id === data.petId)
    const staff = DEMO_PROFILES.find((p) => p.id === data.staffId) || currentProfile
    const serviceDef = DEMO_SERVICES.find((s) => s.id === data.service)

    const newApt: AppointmentRecord = {
      id: `apt_${crypto.randomUUID()}`,
      companyId: currentCompany.id,
      unitId: data.unitId,
      tutorId: data.tutorId,
      tutorName: tutor ? tutor.name : 'Tutor não informado',
      tutorPhone: tutor ? tutor.phone : '',
      petId: data.petId,
      petName: pet ? pet.name : 'Pet',
      service: data.service,
      serviceLabel: serviceDef ? serviceDef.label : data.service,
      staffId: staff.id,
      staffName: staff.name,
      date: data.date,
      timeSlot: data.timeSlot,
      durationMinutes: data.durationMinutes,
      status: 'confirmed',
      notes: data.notes,
      // Preço vem do catálogo de serviços (DEMO_SERVICES); fallback
      // documentado (SERVICE_FALLBACK_PRICE) para serviços sem preço.
      price: serviceDef?.price ?? SERVICE_FALLBACK_PRICE,
      historyLog: [
        `${new Date().toISOString().slice(0, 16).replace('T', ' ')} - Agendamento criado por ${currentProfile.name}`,
      ],
    }

    setAppointments((prev) => [newApt, ...prev])

    const successRes = {
      success: true,
      message: 'Agendamento confirmado com sucesso!',
      appointment: newApt,
    }
    saveIdempotent(idempotencyKey, successRes)
    toast.success(successRes.message)
    return successRes
  }

  // Ações de atendimento: iniciar, concluir, cancelar, falta, reagendar
  const updateAppointmentStatus = (
    appointmentId: string,
    action: 'start' | 'complete' | 'cancel' | 'no_show' | 'reschedule',
    params?: {
      newDate?: string
      newTime?: string
      reason?: string
      newService?: ServiceType
      newStaffId?: string
      newDurationMinutes?: number
    },
  ) => {
    const apt = appointments.find((a) => a.id === appointmentId)
    if (!apt || apt.companyId !== currentCompany.id || apt.unitId !== currentUnit.id) {
      return { success: false, message: 'Atendimento não encontrado nesta unidade.' }
    }

    let nextStatus: AppointmentStatus = apt.status
    let logMessage = ''
    let edited: Partial<AppointmentRecord> = {}

    const timestamp = new Date().toISOString().slice(0, 16).replace('T', ' ')

    if (action === 'start') {
      if (!['confirmed', 'rescheduled'].includes(apt.status)) {
        toast.error('Somente atendimento confirmado pode ser iniciado.')
        return { success: false, message: 'Status incompatível para iniciar.' }
      }
      nextStatus = 'in_progress'
      logMessage = `${timestamp} - Atendimento iniciado por ${currentProfile.name}`
    } else if (action === 'complete') {
      if (apt.status !== 'in_progress' && apt.status !== 'confirmed') {
        toast.error('Atendimento deve estar em andamento ou confirmado para ser concluído.')
        return { success: false, message: 'Atendimento não está em andamento.' }
      }
      nextStatus = 'completed'
      logMessage = `${timestamp} - Atendimento concluído com sucesso por ${currentProfile.name}`
    } else if (action === 'cancel') {
      nextStatus = 'cancelled'
      logMessage = `${timestamp} - Cancelado por ${currentProfile.name}${params?.reason ? `: ${params.reason}` : ''}`
    } else if (action === 'no_show') {
      nextStatus = 'no_show'
      logMessage = `${timestamp} - Falta registrada (No-show) pelo operador ${currentProfile.name}`
    } else if (action === 'reschedule') {
      // 1. Validação de conflito: mesmo profissional não pode ter dois
      // atendimentos sobrepostos no novo horário (o próprio atendimento é
      // excluído da checagem). Sem a validação, a grade mostraria duas
      // reservas no mesmo slot (problema #4 da auditoria).
      if (!params?.newDate || !params?.newTime) {
        toast.error('Informe data e horário para reagendar.')
        return { success: false, message: 'Nova data/horário não informados.' }
      }
      const slotToMinutes = (slot: string) => {
        const [h, m] = slot.split(':').map(Number)
        return (h || 0) * 60 + (m || 0)
      }
      if (!['confirmed', 'rescheduled'].includes(apt.status))
        return { success: false, message: 'Somente agendamentos pendentes podem ser editados.' }
      const newStaff = params.newStaffId ?? apt.staffId
      const newService = params.newService ?? apt.service
      const newDuration = params.newDurationMinutes ?? apt.durationMinutes
      const staff = DEMO_PROFILES.find((p) => p.id === newStaff)
      const service = DEMO_SERVICES.find((s) => s.id === newService)
      if (
        !staff ||
        !service ||
        (newService !== apt.service &&
          !getServicesForSegments(activeSegments, currentCompany.services).includes(newService))
      )
        return { success: false, message: 'Profissional ou procedimento indisponível.' }
      const startMin = slotToMinutes(params.newTime)
      const endMin = startMin + newDuration
      if (
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(params.newTime) ||
        !Number.isInteger(newDuration) ||
        newDuration < 1 ||
        newDuration > 600 ||
        startMin < 480 ||
        endMin > 1320
      )
        return { success: false, message: 'Horário ou duração fora da grade.' }
      edited = {
        staffId: newStaff,
        staffName: staff.name,
        service: newService,
        serviceLabel: service.label,
        durationMinutes: newDuration,
        price: newService === apt.service ? apt.price : (service.price ?? SERVICE_FALLBACK_PRICE),
      }
      const hasConflict = appointments.some((a) => {
        if (a.id === apt.id) return false
        if (a.companyId !== apt.companyId) return false
        if (a.staffId !== newStaff) return false
        if (a.date !== params.newDate) return false
        if (['cancelled', 'no_show'].includes(a.status)) return false
        const aStart = slotToMinutes(a.timeSlot)
        const aEnd = aStart + a.durationMinutes
        return aStart < endMin && startMin < aEnd
      })
      if (hasConflict) {
        const failRes = {
          success: false,
          message: `Conflito de horário: ${staff.name} já possui atendimento sobreposto em ${params.newDate} às ${params.newTime}. Escolha outro horário.`,
        }
        toast.error(failRes.message)
        return failRes
      }
      nextStatus = 'rescheduled'
      logMessage = `${timestamp} - Reagendado para ${params.newDate} ${params.newTime} por ${currentProfile.name}`
    }

    setAppointments((prev) =>
      prev.map((item) => {
        if (item.id === appointmentId) {
          return {
            ...item,
            ...edited,
            status: nextStatus,
            date: action === 'reschedule' && params?.newDate ? params.newDate : item.date,
            timeSlot: action === 'reschedule' && params?.newTime ? params.newTime : item.timeSlot,
            historyLog: [...(item.historyLog || []), logMessage],
          }
        }
        return item
      }),
    )

    toast.success(`Situação atualizada: ${logMessage}`)
    if (action === 'complete') {
      registerAppointmentRevenue(apt)
      dispatchMeuBichuEvent('consulta_concluida', apt.petId, {
        companyName: currentCompany.name,
        petName: apt.petName,
        reason: apt.serviceLabel,
      })
    }
    if (action === 'reschedule' && params?.newDate) {
      dispatchMeuBichuEvent('lembrete_retorno', apt.petId, {
        companyName: currentCompany.name,
        petName: apt.petName,
        reason: edited.serviceLabel ?? apt.serviceLabel,
        newDate: params.newDate,
        newTime: params.newTime,
      })
    }
    return { success: true, message: 'Atualizado com sucesso.' }
  }

  // Cadastro rápido 360° (Tutor + Pet)
  const registerTutorAndPet = (data: {
    existingTutorId?: string
    consentChecked?: boolean
    tutorName: string
    tutorPhone: string
    tutorEmail: string
    tutorDocument: string
    tutorAddress: string
    petName: string
    species: 'canino' | 'felino' | 'outro'
    breed: string
    gender: 'macho' | 'femea'
    birthDate: string
    weightKg: number
    bcs: number
    coatDescription: string
    allergies?: string
    isSterilized?: boolean
    usualFoodBrand?: string
    usualFoodWeightKg?: number
    feedingNotes?: string
    lastPurchaseDate?: string
  }) => {
    const existingTutor = data.existingTutorId
      ? tutors.find((t) => t.id === data.existingTutorId)
      : undefined
    if (data.existingTutorId && !existingTutor) throw Error('Tutor não encontrado.')
    const norm = (v: string) => v.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR')
    const phone = (v: string) => {
      const d = v.replace(/\D/g, '')
      return d.startsWith('55') && [12, 13].includes(d.length) ? d.slice(2) : d
    }
    if (
      !data.petName.trim() ||
      !data.breed.trim() ||
      !/^\d{4}-\d{2}-\d{2}$/.test(data.birthDate) ||
      data.birthDate > new Date().toISOString().slice(0, 10) ||
      !Number.isFinite(data.weightKg) ||
      data.weightKg <= 0 ||
      !Number.isInteger(data.bcs) ||
      data.bcs < 1 ||
      data.bcs > 9
    )
      throw Error('Revise os dados do animal.')
    if (
      !existingTutor &&
      (!data.tutorName.trim() ||
        !/^[0-9+().\s-]+$/.test(data.tutorPhone) ||
        phone(data.tutorPhone).length < 10 ||
        phone(data.tutorPhone).length > 15)
    )
      throw Error('Informe nome e telefone válidos.')
    if (
      !existingTutor &&
      tutors.some(
        (t) => norm(t.name) === norm(data.tutorName) && phone(t.phone) === phone(data.tutorPhone),
      )
    )
      throw Error('Tutor já cadastrado. Selecione o tutor existente.')
    if (
      existingTutor &&
      pets.some(
        (p) =>
          p.tutorId === existingTutor.id &&
          p.species === data.species &&
          norm(p.name) === norm(data.petName),
      )
    )
      throw Error('Animal já cadastrado para este tutor.')

    const newTutorId = existingTutor?.id ?? `tut_${crypto.randomUUID()}`
    const newPetId = `pet_${crypto.randomUUID()}`

    const newTutor: TutorContact = existingTutor ?? {
      id: newTutorId,
      name: data.tutorName,
      phone: data.tutorPhone,
      email: data.tutorEmail,
      document: data.tutorDocument,
      address: data.tutorAddress,
      // Consentimento NASCE PENDENTE: nenhum aceite é concedido
      // automaticamente. O aceite explícito do tutor (checkbox com
      // finalidade/escopo) é registrado via grantConsent (LGPD).
      consentGranted: data.consentChecked === true,
      consentScopes: data.consentChecked
        ? ['dados_cadastrais', 'atendimento', 'comunicacao_meu_bichu']
        : [],
      ...(data.consentChecked
        ? { consentGrantedAt: new Date().toISOString(), consentOrigin: 'checkbox-cadastro-tutor' }
        : {}),
      notes: 'Cadastro rápido realizado na recepção.',
    }

    const newPet: PetRecord = {
      id: newPetId,
      tutorId: newTutorId,
      name: data.petName,
      species: data.species,
      breed: data.breed,
      gender: data.gender,
      birthDate: data.birthDate,
      weightKg: data.weightKg,
      bcs: data.bcs,
      coatDescription: data.coatDescription,
      allergies: data.allergies || 'Nenhuma alergia relatada',
      behaviorNotes: 'Avaliação inicial em andamento',
      authorizedCompanies: [currentCompany.id],
      isSterilized: data.isSterilized ?? false,
      usualFoodBrand: data.usualFoodBrand,
      usualFoodWeightKg: data.usualFoodWeightKg,
      feedingNotes: data.feedingNotes,
      lastPurchaseDate: data.lastPurchaseDate,
      avatar:
        data.species === 'felino'
          ? 'https://img.usecurling.com/p/200/200?q=cat'
          : 'https://img.usecurling.com/p/200/200?q=dog',
    }

    if (!existingTutor) setTutors((prev) => [newTutor, ...prev])
    setPets((prev) => [newPet, ...prev])

    toast.success(
      existingTutor
        ? `Pet ${newPet.name} cadastrado para ${newTutor.name}!`
        : `Tutor ${newTutor.name} e pet ${newPet.name} cadastrados com sucesso!`,
    )
    return { tutor: newTutor, pet: newPet }
  }

  // Consentimento LGPD: registra o aceite EXPLÍCITO do tutor com finalidade,
  // escopo, data/hora e origem. Nada é concedido automaticamente.
  const grantConsent = (tutorId: string, scopes: string[], origin: string) => {
    const tutor = tutors.find((t) => t.id === tutorId)
    if (!tutor) {
      toast.error('Tutor não encontrado.')
      return false
    }
    if (tutor.consentGranted) {
      toast.info(`Consentimento de ${tutor.name} já estava registrado.`)
      return false
    }
    const grantedAt = new Date().toISOString().slice(0, 16).replace('T', ' ')
    setTutors((prev) =>
      prev.map((t) =>
        t.id === tutorId
          ? {
              ...t,
              consentGranted: true,
              consentScopes: scopes,
              consentGrantedAt: grantedAt,
              consentOrigin: origin,
            }
          : t,
      ),
    )
    toast.success(
      `Consentimento de ${tutor.name} registrado (${grantedAt}) — finalidade: uso dos dados no atendimento e comunicação Meu Bichu.`,
    )
    return true
  }

  // Prontuário: Adicionar anotação (respeita credencial clínica quando vet)
  const addClinicalNote = (data: {
    petId: string
    title: string
    body: string
    category: 'anamnese' | 'exame_fisico' | 'prescricao' | 'evolucao' | 'rotina'
  }) => {
    // Se a categoria for anamnese, exame_fisico ou prescricao, checa se é vet ou proprietário
    const isClinical = ['anamnese', 'exame_fisico', 'prescricao'].includes(data.category)
    if (isClinical && !canEditClinical) {
      toast.error(
        'Apenas médicos veterinários habilitados podem emitir notas clínicas e prescrições. Seu acesso é somente leitura.',
      )
      return false
    }

    const newNote: ClinicalNote = {
      companyId: currentCompany.id,
      unitId: currentUnit.id,
      id: `note_${Date.now()}`,
      petId: data.petId,
      authorName: currentProfile.name,
      authorRole: currentProfile.roleLabel,
      authorLicense: currentProfile.licenseNumber,
      date: new Date().toISOString().slice(0, 10),
      title: data.title,
      body: data.body,
      category: data.category,
    }

    setClinicalNotes((prev) => [newNote, ...prev])
    toast.success('Anotação registrada no prontuário!')
    return true
  }

  const addVaccine = (data: {
    petId: string
    name: string
    appliedAt: string
    nextDueDate: string
    batch: string
  }) => {
    if (!canEditClinical) {
      toast.error(
        'Apenas profissionais com CRMV ativo podem assinar registros vacinais. Seu acesso é somente leitura.',
      )
      return false
    }

    const newVac: ClinicalVaccine = {
      companyId: currentCompany.id,
      unitId: currentUnit.id,
      id: `vac_${Date.now()}`,
      petId: data.petId,
      name: data.name,
      appliedAt: data.appliedAt,
      nextDueDate: data.nextDueDate,
      batch: data.batch,
      veterinarian: currentProfile.name,
      crmv: currentProfile.licenseNumber || 'CRMV-SP 00.000',
    }

    setVaccines((prev) => [newVac, ...prev])

    // Baixa automática no estoque: dose da empresa/unidade corrente
    // pelo lote informado; sem lote correspondente, baixa a primeira
    // vacina válida em saldo (camada demo, dados em memória)
    const stockCandidates = stockItems.filter(
      (i) => i.companyId === currentCompany.id && i.quantity > 0,
    )
    const stockItem =
      stockCandidates.find((i) => i.batch === data.batch) ??
      stockCandidates.find((i) => i.kind === 'vacina')
    if (stockItem) {
      consumeStock(stockItem.id, 1)
    } else {
      toast.info('Sem dose correspondente no estoque: baixa automática não realizada.')
    }

    dispatchMeuBichuEvent('vacina_aplicada', data.petId, {
      companyName: currentCompany.name,
      petName: petById(data.petId)?.name ?? 'pet',
      vaccineName: data.name,
      batch: data.batch,
      nextDueDate: data.nextDueDate,
    })
    toast.success('Vacina aplicada e registrada no prontuário!')
    return true
  }

  /* ---------------------------------------------------------------- */
  /* Fluxo de atendimento clínico: fila → triagem → consulta → alta    */
  /* ---------------------------------------------------------------- */

  const registerTriage = (data: {
    appointmentId: string
    petId: string
    temperatureC: number
    heartRateBpm: number
    respiratoryRateBpm: number
    capillaryRefillTime: string
    mucousMembranes: TriageRecord['mucousMembranes']
    painScore: number
    chiefComplaint: string
    priority: TriageRecord['priority']
  }) => {
    const timestamp = new Date().toISOString().slice(0, 16).replace('T', ' ')
    const newTriage: TriageRecord = {
      id: `tri_${Date.now()}`,
      appointmentId: data.appointmentId,
      petId: data.petId,
      triageAt: timestamp,
      temperatureC: data.temperatureC,
      heartRateBpm: data.heartRateBpm,
      respiratoryRateBpm: data.respiratoryRateBpm,
      capillaryRefillTime: data.capillaryRefillTime,
      mucousMembranes: data.mucousMembranes,
      painScore: data.painScore,
      chiefComplaint: data.chiefComplaint,
      priority: data.priority,
      performedBy: currentProfile.name,
    }
    setTriages((prev) => [newTriage, ...prev])
    setCareStages((prev) => ({ ...prev, [data.appointmentId]: 'triagem' }))
    setAppointments((prev) =>
      prev.map((apt) =>
        apt.id === data.appointmentId
          ? {
              ...apt,
              historyLog: [
                ...(apt.historyLog || []),
                `${timestamp} - Triagem registrada por ${currentProfile.name} (prioridade: ${data.priority})`,
              ],
            }
          : apt,
      ),
    )
    toast.success('Triagem registrada. Paciente liberado para a fila de consulta.')
    return true
  }

  const startClinicalConsultation = (appointmentId: string) => {
    const apt = appointments.find((a) => a.id === appointmentId)
    if (!apt) return
    const stage = careStages[appointmentId] ?? 'fila'
    if (stage !== 'triagem') {
      toast.error('Registre a triagem antes de iniciar a consulta clínica.')
      return
    }
    const timestamp = new Date().toISOString().slice(0, 16).replace('T', ' ')
    setCareStages((prev) => ({ ...prev, [appointmentId]: 'consulta' }))
    setAppointments((prev) =>
      prev.map((a) =>
        a.id === appointmentId
          ? {
              ...a,
              status: 'in_progress',
              historyLog: [
                ...(a.historyLog || []),
                `${timestamp} - Consulta clínica iniciada por ${currentProfile.name}`,
              ],
            }
          : a,
      ),
    )
    toast.success(`Consulta de ${apt.petName} em andamento.`)
  }

  /* ---------------------------------------------------------------- */
  /* Financeiro: lançamentos automáticos, baixa manual e comissões      */
  /* ---------------------------------------------------------------- */

  const todayISO = () => new Date().toISOString().slice(0, 10)

  const addFinanceEntry: AppStateContextType['addFinanceEntry'] = (data) => {
    const entry: FinanceEntry = {
      id: `fin_${Date.now()}`,
      companyId: data.companyId,
      kind: data.kind,
      party: data.party,
      category: data.category,
      description: data.description,
      amount: data.amount,
      dueDate: data.dueDate,
      status: data.status ?? 'aberto',
      paidAt: data.status === 'pago' ? todayISO() : undefined,
      paymentMethod: data.paymentMethod,
      origin: data.origin ?? 'manual',
      originId: data.originId,
      professionalId: data.professionalId,
      professionalName: data.professionalName,
      createdAt: todayISO(),
    }
    setFinanceEntries((prev) => [entry, ...prev])
    return entry
  }

  /** Receita vinculada a uma venda do PDV (chamado no checkout) */
  const registerSaleRevenue: AppStateContextType['registerSaleRevenue'] = (sale) => {
    const dueDate = sale.date.slice(0, 10)
    const entry: FinanceEntry = {
      id: `fin_sale_${sale.id}`,
      companyId: sale.companyId,
      kind: 'receita',
      party: sale.tutorName ? `PDV — ${sale.tutorName}` : `PDV — ${sale.operatorName}`,
      category: 'Venda de produtos',
      description: `Venda no PDV (cupom ${sale.id.slice(-5)})`,
      amount: sale.total,
      dueDate,
      status: 'aberto',
      origin: 'venda_pdv',
      originId: sale.id,
      createdAt: dueDate,
    }
    setFinanceEntries((prev) => [entry, ...prev])
    return entry
  }

  /** Receita + comissão geradas pela conclusão de um atendimento (alta) */
  const registerAppointmentRevenue = (apt: AppointmentRecord) => {
    if (apt.price <= 0) return
    if (financeEntries.some((e) => e.origin === 'atendimento' && e.originId === apt.id)) return
    const createdAt = todayISO()
    const entry: FinanceEntry = {
      id: `fin_apt_${apt.id}`,
      companyId: apt.companyId,
      kind: 'receita',
      party: apt.tutorName,
      category: apt.serviceLabel,
      description: `Atendimento — ${apt.serviceLabel} (${apt.petName})`,
      amount: apt.price,
      dueDate: apt.date || createdAt,
      status: 'aberto',
      origin: 'atendimento',
      originId: apt.id,
      professionalId: apt.staffId,
      professionalName: apt.staffName,
      createdAt,
    }
    setFinanceEntries((prev) => [entry, ...prev])
    const percent = commissionPercents[apt.staffId] ?? DEFAULT_COMMISSION_PERCENT
    setCommissions((prev) =>
      prev.some((c) => c.appointmentId === apt.id)
        ? prev
        : [
            {
              id: `com_${apt.id}`,
              companyId: apt.companyId,
              professionalId: apt.staffId,
              professionalName: apt.staffName,
              appointmentId: apt.id,
              baseAmount: apt.price,
              percent,
              amount: Math.round(apt.price * percent) / 100,
              status: 'aberto',
              createdAt,
            } satisfies CommissionEntry,
            ...prev,
          ],
    )
    toast.info(
      `Financeiro: receita de ${apt.serviceLabel} lançada em Contas a Receber (R$ ${apt.price.toFixed(2)}).`,
    )
  }

  const settleFinanceEntry: AppStateContextType['settleFinanceEntry'] = (entryId, data) => {
    const entry = financeEntries.find((e) => e.id === entryId)
    if (!entry) {
      toast.error('Lançamento não encontrado.')
      return false
    }
    if (entry.status === 'pago') {
      toast.info('Este lançamento já está pago.')
      return false
    }
    const paidAt = data?.paidAt || todayISO()
    setFinanceEntries((prev) =>
      prev.map((e) =>
        e.id === entryId
          ? {
              ...e,
              status: 'pago',
              paidAt,
              paymentMethod: data?.paymentMethod ?? 'pix',
            }
          : e,
      ),
    )
    toast.success(`Baixa registrada: ${entry.description} — pago em ${paidAt}.`)
    return true
  }

  const reopenFinanceEntry: AppStateContextType['reopenFinanceEntry'] = (entryId) => {
    setFinanceEntries((prev) =>
      prev.map((e) =>
        e.id === entryId
          ? { ...e, status: 'aberto', paidAt: undefined, paymentMethod: undefined }
          : e,
      ),
    )
    toast.success('Baixa estornada — lançamento reaberto.')
    return true
  }

  const payCommission = (commissionId: string) => {
    setCommissions((prev) =>
      prev.map((c) =>
        c.id === commissionId && c.status !== 'pago'
          ? { ...c, status: 'pago', paidAt: todayISO() }
          : c,
      ),
    )
    toast.success('Comissão marcada como paga.')
    return true
  }

  const setCommissionPercent = (professionalId: string, percent: number) => {
    setCommissionPercents((prev) => ({ ...prev, [professionalId]: percent }))
  }

  const concludeClinicalCare = (
    appointmentId: string,
    stage: 'alta' | 'reinternacao',
    reason: string,
  ) => {
    const apt = appointments.find((a) => a.id === appointmentId)
    if (!apt) {
      toast.error('Atendimento não encontrado.')
      return false
    }
    if (!canEditClinical) {
      toast.error(
        'Somente profissionais com CRMV ativo podem conceder alta ou reinternar pacientes.',
      )
      return false
    }
    const timestamp = new Date().toISOString().slice(0, 16).replace('T', ' ')
    const newDischarge: ClinicalDischarge = {
      id: `dis_${Date.now()}`,
      appointmentId,
      petId: apt.petId,
      stage,
      decidedAt: timestamp,
      decidedBy: currentProfile.name,
      reason,
    }
    setDischarges((prev) => [newDischarge, ...prev])
    setCareStages((prev) => ({ ...prev, [appointmentId]: stage }))
    setAppointments((prev) =>
      prev.map((a) =>
        a.id === appointmentId
          ? {
              ...a,
              status: 'completed',
              historyLog: [
                ...(a.historyLog || []),
                `${timestamp} - ${stage === 'alta' ? 'Alta concedida' : 'Reinternação autorizada'} por ${currentProfile.name}: ${reason}`,
              ],
            }
          : a,
      ),
    )
    toast.success(stage === 'alta' ? 'Alta registrada com sucesso.' : 'Reinternação autorizada.')
    if (stage === 'alta') {
      registerAppointmentRevenue(apt)
      dispatchMeuBichuEvent('consulta_concluida', apt.petId, {
        companyName: currentCompany.name,
        petName: apt.petName,
        reason,
      })
    }
    return true
  }

  const getCareStage = (appointmentId: string): ClinicalCareStage =>
    careStages[appointmentId] ?? 'fila'

  /* ---------------------------------------------------------------- */
  /* Prontuário clínico estendido                                      */
  /* ---------------------------------------------------------------- */

  const addAnamnesis = (data: {
    petId: string
    appointmentId?: string
    chiefComplaint: string
    appetite: AnamnesisRecord['appetite']
    waterIntake: AnamnesisRecord['waterIntake']
    vomiting: boolean
    diarrhea: boolean
    lethargy: boolean
    medicationsInUse: string
    environmentNotes: string
  }) => {
    if (!canEditClinical) {
      toast.error('Seu perfil não possui CRMV ativo: acesso somente leitura ao prontuário.')
      return false
    }
    const newRecord: AnamnesisRecord = {
      companyId: currentCompany.id,
      unitId: currentUnit.id,
      id: `ana_${Date.now()}`,
      petId: data.petId,
      appointmentId: data.appointmentId,
      authorName: currentProfile.name,
      date: new Date().toISOString().slice(0, 10),
      chiefComplaint: data.chiefComplaint,
      appetite: data.appetite,
      waterIntake: data.waterIntake,
      vomiting: data.vomiting,
      diarrhea: data.diarrhea,
      lethargy: data.lethargy,
      medicationsInUse: data.medicationsInUse,
      environmentNotes: data.environmentNotes,
    }
    setAnamnesisRecords((prev) => [newRecord, ...prev])
    toast.success('Anamnese estruturada registrada no prontuário.')
    return true
  }

  const addWeightEntry = (data: { petId: string; weightKg: number; bcs: number }) => {
    if (!canEditClinical) {
      toast.error('Somente profissionais com CRMV ativo podem lançar peso/BCS.')
      return false
    }
    const newEntry: WeightEntry = {
      companyId: currentCompany.id,
      unitId: currentUnit.id,
      id: `wei_${Date.now()}`,
      petId: data.petId,
      date: new Date().toISOString().slice(0, 10),
      weightKg: data.weightKg,
      bcs: data.bcs,
      authorName: currentProfile.name,
    }
    setWeightEntries((prev) => [newEntry, ...prev])
    setPets((prev) =>
      prev.map((p) => (p.id === data.petId ? { ...p, weightKg: data.weightKg, bcs: data.bcs } : p)),
    )
    dispatchMeuBichuEvent('peso_registrado', data.petId, {
      companyName: currentCompany.name,
      petName: petById(data.petId)?.name ?? 'pet',
      weightKg: data.weightKg,
      bcs: data.bcs,
    })
    toast.success('Nova aferição de peso e BCS registrada.')
    return true
  }

  const addPrescription = (data: {
    petId: string
    appointmentId?: string
    kind: PrescriptionKind
    medication: string
    dose: string
    frequency: string
    durationDays: number
    instructions: string
    treatmentSessions?: number
    treatmentPeriodicity?: string
    stockItemId?: string
    stockQuantity?: number
  }) => {
    if (!canEditClinical) {
      toast.error('Prescrição é ato privativo de médico veterinário com CRMV ativo.')
      return false
    }
    const newPrescription: PrescriptionRecord = {
      companyId: currentCompany.id,
      unitId: currentUnit.id,
      id: `pre_${Date.now()}`,
      petId: data.petId,
      appointmentId: data.appointmentId,
      authorName: currentProfile.name,
      authorLicense: currentProfile.licenseNumber || 'CRMV-SP 00.000',
      date: new Date().toISOString().slice(0, 10),
      kind: data.kind,
      medication: data.medication,
      dose: data.dose,
      frequency: data.frequency,
      durationDays: data.durationDays,
      instructions: data.instructions,
      treatmentSessions: data.treatmentSessions,
      treatmentPeriodicity: data.treatmentPeriodicity,
      stockItemId: data.stockItemId,
      stockQuantity: data.stockQuantity,
    }
    setPrescriptions((prev) => [newPrescription, ...prev])

    const isTratamento = data.kind === 'tratamento'
    const noteTitle = isTratamento ? 'Prescrição de tratamento' : 'Prescrição medicamentosa'
    const noteBody = isTratamento
      ? `Tratamento: ${data.medication} — ${data.treatmentSessions ?? 0} sessão(ões), ${data.treatmentPeriodicity || 'periodicidade a definir'}. ${data.instructions}`
      : `${data.medication} — ${data.dose}, ${data.frequency}, por ${data.durationDays} dia(s). ${data.instructions}`
    setClinicalNotes((prev) => [
      {
        id: `note_${Date.now()}`,
        companyId: currentCompany.id,
        unitId: currentUnit.id,
        petId: data.petId,
        appointmentId: data.appointmentId,
        authorName: currentProfile.name,
        authorRole: currentProfile.roleLabel,
        authorLicense: currentProfile.licenseNumber,
        date: new Date().toISOString().slice(0, 10),
        title: noteTitle,
        body: noteBody,
        category: 'prescricao',
      },
      ...prev,
    ])

    // Tratamento vira registro próprio (aba Tratamentos do pet) e evento Meu Bichu
    if (isTratamento) {
      const treatment: TreatmentRecord = {
        companyId: currentCompany.id,
        unitId: currentUnit.id,
        id: `trm_${Date.now()}`,
        petId: data.petId,
        appointmentId: data.appointmentId,
        authorName: currentProfile.name,
        authorLicense: currentProfile.licenseNumber || 'CRMV-SP 00.000',
        date: new Date().toISOString().slice(0, 10),
        name: data.medication,
        sessions: data.treatmentSessions ?? 1,
        periodicity: data.treatmentPeriodicity || 'A definir',
        notes: data.instructions,
      }
      setTreatments((prev) => [treatment, ...prev])
      dispatchMeuBichuEvent('prescricao_tratamento', data.petId, {
        companyName: currentCompany.name,
        petName: petById(data.petId)?.name ?? 'pet',
        treatmentName: data.medication,
        sessions: data.treatmentSessions ?? 1,
        periodicity: data.treatmentPeriodicity || 'A definir',
        nextSessionDate: computeNextSessionDate(data.treatmentPeriodicity),
      })
    } else {
      const petName = petById(data.petId)?.name ?? 'pet'
      dispatchMeuBichuEvent('prescricao_medicamento', data.petId, {
        companyName: currentCompany.name,
        petName,
        medication: data.medication,
        dose: data.dose,
        frequency: data.frequency,
        durationDays: data.durationDays,
      })
    }

    // Baixa de estoque (quando vinculada a um item)
    if (data.stockItemId && data.stockQuantity && data.stockQuantity > 0) {
      consumeStock(data.stockItemId, data.stockQuantity)
    }

    toast.success(
      isTratamento
        ? 'Tratamento prescrito, lançado no prontuário e despachado ao Meu Bichu.'
        : 'Prescrição assinada, lançada no prontuário e despachada ao Meu Bichu.',
    )
    return true
  }

  const addTutorFeedback = (data: {
    petId: string
    appointmentId?: string
    summary: string
    homeCareInstructions: string
    returnWarning: string
  }) => {
    if (!canEditClinical) {
      toast.error('Devolutiva clínica exige CRMV ativo.')
      return false
    }
    const newFeedback: TutorFeedback = {
      companyId: currentCompany.id,
      unitId: currentUnit.id,
      id: `fb_${Date.now()}`,
      petId: data.petId,
      appointmentId: data.appointmentId,
      date: new Date().toISOString().slice(0, 16).replace('T', ' '),
      authorName: currentProfile.name,
      summary: data.summary,
      homeCareInstructions: data.homeCareInstructions,
      returnWarning: data.returnWarning,
      acknowledged: false,
    }
    setTutorFeedbacks((prev) => [newFeedback, ...prev])
    toast.success('Devolutiva registrada e disponível para o tutor.')
    return true
  }

  const addExamResult = (data: {
    petId: string
    title: string
    laboratory: string
    resultsSummary: string
    status: 'normal' | 'alterado' | 'pendente'
  }) => {
    if (!canEditClinical) {
      toast.error('Somente profissionais com CRMV ativo podem anexar resultados de exames.')
      return false
    }
    const newExam: ClinicalExam = {
      companyId: currentCompany.id,
      unitId: currentUnit.id,
      id: `ex_${Date.now()}`,
      petId: data.petId,
      title: data.title,
      date: new Date().toISOString().slice(0, 10),
      laboratory: data.laboratory,
      resultsSummary: data.resultsSummary,
      status: data.status,
    }
    setExamsState((prev) => [newExam, ...prev])

    // Leitura regrada do exame: faixas de referência + discrepâncias vs exames anteriores
    const { analysis, summary } = analyzeExamResults(data.petId, data.resultsSummary)
    if (analysis.length > 0) {
      const outOfRange = analysis.filter(
        (a) => a.status !== 'dentro' && a.status !== 'desconhecido',
      )
      if (outOfRange.length > 0) {
        dispatchMeuBichuEvent('exame_lancado', data.petId, {
          companyName: currentCompany.name,
          petName: petById(data.petId)?.name ?? 'pet',
          examTitle: data.title,
          outOfRangeCount: outOfRange.length,
          outOfRangeLines: formatExamAnalysis(outOfRange),
        })
      }
    }

    toast.success(
      summary
        ? `Resultado de exame anexado ao prontuário. ${summary}`
        : 'Resultado de exame anexado ao prontuário.',
    )
    return true
  }

  // Análise regrada sem persistir: a tela chama antes de salvar para prévia
  const analyzeExamResults = (petId: string, resultsText: string) => {
    const analysis = buildExamAnalysis(
      resultsText,
      exams.filter((e) => e.petId === petId),
      speciesOf(petId),
    )
    return {
      analysis,
      summary: summarizeExamAnalysis(analysis),
      formattedSummary: formatExamAnalysis(analysis),
    }
  }

  const speciesOf = (petId: string): 'canino' | 'felino' => {
    const p = pets.find((x) => x.id === petId)
    return p?.species === 'felino' ? 'felino' : 'canino'
  }

  /* ---------------------------------------------------------------- */
  /* Internação                                                        */
  /* ---------------------------------------------------------------- */

  const admitToBed = (data: {
    bedId: string
    petId: string
    reason: string
    therapeuticPlan: string
  }) => {
    if (!canEditClinical) {
      toast.error('Internação exige CRMV ativo.')
      return false
    }
    const pet = pets.find((p) => p.id === data.petId)
    const tutor = tutors.find((t) => t.id === pet?.tutorId)
    const bed = beds.find((b) => b.id === data.bedId)
    const occupied = stays.some((s) => s.bedId === data.bedId && s.status === 'internado')
    if (
      !pet ||
      !bed ||
      !pet.authorizedCompanies.includes(currentCompany.id) ||
      bed.companyId !== currentCompany.id ||
      bed.unitId !== currentUnit.id
    ) {
      toast.error('Paciente ou leito inválido para a unidade ativa.')
      return false
    }
    if (
      occupied ||
      stays.some(
        (s) =>
          s.petId === pet.id &&
          s.status === 'internado' &&
          beds.some((b) => b.id === s.bedId && b.companyId === currentCompany.id),
      )
    ) {
      toast.error('Leito ou paciente já possui internação ativa.')
      return false
    }
    const timestamp = clinicalLocalDateTime().replace('T', ' ')
    const newStay: HospitalizationStay = {
      id: `stay_${Date.now()}`,
      bedId: data.bedId,
      petId: data.petId,
      petName: pet.name,
      tutorName: tutor?.name || 'Tutor não informado',
      admittedAt: timestamp,
      reason: data.reason,
      therapeuticPlan: data.therapeuticPlan,
      status: 'internado',
    }
    setStays((prev) => [...prev, newStay])
    toast.success(`Paciente ${pet.name} internado no leito ${bed.code}.`)
    return true
  }

  const dischargeFromBed = (stayId: string) => {
    if (!canEditClinical) {
      toast.error('Alta hospitalar exige CRMV ativo.')
      return
    }
    const stay = stays.find((s) => s.id === stayId)
    if (!stay) return
    const bed = beds.find((b) => b.id === stay.bedId)
    if (
      !bed ||
      bed.companyId !== currentCompany.id ||
      bed.unitId !== currentUnit.id ||
      stay.status !== 'internado'
    ) {
      toast.error('Internação ativa não encontrada na unidade.')
      return
    }
    setStays((prev) => prev.map((s) => (s.id === stayId ? { ...s, status: 'alta_concedida' } : s)))
    toast.success(
      `Alta hospitalar concedida: ${stay.petName} (leito ${bed?.code || '-'}) liberado.`,
    )
  }

  const addEvolution = (data: {
    stayId: string
    shift: ShiftPeriod
    observation: string
    appetite: boolean
    hydration: boolean
    shiftDate: string
    medicationAdministrations: HospitalizationAdministrationInput[]
  }) => {
    if (!canEditClinical) {
      toast.error('Evolução de internação exige CRMV ativo.')
      return false
    }
    const stay = stays.find((s) => s.id === data.stayId && s.status === 'internado')
    const bed = beds.find((b) => b.id === stay?.bedId)
    const window = clinicalShiftWindow(data.shiftDate, data.shift)
    if (!stay || !bed || bed.companyId !== currentCompany.id || bed.unitId !== currentUnit.id) {
      toast.error('Internação ativa não encontrada na unidade.')
      return false
    }
    if (
      !data.observation.trim() ||
      !window ||
      window.start > new Date() ||
      window.end <= new Date(stay.admittedAt.replace(' ', 'T'))
    ) {
      toast.error('Informe uma evolução válida de um turno dentro da internação.')
      return false
    }
    if (
      data.medicationAdministrations.length > 30 ||
      data.medicationAdministrations.some((m) => {
        const when = new Date(m.administeredAt)
        return (
          !m.medication.trim() ||
          !m.dose.trim() ||
          !m.route.trim() ||
          m.medication.length > 120 ||
          m.dose.length > 80 ||
          m.route.length > 80 ||
          !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(m.administeredAt) ||
          Number.isNaN(when.getTime()) ||
          clinicalLocalDateTime(when) !== m.administeredAt ||
          when < window.start ||
          when >= window.end ||
          when > new Date() ||
          when < new Date(stay.admittedAt.replace(' ', 'T'))
        )
      })
    ) {
      toast.error(
        'Revise medicamento, dose, via e horário: a administração deve ter ocorrido no turno e dentro da internação.',
      )
      return false
    }
    const timestamp = clinicalLocalDateTime().replace('T', ' ')
    const newEvolution: HospitalizationEvolution = {
      id: `evo_${crypto.randomUUID()}`,
      stayId: data.stayId,
      shift: data.shift,
      recordedAt: timestamp,
      authorName: currentProfile.name,
      observation: data.observation,
      appetite: data.appetite,
      hydration: data.hydration,
      shiftDate: data.shiftDate,
      medicationsGiven: data.medicationAdministrations.length > 0,
      medicationAdministrations: data.medicationAdministrations.map((m) => ({
        id: crypto.randomUUID(),
        medication: m.medication.trim(),
        dose: m.dose.trim(),
        route: m.route.trim(),
        administeredAt: m.administeredAt.replace('T', ' '),
        recordedBy: currentProfile.name,
      })),
    }
    setEvolutions((prev) => [newEvolution, ...prev])
    toast.success('Evolução de turno registrada.')
    return true
  }

  return (
    <AppStateContext.Provider
      value={{
        currentProfile,
        setProfile: handleSetProfile,
        demoProfiles: DEMO_PROFILES,
        currentCompany,
        setCompany: handleSetCompany,
        currentUnit,
        setUnit: handleSetUnit,
        companies: DEMO_COMPANIES,
        activeSegments,
        hasSegment,
        toggleSegment,
        companyModuleToggles,
        hasModule,
        toggleCompanyModule,
        allowedCompanyIds,
        allowedUnitIds,
        hasUnitRestriction,
        visibleUnitsForCompany,
        appointments,
        tutors,
        pets,
        vaccines,
        exams,
        clinicalNotes,
        products,
        anamnesisRecords,
        weightEntries,
        prescriptions,
        tutorFeedbacks,
        triages,
        discharges,
        beds,
        stays,
        evolutions,
        stockItems,
        consumeStock,
        adjustStock,
        teamStatus,
        toggleTeamMemberActive,
        meuBichuEvents,
        meuBichuLinks,
        dispatchMeuBichuEvent,
        markMeuBichuDelivered,
        setMeuBichuLinkStatus,
        meuBichuTargetConnector,
        setMeuBichuTargetConnector,
        treatments,
        clinicalDocuments,
        addClinicalDocument,
        signClinicalDocument,
        documentTemplate,
        updateDocumentTemplate,
        resetDocumentTemplate,
        shareClinicalDocument,
        recordAppointmentProcedures,
        analyzeExamResults,
        canEditClinical,
        clinicalLicense,
        focusedPetId,
        focusPetInRecord,
        clearFocusedPet,
        registerTriage,
        startClinicalConsultation,
        concludeClinicalCare,
        getCareStage,
        careStages,
        addAnamnesis,
        addWeightEntry,
        addPrescription,
        addTutorFeedback,
        addExamResult,
        admitToBed,
        dischargeFromBed,
        addEvolution,
        createAppointment,
        updateAppointmentStatus,
        registerTutorAndPet,
        grantConsent,
        addClinicalNote,
        addVaccine,
        financeEntries,
        commissions,
        commissionPercents,
        addFinanceEntry,
        settleFinanceEntry,
        reopenFinanceEntry,
        payCommission,
        setCommissionPercent,
        registerSaleRevenue,
        accessGrants,
        grantAccess,
        revokeAccess,
        generateAccess,
        generatedAccounts,
        loginWithCredentials,
        individualCredentials,
        createIndividualCredential,
        setIndividualCredentialActive,
        loginUnified,
        loginAsIndividual,
        individualSession,
        loginProfiles: [...DEMO_PROFILES, ...generatedProfiles],
        allProfiles: [...DEMO_PROFILES, ...generatedProfiles],
      }}
    >
      {children}
    </AppStateContext.Provider>
  )
}

export const useAppState = () => {
  const context = useContext(AppStateContext)
  if (!context) {
    throw new Error('useAppState deve ser usado dentro de um AppStateProvider')
  }
  return context
}
