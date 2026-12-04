import React, { useMemo, useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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
import { Activity, BedDouble, ClipboardPlus, DoorOpen, LogOut } from 'lucide-react'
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
    currentProfile,
    admitToBed,
    dischargeFromBed,
    addEvolution,
    canEditClinical,
  } = useAppState()

  const companyBeds = useMemo(
    () => beds.filter((b) => b.companyId === currentCompany.id),
    [beds, currentCompany.id],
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
    setEvolutionShift('manha')
    setEvolutionText('')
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
      appetite: true,
      hydration: true,
      medicationsGiven: false,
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
            Leitos com ocupação em tempo real, motivo da internação, plano terapêutico e evoluções
            registradas por turno.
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
                              </Badge>
                              <span className="text-[9px] text-muted-foreground">
                                {ev.recordedAt} • {ev.authorName}
                              </span>
                            </div>
                            <p className="text-[11px]">{ev.observation}</p>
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
                  {pets.map((p) => (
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
                placeholder="Ex.: fluidoterapia 60 mL/kg/dia, antiemético 8/8h, reavaliação a cada 12h."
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
        <DialogContent className="sm:max-w-md bg-card text-foreground">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">Evolução do turno</DialogTitle>
            <DialogDescription className="text-xs">
              Registro assinado pela equipe do turno selecionado.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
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
                  <SelectItem value="manha">Manhã</SelectItem>
                  <SelectItem value="tarde">Tarde</SelectItem>
                  <SelectItem value="noite">Noite</SelectItem>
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
