import React, { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { DEMO_SHIFTS, DEMO_TIME_CLOCK, HR_TODAY, timeClockWorkedMinutes } from '@/data/hrData'
import {
  SHIFT_HOURS,
  SHIFT_WEEKDAYS,
  STANDARD_DAY_MINUTES,
  type HourBankLine,
  type ShiftAssignment,
  type ShiftKind,
  type ShiftWeekday,
  type TimeClockEntry,
} from '@/types/hr'

interface RhStateContextType {
  /** Data-base do ponto (hoje, demo) */
  today: string
  /** Registros de ponto da empresa ativa */
  timeClock: TimeClockEntry[]
  /** Registros de ponto de um dia específico */
  dayClock: (date: string) => TimeClockEntry[]
  /** Registra (ou substitui) o ponto do dia de um membro da equipe */
  clockEntry: (data: {
    profileId: string
    date: string
    clockIn: string
    clockOut: string
    note?: string
  }) => TimeClockEntry
  /** Escala semanal da empresa ativa */
  shifts: ShiftAssignment[]
  /** Atribui/remove um turno na grade (toggle: clicar de novo remove) */
  toggleShift: (profileId: string, weekday: ShiftWeekday, shift: ShiftKind) => void
  /** Banco de horas: ponto registrado vs. jornada prevista (últimos 7 dias) */
  hourBank: HourBankLine[]
  /** Jornada prevista em minutos para um membro num dia da escala */
  expectedMinutesFor: (profileId: string, weekday: ShiftWeekday) => number
}

const RhStateContext = createContext<RhStateContextType | undefined>(undefined)

export const RhStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentCompany, demoProfiles } = useAppState()

  const companyId = currentCompany.id

  const [allClock, setAllClock] = useState<TimeClockEntry[]>(DEMO_TIME_CLOCK)
  const [allShifts, setAllShifts] = useState<ShiftAssignment[]>(DEMO_SHIFTS)

  // Registros da empresa ativa
  const timeClock = useMemo(
    () => allClock.filter((c) => c.companyId === companyId),
    [allClock, companyId],
  )
  const shifts = useMemo(
    () => allShifts.filter((s) => s.companyId === companyId),
    [allShifts, companyId],
  )

  const dayClock = (date: string) => timeClock.filter((c) => c.date === date)

  const clockEntry = (data: {
    profileId: string
    date: string
    clockIn: string
    clockOut: string
    note?: string
  }): TimeClockEntry => {
    const existing = allClock.find(
      (c) => c.companyId === companyId && c.profileId === data.profileId && c.date === data.date,
    )
    if (existing) {
      const updated: TimeClockEntry = {
        ...existing,
        clockIn: data.clockIn,
        clockOut: data.clockOut,
        note: data.note,
      }
      setAllClock((prev) => prev.map((c) => (c.id === existing.id ? updated : c)))
      return updated
    }
    const created: TimeClockEntry = {
      id: `tc_${Date.now()}`,
      companyId,
      profileId: data.profileId,
      date: data.date,
      clockIn: data.clockIn,
      clockOut: data.clockOut,
      note: data.note,
    }
    setAllClock((prev) => [...prev, created])
    return created
  }

  const toggleShift = (profileId: string, weekday: ShiftWeekday, shift: ShiftKind) => {
    setAllShifts((prev) => {
      const found = prev.find(
        (s) =>
          s.companyId === companyId &&
          s.profileId === profileId &&
          s.weekday === weekday &&
          s.shift === shift,
      )
      if (found) return prev.filter((s) => s.id !== found.id)
      return [...prev, { id: `sh_${Date.now()}`, companyId, profileId, weekday, shift }]
    })
  }

  // Jornada prevista por dia: soma dos turnos atribuídos (padrão de 8h sem escala)
  const expectedMinutesFor = useCallback(
    (profileId: string, weekday: ShiftWeekday): number => {
      const assigned = shifts.filter((s) => s.profileId === profileId && s.weekday === weekday)
      if (assigned.length === 0) return STANDARD_DAY_MINUTES
      return assigned.reduce((sum, s) => sum + SHIFT_HOURS[s.shift] * 60, 0)
    },
    [shifts],
  )

  // Banco de horas: últimos 7 dias (ponto registrado) vs. jornada prevista
  const hourBank = useMemo<HourBankLine[]>(() => {
    const team = demoProfiles
    const weekDates: string[] = []
    for (let i = 0; i < 7; i++) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      weekDates.push(d.toISOString().slice(0, 10))
    }

    const weekdayOf = (date: string): ShiftWeekday | null => {
      const idx = new Date(`${date}T12:00:00`).getDay()
      return idx === 0 ? null : (SHIFT_WEEKDAYS[idx - 1] ?? null)
    }

    return team
      .map((p) => {
        let worked = 0
        let expected = 0
        weekDates.forEach((date) => {
          const wd = weekdayOf(date)
          if (!wd) return
          const entry = allClock.find(
            (c) => c.companyId === companyId && c.profileId === p.id && c.date === date,
          )
          if (entry) worked += timeClockWorkedMinutes(entry)
          expected += expectedMinutesFor(p.id, wd)
        })
        return {
          profileId: p.id,
          profileName: p.name,
          workedMinutes: worked,
          expectedMinutes: expected,
          balanceMinutes: worked - expected,
        }
      })
      .filter((line) => line.workedMinutes > 0 || line.expectedMinutes > 0)
  }, [allClock, companyId, demoProfiles, expectedMinutesFor])

  return (
    <RhStateContext.Provider
      value={{
        today: HR_TODAY,
        timeClock,
        dayClock,
        clockEntry,
        shifts,
        toggleShift,
        hourBank,
        expectedMinutesFor,
      }}
    >
      {children}
    </RhStateContext.Provider>
  )
}

export const useRhState = (): RhStateContextType => {
  const ctx = useContext(RhStateContext)
  if (!ctx) throw new Error('useRhState deve ser usado dentro de RhStateProvider')
  return ctx
}
