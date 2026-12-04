export type BusinessKind = 'clinic' | 'petshop' | 'grooming' | 'daycare' | 'boarding' | 'walking'

/**
 * Matriz de módulos por segmento: cada empresa declara quais segmentos opera.
 * Uma empresa pode ter vários (ou todos) ativos ao mesmo tempo — a navegação e
 * os indicadores da Área de Trabalho reagem a esta lista.
 */
export type BusinessSegment = 'clinica' | 'petshop' | 'banho_tosa' | 'creche' | 'hotel' | 'passeios'

export interface SegmentDefinition {
  id: BusinessSegment
  label: string
  description: string
}

export type ServiceType =
  | 'banho'
  | 'tosa'
  | 'banho_e_tosa'
  | 'consulta'
  | 'retorno'
  | 'cirurgia'
  | 'daycare'
  | 'hospedagem'
  | 'passeio'
  | 'adestramento'

export type AppointmentStatus =
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'no_show'
  | 'rescheduled'

export type ProfessionalRole =
  | 'owner'
  | 'manager'
  | 'reception'
  | 'vet'
  | 'bather'
  | 'groomer'
  | 'trainer'
  | 'monitor'
  | 'walker'

export interface BusinessUnit {
  id: string
  name: string
  address: string
  active: boolean
}

export interface BusinessCompany {
  id: string
  name: string
  kind: BusinessKind
  segmentLabel: string
  services: ServiceType[]
  units: BusinessUnit[]
  /** Segmentos ativos na matriz de módulos — controla navegação e indicadores */
  activeSegments: BusinessSegment[]
  active: boolean
  description: string
}

export interface DemoProfile {
  id: string
  username: string
  name: string
  role: ProfessionalRole
  roleLabel: string
  profession: string
  licenseNumber?: string
  avatar: string
  companyId: string
  unitId: string
}

export interface TutorContact {
  id: string
  name: string
  phone: string
  email: string
  document: string
  address: string
  consentGranted: boolean
  consentScopes: string[]
  notes?: string
}

export interface PetRecord {
  id: string
  tutorId: string
  name: string
  species: 'canino' | 'felino' | 'outro'
  breed: string
  gender: 'macho' | 'femea'
  birthDate: string
  weightKg: number
  bcs: number // Body Condition Score 1-9
  microchip?: string
  coatDescription: string
  allergies?: string
  behaviorNotes?: string
  authorizedCompanies: string[]
  avatar: string
}

export interface ClinicalVaccine {
  id: string
  petId: string
  name: string
  appliedAt: string
  nextDueDate: string
  batch: string
  veterinarian: string
  crmv: string
}

export interface ClinicalExam {
  id: string
  petId: string
  title: string
  date: string
  laboratory: string
  resultsSummary: string
  status: 'normal' | 'alterado' | 'pendente'
  /** Resultados estruturados "parâmetro: valor" para a análise regrada */
  measuredParams?: ExamParameterResult[]
}

/** Um parâmetro medido em um exame */
export interface ExamParameterResult {
  parameter: string
  value: number
}

export interface ClinicalNote {
  id: string
  petId: string
  /** Vínculo opcional com a consulta que gerou o registro (trilha operacional) */
  appointmentId?: string
  authorName: string
  authorRole: string
  authorLicense?: string
  date: string
  title: string
  body: string
  category: 'anamnese' | 'exame_fisico' | 'prescricao' | 'evolucao' | 'rotina'
}

/** Amostragem estruturada de anamnese clínica */
export interface AnamnesisRecord {
  id: string
  petId: string
  appointmentId?: string
  authorName: string
  date: string
  chiefComplaint: string
  appetite: 'normal' | 'reduzido' | 'ausente' | 'aumentado'
  waterIntake: 'normal' | 'aumentado' | 'reduzido'
  vomiting: boolean
  diarrhea: boolean
  lethargy: boolean
  medicationsInUse: string
  environmentNotes: string
}

/** Evolução de peso e BCS no tempo */
export interface WeightEntry {
  id: string
  petId: string
  date: string
  weightKg: number
  bcs: number
  authorName: string
}

/** Tipo da prescrição: medicamentosa ou plano de tratamento */
export type PrescriptionKind = 'medicamento' | 'tratamento'

/** Prescrição assinada por médico veterinário (medicamento ou tratamento) */
export interface PrescriptionRecord {
  id: string
  petId: string
  appointmentId?: string
  authorName: string
  authorLicense: string
  date: string
  kind: PrescriptionKind
  medication: string
  dose: string
  frequency: string
  durationDays: number
  instructions: string
  /** Exclusivo do tipo "tratamento": sessões e periodicidade */
  treatmentSessions?: number
  treatmentPeriodicity?: string
  /** Item do estoque consumido (baixa automática) */
  stockItemId?: string
  stockQuantity?: number
}

/** Devolutiva ao tutor (comunicação de alta/consulta) */
export interface TutorFeedback {
  id: string
  petId: string
  appointmentId?: string
  date: string
  authorName: string
  summary: string
  homeCareInstructions: string
  returnWarning: string
  acknowledged: boolean
}

/** Triagem clínica: sinais vitais + queixa principal, antes da consulta */
export interface TriageRecord {
  id: string
  appointmentId: string
  petId: string
  triageAt: string
  temperatureC: number
  heartRateBpm: number
  respiratoryRateBpm: number
  capillaryRefillTime: string
  mucousMembranes: 'rosadas' | 'pálidas' | 'cianóticas' | 'ictéricas'
  painScore: number // 0-10
  chiefComplaint: string
  priority: 'emergencia' | 'urgente' | 'eletivo'
  performedBy: string
}

/** Etapas do fluxo de atendimento clínico */
export type ClinicalCareStage = 'fila' | 'triagem' | 'consulta' | 'alta' | 'reinternacao'

/** Alta ou reinternação de um atendimento clínico */
export interface ClinicalDischarge {
  id: string
  appointmentId: string
  petId: string
  stage: 'alta' | 'reinternacao'
  decidedAt: string
  decidedBy: string
  reason: string
}

/** Leito de internação veterinária */
export interface HospitalizationBed {
  id: string
  companyId: string
  unitId: string
  code: string
  kind: 'canino' | 'felino' | 'isolamento' | 'uti'
}

export type ShiftPeriod = 'manha' | 'tarde' | 'noite'

/** Registro de internação de um paciente em um leito */
export interface HospitalizationStay {
  id: string
  bedId: string
  petId: string
  petName: string
  tutorName: string
  admittedAt: string
  reason: string
  therapeuticPlan: string
  status: 'internado' | 'alta_concedida'
}

/** Evolução por turno (manhã/tarde/noite) dentro da internação */
export interface HospitalizationEvolution {
  id: string
  stayId: string
  shift: ShiftPeriod
  recordedAt: string
  authorName: string
  observation: string
  appetite: boolean
  hydration: boolean
  medicationsGiven: boolean
}

export interface AppointmentRecord {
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
  staffId: string
  staffName: string
  date: string // YYYY-MM-DD
  timeSlot: string // HH:mm
  durationMinutes: number
  status: AppointmentStatus
  notes: string
  price: number
  historyLog?: string[]
}

export interface CatalogProduct {
  id: string
  sku: string
  name: string
  category: string
  brand: string
  price: number
  costPrice: number
  stock: number
  minStock: number
  unit: string
  companyId: string
}

export interface ServiceDefinition {
  id: ServiceType
  label: string
  defaultDurationMin: number
  prepIntervalMin: number
  colorClass: {
    bg: string
    border: string
    text: string
    badge: string
  }
}

/* ------------------------------------------------------------------ */
/* Controle de estoque (módulo clínica)                                */
/* ------------------------------------------------------------------ */

export type StockItemKind = 'medicamento' | 'vacina' | 'insumo' | 'racao'

/** Item de estoque com lote e validade — saldo consumido por aplicação/prescrição */
export interface StockItem {
  id: string
  companyId: string
  unitId?: string
  kind: StockItemKind
  sku: string
  name: string
  batch: string
  expiryDate: string // YYYY-MM-DD
  quantity: number
  minQuantity: number
  unit: string
}

/* ------------------------------------------------------------------ */
/* Gerenciamento de equipe (módulo clínica)                            */
/* ------------------------------------------------------------------ */

/** Extensão de equipe: situação local (leitura + toggle, sem edição complexa) */
export interface TeamMemberStatus {
  profileId: string
  active: boolean
}

/* ------------------------------------------------------------------ */
/* Canal Meu Bichu: vínculos e despacho de eventos (camada simulada)   */
/* ------------------------------------------------------------------ */

/** Áreas de destino organizadas como no app Meu Bichu (Saúde Assistida + Prontuário) */
export type MeuBichuArea =
  | 'consultas'
  | 'vacinas'
  | 'medicacoes'
  | 'tratamentos'
  | 'peso'
  | 'exames'

export type MeuBichuEventKind =
  | 'vacina_aplicada'
  | 'prescricao_medicamento'
  | 'prescricao_tratamento'
  | 'consulta_concluida'
  | 'peso_registrado'
  | 'exame_lancado'
  | 'lembrete_retorno'

export type MeuBichuLinkStatus = 'vinculado' | 'pendente'

/** Vínculo entre a empresa (estabelecimento) e o tutor no app Meu Bichu */
export interface MeuBichuLink {
  id: string
  companyId: string
  tutorId: string
  status: MeuBichuLinkStatus
  linkedAt: string
}

/** Evento despachado para uma área de destino do app do tutor */
export interface MeuBichuEvent {
  id: string
  companyId: string
  petId: string
  tutorId: string
  date: string // YYYY-MM-DD HH:mm
  kind: MeuBichuEventKind
  kindLabel: string
  area: MeuBichuArea
  summary: string
  status: 'pending' | 'delivered'
}

/** Situação da equipe por membro (toggle local de sessão demo) */
export type TeamMemberStatusMap = Record<string, boolean>

/** Contexto opcional de despacho, por tipo de evento (resumo legível) */
export interface MeuBichuEventContext {
  companyName?: string
  petName?: string
  vaccineName?: string
  batch?: string
  nextDueDate?: string
  medication?: string
  dose?: string
  frequency?: string
  durationDays?: number
  treatmentName?: string
  sessions?: number
  periodicity?: string
  nextSessionDate?: string | null
  reason?: string
  newDate?: string
  newTime?: string
  weightKg?: number
  bcs?: number
  examTitle?: string
  outOfRangeCount?: number
  outOfRangeLines?: string
}

/** Tratamento receitado (sessões, periodicidade) — cai na área Tratamentos */
export interface TreatmentRecord {
  id: string
  petId: string
  appointmentId?: string
  authorName: string
  authorLicense: string
  date: string
  name: string
  sessions: number
  periodicity: string
  notes: string
}

/* ------------------------------------------------------------------ */
/* Leitura de exames: faixas de referência por parâmetro               */
/* ------------------------------------------------------------------ */

/** Faixa típica de um parâmetro laboratorial por espécie */
export interface ReferenceRange {
  parameter: string // nome canônico (comparação sem acento/caixa)
  species: 'canino' | 'felino'
  unit: string
  min: number
  max: number
}

/** Resultado de um parâmetro após a análise regrada */
export interface ExamLineAnalysis {
  parameter: string
  value: number
  unit: string
  status: 'dentro' | 'acima' | 'abaixo' | 'critico' | 'desconhecido'
  reference?: ReferenceRange
  /** Discrepância vs exame anterior do mesmo pet/parâmetro */
  deltaFromPrevious?: {
    previousValue: number
    previousDate: string
    changePercent: number
  }
}
