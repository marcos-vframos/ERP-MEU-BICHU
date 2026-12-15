import type { DemoProfile } from './petErp'

/* ------------------------------------------------------------------ */
/* Fase 5 — RH essencial: ponto, escala de plantão e banco de horas    */
/* (folha de pagamento fora do escopo — decisão registrada)            */
/* ------------------------------------------------------------------ */

/** Turnos disponíveis na grade de escala semanal */
export type ShiftKind = 'manha' | 'tarde' | 'noite'

export const SHIFT_LABELS: Record<ShiftKind, string> = {
  manha: 'Manhã (08–12)',
  tarde: 'Tarde (12–17)',
  noite: 'Noite (17–21)',
}

/** Horas previstas por turno atribuído na escala */
export const SHIFT_HOURS: Record<ShiftKind, number> = {
  manha: 4,
  tarde: 5,
  noite: 4,
}

/** Dias da semana da escala (Seg–Sáb) */
export const SHIFT_WEEKDAYS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab'] as const
export type ShiftWeekday = (typeof SHIFT_WEEKDAYS)[number]

export const WEEKDAY_LABELS: Record<ShiftWeekday, string> = {
  seg: 'Seg',
  ter: 'Ter',
  qua: 'Qua',
  qui: 'Qui',
  sex: 'Sex',
  sab: 'Sáb',
}

/** Registro de ponto de um dia (entrada e saída em HH:mm) */
export interface TimeClockEntry {
  id: string
  companyId: string
  profileId: string
  date: string // YYYY-MM-DD
  clockIn: string // HH:mm
  clockOut: string // HH:mm
  /** Observação livre do dia (atestado, falta, hora extra…) */
  note?: string
}

/** Atribuição semanal: membro da equipe + dia + turno */
export interface ShiftAssignment {
  id: string
  companyId: string
  profileId: string
  weekday: ShiftWeekday
  shift: ShiftKind
}

/** Linha do banco de horas (derivada do ponto vs. jornada prevista) */
export interface HourBankLine {
  profileId: string
  profileName: string
  /** Minutos trabalhados registrados no ponto */
  workedMinutes: number
  /** Minutos previstos pela escala da semana (jornada padrão quando sem escala) */
  expectedMinutes: number
  /** Saldo em minutos (positivo = crédito, negativo = débito) */
  balanceMinutes: number
}

/** Jornada padrão quando o membro não tem escala atribuída (minutos/dia) */
export const STANDARD_DAY_MINUTES = 480

export const formatMinutes = (minutes: number): string => {
  const sign = minutes < 0 ? '-' : ''
  const abs = Math.abs(minutes)
  const h = Math.floor(abs / 60)
  const m = abs % 60
  return `${sign}${h}h${String(m).padStart(2, '0')}`
}

/** Turnos default sugeridos a partir da role da equipe (núcleo comum) */
export const defaultShiftsForRole = (role: DemoProfile['role']): ShiftKind[] => {
  if (role === 'vet') return ['manha', 'tarde']
  if (role === 'groomer' || role === 'bather') return ['manha', 'tarde']
  return ['manha']
}
