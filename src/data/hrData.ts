import type { TimeClockEntry, ShiftAssignment, ShiftKind, ShiftWeekday } from '@/types/hr'
import type { DemoProfile } from '@/types/petErp'

/** Empresa clínica demo (referência dos registros de RH) */
const CLINIC_COMPANY_ID = 'comp_clinica'
const PETSHOP_COMPANY_ID = 'comp_petshop'

const iso = (daysFromNow: number) => {
  const d = new Date()
  d.setDate(d.getDate() + daysFromNow)
  return d.toISOString().slice(0, 10)
}

/** Hoje (data-base do ponto do dia) */
export const HR_TODAY = iso(0)

/* ------------------------------------------------------------------ */
/* Ponto: últimos 7 dias da equipe clínica + loja boutique             */
/* ------------------------------------------------------------------ */

const rawClock: Array<{
  id: string
  companyId: string
  profileId: string
  dayOffset: number
  clockIn: string
  clockOut: string
  note?: string
}> = [
  // Hoje — equipe da clínica
  {
    id: 'tc_1',
    companyId: CLINIC_COMPANY_ID,
    profileId: 'prof_vet',
    dayOffset: 0,
    clockIn: '08:02',
    clockOut: '17:10',
  },
  {
    id: 'tc_2',
    companyId: CLINIC_COMPANY_ID,
    profileId: 'prof_reception',
    dayOffset: 0,
    clockIn: '08:00',
    clockOut: '16:55',
  },
  {
    id: 'tc_3',
    companyId: CLINIC_COMPANY_ID,
    profileId: 'prof_owner',
    dayOffset: 0,
    clockIn: '09:15',
    clockOut: '18:30',
    note: 'Cirurgia das 14h — entrada posterior',
  },
  // Ontem
  {
    id: 'tc_4',
    companyId: CLINIC_COMPANY_ID,
    profileId: 'prof_vet',
    dayOffset: -1,
    clockIn: '07:55',
    clockOut: '18:05',
    note: 'Hora extra: internação 24h',
  },
  {
    id: 'tc_5',
    companyId: CLINIC_COMPANY_ID,
    profileId: 'prof_reception',
    dayOffset: -1,
    clockIn: '08:03',
    clockOut: '17:00',
  },
  // Dois dias atrás
  {
    id: 'tc_6',
    companyId: CLINIC_COMPANY_ID,
    profileId: 'prof_vet',
    dayOffset: -2,
    clockIn: '08:05',
    clockOut: '16:00',
  },
  {
    id: 'tc_7',
    companyId: CLINIC_COMPANY_ID,
    profileId: 'prof_reception',
    dayOffset: -2,
    clockIn: '07:58',
    clockOut: '15:45',
    note: 'Saída antecipada autorizada',
  },
  // Três dias atrás (falta de registro = falta)
  {
    id: 'tc_8',
    companyId: CLINIC_COMPANY_ID,
    profileId: 'prof_reception',
    dayOffset: -3,
    clockIn: '08:01',
    clockOut: '17:02',
  },
  // Equipe da loja boutique (petshop)
  {
    id: 'tc_9',
    companyId: PETSHOP_COMPANY_ID,
    profileId: 'prof_manager',
    dayOffset: 0,
    clockIn: '08:00',
    clockOut: '18:10',
  },
  {
    id: 'tc_10',
    companyId: PETSHOP_COMPANY_ID,
    profileId: 'prof_manager',
    dayOffset: -1,
    clockIn: '07:50',
    clockOut: '17:45',
  },
  {
    id: 'tc_11',
    companyId: PETSHOP_COMPANY_ID,
    profileId: 'prof_manager',
    dayOffset: -2,
    clockIn: '08:00',
    clockOut: '17:30',
  },
]

const toMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

/** Minutos trabalhados num registro de ponto (0 quando inválido) */
export const timeClockWorkedMinutes = (
  entry: Pick<TimeClockEntry, 'clockIn' | 'clockOut'>,
): number => {
  const worked = toMinutes(entry.clockOut) - toMinutes(entry.clockIn)
  return Number.isFinite(worked) && worked > 0 ? worked : 0
}

export const DEMO_TIME_CLOCK: TimeClockEntry[] = rawClock.map((e) => ({
  id: e.id,
  companyId: e.companyId,
  profileId: e.profileId,
  date: iso(e.dayOffset),
  clockIn: e.clockIn,
  clockOut: e.clockOut,
  note: e.note,
}))

export { toMinutes as hhmmToMinutes }

/* ------------------------------------------------------------------ */
/* Escala semanal de plantão (grade Seg–Sáb × turnos)                  */
/* ------------------------------------------------------------------ */

const rawShifts: Array<{
  id: string
  companyId: string
  profileId: string
  weekday: ShiftWeekday
  shift: ShiftKind
}> = [
  // Clínica — veterinário e recepção
  ...(['seg', 'ter', 'qua', 'qui', 'sex'] as ShiftWeekday[]).flatMap((wd, i) => [
    {
      id: `sh_vet_${i}`,
      companyId: CLINIC_COMPANY_ID,
      profileId: 'prof_vet',
      weekday: wd,
      shift: 'manha' as ShiftKind,
    },
    {
      id: `sh_vett_${i}`,
      companyId: CLINIC_COMPANY_ID,
      profileId: 'prof_vet',
      weekday: wd,
      shift: 'tarde' as ShiftKind,
    },
    {
      id: `sh_rec_${i}`,
      companyId: CLINIC_COMPANY_ID,
      profileId: 'prof_reception',
      weekday: wd,
      shift: 'manha' as ShiftKind,
    },
  ]),
  // Clínica — sábado só manhã
  {
    id: 'sh_vet_sab',
    companyId: CLINIC_COMPANY_ID,
    profileId: 'prof_vet',
    weekday: 'sab',
    shift: 'manha',
  },
  // Boutique — gerente
  ...(['seg', 'ter', 'qua', 'qui', 'sex', 'sab'] as ShiftWeekday[]).map((wd, i) => ({
    id: `sh_mgr_${i}`,
    companyId: PETSHOP_COMPANY_ID,
    profileId: 'prof_manager',
    weekday: wd,
    shift: 'tarde' as ShiftKind,
  })),
]

export const DEMO_SHIFTS: ShiftAssignment[] = rawShifts

/** Membros da equipe considerados no RH (profiles com role operacional) */
export const hrTeamOf = (profiles: DemoProfile[], companyId: string): DemoProfile[] =>
  profiles.filter((p) => p.companyId === companyId || p.companyId === CLINIC_COMPANY_ID)
