const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))
=======

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))
=======
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))
=======

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

export const DEMO_PETS: PetRecord[] = [
=======
// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`

export const DEMO_PETS: PetRecord[] = [
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))
=======
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

export const DEMO_PETS: PetRecord[] = [
  {
    id: 'pet_1',
=======

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))
=======
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))
=======

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

export const DEMO_PETS: PetRecord[] = [
=======
// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`

export const DEMO_PETS: PetRecord[] = [
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))
=======
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======import {
=======
import {
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))
=======

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))
=======
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))
=======

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

export const DEMO_PETS: PetRecord[] = [
=======
// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`

export const DEMO_PETS: PetRecord[] = [
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))
=======
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======import {
  BusinessCompany,
  DemoProfile,
  TutorContact,
  PetRecord,
  ClinicalVaccine,
  ClinicalExam,
  ClinicalNote,
  AppointmentRecord,
  CatalogProduct,
  ServiceDefinition,
  AnamnesisRecord,
  WeightEntry,
  PrescriptionRecord,
  TutorFeedback,
  TriageRecord,
  HospitalizationBed,
  HospitalizationStay,
  HospitalizationEvolution,
} from '@/types/petErp'

/** Definição da matriz de segmentos suportados pelo núcleo multi-segmento */
export const SEGMENT_MATRIX = [
  {
    id: 'clinica',
    label: 'Clínica Veterinária',
    description:
      'Agenda médica, atendimento clínico, prontuário completo, internação e indicadores veterinários.',
  },
  {
    id: 'petshop',
    label: 'Pet Shop / Casa de Ração',
    description:
      'PDV com baixa de estoque, catálogo com SKU e código de barras, encomendas e promoções. Empresas de grande porte ganham multi-loja.',
  },
  {
    id: 'banho_tosa',
    label: 'Banho & Tosa',
    description: 'Estética animal, banho, tosa higiênica e tosa da raça.',
  },
  {
    id: 'creche',
    label: 'Creche / Daycare',
    description: 'Recreação monitorada, socialização e atividades diárias.',
  },
  {
    id: 'hotel',
    label: 'Hotel / Hospedagem',
    description: 'Suítes, pernoite e hospedagem de longa permanência.',
  },
  {
    id: 'passeios',
    label: 'Passeios',
    description: 'Dog walking individual, matilha e pet sitting urbano.',
  },
] as const

/** Empresas de varejo multi-loja (Shopping Pet) — habilitam transferências e painel consolidado */
export const MULTI_STORE_RETAIL_COMPANY_IDS = ['comp_shopping'] as const

/** Verifica se a empresa ativa opera no modo multi-loja do varejo pet */
export const isMultiStoreRetail = (companyId: string) =>
  (MULTI_STORE_RETAIL_COMPANY_IDS as readonly string[]).includes(companyId)

export const DEMO_SERVICES: ServiceDefinition[] = [
  {
    id: 'banho',
    label: 'Banho',
    defaultDurationMin: 45,
    prepIntervalMin: 15,
    colorClass: {
      bg: 'bg-blue-500/15 dark:bg-blue-600/25',
      border: 'border-blue-500/50',
      text: 'text-blue-700 dark:text-blue-300',
      badge: 'bg-blue-500 text-white',
    },
  },
  {
    id: 'tosa',
    label: 'Tosa',
    defaultDurationMin: 60,
    prepIntervalMin: 15,
    colorClass: {
      bg: 'bg-rose-500/15 dark:bg-rose-600/25',
      border: 'border-rose-500/50',
      text: 'text-rose-700 dark:text-rose-300',
      badge: 'bg-rose-500 text-white',
    },
  },
  {
    id: 'banho_e_tosa',
    label: 'Banho & Tosa',
    defaultDurationMin: 90,
    prepIntervalMin: 20,
    colorClass: {
      bg: 'bg-purple-500/15 dark:bg-purple-600/25',
      border: 'border-purple-500/50',
      text: 'text-purple-700 dark:text-purple-300',
      badge: 'bg-purple-500 text-white',
    },
  },
  {
    id: 'consulta',
    label: 'Consulta Clínica',
    defaultDurationMin: 40,
    prepIntervalMin: 10,
    colorClass: {
      bg: 'bg-emerald-500/15 dark:bg-emerald-600/25',
      border: 'border-emerald-500/50',
      text: 'text-emerald-700 dark:text-emerald-300',
      badge: 'bg-emerald-500 text-white',
    },
  },
  {
    id: 'retorno',
    label: 'Retorno Médico',
    defaultDurationMin: 25,
    prepIntervalMin: 5,
    colorClass: {
      bg: 'bg-green-500/15 dark:bg-green-600/25',
      border: 'border-green-500/50',
      text: 'text-green-700 dark:text-green-300',
      badge: 'bg-green-500 text-white',
    },
  },
  {
    id: 'cirurgia',
    label: 'Cirurgia',
    defaultDurationMin: 120,
    prepIntervalMin: 30,
    colorClass: {
      bg: 'bg-red-600/15 dark:bg-red-700/25',
      border: 'border-red-500/60',
      text: 'text-red-700 dark:text-red-300',
      badge: 'bg-red-600 text-white',
    },
  },
  {
    id: 'daycare',
    label: 'Creche / Daycare',
    defaultDurationMin: 240,
    prepIntervalMin: 30,
    colorClass: {
      bg: 'bg-amber-500/15 dark:bg-amber-600/25',
      border: 'border-amber-500/50',
      text: 'text-amber-700 dark:text-amber-300',
      badge: 'bg-amber-500 text-white',
    },
  },
  {
    id: 'hospedagem',
    label: 'Hotel / Hospedagem',
    defaultDurationMin: 480,
    prepIntervalMin: 30,
    colorClass: {
      bg: 'bg-cyan-500/15 dark:bg-cyan-600/25',
      border: 'border-cyan-500/50',
      text: 'text-cyan-700 dark:text-cyan-300',
      badge: 'bg-cyan-500 text-white',
    },
  },
  {
    id: 'passeio',
    label: 'Dog Walking / Passeio',
    defaultDurationMin: 60,
    prepIntervalMin: 15,
    colorClass: {
      bg: 'bg-teal-500/15 dark:bg-teal-600/25',
      border: 'border-teal-500/50',
      text: 'text-teal-700 dark:text-teal-300',
      badge: 'bg-teal-500 text-white',
    },
  },
  {
    id: 'adestramento',
    label: 'Adestramento',
    defaultDurationMin: 60,
    prepIntervalMin: 15,
    colorClass: {
      bg: 'bg-orange-500/15 dark:bg-orange-600/25',
      border: 'border-orange-500/50',
      text: 'text-orange-700 dark:text-orange-300',
      badge: 'bg-orange-500 text-white',
    },
  },
]

export const DEMO_COMPANIES: BusinessCompany[] = [
  {
    id: 'comp_clinica',
    name: 'Hospital Veterinário São Francisco',
    kind: 'clinic',
    segmentLabel: 'Hospital e Clínica Veterinária',
    description:
      'Atendimento clínico, cirurgias, exames laboratoriais, vacinação e internação 24h.',
    services: ['consulta', 'retorno', 'cirurgia', 'banho'],
    activeSegments: ['clinica'],
    active: true,
    units: [
      {
        id: 'unit_clinica_matriz',
        name: 'Unidade Central Jardins',
        address: 'Av. Paulista, 1842 - SP',
        active: true,
      },
      {
        id: 'unit_clinica_sul',
        name: 'Unidade Sul Moema',
        address: 'Al. dos Maracatins, 450 - SP',
        active: true,
      },
    ],
  },
  {
    id: 'comp_shopping',
    name: 'Shopping Pet Paulista',
    kind: 'petshop',
    segmentLabel: 'Shopping Pet (Grande Porte Multi-loja)',
    description:
      'Rede multi-loja de varejo pet: PDV por loja, catálogo central, transferências entre lojas, encomendas e promoções.',
    services: [],
    activeSegments: ['petshop'],
    active: true,
    retailMultiStore: true,
    units: [
      {
        id: 'store_shopping_morumbi',
        name: 'Loja Morumbi',
        address: 'Av. Roque Petroni Jr, 1089 - SP',
        active: true,
      },
      {
        id: 'store_shopping_paulista',
        name: 'Loja Paulista',
        address: 'Av. Paulista, 1900 - SP',
        active: true,
      },
      {
        id: 'store_shopping_santana',
        name: 'Loja Santana',
        address: 'Rua Voluntários da Pátria, 2100 - SP',
        active: true,
      },
    ],
  },
  {
    id: 'comp_bairro',
    name: 'Casa de Ração do Zé',
    kind: 'petshop',
    segmentLabel: 'Pet Shop & Casa de Ração de Bairro',
    description:
      'Loja única de bairro: PDV simples, catálogo com código de barras, estoque único, encomendas e promoções.',
    services: [],
    activeSegments: ['petshop'],
    active: true,
    units: [
      {
        id: 'store_bairro_casa_racao',
        name: 'Sede Pompeia',
        address: 'Rua Cotoxó, 315 - SP',
        active: true,
      },
    ],
  },
  {
    id: 'comp_petshop',
    name: 'Pet Shop Boutique Amigo Fiel',
    kind: 'petshop',
    segmentLabel: 'Pet Shop & Conveciência',
    description: 'Boutique pet, rações premium, farmácia veterinária, acessórios e estética.',
    services: ['banho', 'tosa', 'banho_e_tosa'],
    activeSegments: ['petshop', 'banho_tosa'],
    active: true,
    units: [
      {
        id: 'unit_petshop_shopping',
        name: 'Loja Shopping Morumbi',
        address: 'Av. Roque Petroni Jr, 1089 - SP',
        active: true,
      },
      {
        id: 'unit_petshop_rua',
        name: 'Loja Conceito Pinheiros',
        address: 'Rua Fradique Coutinho, 720 - SP',
        active: true,
      },
    ],
  },
  {
    id: 'comp_grooming',
    name: 'Ateliê dos Bichos - Banho & Tosa',
    kind: 'grooming',
    segmentLabel: 'Centro de Estética & Tosa Especializada',
    description: 'Tosa na tesoura, tosa da raça, hidratação profunda, ozonioterapia e ofurô.',
    services: ['banho', 'tosa', 'banho_e_tosa'],
    activeSegments: ['banho_tosa'],
    active: true,
    units: [
      {
        id: 'unit_grooming_itaim',
        name: 'Sede Itaim Bibi',
        address: 'Rua Tabapuã, 1120 - SP',
        active: true,
      },
    ],
  },
  {
    id: 'comp_daycare',
    name: 'Vila dos Cães Creche & Recreação',
    kind: 'daycare',
    segmentLabel: 'Creche Pet & Daycare Educativo',
    description:
      'Enriquecimento ambiental, piscina pet, socialização monitorada e atividades diárias.',
    services: ['daycare', 'adestramento', 'banho'],
    activeSegments: ['creche', 'banho_tosa'],
    active: true,
    units: [
      {
        id: 'unit_daycare_campinas',
        name: 'Campus Recreio Verde',
        address: 'Av. Barão de Itapura, 2100 - Campinas',
        active: true,
      },
    ],
  },
  {
    id: 'comp_boarding',
    name: 'Resort & Hotel Quinta dos Peludos',
    kind: 'boarding',
    segmentLabel: 'Hotel Fazenda & Hospedagem Pet',
    description:
      'Suítes climatizadas, câmeras 24h para tutores, ampla área verde e passeios monitorados.',
    services: ['hospedagem', 'daycare', 'banho'],
    activeSegments: ['hotel', 'creche', 'banho_tosa'],
    active: true,
    units: [
      {
        id: 'unit_hotel_granja',
        name: 'Sede Granja Viana',
        address: 'Estrada da Aldeia, 500 - Cotia/SP',
        active: true,
      },
    ],
  },
  {
    id: 'comp_walking',
    name: 'Urban Pet Walkers & Passeios',
    kind: 'walking',
    segmentLabel: 'Passeios & Pet Sitter Urbano',
    description: 'Passeios individuais e em matilha, adestramento positivo e visitas pet sitter.',
    services: ['passeio', 'adestramento'],
    activeSegments: ['passeios'],
    active: true,
    units: [
      {
        id: 'unit_walking_paulista',
        name: 'Base Região Centro-Oeste',
        address: 'Rua Augusta, 1400 - SP',
        active: true,
      },
    ],
  },
]

export const DEMO_PROFILES: DemoProfile[] = [
  {
    id: 'prof_owner',
    username: 'proprietario',
    name: 'Dra. Helena Cavalcanti',
    role: 'owner',
    roleLabel: 'Proprietária Geral',
    profession: 'vet',
    licenseNumber: 'CRMV-SP 18.420',
    avatar: 'https://img.usecurling.com/ppl/thumbnail?gender=female&seed=11',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
  },
  {
    id: 'prof_manager',
    username: 'gerente',
    name: 'Carlos Alberto Prado',
    role: 'manager',
    roleLabel: 'Gerente Operacional',
    profession: 'manager',
    avatar: 'https://img.usecurling.com/ppl/thumbnail?gender=male&seed=22',
    companyId: 'comp_petshop',
    unitId: 'unit_petshop_shopping',
  },
  {
    id: 'prof_reception',
    username: 'recepcao',
    name: 'Mariana Duarte',
    role: 'reception',
    roleLabel: 'Recepção e Atendimento',
    profession: 'reception',
    avatar: 'https://img.usecurling.com/ppl/thumbnail?gender=female&seed=33',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
  },
  {
    id: 'prof_vet',
    username: 'veterinario',
    name: 'Dr. Lucas Sampaio',
    role: 'vet',
    roleLabel: 'Médico Veterinário Clínico',
    profession: 'vet',
    licenseNumber: 'CRMV-SP 32.890',
    avatar: 'https://img.usecurling.com/ppl/thumbnail?gender=male&seed=44',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
  },
  {
    id: 'prof_bather',
    username: 'banhista',
    name: 'Robson Mendes',
    role: 'bather',
    roleLabel: 'Especialista em Banho & Higiene',
    profession: 'bather',
    avatar: 'https://img.usecurling.com/ppl/thumbnail?gender=male&seed=55',
    companyId: 'comp_grooming',
    unitId: 'unit_grooming_itaim',
  },
  {
    id: 'prof_groomer',
    username: 'tosador',
    name: 'Fabiana Vasconcelos',
    role: 'groomer',
    roleLabel: 'Master Groomer & Tosa da Raça',
    profession: 'groomer',
    avatar: 'https://img.usecurling.com/ppl/thumbnail?gender=female&seed=66',
    companyId: 'comp_grooming',
    unitId: 'unit_grooming_itaim',
  },
]

export const DEMO_TUTORS: TutorContact[] = [
  {
    id: 'tut_1',
    name: 'Patrícia Alvarenga Silva',
    phone: '11 98765-4321',
    email: 'patricia.alvarenga@exemplo.com.br',
    document: '284.912.788-02',
    address: 'Rua Bela Cintra, 890, Apto 102 - Consolação, São Paulo/SP',
    consentGranted: true,
    consentScopes: ['identity', 'health', 'reminders'],
    notes: 'Cliente VIP desde 2022. Tutor prefere contato matutino via WhatsApp.',
  },
  {
    id: 'tut_2',
    name: 'Guilherme Toledo Nogueira',
    phone: '(11) 97123-8899',
    email: 'guilherme.toledo@exemplo.com.br',
    document: '194.821.348-11',
    address: 'Av. Ibirapuera, 2240 - Moema, São Paulo/SP',
    consentGranted: true,
    consentScopes: ['identity', 'health'],
    notes: 'Atenção com medicação oral do pet Thor.',
  },
  {
    id: 'tut_3',
    name: 'Juliana Beatriz Fontes',
    phone: '11 3083-7712',
    email: 'juliana.fontes@exemplo.com.br',
    document: '312.445.678-90',
    address: 'Rua dos Pinheiros, 412 - Pinheiros, São Paulo/SP',
    consentGranted: true,
    consentScopes: ['identity', 'health', 'daycare'],
    notes: 'Frequenta creche 3x por semana e banho quinzenal.',
  },
  {
    id: 'tut_4',
    name: 'Fernando Rocha Peixoto',
    phone: '(21) 3349-1078',
    email: 'fernando.rocha@exemplo.com.br',
    document: '089.771.233-45',
    address: 'Rua Harmonia, 310 - Vila Madalena, São Paulo/SP',
    consentGranted: true,
    consentScopes: ['identity'],
    notes: 'Tutor de dois gatos persas exigentes.',
  },
]

// Fase 4 (CRM): data relativa ao mês corrente para as campanhas terem alvos
// (aniversário do pet no mês, recompra de ração vencida)
const crmToday = new Date()
const isoDay = (d: Date) => d.toISOString().slice(0, 10)
const dayThisMonth = (day: number) =>
  isoDay(new Date(crmToday.getFullYear(), crmToday.getMonth(), day))
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))
=======
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))
=======

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))
=======
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))
=======

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

export const DEMO_PETS: PetRecord[] = [
=======
// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`

export const DEMO_PETS: PetRecord[] = [
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))
=======
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

// Semana corrente: agendamentos espalhados pela agenda em vez de concentrados
// num único dia — segunda-feira da semana atual como base
const mondayThisWeek = () => {
  const d = new Date(crmToday)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
const weekdayDate = (dow: number) => {
  const d = mondayThisWeek()
  d.setDate(d.getDate() + dow)
  return isoDay(d)
}
const todayISO = isoDay(crmToday)
const stampDay = (n: number, time: string) => `${daysAgo(n)} ${time}`
=======
const daysAgo = (n: number) => isoDay(new Date(crmToday.getTime() - n * 86400000))

export const DEMO_PETS: PetRecord[] = [
  {
    id: 'pet_1',
    tutorId: 'tut_1',
    name: 'Pipoca',
    species: 'canino',
    breed: 'Golden Retriever',
    gender: 'femea',
    weightKg: 28.4,
    bcs: 5,
    microchip: '981098102938475',
    coatDescription: 'Dourado longo e denso, necessita desembolo suave',
    allergies: 'Sensibilidade a frango; tosa baixa em patas',
    behaviorNotes: 'Muito dócil, adora água e secador com soprador brando',
    authorizedCompanies: ['comp_clinica', 'comp_petshop', 'comp_grooming', 'comp_daycare'],
    avatar: 'https://img.usecurling.com/p/200/200?q=golden+retriever',
    // CRM: aniversário no mês corrente + recompra de ração vencida
    birthDate: dayThisMonth(12),
    usualFoodBrand: 'Royal Canin Maxi Adulto',
    usualFoodWeightKg: 15,
    lastPurchaseDate: daysAgo(48),
  },
  {
    id: 'pet_2',
    tutorId: 'tut_2',
    name: 'Thor',
    species: 'canino',
    breed: 'Buldogue Francês',
    gender: 'macho',
    birthDate: '2022-09-18',
    weightKg: 12.8,
    bcs: 6,
    microchip: '981098103847582',
    coatDescription: 'Fawn curto com máscara preta',
    allergies: 'Dermatite atópica nas dobras nasais e patas',
    behaviorNotes: 'Braquicefálico: monitorar respiração e temperatura no banho',
    authorizedCompanies: ['comp_clinica', 'comp_grooming', 'comp_boarding'],
    avatar: 'https://img.usecurling.com/p/200/200?q=french+bulldog',
    // CRM: recompra de ração recente (não entra na campanha) e vacina prestes a vencer
    usualFoodBrand: 'Pedigree Adulto Raças Pequenas',
    usualFoodWeightKg: 3,
    lastPurchaseDate: daysAgo(10),
  },
  {
    id: 'pet_3',
    tutorId: 'tut_3',
    name: 'Mel',
    species: 'canino',
    breed: 'Spitz Alemão (Lulu da Pomerânia)',
    gender: 'femea',
    birthDate: '2023-01-25',
    weightKg: 3.2,
    bcs: 4,
    microchip: '981098104859601',
    coatDescription: 'Laranja duplo denso, tosa higiênica e tesoura',
    allergies: 'Nenhuma alergia conhecida',
    behaviorNotes: 'Ativa, vocal com outros cães grandes, muito carinhosa',
    authorizedCompanies: ['comp_petshop', 'comp_grooming', 'comp_daycare', 'comp_walking'],
    avatar: 'https://img.usecurling.com/p/200/200?q=pomeranian+dog',
    // CRM: recompra vencida + aniversário no mês corrente
    usualFoodBrand: 'Golden Fórmula Mini Adulto',
    usualFoodWeightKg: 2,
    lastPurchaseDate: daysAgo(52),
  },
  {
    id: 'pet_4',
    tutorId: 'tut_4',
    name: 'Simba',
    species: 'felino',
    breed: 'Persa Clássico',
    gender: 'macho',
    birthDate: '2020-11-05',
    weightKg: 4.8,
    bcs: 5,
    microchip: '981098105960712',
    coatDescription: 'Branco neve com olhos azuis, pelo longo',
    allergies: 'Estresse com cães e ruídos metálicos',
    behaviorNotes: 'Atendimento estritamente cat-friendly sem cães por perto',
    authorizedCompanies: ['comp_clinica', 'comp_grooming'],
    avatar: 'https://img.usecurling.com/p/200/200?q=persian+cat',
  },
]

// Fase 4 (CRM): as vacinas ganham nextDueDate relativo a "hoje" para a campanha
// "vacina vencendo" ter alvos reais — uma vencida, uma vencendo no prazo e uma em dia
const dueInDays = (n: number) => isoDay(new Date(crmToday.getTime() + n * 86400000))

export const DEMO_VACCINES: ClinicalVaccine[] = [
  {
    id: 'vac_1',
    petId: 'pet_1',
    name: 'Vacina V10 Múltipla (Vanguard HTLP 5/CV-L)',
    appliedAt: daysAgo(400),
    nextDueDate: dueInDays(-12), // vencida
    batch: 'BR-88210-A',
    veterinarian: 'Dra. Helena Cavalcanti',
    crmv: 'CRMV-SP 18.420',
  },
  {
    id: 'vac_2',
    petId: 'pet_1',
    name: 'Antirrábica Canina (Defensor)',
    appliedAt: daysAgo(400),
    nextDueDate: dueInDays(30), // vencendo no prazo da campanha
    batch: 'AR-33901-Z',
    veterinarian: 'Dra. Helena Cavalcanti',
    crmv: 'CRMV-SP 18.420',
  },
  {
    id: 'vac_3',
    petId: 'pet_2',
    name: 'Vacina V8 Múltipla',
    appliedAt: daysAgo(300),
    nextDueDate: dueInDays(65), // em dia — fora da janela
    batch: 'V8-99214',
    veterinarian: 'Dr. Lucas Sampaio',
    crmv: 'CRMV-SP 32.890',
  },
  {
    id: 'vac_4',
    petId: 'pet_3',
    name: 'Vacina V10 + Gripe Canina (Pneumodog)',
    appliedAt: daysAgo(320),
    nextDueDate: dueInDays(-40), // vencida
    batch: 'PN-44012-B',
    veterinarian: 'Dr. Lucas Sampaio',
    crmv: 'CRMV-SP 32.890',
  },
]

export const DEMO_EXAMS: ClinicalExam[] = [
  {
    id: 'ex_1',
    petId: 'pet_1',
    title: 'Hemograma Completo + Bioquímico Renal e Hepático',
    date: '2024-04-08',
    laboratory: 'Laboratório VetPat Jardins',
    resultsSummary:
      'Eritrograma e leucograma dentro dos padrões fisiológicos. Creatinina 1.1 mg/dL, ALT 42 U/L. Perfil higiênico normal.',
    status: 'normal',
  },
  {
    id: 'ex_2',
    petId: 'pet_2',
    title: 'Raspado Cutâneo e Cultura Micológica (Dobras Faciais)',
    date: '2024-08-22',
    laboratory: 'DermatoVet Diagnósticos',
    resultsSummary:
      'Presença discreta de Malassezia pachydermatis nas dobras perinasais. Ausência de ácaros demodécicos.',
    status: 'alterado',
  },
  {
    id: 'ex_3',
    petId: 'pet_4',
    title: 'Ultrassonografia Abdominal e Função Renal',
    date: '2024-05-14',
    laboratory: 'EcoVet Imagem Moema',
    resultsSummary:
      'Rins simétricos com boa diferenciação cortiço-medular. Ausência de cálculo vesicular ou cistos.',
    status: 'normal',
  },
  {
    id: 'ex_4',
    petId: 'pet_1',
    title: 'Dosagem de TSH e T4 Total (Perfil Tireoidiano)',
    date: '2025-05-10',
    laboratory: 'Laboratório VetPat Jardins',
    resultsSummary: 'Coleta realizada; aguardando processamento do laboratório parceiro.',
    status: 'pendente',
  },
  {
    id: 'ex_5',
    petId: 'pet_2',
    title: 'Citologia Ceruminal Bilateral (Orelhas)',
    date: '2025-05-10',
    laboratory: 'Intern — Microscopia clínica',
    resultsSummary: 'Malassezia 3+ em ambos os canais. Realizada coleta antes da medicação tópica.',
    status: 'alterado',
  },
]

export const DEMO_NOTES: ClinicalNote[] = [
  {
    id: 'note_1',
    petId: 'pet_1',
    authorName: 'Dra. Helena Cavalcanti',
    authorRole: 'Médica Veterinária',
    authorLicense: 'CRMV-SP 18.420',
    date: '2024-04-10',
    title: 'Consulta Anual de Rotina e Check-up Vacinal',
    body: 'Paciente em excelente estado nutricional (BCS 5/9). Ausculta cardiopulmonar límpida, sem sopros. Dentição limpa, linfonodos reativos ausentes. Aplicadas V10 e Antirrábica.',
    category: 'exame_fisico',
  },
  {
    id: 'note_2',
    petId: 'pet_2',
    authorName: 'Dr. Lucas Sampaio',
    authorRole: 'Médico Veterinário',
    authorLicense: 'CRMV-SP 32.890',
    date: '2024-08-22',
    title: 'Manejo Dermatológico e Limpeza de Dobras',
    body: 'Prescrito xampu de clorexidina 3% com miconazol para banhos semanais durante 21 dias. Orientado tutor quanto a secagem rigorosa das rugas nasais.',
    category: 'prescricao',
  },
  {
    id: 'note_3',
    petId: 'pet_3',
    authorName: 'Fabiana Vasconcelos',
    authorRole: 'Master Groomer',
    date: '2024-10-02',
    title: 'Boletim de Estética e Comportamento',
    body: 'Realizada tosa bebê na tesoura e hidratação com óleo de argan. Pet tolerou bem escovação dental e corte de unhas.',
    category: 'rotina',
  },
]

/* ------------------------------------------------------------------ */
/* Massa clínica do Hospital Veterinário São Francisco                */
/* ------------------------------------------------------------------ */

export const DEMO_ANAMNESIS: AnamnesisRecord[] = [
  {
    id: 'ana_1',
    petId: 'pet_2',
    appointmentId: 'apt_102',
    authorName: 'Dr. Lucas Sampaio',
    date: '2025-05-10',
    chiefComplaint: 'Otitis bilateral com prurido intenso e secreção amarelada há 5 dias.',
    appetite: 'normal',
    waterIntake: 'normal',
    vomiting: false,
    diarrhea: false,
    lethargy: false,
    medicationsInUse: 'Nenhum em uso atualmente',
    environmentNotes:
      'Vive em apartamento, saídas para passeio 2x ao dia. Banho quinzenal em pet shop.',
  },
]

export const DEMO_WEIGHTS: WeightEntry[] = [
  {
    id: 'wei_1',
    petId: 'pet_1',
    date: '2024-04-10',
    weightKg: 29.6,
    bcs: 6,
    authorName: 'Dra. Helena Cavalcanti',
  },
  {
    id: 'wei_2',
    petId: 'pet_1',
    date: '2024-10-05',
    weightKg: 28.9,
    bcs: 5,
    authorName: 'Dr. Lucas Sampaio',
  },
  {
    id: 'wei_3',
    petId: 'pet_2',
    date: '2024-09-15',
    weightKg: 13.4,
    bcs: 7,
    authorName: 'Dra. Helena Cavalcanti',
  },
  {
    id: 'wei_4',
    petId: 'pet_2',
    date: '2025-02-20',
    weightKg: 13.0,
    bcs: 6,
    authorName: 'Dr. Lucas Sampaio',
  },
  {
    id: 'wei_5',
    petId: 'pet_3',
    date: '2024-10-02',
    weightKg: 3.1,
    bcs: 4,
    authorName: 'Dra. Helena Cavalcanti',
  },
  {
    id: 'wei_6',
    petId: 'pet_4',
    date: '2024-05-14',
    weightKg: 5.0,
    bcs: 5,
    authorName: 'Dra. Helena Cavalcanti',
  },
]

export const DEMO_PRESCRIPTIONS: PrescriptionRecord[] = [
  {
    id: 'pre_1',
    petId: 'pet_2',
    appointmentId: 'apt_102',
    authorName: 'Dr. Lucas Sampaio',
    authorLicense: 'CRMV-SP 32.890',
    date: '2025-05-10',
    kind: 'medicamento',
    medication: 'Gentamicina + Betametasona + Clotrimazol (Otomax)',
    dose: '4 gotas',
    frequency: '12/12h',
    durationDays: 14,
    instructions: 'Aplicar no canal auditivo após limpeza com clorexidina diluída.',
  },
  {
    id: 'pre_2',
    petId: 'pet_2',
    authorName: 'Dra. Helena Cavalcanti',
    authorLicense: 'CRMV-SP 18.420',
    date: '2024-08-22',
    kind: 'medicamento',
    medication: 'Xampu de clorexidina 3% com miconazol',
    dose: 'Banho completo',
    frequency: '2x por semana',
    durationDays: 21,
    instructions: 'Deixar espuma em contato por 10 minutos antes do enxágue.',
  },
]

export const DEMO_FEEDBACKS: TutorFeedback[] = [
  {
    id: 'fb_1',
    petId: 'pet_2',
    appointmentId: 'apt_102',
    date: '2025-05-10',
    authorName: 'Dr. Lucas Sampaio',
    summary:
      'Otitis bilateral em tratamento. Melhora esperada entre 7 e 10 dias com a medicação prescrita.',
    homeCareInstructions:
      'Manter as orelhas secas, aplicar 4 gotas 12/12h e evitar contato com água (proteger com algodão ao banho).',
    returnWarning: 'Retorno em 14 dias para reavaliação citológica ou em caso de piora do prurido.',
    acknowledged: true,
  },
]

export const DEMO_TRIAGES: TriageRecord[] = [
  {
    id: 'tri_1',
    appointmentId: 'apt_102',
    petId: 'pet_2',
    triageAt: '2025-05-10 10:05',
    temperatureC: 38.9,
    heartRateBpm: 128,
    respiratoryRateBpm: 32,
    capillaryRefillTime: '< 2 segundos',
    mucousMembranes: 'rosadas',
    painScore: 3,
    chiefComplaint: 'Prurido e dor à palpação das orelhas, abanando a cabeça constantemente.',
    priority: 'urgente',
    performedBy: 'Mariana Duarte',
  },
  {
    id: 'tri_2',
    appointmentId: 'apt_101',
    petId: 'pet_1',
    triageAt: '2025-05-10 09:05',
    temperatureC: 38.4,
    heartRateBpm: 96,
    respiratoryRateBpm: 24,
    capillaryRefillTime: '< 2 segundos',
    mucousMembranes: 'rosadas',
    painScore: 0,
    chiefComplaint: 'Consulta de rotina preventiva, sem queixas ativas do tutor.',
    priority: 'eletivo',
    performedBy: 'Mariana Duarte',
  },
]

export const DEMO_BEDS: HospitalizationBed[] = [
  {
    id: 'bed_1',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
    code: 'L-01',
    kind: 'canino',
  },
  {
    id: 'bed_2',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
    code: 'L-02',
    kind: 'canino',
  },
  {
    id: 'bed_3',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
    code: 'F-01',
    kind: 'felino',
  },
  {
    id: 'bed_4',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
    code: 'F-02',
    kind: 'felino',
  },
  {
    id: 'bed_5',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
    code: 'ISO-01',
    kind: 'isolamento',
  },
  {
    id: 'bed_6',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
    code: 'UTI-01',
    kind: 'uti',
  },
]

export const DEMO_STAYS: HospitalizationStay[] = [
  {
    id: 'stay_1',
    bedId: 'bed_1',
    petId: 'pet_1',
    petName: 'Pipoca',
    tutorName: 'Patrícia Alvarenga Silva',
    admittedAt: '2025-05-10 08:30',
    reason: 'Pós-operatório de cirurgia abdominal (exploratória por ingestão de corpo estranho).',
    therapeuticPlan:
      'Fluidoterapia Ringer Lactato 10 ml/kg/h, tramadol 2 mg/kg IV 8/8h, enrofloxacina 5 mg/kg SC 24/24h. Jejum liberado gradualmente conforme aceitação.',
    status: 'internado',
  },
  {
    id: 'stay_2',
    bedId: 'bed_3',
    petId: 'pet_4',
    petName: 'Simba',
    tutorName: 'Fernando Rocha Peixoto',
    admittedAt: '2025-05-09 19:10',
    reason:
      'Obstrução urinária por cristais (crise de Urolitíase felina) — desobstrução realizada.',
    therapeuticPlan:
      'Cateter vesical de demora por 48h, fluidoterapia cristaloide 5 ml/kg/h, dieta estruvite dissolvente e monitorização de débito urinário por turno.',
    status: 'internado',
  },
]

export const DEMO_EVOLUTIONS: HospitalizationEvolution[] = [
  {
    id: 'evo_1',
    stayId: 'stay_1',
    shift: 'manha',
    recordedAt: '2025-05-10 07:40',
    authorName: 'Dra. Helena Cavalcanti',
    observation:
      'Paciente alerta, mucosas rosadas, dor controlada (Escala Glasgow 3/10). Aceitou água sem vômitos.',
    appetite: true,
    hydration: true,
    medicationsGiven: true,
  },
  {
    id: 'evo_2',
    stayId: 'stay_1',
    shift: 'noite',
    recordedAt: '2025-05-10 01:15',
    authorName: 'Dr. Lucas Sampaio',
    observation:
      'Deitado em decúbito esternal, sem sinais de dor à palpação abdominal. Bolso urinário pequeno e vazio.',
    appetite: false,
    hydration: true,
    medicationsGiven: true,
  },
  {
    id: 'evo_3',
    stayId: 'stay_2',
    shift: 'manha',
    recordedAt: '2025-05-10 08:00',
    authorName: 'Dra. Helena Cavalcanti',
    observation:
      'Cateter pérvio, produção urinária 2 ml/kg/h (adequada). Paciente estressado, manejo cat-friendly mantido.',
    appetite: true,
    hydration: true,
    medicationsGiven: true,
  },
]

export const DEMO_APPOINTMENTS: AppointmentRecord[] = [
  {
    id: 'apt_101',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
    tutorId: 'tut_1',
    tutorName: 'Patrícia Alvarenga Silva',
    tutorPhone: '(11) 98765-4321',
    petId: 'pet_1',
    petName: 'Pipoca',
    service: 'consulta',
    serviceLabel: 'Consulta Clínica',
    staffId: 'prof_vet',
    staffName: 'Dr. Lucas Sampaio',
    date: '2025-05-10',
    timeSlot: '09:10',
    durationMinutes: 40,
    status: 'confirmed',
    notes: 'Revisão semestral preventiva e aferição de peso.',
    price: 220,
    historyLog: ['2025-05-01 10:00 - Agendado pela recepção'],
  },
  {
    id: 'apt_102',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
    tutorId: 'tut_2',
    tutorName: 'Guilherme Toledo Nogueira',
    tutorPhone: '(11) 97123-8899',
    petId: 'pet_2',
    petName: 'Thor',
    service: 'consulta',
    serviceLabel: 'Consulta Clínica',
    staffId: 'prof_vet',
    staffName: 'Dr. Lucas Sampaio',
    date: '2025-05-10',
    timeSlot: '10:00',
    durationMinutes: 40,
    status: 'in_progress',
    notes: 'Avaliação de otite bilateral e secreção ocular.',
    price: 220,
    historyLog: [
      '2025-05-02 14:10 - Agendado',
      '2025-05-10 10:02 - Atendimento iniciado pelo Dr. Lucas Sampaio',
    ],
  },
  {
    id: 'apt_103',
    companyId: 'comp_grooming',
    unitId: 'unit_grooming_itaim',
    tutorId: 'tut_1',
    tutorName: 'Patrícia Alvarenga Silva',
    tutorPhone: '(11) 98765-4321',
    petId: 'pet_1',
    petName: 'Pipoca',
    service: 'banho',
    serviceLabel: 'Banho',
    staffId: 'prof_bather',
    staffName: 'Robson Mendes',
    date: '2025-05-10',
    timeSlot: '11:00',
    durationMinutes: 60,
    status: 'confirmed',
    notes: 'Shampoo neutro hipoalergênico e desembolo de orelhas.',
    price: 130,
    historyLog: ['2025-05-03 09:30 - Agendamento confirmado'],
  },
  {
    id: 'apt_104',
    companyId: 'comp_grooming',
    unitId: 'unit_grooming_itaim',
    tutorId: 'tut_3',
    tutorName: 'Juliana Beatriz Fontes',
    tutorPhone: '(11) 99887-2233',
    petId: 'pet_3',
    petName: 'Mel',
    service: 'banho_e_tosa',
    serviceLabel: 'Banho & Tosa',
    staffId: 'prof_groomer',
    staffName: 'Fabiana Vasconcelos',
    date: '2025-05-10',
    timeSlot: '14:00',
    durationMinutes: 90,
    status: 'confirmed',
    notes: 'Tosa na tesoura estilo Spitz e tosa higiênica.',
    price: 190,
    historyLog: ['2025-05-04 11:20 - Agendamento criado'],
  },
  {
    id: 'apt_105',
    companyId: 'comp_petshop',
    unitId: 'unit_petshop_shopping',
    tutorId: 'tut_4',
    tutorName: 'Fernando Rocha Peixoto',
    tutorPhone: '(11) 98221-5544',
    petId: 'pet_4',
    petName: 'Simba',
    service: 'tosa',
    serviceLabel: 'Tosa',
    staffId: 'prof_groomer',
    staffName: 'Fabiana Vasconcelos',
    date: '2025-05-10',
    timeSlot: '16:00',
    durationMinutes: 60,
    status: 'completed',
    notes: 'Tosa higiênica felina e escovação profunda.',
    price: 150,
    historyLog: [
      '2025-05-04 16:00 - Criado',
      '2025-05-10 16:05 - Iniciado',
      '2025-05-10 17:02 - Concluído com sucesso',
    ],
  },
  {
    id: 'apt_106',
    companyId: 'comp_daycare',
    unitId: 'unit_daycare_campinas',
    tutorId: 'tut_3',
    tutorName: 'Juliana Beatriz Fontes',
    tutorPhone: '(11) 99887-2233',
    petId: 'pet_3',
    petName: 'Mel',
    service: 'daycare',
    serviceLabel: 'Creche / Daycare',
    staffId: 'prof_manager',
    staffName: 'Carlos Alberto Prado',
    date: '2025-05-10',
    timeSlot: '08:00',
    durationMinutes: 480,
    status: 'in_progress',
    notes: 'Check-in creche diária, lanche da tarde fornecido pelo tutor.',
    price: 110,
    historyLog: ['2025-05-10 08:15 - Entrada confirmada na creche'],
  },
  {
    id: 'apt_107',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
    tutorId: 'tut_3',
    tutorName: 'Juliana Beatriz Fontes',
    tutorPhone: '(11) 99887-2233',
    petId: 'pet_3',
    petName: 'Mel',
    service: 'retorno',
    serviceLabel: 'Retorno Médico',
    staffId: 'prof_vet',
    staffName: 'Dr. Lucas Sampaio',
    date: '2025-05-10',
    timeSlot: '11:00',
    durationMinutes: 25,
    status: 'confirmed',
    notes: 'Reavaliação de peso e ajuste de dieta (BCS 4/9 — abaixo do ideal).',
    price: 120,
    historyLog: ['2025-05-05 09:00 - Retorno agendado após consulta prévia'],
  },
  {
    id: 'apt_108',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
    tutorId: 'tut_4',
    tutorName: 'Fernando Rocha Peixoto',
    tutorPhone: '(11) 98221-5544',
    petId: 'pet_4',
    petName: 'Simba',
    service: 'cirurgia',
    serviceLabel: 'Cirurgia',
    staffId: 'prof_owner',
    staffName: 'Dra. Helena Cavalcanti',
    date: '2025-05-10',
    timeSlot: '14:00',
    durationMinutes: 120,
    status: 'confirmed',
    notes: 'Cirurgia de correção de obstrução urinária (uretrostomia perineal). NPO 8h antes.',
    price: 3200,
    historyLog: [
      '2025-05-06 11:00 - Cirurgia agendada pela recepção',
      '2025-05-08 15:00 - Exames pré-operatórios liberados',
    ],
  },
]

export const DEMO_PRODUCTS: CatalogProduct[] = [
  {
    id: 'prod_1',
    sku: 'RAC-PREM-15KG',
    name: 'Ração Super Premium Cães Adultos Raças Grandes 15kg',
    category: 'Alimentos',
    brand: 'NutriPet Prime',
    price: 389.9,
    costPrice: 245.0,
    stock: 42,
    minStock: 10,
    unit: 'UN',
    companyId: 'comp_petshop',
  },
  {
    id: 'prod_2',
    sku: 'ANTIP-BRAV-20KG',
    name: 'Antipulgas e Carrapatos Comprimido Mastigável 10-20kg',
    category: 'Medicamentos',
    brand: 'BravGuard',
    price: 249.0,
    costPrice: 168.0,
    stock: 28,
    minStock: 8,
    unit: 'CX',
    companyId: 'comp_petshop',
  },
  {
    id: 'prod_3',
    sku: 'SHAMP-CLOR-500ML',
    name: 'Shampoo Dermatológico Clorexidina 3% 500ml',
    category: 'Higiene & Estética',
    brand: 'DermoVet Care',
    price: 89.5,
    costPrice: 48.0,
    stock: 19,
    minStock: 5,
    unit: 'FR',
    companyId: 'comp_grooming',
  },
  {
    id: 'prod_4',
    sku: 'PETISCO-DENT-200G',
    name: 'Petisco Mastigável Limpeza Dental para Cães 200g',
    category: 'Petiscos',
    brand: 'DentalBite',
    price: 34.9,
    costPrice: 18.0,
    stock: 65,
    minStock: 15,
    unit: 'PCT',
    companyId: 'comp_petshop',
  },
  {
    id: 'prod_5',
    sku: 'AREIA-BIOD-4KG',
    name: 'Areia Higiênica Biodegradável Grãos Finos 4kg',
    category: 'Gatos',
    brand: 'BioGato Natural',
    price: 59.9,
    costPrice: 32.0,
    stock: 35,
    minStock: 10,
    unit: 'SC',
    companyId: 'comp_petshop',
  },
  {
    id: 'prod_6',
    sku: 'GUIA-AMORTEC-1M5',
    name: 'Guia com Amortecedor e Mosquetão de Segurança 1,5m',
    category: 'Acessórios',
    brand: 'UrbanLeash',
    price: 119.0,
    costPrice: 55.0,
    stock: 14,
    minStock: 4,
    unit: 'UN',
    companyId: 'comp_walking',
  },
]
