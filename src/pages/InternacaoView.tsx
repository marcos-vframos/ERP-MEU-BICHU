import React, { useMemo, useState } from 'react'
import { useAppState, clinicalLocalDateTime, clinicalShiftWindow } from '@/contexts/AppStateContext'
import type { HospitalizationAdministrationInput } from '@/types/petErp'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { Activity, BedDouble, ClipboardPlus, DoorOpen, LogOut, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

const SHIFT_LABEL: Record<string, string> = {
  manha: 'Manhã',
  tarde: 'Tarde',
  noite: 'Noite',
}

export const InternacaoView: React.FC = () => {
  const {
    beds,
    stays,
    evolutions,
    pets,
    tutors,
    currentCompany,
    currentUnit,
    admitToBed,
    dischargeFromBed,
    addEvolution,
    canEditClinical,
  } = useAppState()

  const companyBeds = useMemo(
    () => beds.filter((b) => b.companyId === currentCompany.id && b.unitId === currentUnit.id),
    [beds, currentCompany.id, currentUnit.id],
  )

  const companyStays = useMemo(
    () => stays.filter((s) => companyBeds.some((b) => b.id === s.bedId)),
    [stays, companyBeds],
  )

  const [admitOpen, setAdmitOpen] = useState(false)
  const [selectedBedId, setSelectedBedId] = useState<string>('')
  const [admitPetId, setAdmitPetId] = useState<string>('')
  const [admitReason, setAdmitReason] = useState('')
  const [admitPlan, setAdmitPlan] = useState('')

  const [evolutionOpen, setEvolutionOpen] = useState(false)
  const [evolutionStayId, setEvolutionStayId] = useState<string>('')
  const [evolutionShift, setEvolutionShift] = useState<'manha' | 'tarde' | 'noite'>('manha')
  const [evolutionText, setEvolutionText] = useState('')
  const [evolutionDate, setEvolutionDate] = useState('')
  const [evolutionAppetite, setEvolutionAppetite] = useState(false)
  const [evolutionHydration, setEvolutionHydration] = useState(false)
  const [adminEntries, setAdminEntries] = useState<
    Array<HospitalizationAdministrationInput & { key: string }>
  >([])
  const shiftWindow = clinicalShiftWindow(evolutionDate, evolutionShift)
  const addAdminEntry = () => {
    setAdminEntries((prev) => [
      ...prev,
      {
        key: crypto.randomUUID(),
        medication: '',
        dose: '',
        route: '',
        administeredAt: '',
      },
    ])
  }
  const changeAdminEntry = (
    key: string,
    field: keyof HospitalizationAdministrationInput,
    value: string,
  ) => {
    setAdminEntries((prev) => prev.map((m) => (m.key === key ? { ...m, [field]: value } : m)))
  }

  const activeStays = companyStays.filter((s) => s.status === 'internado')
  const occupancy =
    companyBeds.length > 0 ? Math.round((activeStays.length / companyBeds.length) * 100) : 0

  const stayForBed = (bedId: string) =>
    companyStays.find((s) => s.bedId === bedId && s.status === 'internado')

  const openAdmit = (bedId: string) => {
    setSelectedBedId(bedId)
    setAdmitPetId('')
    setAdmitReason('')
    setAdmitPlan('')
    setAdmitOpen(true)
  }

  const handleSubmitAdmit = () => {
    if (!admitPetId) {
      toast.error('Selecione o paciente a internar.')
      return
    }
    if (!admitReason.trim() || !admitPlan.trim()) {
      toast.error('Informe o motivo da internação e o plano terapêutico.')
      return
    }
    const ok = admitToBed({
      bedId: selectedBedId,
      petId: admitPetId,
      reason: admitReason.trim(),
      therapeuticPlan: admitPlan.trim(),
    })
    if (ok) setAdmitOpen(false)
  }

  const openEvolution = (stayId: string) => {
    setEvolutionStayId(stayId)
    const now = new Date()
    const hour = now.getHours()
    setEvolutionShift(hour < 6 || hour >= 18 ? 'noite' : hour < 12 ? 'manha' : 'tarde')
    if (hour < 6) now.setDate(now.getDate() - 1)
    setEvolutionDate(clinicalLocalDateTime(now).slice(0, 10))
    setEvolutionText('')
    setEvolutionAppetite(false)
    setEvolutionHydration(false)
    setAdminEntries([])
    setEvolutionOpen(true)
  }

  const handleSubmitEvolution = () => {
    if (!evolutionText.trim()) {
      toast.error('Descreva a evolução do turno.')
      return
    }
    const ok = addEvolution({
      stayId: evolutionStayId,
      shift: evolutionShift,
      observation: evolutionText.trim(),
      appetite: evolutionAppetite,
      hydration: evolutionHydration,
      shiftDate: evolutionDate,
      medicationAdministrations: adminEntries.map(
        ({ medication, dose, route, administeredAt }) => ({
          medication,
          dose,
          route,
          administeredAt,
        }),
      ),
    })
    if (ok) setEvolutionOpen(false)
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-lg border bg-card/60 backdrop-blur-sm shadow-sm">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <BedDouble className="w-5 h-5 text-primary" />
            Internação — {currentCompany.name}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {currentUnit.name} · Evoluções por turno e administrações efetivamente registradas.
            Dados fictícios, mantidos na sessão de demonstração.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Card className="px-4 py-2 border shadow-none">
            <div className="text-[10px] text-muted-foreground uppercase tracking-wide">
              Ocupação
            </div>
            <div className="text-lg font-bold text-foreground">
              {activeStays.length}/{companyBeds.length} leitos ({occupancy}%)
            </div>
          </Card>
          {!canEditClinical && (
            <Badge variant="outline" className="text-[10px] border-amber-500/50 text-amber-400">
              Somente leitura — sem CRMV
            </Badge>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {companyBeds.map((bed) => {
          const stay = stayForBed(bed.id)
          const pet = stay ? pets.find((p) => p.id === stay.petId) : undefined
          const tutor = pet ? tutors.find((t) => t.id === pet.tutorId) : undefined
          const stayEvolutions = stay
            ? evolutions
                .filter((ev) => ev.stayId === stay.id)
                .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
            : []

          return (
            <Card
              key={bed.id}
              className={cn(
                'border shadow-sm flex flex-col',
                stay ? 'border-red-500/40' : 'border-emerald-500/40',
              )}
            >
              <CardHeader className="pb-2 border-b border-border/50">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <BedDouble
                      className={cn('w-4 h-4', stay ? 'text-red-400' : 'text-emerald-400')}
                    />
                    {bed.code}
                    <Badge variant="outline" className="text-[10px]">
                      {bed.kind}
                    </Badge>
                  </CardTitle>
                  <Badge
                    variant="outline"
                    className={cn(
                      'text-[10px]',
                      stay
                        ? 'border-red-500/50 text-red-400'
                        : 'border-emerald-500/50 text-emerald-400',
                    )}
                  >
                    {stay ? 'Ocupado' : 'Livre'}
                  </Badge>
                </div>
                {stay && pet ? (
                  <CardDescription className="text-xs">
                    <span className="font-semibold text-foreground">{pet.name}</span> •{' '}
                    {pet.species} • Tutor: {tutor?.name}
                  </CardDescription>
                ) : (
                  <CardDescription className="text-xs">
                    Leito disponível para internação.
                  </CardDescription>
                )}
              </CardHeader>

              <CardContent className="pt-3 flex-1 flex flex-col gap-2.5 text-xs">
                {stay ? (
                  <>
                    <p>
                      <strong className="text-primary">Internado desde:</strong> {stay.admittedAt}
                    </p>
                    <p>
                      <strong className="text-primary">Motivo:</strong> {stay.reason}
                    </p>
                    <p>
                      <strong className="text-primary">Plano terapêutico:</strong>{' '}
                      {stay.therapeuticPlan}
                    </p>

                    <div className="space-y-1.5">
                      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        Evoluções por turno
                      </div>
                      {stayEvolutions.length === 0 ? (
                        <p className="text-[11px] text-muted-foreground italic">
                          Nenhuma evolução registrada ainda.
                        </p>
                      ) : (
                        stayEvolutions.map((ev) => (
                          <div
                            key={ev.id}
                            className="rounded border border-border/40 bg-muted/30 p-2 space-y-0.5"
                          >
                            <div className="flex items-center justify-between">
                              <Badge variant="secondary" className="text-[9px]">
                                {SHIFT_LABEL[ev.shift] || ev.shift}
                                {ev.shiftDate ? ' · ' + ev.shiftDate : ''}
                              </Badge>
                              <span className="text-[9px] text-muted-foreground">
                                {ev.recordedAt} • {ev.authorName}
                              </span>
                            </div>
                            <p className="text-[11px]">{ev.observation}</p>
                            {ev.medicationAdministrations?.length ? (
                              <div className="mt-2 pt-2 border-t border-border/40 space-y-1.5">
                                <p className="font-medium">
                                  Medicamentos administrados neste turno
                                </p>
                                {ev.medicationAdministrations.map((m) => (
                                  <div key={m.id} className="text-[11px]">
                                    <p>
                                      <strong>{m.medication}</strong> · {m.dose} · {m.route}
                                    </p>
                                    <p className="text-muted-foreground">
                                      {m.administeredAt} · Registrado por {m.recordedBy}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            ) : ev.medicationsGiven ? (
                              <p className="text-[11px] text-muted-foreground">
                                Registro anterior indica medicação; nome e dose não informados.
                              </p>
                            ) : (
                              <p className="text-[11px] text-muted-foreground">
                                Nenhuma administração detalhada neste registro.
                              </p>
                            )}
                          </div>
                        ))
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1 mt-auto">
                      {canEditClinical && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs gap-1.5"
                            onClick={() => openEvolution(stay.id)}
                          >
                            <ClipboardPlus className="w-3.5 h-3.5" /> Evolução do turno
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs gap-1.5 border-emerald-500/50 text-emerald-400 hover:bg-emerald-500/10"
                            onClick={() => {
                              dischargeFromBed(stay.id)
                              toast.success('Alta da internação registrada.')
                            }}
                          >
                            <LogOut className="w-3.5 h-3.5" /> Alta
                          </Button>
                        </>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <p className="text-[11px] text-muted-foreground flex-1">
                      Este leito está livre. Internar um paciente vincula o pet, o motivo e o plano
                      terapêutico ao leito.
                    </p>
                    {canEditClinical && (
                      <Button
                        size="sm"
                        className="text-xs gap-1.5 mt-auto"
                        onClick={() => openAdmit(bed.id)}
                      >
                        <Activity className="w-3.5 h-3.5" /> Internar paciente
                      </Button>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Dialog Internar */}
      <Dialog open={admitOpen} onOpenChange={setAdmitOpen}>
        <DialogContent className="sm:max-w-md bg-card text-foreground max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold flex items-center gap-2">
              <DoorOpen className="w-5 h-5 text-primary" /> Internar paciente
            </DialogTitle>
            <DialogDescription className="text-xs">
              Vincule o pet ao leito com motivo e plano terapêutico inicial.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label htmlFor="admit-pet">Paciente *</Label>
              <Select value={admitPetId} onValueChange={setAdmitPetId}>
                <SelectTrigger id="admit-pet">
                  <SelectValue placeholder="Selecione o pet" />
                </SelectTrigger>
                <SelectContent>
                  {pets
                    .filter((p) => p.authorizedCompanies.includes(currentCompany.id))
                    .map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} — {tutors.find((t) => t.id === p.tutorId)?.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="admit-reason">Motivo da internação *</Label>
              <Textarea
                id="admit-reason"
                value={admitReason}
                onChange={(e) => setAdmitReason(e.target.value)}
                placeholder="Ex.: desidratação grave com recusa alimentar."
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="admit-plan">Plano terapêutico *</Label>
              <Textarea
                id="admit-plan"
                value={admitPlan}
                onChange={(e) => setAdmitPlan(e.target.value)}
                placeholder="Descreva o plano previamente definido pelo profissional responsável."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAdmitOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSubmitAdmit}>Confirmar internação</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Evolução */}
      <Dialog open={evolutionOpen} onOpenChange={setEvolutionOpen}>
        <DialogContent className="sm:max-w-2xl bg-card text-foreground max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">Evolução do turno</DialogTitle>
            <DialogDescription className="text-xs">
              Registre as observações e somente os medicamentos que foram efetivamente
              administrados. As informações ficam vinculadas a este paciente, internação, data e
              turno.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label htmlFor="ev-date">Data de início do turno</Label>
              <Input
                id="ev-date"
                type="date"
                value={evolutionDate}
                max={clinicalLocalDateTime().slice(0, 10)}
                onChange={(e) => setEvolutionDate(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ev-shift">Turno</Label>
              <Select
                value={evolutionShift}
                onValueChange={(v) => setEvolutionShift(v as typeof evolutionShift)}
              >
                <SelectTrigger id="ev-shift">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="manha">Manhã (06h–12h)</SelectItem>
                  <SelectItem value="tarde">Tarde (12h–18h)</SelectItem>
                  <SelectItem value="noite">Noite (18h–06h do dia seguinte)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="ev-text">Evolução *</Label>
              <Textarea
                id="ev-text"
                value={evolutionText}
                onChange={(e) => setEvolutionText(e.target.value)}
                placeholder="Ex.: aceitou dieta pastosa, hidratação mantida, sem vômitos no turno."
              />
            </div>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={evolutionAppetite}
                  onChange={(e) => setEvolutionAppetite(e.target.checked)}
                />
                Apetite confirmado
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={evolutionHydration}
                  onChange={(e) => setEvolutionHydration(e.target.checked)}
                />
                Hidratação confirmada
              </label>
            </div>
            <section className="space-y-3 pt-3 border-t border-border/60">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Medicação administrada</h3>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={adminEntries.length >= 30}
                  onClick={addAdminEntry}
                >
                  <Plus className="w-3.5 h-3.5" /> Adicionar administração
                </Button>
              </div>
              <p className="text-muted-foreground">
                Informe a dose real ministrada, não a prescrição prevista. Sem registros, deixe esta
                seção vazia.
              </p>
              {adminEntries.map((m, i) => (
                <div key={m.key} className="space-y-2 rounded-md bg-muted/40 p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Administração {i + 1}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      type="button"
                      aria-label={`Remover administração ${i + 1}`}
                      onClick={() => setAdminEntries((prev) => prev.filter((x) => x.key !== m.key))}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label htmlFor={`admin-med-${m.key}`}>Medicamento *</Label>
                      <Input
                        id={`admin-med-${m.key}`}
                        value={m.medication}
                        maxLength={120}
                        onChange={(e) => changeAdminEntry(m.key, 'medication', e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`admin-dose-${m.key}`}>Dose administrada *</Label>
                      <Input
                        id={`admin-dose-${m.key}`}
                        value={m.dose}
                        maxLength={80}
                        onChange={(e) => changeAdminEntry(m.key, 'dose', e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`admin-route-${m.key}`}>Via utilizada *</Label>
                      <Input
                        id={`admin-route-${m.key}`}
                        value={m.route}
                        maxLength={80}
                        onChange={(e) => changeAdminEntry(m.key, 'route', e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`admin-time-${m.key}`}>Data e hora da administração *</Label>
                      <Input
                        id={`admin-time-${m.key}`}
                        type="datetime-local"
                        value={m.administeredAt}
                        min={shiftWindow ? clinicalLocalDateTime(shiftWindow.start) : undefined}
                        max={clinicalLocalDateTime(
                          shiftWindow && shiftWindow.end <= new Date()
                            ? new Date(shiftWindow.end.getTime() - 60000)
                            : new Date(),
                        )}
                        onChange={(e) => changeAdminEntry(m.key, 'administeredAt', e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </section>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEvolutionOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSubmitEvolution}>Registrar evolução</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
