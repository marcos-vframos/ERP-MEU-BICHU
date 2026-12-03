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

/** Prescrição medicamentosa assinada por médico veterinário */
export interface PrescriptionRecord {
  id: string
  petId: string
  appointmentId?: string
  authorName: string
  authorLicense: string
  date: string
  medication: string
  dose: string
  frequency: string
  durationDays: number
  instructions: string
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
