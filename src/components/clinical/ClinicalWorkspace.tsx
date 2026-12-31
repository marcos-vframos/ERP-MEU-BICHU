import { useEffect, useRef, useState } from 'react'
import {
  Activity,
  ArrowLeft,
  ClipboardPlus,
  History,
  PawPrint,
  Pill,
  Search,
  Stethoscope,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { HomologUnit } from '@/services/agenda/homologCatalog'
import {
  appendClinical,
  loadHistory,
  searchPatients,
  type ClinicalHistory,
  type ClinicalKind,
  type ClinicalPayload,
  type Patient,
  type Stay,
  type Shift,
} from '@/services/clinical/clinicalApi'

const title: Record<ClinicalKind, string> = {
  note: 'Novo registro clínico',
  admission: 'Registrar internação',
  evolution: 'Registrar evolução do turno',
  medication: 'Registrar medicamento administrado',
  discharge: 'Registrar alta',
}
const shiftNames: Record<Shift, string> = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' }
const noteNames: Record<string, string> = {
  anamnese: 'Anamnese',
  exame_fisico: 'Exame físico',
  prescricao: 'Prescrição registrada',
  evolucao: 'Evolução',
  rotina: 'Rotina',
}
const timeLocal = () => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const selectClass = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm'
const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Falha de conexão.')
const dateLabel = (d: string) => d.split('-').reverse().join('/')
type Form = { kind: ClinicalKind; stayId: string | null; fields: ClinicalPayload }
function initialForm(kind: ClinicalKind, stayId: string | null, timezone: string): Form {
  const now = timeLocal(),
    date = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())
  const fields: Record<ClinicalKind, ClinicalPayload> = {
    note: { category: 'anamnese', title: '', body: '', occurredAt: now },
    admission: { reason: '', therapeuticPlan: '', admittedAt: now },
    evolution: {
      shiftDate: date,
      shift: '',
      observation: '',
      appetite: '',
      hydration: '',
    },
    medication: { medication: '', dose: '', route: '', administeredAt: now, notes: '' },
    discharge: { dischargedAt: now },
  }
  return { kind, stayId, fields: fields[kind] }
}
function ShiftTimeline({ stay, format }: { stay: Stay; format: (date: string) => string }) {
  const shifts = Array.from(
    new Set([...stay.evolutions, ...stay.medications].map((x) => x.shiftDate + '|' + x.shift)),
  ).sort((a, b) => {
    const [ad, as] = a.split('|'),
      [bd, bs] = b.split('|')
    return (
      bd.localeCompare(ad) ||
      ['manha', 'tarde', 'noite'].indexOf(bs) - ['manha', 'tarde', 'noite'].indexOf(as)
    )
  })
  return (
    <div className="space-y-4">
      {!shifts.length ? (
        <p className="text-sm text-muted-foreground">
          Nenhuma evolução ou administração registrada.
        </p>
      ) : (
        shifts.map((key) => {
          const [day, shift] = key.split('|') as [string, Shift]
          const ev = stay.evolutions.filter((x) => x.shiftDate === day && x.shift === shift),
            meds = stay.medications.filter((x) => x.shiftDate === day && x.shift === shift)
          return (
            <section key={key} className="space-y-3 rounded-xl bg-muted/45 p-4">
              <h4 className="font-semibold">
                {dateLabel(day)} · {shiftNames[shift]}
              </h4>
              {ev.map((e) => (
                <div key={e.id} className="space-y-1 text-sm">
                  <p className="whitespace-pre-wrap break-words">{e.observation}</p>
                  <p className="text-muted-foreground">
                    Apetite: {e.appetite ? 'sim' : 'não'} · Hidratação:{' '}
                    {e.hydration ? 'sim' : 'não'} · Registrado {format(e.recordedAt)}
                  </p>
                  <details className="text-xs text-muted-foreground">
                    <summary>Autor (ID de auditoria)</summary>
                    <span className="break-all">{e.actorId}</span>
                  </details>
                </div>
              ))}
              {!ev.length && (
                <p className="text-sm text-muted-foreground">
                  Observação do turno ainda não registrada.
                </p>
              )}
              <h5 className="flex items-center gap-2 text-sm font-semibold">
                <Pill className="h-4 w-4" /> Medicamentos administrados
              </h5>
              {!meds.length ? (
                <p className="text-sm text-muted-foreground">Nenhuma administração neste turno.</p>
              ) : (
                meds.map((m) => (
                  <div key={m.id} className="rounded-lg bg-background/80 p-3 text-sm">
                    <strong className="break-words">
                      {m.medication} · {m.dose}
                    </strong>
                    <p className="text-muted-foreground">
                      {m.route} · {format(m.administeredAt)}
                    </p>
                    {m.notes && <p className="mt-1 whitespace-pre-wrap break-words">{m.notes}</p>}
                    <details className="mt-1 text-xs text-muted-foreground">
                      <summary>Autor (ID de auditoria)</summary>
                      <span className="break-all">{m.actorId}</span>
                    </details>
                  </div>
                ))
              )}
            </section>
          )
        })
      )}
    </div>
  )
}
export function ClinicalWorkspace({
  unit,
  initialPetId,
  onBusyChange,
}: {
  unit: HomologUnit
  initialPetId?: string
  onBusyChange: (busy: boolean) => void
}) {
  const [query, setQuery] = useState(''),
    [patients, setPatients] = useState<Patient[]>([]),
    [selected, setSelected] = useState<string | null>(initialPetId ?? null),
    [history, setHistory] = useState<ClinicalHistory | null>(null)
  const [searching, setSearching] = useState(true),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(''),
    [historyError, setHistoryError] = useState(''),
    [notice, setNotice] = useState('')
  const [form, setForm] = useState<Form | null>(null),
    [formError, setFormError] = useState(''),
    [busy, setBusy] = useState(false),
    [refresh, setRefresh] = useState(0)
  const lock = useRef(false),
    intent = useRef<{ fingerprint: string; command: string } | null>(null)
  const canVet = unit.roles.includes('vet'),
    canClinical = canVet || unit.roles.includes('vet_assistant')
  const format = (d: string, timezone = unit.timezone) =>
    new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: timezone,
    }).format(new Date(d))
  useEffect(() => {
    if (!canClinical) return
    let active = true
    setSearching(true)
    setError('')
    setPatients([])
    const timer = setTimeout(() => {
      void searchPatients(unit, query)
        .then((result) => {
          if (active) setPatients(result)
        })
        .catch((e) => {
          if (active) setError(errorMessage(e))
        })
        .finally(() => {
          if (active) setSearching(false)
        })
    }, 250)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [unit, query, canClinical])
  useEffect(() => {
    let active = true
    setHistory(null)
    setHistoryError('')
    if (!selected || !canClinical) {
      setLoading(false)
      return
    }
    setLoading(true)
    void loadHistory(unit, selected)
      .then((result) => {
        if (active) setHistory(result)
      })
      .catch((e) => {
        if (active) setHistoryError(errorMessage(e))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [unit, selected, refresh, canClinical])
  function start(kind: ClinicalKind, stayId: string | null = null) {
    setFormError('')
    setNotice('')
    setForm(
      initialForm(
        kind,
        stayId,
        history?.stays.find((s) => s.id === stayId)?.timezone ?? unit.timezone,
      ),
    )
  }
  function update(key: string, value: string | boolean) {
    setForm((f) => (f ? { ...f, fields: { ...f.fields, [key]: value } } : null))
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!form || !selected || lock.current) return
    const payload = { ...form.fields }
    for (const key of ['occurredAt', 'admittedAt', 'administeredAt', 'dischargedAt']) {
      if (typeof payload[key] === 'string') {
        const d = new Date(payload[key])
        if (!Number.isFinite(d.getTime())) {
          setFormError('Informe data e horário válidos.')
          return
        }
        payload[key] = d.toISOString()
      }
    }
    const fingerprint = JSON.stringify([selected, form.kind, form.stayId, payload])
    if (intent.current?.fingerprint !== fingerprint)
      intent.current = { fingerprint, command: crypto.randomUUID() }
    lock.current = true
    setBusy(true)
    onBusyChange(true)
    setFormError('')
    try {
      await appendClinical(unit, selected, form.kind, form.stayId, payload, intent.current.command)
      setForm(null)
      intent.current = null
      setNotice('Registro salvo na unidade.')
      setRefresh((n) => n + 1)
    } catch (err) {
      setFormError(errorMessage(err))
    } finally {
      lock.current = false
      setBusy(false)
      onBusyChange(false)
    }
  }
  if (!canClinical)
    return (
      <p role="alert" className="text-muted-foreground">
        Prontuário disponível apenas para profissionais clínicos autorizados.
      </p>
    )
  const activeStay = history?.stays.find((x) => !x.dischargedAt)
  const field = (
    key: string,
    label: string,
    options: { type?: string; required?: boolean; multiline?: boolean; max?: number } = {},
  ) => (
    <div className="space-y-1">
      <Label htmlFor={'clinic-' + key}>{label}</Label>
      {options.multiline ? (
        <Textarea
          id={'clinic-' + key}
          required={options.required}
          maxLength={options.max ?? 4000}
          rows={4}
          value={String(form?.fields[key] ?? '')}
          onChange={(e) => update(key, e.target.value)}
        />
      ) : (
        <Input
          id={'clinic-' + key}
          type={options.type ?? 'text'}
          required={options.required}
          maxLength={options.max ?? 250}
          value={String(form?.fields[key] ?? '')}
          onChange={(e) => update(key, e.target.value)}
        />
      )}
    </div>
  )
  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex gap-2 items-center text-2xl font-semibold">
            <Stethoscope className="w-5 h-5 text-primary" /> Prontuário e internação
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Registros clínicos da unidade · {unit.name}
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={() => setRefresh((n) => n + 1)}
          disabled={!selected || busy}
        >
          Recarregar histórico
        </Button>
      </header>
      <div className="grid gap-6 lg:grid-cols-[minmax(220px,300px)_minmax(0,1fr)]">
        <aside className="space-y-3">
          <Label htmlFor="clinical-search">Buscar por animal ou tutor</Label>
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              id="clinical-search"
              className="pl-9"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={120}
              placeholder="Nome do animal ou tutor"
              disabled={busy}
            />
          </div>
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
          {searching ? (
            <p role="status" className="text-sm text-muted-foreground">
              Buscando...
            </p>
          ) : !patients.length ? (
            <p className="text-sm text-muted-foreground">Nenhum animal encontrado.</p>
          ) : (
            <div className="space-y-1 max-h-[65vh] overflow-auto">
              {patients.map((p) => (
                <button
                  key={p.id}
                  disabled={busy}
                  aria-pressed={selected === p.id}
                  onClick={() => {
                    setSelected(p.id)
                    setNotice('')
                  }}
                  className={
                    'w-full text-left rounded-lg p-3 flex gap-3 items-center transition-colors ' +
                    (selected === p.id ? 'bg-accent' : 'hover:bg-muted')
                  }
                >
                  <PawPrint className="shrink-0 h-5 w-5 text-primary" />
                  <span className="min-w-0">
                    <strong className="block break-words">{p.name}</strong>
                    <span className="text-xs text-muted-foreground break-words">
                      {p.tutorName} · {p.species}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </aside>
        <div className="min-w-0 space-y-6">
          {historyError && (
            <p role="alert" className="text-destructive">
              {historyError}
            </p>
          )}
          {loading ? (
            <p role="status">Carregando histórico...</p>
          ) : history ? (
            <>
              <header className="flex flex-wrap justify-between items-center gap-3">
                <div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSelected(null)
                      setNotice('')
                    }}
                    disabled={busy}
                  >
                    <ArrowLeft className="mr-1 h-4 w-4" /> Voltar à busca
                  </Button>
                  <h3 className="text-xl font-semibold break-words">{history.patient.name}</h3>
                  <p className="text-sm text-muted-foreground">
                    Tutor: {history.patient.tutorName}
                  </p>
                </div>
                {canVet && (
                  <div className="flex gap-2 flex-wrap">
                    <Button onClick={() => start('note')}>
                      <ClipboardPlus className="mr-1 h-4 w-4" /> Novo registro
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => start('admission')}
                      disabled={!!activeStay}
                    >
                      Internar
                    </Button>
                  </div>
                )}
              </header>
              {notice && (
                <p role="status" className="text-sm text-primary">
                  {notice}
                </p>
              )}
              <section className="space-y-4">
                <h3 className="text-lg font-semibold flex gap-2 items-center">
                  <Activity className="h-4 w-4" /> Internações e evolução
                </h3>
                {!history.stays.length && (
                  <p className="text-muted-foreground text-sm">Nenhuma internação registrada.</p>
                )}
                {history.stays.map((stay) => (
                  <article key={stay.id} className="rounded-xl bg-card p-4 sm:p-5 space-y-4">
                    <header className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <strong className="block break-words">{stay.reason}</strong>
                        <span className="text-sm text-muted-foreground">
                          {format(stay.admittedAt, stay.timezone)}{' '}
                          {stay.dischargedAt
                            ? ' · Alta ' + format(stay.dischargedAt, stay.timezone)
                            : ' · Em internação'}
                        </span>
                      </div>
                      {!stay.dischargedAt && (
                        <div className="flex gap-2 flex-wrap">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => start('evolution', stay.id)}
                          >
                            Nova evolução
                          </Button>
                          <Button size="sm" onClick={() => start('medication', stay.id)}>
                            Registrar administração
                          </Button>
                          {canVet && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => start('discharge', stay.id)}
                            >
                              Alta
                            </Button>
                          )}
                        </div>
                      )}
                    </header>
                    {stay.therapeuticPlan && (
                      <p className="text-sm whitespace-pre-wrap break-words">
                        <strong>Plano registrado: </strong>
                        {stay.therapeuticPlan}
                      </p>
                    )}
                    <ShiftTimeline stay={stay} format={(d) => format(d, stay.timezone)} />
                  </article>
                ))}
              </section>
              <section className="space-y-3">
                <h3 className="text-lg font-semibold flex items-center gap-2">
                  <History className="h-4 w-4" /> Histórico clínico
                </h3>
                {!history.notes.length ? (
                  <p className="text-sm text-muted-foreground">Nenhum registro clínico anterior.</p>
                ) : (
                  history.notes.map((n) => (
                    <article key={n.id} className="rounded-xl p-4 bg-card space-y-1">
                      <p className="text-xs text-muted-foreground">
                        {noteNames[n.category] ?? n.category} · {format(n.occurredAt)}
                      </p>
                      <h4 className="font-semibold break-words">{n.title}</h4>
                      <p className="whitespace-pre-wrap break-words text-sm">{n.body}</p>
                      <details className="text-xs text-muted-foreground">
                        <summary>Autor (ID de auditoria)</summary>
                        <span className="break-all">{n.actorId}</span>
                      </details>
                    </article>
                  ))
                )}
              </section>
            </>
          ) : !selected ? (
            <div className="py-12 text-center text-muted-foreground">
              Selecione um animal para consultar o prontuário.
            </div>
          ) : null}
        </div>
      </div>
      <Dialog
        open={!!form}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setForm(null)
          }
        }}
      >
        <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form ? title[form.kind] : ''}</DialogTitle>
            <DialogDescription>
              {history?.patient.name} · {unit.name}. Registre apenas fatos observados e
              procedimentos efetivamente realizados.
            </DialogDescription>
          </DialogHeader>
          {form && (
            <form onSubmit={submit} className="space-y-4">
              <fieldset disabled={busy} className="space-y-4">
                {form.kind === 'note' && (
                  <>
                    <div className="space-y-1">
                      <Label htmlFor="clinic-category">Categoria</Label>
                      <select
                        id="clinic-category"
                        className={selectClass}
                        value={String(form.fields.category)}
                        onChange={(e) => update('category', e.target.value)}
                      >
                        {Object.entries(noteNames).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                    {field('title', 'Título', { required: true, max: 200 })}
                    {field('body', 'Registro clínico', {
                      required: true,
                      multiline: true,
                      max: 12000,
                    })}
                    {field('occurredAt', 'Data e horário (local do dispositivo)', {
                      type: 'datetime-local',
                      required: true,
                    })}
                  </>
                )}
                {form.kind === 'admission' && (
                  <>
                    {field('reason', 'Motivo da internação', {
                      required: true,
                      multiline: true,
                      max: 2000,
                    })}
                    {field('therapeuticPlan', 'Plano terapêutico registrado', {
                      multiline: true,
                      required: true,
                    })}
                    {field('admittedAt', 'Data e horário (local do dispositivo)', {
                      type: 'datetime-local',
                      required: true,
                    })}
                  </>
                )}
                {form.kind === 'evolution' && (
                  <>
                    {field('shiftDate', 'Data do turno', { type: 'date', required: true })}
                    <div className="space-y-1">
                      <Label htmlFor="clinic-shift">Turno</Label>
                      <select
                        id="clinic-shift"
                        required
                        className={selectClass}
                        value={String(form.fields.shift)}
                        onChange={(e) => update('shift', e.target.value)}
                      >
                        <option value="">Selecione o turno</option>
                        {Object.entries(shiftNames).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                    {field('observation', 'Observações do turno', {
                      required: true,
                      multiline: true,
                    })}
                    {(['appetite', 'hydration'] as const).map((key) => (
                      <div key={key} className="space-y-1">
                        <Label htmlFor={'clinic-' + key}>
                          {key === 'appetite' ? 'Apetite observado' : 'Hidratação observada'}
                        </Label>
                        <select
                          required
                          id={'clinic-' + key}
                          className={selectClass}
                          value={form.fields[key] === '' ? '' : form.fields[key] ? 'sim' : 'nao'}
                          onChange={(e) =>
                            update(key, e.target.value === '' ? '' : e.target.value === 'sim')
                          }
                        >
                          <option value="">Selecione</option>
                          <option value="sim">Presente</option>
                          <option value="nao">Ausente</option>
                        </select>
                      </div>
                    ))}
                  </>
                )}
                {form.kind === 'medication' && (
                  <>
                    <p className="text-sm text-muted-foreground">
                      Não é uma prescrição. Informe exatamente o que foi administrado, incluindo
                      unidade da dose e via. O turno será calculado pelo horário da unidade.
                    </p>
                    {field('medication', 'Medicamento administrado', { required: true, max: 200 })}
                    {field('dose', 'Dose administrada, com unidade', { required: true, max: 100 })}
                    {field('route', 'Via de administração', { required: true, max: 100 })}
                    {field('administeredAt', 'Data e horário efetivos (local do dispositivo)', {
                      type: 'datetime-local',
                      required: true,
                    })}
                    {field('notes', 'Observações', { multiline: true, max: 2000 })}
                    <label className="flex gap-2 items-start text-sm">
                      <input type="checkbox" required className="mt-1" /> Confirmo que a
                      administração foi efetivamente realizada.
                    </label>
                  </>
                )}
                {form.kind === 'discharge' && (
                  <>
                    {field('dischargedAt', 'Data e horário da alta (local do dispositivo)', {
                      type: 'datetime-local',
                      required: true,
                    })}
                    <p className="text-sm text-muted-foreground">
                      A internação será encerrada e seus registros permanecerão no histórico.
                    </p>
                  </>
                )}
              </fieldset>
              {formError && (
                <p role="alert" className="text-destructive text-sm">
                  {formError}
                </p>
              )}
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setForm(null)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy ? 'Salvando...' : 'Confirmar registro'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}
