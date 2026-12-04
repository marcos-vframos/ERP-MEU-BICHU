import React, { useMemo, useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import {
  AlertTriangle,
  ArrowRight,
  CircleCheck,
  ClipboardList,
  FileText,
  HeartPulse,
  LogOut,
  RotateCcw,
  Stethoscope,
  Thermometer,
} from 'lucide-react'
import { toast } from 'sonner'
import type { TriageRecord } from '@/types/petErp'

const STAGE_LABEL: Record<string, string> = {
  fila: 'Fila de espera',
  triagem: 'Triado',
  consulta: 'Em consulta',
  alta: 'Alta concedida',
  reinternacao: 'Reinternação',
}

const PRIORITY_BADGE: Record<string, string> = {
  eletivo: 'border-sky-500/50 text-sky-400',
  urgente: 'border-amber-500/50 text-amber-400',
  emergencia: 'border-red-500/50 text-red-400',
}

const PRIORITY_LABEL: Record<string, string> = {
  eletivo: 'Rotina (eletivo)',
  urgente: 'Urgência',
  emergencia: 'Emergência',
}

export const AtendimentoClinicoView: React.FC = () => {
  const {
    appointments,
    pets,
    currentCompany,
    currentProfile,
    careStages,
    triages,
    discharges,
    registerTriage,
    startClinicalConsultation,
    concludeClinicalCare,
    canEditClinical,
  } = useAppState()

  const [triageDialogOpen, setTriageDialogOpen] = useState(false)
  const [triageAppointmentId, setTriageAppointmentId] = useState<string | null>(null)
  const [temperature, setTemperature] = useState('38.5')
  const [heartRate, setHeartRate] = useState('90')
  const [respiratoryRate, setRespiratoryRate] = useState('24')
  const [refillTime, setRefillTime] = useState('< 2s')
  const [membranes, setMembranes] = useState<TriageRecord['mucousMembranes']>('rosadas')
  const [painScore, setPainScore] = useState('0')
  const [complaint, setComplaint] = useState('')
  const [priority, setPriority] = useState<TriageRecord['priority']>('eletivo')

  const [dischargeDialogOpen, setDischargeDialogOpen] = useState(false)
  const [dischargeAppointmentId, setDischargeAppointmentId] = useState<string | null>(null)
  const [dischargeStage, setDischargeStage] = useState<'alta' | 'reinternacao'>('alta')
  const [dischargeReason, setDischargeReason] = useState('')

  const clinicalAppointments = useMemo(
    () => appointments.filter((apt) => apt.companyId === currentCompany.id),
    [appointments, currentCompany.id],
  )

  const queue = clinicalAppointments.filter((a) => (careStages[a.id] ?? 'fila') === 'fila')
  const triaged = clinicalAppointments.filter((a) => (careStages[a.id] ?? 'fila') === 'triagem')
  const inConsult = clinicalAppointments.filter((a) => (careStages[a.id] ?? 'fila') === 'consulta')
  const concluded = clinicalAppointments.filter((a) => {
    const stage = careStages[a.id] ?? 'fila'
    return stage === 'alta' || stage === 'reinternacao'
  })

  const stageBadgeClass = (stage: string) => {
    switch (stage) {
      case 'fila':
        return 'border-sky-500/50 text-sky-400'
      case 'triagem':
        return 'border-amber-500/50 text-amber-400'
      case 'consulta':
        return 'border-blue-500/50 text-blue-400'
      case 'alta':
        return 'border-emerald-500/50 text-emerald-400'
      default:
        return 'border-purple-500/50 text-purple-400'
    }
  }

  const openTriageDialog = (appointmentId: string) => {
    setTriageAppointmentId(appointmentId)
    setTriageDialogOpen(true)
  }

  const handleSubmitTriage = () => {
    if (!triageAppointmentId) return
    if (!complaint.trim()) {
      toast.error('Informe a queixa principal do paciente.')
      return
    }
    const apt = appointments.find((a) => a.id === triageAppointmentId)
    if (!apt) return

    registerTriage({
      appointmentId: triageAppointmentId,
      petId: apt.petId,
      temperatureC: Number(temperature) || 38.5,
      heartRateBpm: Number(heartRate) || 90,
      respiratoryRateBpm: Number(respiratoryRate) || 24,
      capillaryRefillTime: refillTime,
      mucousMembranes: membranes,
      painScore: Number(painScore) || 0,
      chiefComplaint: complaint.trim(),
      priority,
    })

    setTriageDialogOpen(false)
    setComplaint('')
    setPriority('eletivo')
  }

  const openDischargeDialog = (appointmentId: string, stage: 'alta' | 'reinternacao') => {
    setDischargeAppointmentId(appointmentId)
    setDischargeStage(stage)
    setDischargeReason('')
    setDischargeDialogOpen(true)
  }

  const handleSubmitDischarge = () => {
    if (!dischargeAppointmentId) return
    if (!dischargeReason.trim()) {
      toast.error('Descreva o motivo da alta ou da reinternação.')
      return
    }
    concludeClinicalCare(dischargeAppointmentId, dischargeStage, dischargeReason.trim())
    setDischargeDialogOpen(false)
  }

  const renderPetCard = (
    apt: (typeof appointments)[0],
    actions: React.ReactNode,
    stage: string,
  ) => {
    const pet = pets.find((p) => p.id === apt.petId)
    const triage = triages.find((t) => t.appointmentId === apt.id)
    const stageOfCare = careStages[apt.id] ?? 'fila'
    const isConcluded = stageOfCare === 'alta' || stageOfCare === 'reinternacao'
    const discharge = discharges.find((d) => d.appointmentId === apt.id)

    return (
      <div
        key={apt.id}
        className="p-3.5 rounded-lg border border-border/60 bg-card shadow-sm space-y-2.5"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-sm font-semibold text-foreground">
              {apt.petName}{' '}
              <span className="text-[11px] font-normal text-muted-foreground">
                ({pet?.species || 'pet'} • {pet?.breed || 'raça não informada'})
              </span>
            </div>
            <div className="text-[11px] text-muted-foreground">
              Serviço: {apt.serviceLabel} • {apt.date.split('-').reverse().join('/')} às{' '}
              {apt.timeSlot}
            </div>
          </div>
          <Badge variant="outline" className={cn('text-[10px]', stageBadgeClass(stage))}>
            {STAGE_LABEL[stage] || stage}
          </Badge>
        </div>

        {triage && (
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
            <Thermometer className="w-3 h-3 text-primary" />
            <span>
              T° {triage.temperatureC.toFixed(1)}°C • FC {triage.heartRateBpm} bpm • FR{' '}
              {triage.respiratoryRateBpm} mpm • TPR {triage.capillaryRefillTime} • Dor{' '}
              {triage.painScore}/10
            </span>
          </div>
        )}

        {triage && (
          <p className="text-[11px] text-foreground bg-muted/40 rounded p-2 border border-border/40">
            <strong className="text-primary">Queixa:</strong> {triage.chiefComplaint}
          </p>
        )}

        {isConcluded && discharge && (
          <p className="text-[11px] text-muted-foreground">
            <strong className={discharge.stage === 'alta' ? 'text-emerald-400' : 'text-purple-400'}>
              {discharge.stage === 'alta' ? 'Alta' : 'Reinternação'}
            </strong>{' '}
            por {discharge.decidedBy}: {discharge.reason}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">{actions}</div>
      </div>
    )
  }

  const triageAction = (aptId: string) => (
    <Button size="sm" className="text-xs gap-1.5" onClick={() => openTriageDialog(aptId)}>
      <ClipboardList className="w-3.5 h-3.5" /> Registrar triagem
    </Button>
  )

  const consultAction = (aptId: string) => (
    <Button size="sm" className="text-xs gap-1.5" onClick={() => startClinicalConsultation(aptId)}>
      <Stethoscope className="w-3.5 h-3.5" /> Iniciar consulta
    </Button>
  )

  const dischargeActions = (aptId: string) => (
    <>
      <Button
        size="sm"
        variant="outline"
        className="text-xs gap-1.5 border-emerald-500/50 text-emerald-400 hover:bg-emerald-500/10"
        onClick={() => openDischargeDialog(aptId, 'alta')}
      >
        <CircleCheck className="w-3.5 h-3.5" /> Conceder alta
      </Button>
      <Button
        size="sm"
        variant="outline"
        className="text-xs gap-1.5 border-purple-500/50 text-purple-400 hover:bg-purple-500/10"
        onClick={() => openDischargeDialog(aptId, 'reinternacao')}
      >
        <RotateCcw className="w-3.5 h-3.5" /> Reinternar
      </Button>
    </>
  )

  const readOnlyNotice = (
    <Badge variant="outline" className="text-[10px] border-amber-500/50 text-amber-400 gap-1.5">
      <AlertTriangle className="w-3 h-3" /> Somente leitura — sem CRMV ativo
    </Badge>
  )

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-lg border bg-card/60 backdrop-blur-sm shadow-sm">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <HeartPulse className="w-5 h-5 text-primary" />
            Atendimento Clínico — {currentCompany.name}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Fluxo clínico: fila → triagem (sinais vitais, queixa) → consulta → alta/reinternação,
            com trilha operacional registrada em cada etapa.
          </p>
        </div>
        {!canEditClinical ? (
          readOnlyNotice
        ) : (
          <Badge
            variant="outline"
            className="text-[10px] text-emerald-400 border-emerald-500/40 gap-1.5"
          >
            <Stethoscope className="w-3 h-3" /> Credencial clínica ativa: {currentProfile.name}
          </Badge>
        )}
      </div>

      <Tabs defaultValue="fila" className="space-y-4">
        <TabsList className="bg-muted/50 p-1 border border-border flex-wrap h-auto">
          <TabsTrigger value="fila" className="text-xs gap-1.5">
            Fila ({queue.length})
          </TabsTrigger>
          <TabsTrigger value="triagem" className="text-xs gap-1.5">
            Triados ({triaged.length})
          </TabsTrigger>
          <TabsTrigger value="consulta" className="text-xs gap-1.5">
            Em consulta ({inConsult.length})
          </TabsTrigger>
          <TabsTrigger value="concluidos" className="text-xs gap-1.5">
            Concluídos ({concluded.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="fila" className="space-y-3">
          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
            <ArrowRight className="w-3.5 h-3.5 text-primary" /> Pacientes aguardando triagem
            veterinária.
          </p>
          {queue.length === 0 ? (
            <Card className="p-8 text-center text-xs text-muted-foreground">
              Nenhum paciente na fila de espera.
            </Card>
          ) : (
            queue.map((apt) => renderPetCard(apt, triageAction(apt.id), 'fila'))
          )}
        </TabsContent>

        <TabsContent value="triagem" className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Triagem concluída, aguardando início da consulta pelo médico veterinário.
          </p>
          {triaged.length === 0 ? (
            <Card className="p-8 text-center text-xs text-muted-foreground">
              Nenhum paciente triado aguardando consulta.
            </Card>
          ) : (
            triaged.map((apt) => renderPetCard(apt, consultAction(apt.id), 'triagem'))
          )}
        </TabsContent>

        <TabsContent value="consulta" className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Consultas em andamento. Ao finalizar, conceda alta ou solicite reinternação.
          </p>
          {inConsult.length === 0 ? (
            <Card className="p-8 text-center text-xs text-muted-foreground">
              Nenhuma consulta em andamento.
            </Card>
          ) : (
            inConsult.map((apt) => renderPetCard(apt, dischargeActions(apt.id), 'consulta'))
          )}
        </TabsContent>

        <TabsContent value="concluidos" className="space-y-3">
          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-primary" /> Atendimentos finalizados com trilha
            operacional completa.
          </p>
          {concluded.length === 0 ? (
            <Card className="p-8 text-center text-xs text-muted-foreground">
              Nenhum atendimento concluído ainda.
            </Card>
          ) : (
            concluded.map((apt) => renderPetCard(apt, null, careStages[apt.id] ?? 'alta'))
          )}
        </TabsContent>
      </Tabs>

      {/* Dialog de Triagem */}
      <Dialog open={triageDialogOpen} onOpenChange={setTriageDialogOpen}>
        <DialogContent className="sm:max-w-lg bg-card text-foreground max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-primary" /> Triagem Clínica
            </DialogTitle>
            <DialogDescription className="text-xs">
              Registre sinais vitais e a queixa principal para liberar o paciente para a consulta.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label htmlFor="triage-temp">Temperatura (°C)</Label>
                <Input
                  id="triage-temp"
                  type="number"
                  step="0.1"
                  value={temperature}
                  onChange={(e) => setTemperature(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="triage-hr">FC (bpm)</Label>
                <Input
                  id="triage-hr"
                  type="number"
                  value={heartRate}
                  onChange={(e) => setHeartRate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="triage-rr">FR (mpm)</Label>
                <Input
                  id="triage-rr"
                  type="number"
                  value={respiratoryRate}
                  onChange={(e) => setRespiratoryRate(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label htmlFor="triage-refill">TPC</Label>
                <Input
                  id="triage-refill"
                  value={refillTime}
                  onChange={(e) => setRefillTime(e.target.value)}
                  placeholder="< 2s"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="triage-membranes">Mucosas</Label>
                <Select
                  value={membranes}
                  onValueChange={(v) => setMembranes(v as typeof membranes)}
                >
                  <SelectTrigger id="triage-membranes">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rosa">Rosa</SelectItem>
                    <SelectItem value="palidas">Pálidas</SelectItem>
                    <SelectItem value="cianoticas">Cianóticas</SelectItem>
                    <SelectItem value="ictericas">Ictéricas</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="triage-pain">Dor (0-10)</Label>
                <Input
                  id="triage-pain"
                  type="number"
                  min={0}
                  max={10}
                  value={painScore}
                  onChange={(e) => setPainScore(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="triage-complaint">Queixa principal *</Label>
              <Textarea
                id="triage-complaint"
                value={complaint}
                onChange={(e) => setComplaint(e.target.value)}
                placeholder="Ex.: apatia e recusa alimentar há 2 dias, vômitos intermitentes."
                required
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="triage-priority">Prioridade</Label>
              <Select value={priority} onValueChange={(v) => setPriority(v as typeof priority)}>
                <SelectTrigger id="triage-priority">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="rotina">Rotina</SelectItem>
                  <SelectItem value="urgencia">Urgência</SelectItem>
                  <SelectItem value="emergencia">Emergência</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setTriageDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSubmitTriage}>Registrar triagem</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog de Alta / Reinternação */}
      <Dialog open={dischargeDialogOpen} onOpenChange={setDischargeDialogOpen}>
        <DialogContent className="sm:max-w-md bg-card text-foreground">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold flex items-center gap-2">
              {dischargeStage === 'alta' ? (
                <>
                  <LogOut className="w-5 h-5 text-emerald-400" /> Conceder alta
                </>
              ) : (
                <>
                  <RotateCcw className="w-5 h-5 text-purple-400" /> Solicitar reinternação
                </>
              )}
            </DialogTitle>
            <DialogDescription className="text-xs">
              O registro entra na trilha operacional do atendimento e fica disponível no prontuário
              do pet.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-2 text-xs">
            <Label htmlFor="discharge-reason">Motivo *</Label>
            <Textarea
              id="discharge-reason"
              value={dischargeReason}
              onChange={(e) => setDischargeReason(e.target.value)}
              placeholder="Ex.: paciente estável, sem dor, aceitando dieta. Alta com medicação por 5 dias."
            />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDischargeDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              className={
                dischargeStage === 'alta'
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-purple-600 hover:bg-purple-700 text-white'
              }
              onClick={handleSubmitDischarge}
            >
              Confirmar {dischargeStage === 'alta' ? 'alta' : 'reinternação'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
