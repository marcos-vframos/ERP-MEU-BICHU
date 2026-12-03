export type BusinessKind = 'clinic' | 'petshop' | 'grooming' | 'daycare' | 'boarding' | 'walking'

export type ServiceType =
  | 'banho'
  | 'tosa'
  | 'banho_e_tosa'
  | 'consulta'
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
  authorName: string
  authorRole: string
  authorLicense?: string
  date: string
  title: string
  body: string
  category: 'anamnese' | 'exame_fisico' | 'prescricao' | 'evolucao' | 'rotina'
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
