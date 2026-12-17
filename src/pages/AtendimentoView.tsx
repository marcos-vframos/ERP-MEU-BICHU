import React, { useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { useLoyaltyState } from '@/contexts/LoyaltyStateContext'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Play,
  RotateCcw,
  Calendar,
  PawPrint,
  User,
  Phone,
  FileText,
  Activity,
  ShieldCheck,
} from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'

interface AtendimentoViewProps {
  initialAppointmentId?: string
  onNavigateToPetRecord?: (petId: string) => void
}

export const AtendimentoView: React.FC<AtendimentoViewProps> = ({
  initialAppointmentId,
  onNavigateToPetRecord,
}) => {
  const {
    appointments,
    updateAppointmentStatus,
    pets,
    tutors,
    currentCompany,
    currentUnit,
    currentProfile,
  } = useAppState()
  const { scoreService } = useLoyaltyState()

  // Filtra agendamentos da empresa e unidade ativas
  const companyAppointments = appointments.filter(
    (a) => a.companyId === currentCompany.id && a.unitId === currentUnit.id,
  )

  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string>(() => {
    if (initialAppointmentId) return initialAppointmentId
    return companyAppointments[0]?.id || ''
  })

  // Modal de Reagendamento
  const [isRescheduleOpen, setIsRescheduleOpen] = useState(false)
  const [rescheduleDate, setRescheduleDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [rescheduleTime, setRescheduleTime] = useState('10:00')

  // Modal de Cancelamento
  const [isCancelOpen, setIsCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')

  const activeAppointment =
    appointments.find((a) => a.id === selectedAppointmentId) || companyAppointments[0]

  const activePet = activeAppointment ? pets.find((p) => p.id === activeAppointment.petId) : null
  const activeTutor = activeAppointment
    ? tutors.find((t) => t.id === activeAppointment.tutorId)
    : null

  // Histórico de serviços deste pet na empresa
  const petServiceHistory = activePet
    ? appointments.filter((a) => a.petId === activePet.id && a.companyId === currentCompany.id)
    : []

  const handleStart = () => {
    if (!activeAppointment) return
    updateAppointmentStatus(activeAppointment.id, 'start')
  }

  const handleComplete = () => {
    if (!activeAppointment) return
    const res = updateAppointmentStatus(activeAppointment.id, 'complete')
    if (!res.success) return
    // FIDELIDADE: credita pontos ao tutor do atendimento concluído (idempotente por ID)
    scoreService({
      id: activeAppointment.id,
      tutorId: activeAppointment.tutorId,
      serviceLabel: activeAppointment.serviceLabel,
      price: activeAppointment.price,
      petName: activeAppointment.petName,
      companyId: activeAppointment.companyId,
    })
  }

  const handleNoShow = () => {
    if (!activeAppointment) return
    if (
      window.confirm(`Confirmar registro de falta (No-show) para ${activeAppointment.petName}?`)
    ) {
      updateAppointmentStatus(activeAppointment.id, 'no_show')
    }
  }

  const handleConfirmCancel = () => {
    if (!activeAppointment) return
    updateAppointmentStatus(activeAppointment.id, 'cancel', { reason: cancelReason })
    setIsCancelOpen(false)
    setCancelReason('')
  }

  const handleConfirmReschedule = () => {
    if (!activeAppointment) return
    updateAppointmentStatus(activeAppointment.id, 'reschedule', {
      newDate: rescheduleDate,
      newTime: rescheduleTime,
    })
    setIsRescheduleOpen(false)
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-lg border bg-card/60 backdrop-blur-sm shadow-sm">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Activity className="w-5 h-5 text-primary" />
            Painel Contextual de Atendimento
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Gerencie o ciclo de vida do serviço: iniciar, concluir, reagendar, cancelar ou registrar
            falta.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs text-primary border-primary/40 font-mono">
            Operador: {currentProfile.name}
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Coluna Esquerda: Fila e Seletor de Atendimento */}
        <Card className="border shadow-sm h-fit">
          <CardHeader className="pb-3 border-b border-border/50">
            <CardTitle className="text-sm font-semibold flex items-center justify-between">
              <span>Atendimentos da Unidade</span>
              <Badge variant="secondary" className="text-xs">
                {companyAppointments.length}
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs">
              Selecione um pet para carregar o painel contextual
            </CardDescription>
          </CardHeader>

          <CardContent className="p-0 divide-y divide-border/50 max-h-[580px] overflow-y-auto">
            {companyAppointments.length === 0 ? (
              <EmptyState
                icon={Calendar}
                title="Nenhum atendimento hoje"
                description="A fila desta unidade aparece aqui conforme a agenda do dia — confira a Agenda para encaixar."
              />
            ) : (
              companyAppointments.map((apt) => {
                const isSelected = apt.id === activeAppointment?.id
                return (
                  <div
                    key={apt.id}
                    className={`p-3 cursor-pointer transition-colors text-xs flex items-center justify-between ${
                      isSelected ? 'bg-primary/15 border-l-4 border-l-primary' : 'hover:bg-muted/40'
                    }`}
                    onClick={() => setSelectedAppointmentId(apt.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setSelectedAppointmentId(apt.id)
                      }
                    }}
                    role="button"
                    tabIndex={0}
                  >
                    <div>
                      <div className="font-semibold text-foreground flex items-center gap-1.5">
                        <PawPrint className="w-3.5 h-3.5 text-primary" />
                        {apt.petName}
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {apt.serviceLabel} • {apt.timeSlot}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        Tutor: {apt.tutorName}
                      </div>
                    </div>

                    <Badge
                      variant="outline"
                      className={`text-[10px] capitalize ${
                        apt.status === 'in_progress'
                          ? 'border-amber-500/50 bg-amber-500/10 text-amber-400'
                          : apt.status === 'completed'
                            ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-400'
                            : apt.status === 'confirmed'
                              ? 'border-blue-500/50 bg-blue-500/10 text-blue-400'
                              : 'border-destructive/40 text-destructive'
                      }`}
                    >
                      {apt.status === 'in_progress'
                        ? 'Em curso'
                        : apt.status === 'completed'
                          ? 'Concluído'
                          : apt.status === 'confirmed'
                            ? 'Aguardando'
                            : apt.status === 'no_show'
                              ? 'Falta'
                              : apt.status === 'cancelled'
                                ? 'Cancelado'
                                : 'Reagendado'}
                    </Badge>
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>

        {/* Coluna Central e Direita: Painel de Controle Contextual do Atendimento */}
        <div className="lg:col-span-2 space-y-6">
          {!activeAppointment ? (
            <Card>
              <EmptyState
                icon={PawPrint}
                title="Nenhum atendimento selecionado"
                description="Escolha um atendimento na lista à esquerda para iniciar, concluir ou reagendar."
                className="py-12"
              />
            </Card>
          ) : (
            <>
              {/* Card de Ações Rápidas de Fluxo (Critério de Aceite 4) */}
              <Card className="border shadow-sm border-primary/30">
                <CardHeader className="pb-3 bg-muted/20 border-b border-border/50">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-lg font-bold flex items-center gap-2">
                        <span>{activeAppointment.petName}</span>
                        <Badge
                          className={`text-xs ${
                            activeAppointment.status === 'in_progress'
                              ? 'bg-amber-500 text-white'
                              : activeAppointment.status === 'completed'
                                ? 'bg-emerald-500 text-white'
                                : activeAppointment.status === 'confirmed'
                                  ? 'bg-blue-500 text-white'
                                  : 'bg-destructive text-white'
                          }`}
                        >
                          {activeAppointment.status === 'in_progress'
                            ? 'Em Andamento'
                            : activeAppointment.status === 'completed'
                              ? 'Concluído com Sucesso'
                              : activeAppointment.status === 'confirmed'
                                ? 'Confirmado (Aguardando)'
                                : activeAppointment.status === 'no_show'
                                  ? 'Falta Registrada (No-show)'
                                  : activeAppointment.status === 'cancelled'
                                    ? 'Cancelado'
                                    : 'Reagendado'}
                        </Badge>
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Serviço:{' '}
                        <strong className="text-foreground">
                          {activeAppointment.serviceLabel}
                        </strong>{' '}
                        • Horário: {activeAppointment.timeSlot} ({activeAppointment.durationMinutes}{' '}
                        min)
                      </CardDescription>
                    </div>

                    <div className="text-right">
                      <span className="text-xs text-muted-foreground block">Valor declarado</span>
                      <span className="text-base font-bold text-foreground">
                        {new Intl.NumberFormat('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                        }).format(activeAppointment.price)}
                      </span>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="pt-4 space-y-4">
                  {/* Botões de Ação do Ciclo de Vida */}
                  <div className="flex flex-wrap items-center gap-2">
                    {/* 1. Iniciar */}
                    <Button
                      size="sm"
                      variant="default"
                      className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                      onClick={handleStart}
                      disabled={activeAppointment.status !== 'confirmed'}
                    >
                      <Play className="w-3.5 h-3.5" /> Iniciar Atendimento
                    </Button>

                    {/* 2. Concluir */}
                    <Button
                      size="sm"
                      variant="default"
                      className="gap-1.5 bg-primary hover:bg-primary/90 text-white text-xs"
                      onClick={handleComplete}
                      disabled={
                        activeAppointment.status !== 'in_progress' &&
                        activeAppointment.status !== 'confirmed'
                      }
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Concluir Atendimento
                    </Button>

                    {/* 3. Reagendar */}
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5 text-xs border-border"
                      onClick={() => setIsRescheduleOpen(true)}
                    >
                      <Calendar className="w-3.5 h-3.5 text-blue-400" /> Reagendar
                    </Button>

                    {/* 4. Registrar Falta */}
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5 text-xs border-amber-500/40 text-amber-400 hover:bg-amber-500/10"
                      onClick={handleNoShow}
                      disabled={activeAppointment.status === 'completed'}
                    >
                      <AlertTriangle className="w-3.5 h-3.5" /> Registrar Falta
                    </Button>

                    {/* 5. Cancelar */}
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5 text-xs border-destructive/40 text-destructive hover:bg-destructive/10"
                      onClick={() => setIsCancelOpen(true)}
                      disabled={activeAppointment.status === 'completed'}
                    >
                      <XCircle className="w-3.5 h-3.5" /> Cancelar
                    </Button>
                  </div>

                  {/* Informações Rápidas do Pet & Tutor */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border/50 text-xs">
                    <div className="space-y-1.5">
                      <span className="font-semibold text-muted-foreground flex items-center gap-1">
                        <User className="w-3.5 h-3.5" /> Dados do Tutor:
                      </span>
                      <p className="font-medium text-foreground">{activeAppointment.tutorName}</p>
                      <p className="text-muted-foreground flex items-center gap-1">
                        <Phone className="w-3 h-3" /> {activeAppointment.tutorPhone}
                      </p>
                      {activeTutor && (
                        <p className="text-muted-foreground text-[11px]">
                          Endereço: {activeTutor.address}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <span className="font-semibold text-muted-foreground flex items-center gap-1">
                        <PawPrint className="w-3.5 h-3.5" /> Ficha Resumida do Pet:
                      </span>
                      {activePet ? (
                        <>
                          <p className="font-medium text-foreground">
                            {activePet.name} ({activePet.species}, {activePet.breed}) • Peso:{' '}
                            {activePet.weightKg} kg (BCS {activePet.bcs}/9)
                          </p>
                          <p className="text-muted-foreground text-[11px]">
                            Pelagem: {activePet.coatDescription}
                          </p>
                          <p className="text-amber-400 text-[11px] font-medium">
                            Alergias/Atenção: {activePet.allergies || 'Nenhuma'}
                          </p>
                          {onNavigateToPetRecord && (
                            <Button
                              variant="link"
                              size="sm"
                              className="p-0 h-auto text-xs text-primary font-medium"
                              onClick={() => onNavigateToPetRecord(activePet.id)}
                            >
                              Ver Prontuário Completo do Pet &rarr;
                            </Button>
                          )}
                        </>
                      ) : (
                        <p className="text-muted-foreground">Ficha não encontrada.</p>
                      )}
                    </div>
                  </div>

                  {/* Observações da Reserva */}
                  {activeAppointment.notes && (
                    <div className="p-3 rounded-md bg-muted/40 border border-border/60 text-xs space-y-1">
                      <span className="font-semibold text-foreground flex items-center gap-1">
                        <FileText className="w-3.5 h-3.5 text-primary" /> Observações do
                        Agendamento:
                      </span>
                      <p className="text-muted-foreground">{activeAppointment.notes}</p>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Histórico do Pet na Empresa (Critério de Aceite 4: Mudança de Situação Registrada) */}
              <Card className="border shadow-sm">
                <CardHeader className="pb-3 border-b border-border/50">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <RotateCcw className="w-4 h-4 text-primary" />
                    Histórico de Serviços & Trilha Operacional deste Pet
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Registro de atendimentos e alterações de status de {
                      activeAppointment.petName
                    }{' '}
                    na {currentCompany.name}
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-4 space-y-3">
                  {/* Trilha do Atendimento Atual */}
                  {activeAppointment.historyLog && activeAppointment.historyLog.length > 0 && (
                    <div className="space-y-1.5 pb-3 border-b border-border/50">
                      <span className="text-xs font-semibold text-foreground block">
                        Trilha de Eventos deste Atendimento ({activeAppointment.id}):
                      </span>
                      <div className="space-y-1">
                        {activeAppointment.historyLog.map((log, idx) => (
                          <div
                            key={idx}
                            className="text-xs font-mono bg-muted/40 p-1.5 rounded text-muted-foreground flex items-center gap-2"
                          >
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span>{log}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Histórico de Todos os Atendimentos Anteriores do Pet nesta Empresa */}
                  <span className="text-xs font-semibold text-foreground block">
                    Todos os Atendimentos do Pet nesta Empresa:
                  </span>
                  <div className="divide-y divide-border/40 text-xs">
                    {petServiceHistory.map((pastApt) => (
                      <div key={pastApt.id} className="py-2.5 flex items-center justify-between">
                        <div>
                          <div className="font-medium text-foreground">
                            {pastApt.serviceLabel} • Data:{' '}
                            {pastApt.date.split('-').reverse().join('/')} às {pastApt.timeSlot}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            Profissional: {pastApt.staffName} • Duração: {pastApt.durationMinutes}{' '}
                            min
                          </div>
                        </div>

                        <Badge variant="outline" className="capitalize text-[10px]">
                          {pastApt.status === 'completed'
                            ? 'Concluído'
                            : pastApt.status === 'in_progress'
                              ? 'Em Andamento'
                              : pastApt.status === 'no_show'
                                ? 'Falta'
                                : pastApt.status === 'cancelled'
                                  ? 'Cancelado'
                                  : pastApt.status === 'rescheduled'
                                    ? 'Reagendado'
                                    : 'Confirmado'}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>

      {/* Modal de Reagendamento */}
      <Dialog open={isRescheduleOpen} onOpenChange={setIsRescheduleOpen}>
        <DialogContent className="sm:max-w-md bg-card text-foreground">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">Reagendar Atendimento</DialogTitle>
            <DialogDescription className="text-xs">
              Informe a nova data e horário para {activeAppointment?.petName}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label htmlFor="reschedule-date">Nova Data</Label>
              <Input
                id="reschedule-date"
                type="date"
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="reschedule-time">Novo Horário</Label>
              <Input
                id="reschedule-time"
                type="time"
                value={rescheduleTime}
                onChange={(e) => setRescheduleTime(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsRescheduleOpen(false)}
              className="text-xs"
            >
              Voltar
            </Button>
            <Button
              size="sm"
              onClick={handleConfirmReschedule}
              className="text-xs bg-primary hover:bg-primary/90"
            >
              Confirmar Reagendamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal de Cancelamento */}
      <Dialog open={isCancelOpen} onOpenChange={setIsCancelOpen}>
        <DialogContent className="sm:max-w-md bg-card text-foreground">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">Cancelar Atendimento</DialogTitle>
            <DialogDescription className="text-xs">
              Tem certeza que deseja cancelar o atendimento de {activeAppointment?.petName}?
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-2 text-xs">
            <Label htmlFor="cancel-reason">Motivo do Cancelamento</Label>
            <Textarea
              id="cancel-reason"
              placeholder="Ex.: Tutor solicitou cancelamento devido a imprevisto pessoal..."
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="text-xs"
            />
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsCancelOpen(false)}
              className="text-xs"
            >
              Voltar
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleConfirmCancel}
              className="text-xs"
            >
              Confirmar Cancelamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
