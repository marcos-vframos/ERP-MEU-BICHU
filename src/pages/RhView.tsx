import React, { useMemo, useState } from 'react'
import { CalendarClock, Clock, History, Save, Users } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { useAppState } from '@/contexts/AppStateContext'
import { useRhState } from '@/contexts/RhStateContext'
import { timeClockWorkedMinutes } from '@/data/hrData'
import {
  SHIFT_HOURS,
  SHIFT_LABELS,
  SHIFT_WEEKDAYS,
  WEEKDAY_LABELS,
  formatMinutes,
  type ShiftKind,
  type ShiftWeekday,
} from '@/types/hr'

const fmtDate = (iso?: string) => {
  if (!iso) return '—'
  const [y, m, d] = iso.split('-')
  return d ? `${d}/${m}/${y}` : iso
}

/* ------------------------------------------------------------------ */
/* Painel: Ponto do dia                                                */
/* ------------------------------------------------------------------ */

const TimeClockSection: React.FC = () => {
  const { demoProfiles } = useAppState()
  const { today, dayClock, clockEntry } = useRhState()
  const todayEntries = dayClock(today)
  const [drafts, setDrafts] = useState<Record<string, { in: string; out: string; note: string }>>(
    {},
  )

  const team = demoProfiles

  const save = (profileId: string) => {
    const draft = drafts[profileId]
    if (!draft) return
    clockEntry({
      profileId,
      date: today,
      clockIn: draft.in,
      clockOut: draft.out,
      note: draft.note || undefined,
    })
    setDrafts((prev) => {
      const next = { ...prev }
      delete next[profileId]
      return next
    })
  }

  return (
    <Card>
      <CardHeader className="pb-3 border-b border-border/50">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <Clock className="h-4 w-4 text-primary" /> Ponto do dia — {fmtDate(today)}
        </CardTitle>
        <CardDescription className="text-xs">
          Registro de entrada/saída por membro da equipe. Editar uma linha atualiza o registro.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <div className="divide-y divide-border/40">
          {team.map((p) => {
            const entry = todayEntries.find((e) => e.profileId === p.id)
            const draft = drafts[p.id]
            const worked = entry ? timeClockWorkedMinutes(entry) : 0
            return (
              <div key={p.id} className="flex flex-wrap items-end gap-2 p-3.5">
                <div className="min-w-[140px] flex-1">
                  <p className="text-sm font-medium">{p.name}</p>
                  <p className="text-[11px] text-muted-foreground">{p.roleLabel}</p>
                </div>
                {entry && !draft && (
                  <p className="text-xs tabular-nums text-muted-foreground">
                    {entry.clockIn} – {entry.clockOut} • {formatMinutes(worked)}
                    {entry.note ? ` • ${entry.note}` : ''}
                  </p>
                )}
                <div className="flex items-end gap-2">
                  <div className="space-y-1">
                    <Label htmlFor={`in-${p.id}`} className="text-[10px]">
                      Entrada
                    </Label>
                    <Input
                      id={`in-${p.id}`}
                      type="time"
                      value={draft?.in ?? entry?.clockIn ?? ''}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [p.id]: {
                            in: e.target.value,
                            out: draft?.out ?? entry?.clockOut ?? '',
                            note: draft?.note ?? '',
                          },
                        }))
                      }
                      className="h-8 w-[110px] text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`out-${p.id}`} className="text-[10px]">
                      Saída
                    </Label>
                    <Input
                      id={`out-${p.id}`}
                      type="time"
                      value={draft?.out ?? entry?.clockOut ?? ''}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [p.id]: {
                            in: draft?.in ?? entry?.clockIn ?? '',
                            out: e.target.value,
                            note: draft?.note ?? '',
                          },
                        }))
                      }
                      className="h-8 w-[110px] text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`note-${p.id}`} className="text-[10px]">
                      Obs.
                    </Label>
                    <Input
                      id={`note-${p.id}`}
                      value={draft?.note ?? ''}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [p.id]: {
                            in: draft?.in ?? entry?.clockIn ?? '',
                            out: draft?.out ?? entry?.clockOut ?? '',
                            note: e.target.value,
                          },
                        }))
                      }
                      placeholder="Opcional"
                      className="h-8 w-[140px] text-xs"
                      autoComplete="off"
                    />
                  </div>
                  <Button
                    size="sm"
                    className="h-8 gap-1.5 text-xs"
                    onClick={() => save(p.id)}
                    disabled={!draft}
                  >
                    <Save className="h-3.5 w-3.5" /> Salvar
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/* Painel: Escala semanal                                              */
/* ------------------------------------------------------------------ */

const ShiftsSection: React.FC = () => {
  const { demoProfiles } = useAppState()
  const { shifts, toggleShift } = useRhState()

  const has = (profileId: string, wd: ShiftWeekday, shift: ShiftKind) =>
    shifts.some((s) => s.profileId === profileId && s.weekday === wd && s.shift === shift)

  return (
    <Card>
      <CardHeader className="pb-3 border-b border-border/50">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <CalendarClock className="h-4 w-4 text-primary" /> Escala de plantão — semana
        </CardTitle>
        <CardDescription className="text-xs">
          Turnos por célula (Manhã 08–12h = 4h, Tarde 12–17h = 5h, Noite 17–21h = 4h). Célula
          pressionada = turno atribuído.
        </CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto p-4">
        <table className="w-full min-w-[640px] text-xs">
          <caption className="sr-only">Escala semanal de plantão da equipe</caption>
          <thead>
            <tr>
              <th scope="col" className="p-2 text-left font-medium">
                Equipe
              </th>
              {SHIFT_WEEKDAYS.map((wd) => (
                <th key={wd} scope="col" className="p-2 text-center font-medium">
                  {WEEKDAY_LABELS[wd]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {demoProfiles.map((p) => (
              <tr key={p.id} className="border-t border-border/40">
                <th scope="row" className="p-2 text-left font-medium">
                  {p.name}
                </th>
                {SHIFT_WEEKDAYS.map((wd) => (
                  <td key={wd} className="p-1 text-center">
                    <div className="flex items-center justify-center gap-0.5">
                      {(['manha', 'tarde', 'noite'] as ShiftKind[]).map((sh) => (
                        <button
                          key={sh}
                          type="button"
                          onClick={() => toggleShift(p.id, wd, sh)}
                          aria-pressed={has(p.id, wd, sh)}
                          aria-label={`${p.name} — ${WEEKDAY_LABELS[wd]} ${SHIFT_LABELS[sh]}`}
                          title={SHIFT_LABELS[sh]}
                          className={cn(
                            'h-6 w-6 rounded border text-[10px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring',
                            has(p.id, wd, sh)
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'border-border bg-muted/40 text-muted-foreground hover:bg-muted',
                          )}
                        >
                          {sh === 'manha' ? 'M' : sh === 'tarde' ? 'T' : 'N'}
                        </button>
                      ))}
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/* Painel: Banco de horas                                              */
/* ------------------------------------------------------------------ */

const HourBankSection: React.FC = () => {
  const { hourBank } = useRhState()
  const [history] = useState(false)

  const totals = useMemo(
    () =>
      hourBank.reduce(
        (acc, l) => ({
          worked: acc.worked + l.workedMinutes,
          expected: acc.expected + l.expectedMinutes,
          balance: acc.balance + l.balanceMinutes,
        }),
        { worked: 0, expected: 0, balance: 0 },
      ),
    [hourBank],
  )

  return (
    <Card>
      <CardHeader className="pb-3 border-b border-border/50">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <History className="h-4 w-4 text-primary" /> Banco de horas — últimos 7 dias
        </CardTitle>
        <CardDescription className="text-xs">
          Saldo = ponto registrado − jornada prevista (escala atribuída; 8h/dia padrão quando sem
          escala).
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <div className="grid grid-cols-3 divide-x divide-border/40 border-b border-border/40 text-center">
          <div className="p-3">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Trabalhado</p>
            <p className="text-lg font-semibold tabular-nums">{formatMinutes(totals.worked)}</p>
          </div>
          <div className="p-3">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Previsto</p>
            <p className="text-lg font-semibold tabular-nums">{formatMinutes(totals.expected)}</p>
          </div>
          <div className="p-3">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Saldo</p>
            <p
              className={cn(
                'text-lg font-semibold tabular-nums',
                totals.balance >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400',
              )}
            >
              {formatMinutes(totals.balance)}
            </p>
          </div>
        </div>
        <div className="divide-y divide-border/40">
          {hourBank.map((l) => (
            <div
              key={l.profileId}
              className="flex items-center justify-between gap-3 p-3.5 text-sm"
            >
              <span className="font-medium">{l.profileName}</span>
              <span className="text-right text-xs tabular-nums text-muted-foreground">
                {formatMinutes(l.workedMinutes)} / {formatMinutes(l.expectedMinutes)} •{' '}
                <span
                  className={cn(
                    'font-semibold',
                    l.balanceMinutes >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400',
                  )}
                >
                  {formatMinutes(l.balanceMinutes)}
                </span>
              </span>
            </div>
          ))}
          {hourBank.length === 0 && (
            <p className="p-6 text-center text-sm text-muted-foreground">
              Nenhum registro de ponto para calcular o banco de horas.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/* Página RH                                                           */
/* ------------------------------------------------------------------ */

const RhView: React.FC = () => {
  const { currentCompany } = useAppState()
  const lastUpdateLabel = new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
          <Users className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h1 className="text-xl font-semibold">RH essencial</h1>
          <p className="text-xs text-muted-foreground">
            Ponto, escala de plantão e banco de horas — {currentCompany.name}
          </p>
          <p className="text-[10px] text-muted-foreground tabular-nums">
            Última atualização {lastUpdateLabel}
          </p>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <TimeClockSection />
        <div className="space-y-4">
          <ShiftsSection />
          <HourBankSection />
        </div>
      </div>
    </div>
  )
}

export default RhView
