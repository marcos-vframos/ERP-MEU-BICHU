import React, { useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { toast } from '@/hooks/use-toast'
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
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { DEMO_SERVICES } from '@/data/demoData'
import { ServiceType } from '@/types/petErp'
import { getServicesForSegments } from '@/lib/segmentServices'
import { AgendaWeekGrid } from '@/components/agenda/AgendaWeekGrid'
import { AGENDA_MODE_LABELS, useAgendaMode, type AgendaMode } from '@/services/agenda/agendaMode'
import {
  AGENDA_CONFLICT_MESSAGE,
  findAgendaConflicts,
  slotToMinutes,
} from '@/services/agenda/agendaApi'
import { withIdempotencyKey } from '@/services/agenda/httpAgendaApi'
import type { AgendamentoV1, AppointmentLike } from '@/services/agenda/types'
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'

interface AgendaViewProps {
  onSelectAppointmentForCare?: (appointmentId: string) => void
}

export const AgendaView: React.FC<AgendaViewProps> = ({ onSelectAppointmentForCare }) => {
  const {
    currentCompany,
    currentUnit,
    activeSegments,
    appointments,
    tutors,
    pets,
    demoProfiles,
    createAppointment,
  } = useAppState()

  const { mode, setMode, buildAdapter, homologacaoSemSessao } = useAgendaMode()
  const isHomolog = mode === 'homologacao'

  const [selectedDate, setSelectedDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10),
  )
  const [filterStaff, setFilterStaff] = useState<string>('all')
  const [filterStatus, setFilterStatus] = useState<string>('all')

  // ===== HOMOLOGAÇÃO: agendamentos reais vindos da base =====
  const [homologAppointments, setHomologAppointments] = useState<AgendamentoV1[]>([])
  const [homologLoading, setHomologLoading] = useState(false)
  const [homologError, setHomologError] = useState<string | null>(null)
  const [creatingRemote, setCreatingRemote] = useState(false)

  const loadHomolog = React.useCallback(async () => {
    setHomologLoading(true)
    setHomologError(null)
    try {
      const res = await buildAdapter().listAgendamentos()
      if (!res.success) {
        setHomologAppointments([])
        setHomologError(res.message)
        toast({
          title: 'Falha na listagem (HOMOLOGAÇÃO)',
          description: res.message,
          variant: 'destructive',
        })
        return
      }
      setHomologAppointments(res.data ?? [])
    } finally {
      setHomologLoading(false)
    }
  }, [buildAdapter])

  React.useEffect(() => {
    if (isHomolog && !homologacaoSemSessao) {
      void loadHomolog()
    }
    if (!isHomolog) {
      setHomologAppointments([])
      setHomologError(null)
    }
    // Recarrega ao voltar para DEMO: zera a lista real e revalida ao voltar.
  }, [isHomolog, homologacaoSemSessao, loadHomolog])

  // ===== Semana exibida na grade (domingo a sábado da data selecionada) =====
  const weekDays = React.useMemo(() => {
    const [y, m, d] = selectedDate.split('-').map(Number)
    const base = new Date(y, (m || 1) - 1, d || 1)
    const sunday = new Date(base)
    sunday.setDate(base.getDate() - base.getDay())
    const pad = (n: number) => String(n).padStart(2, '0')
    return Array.from({ length: 7 }, (_, i) => {
      const day = new Date(sunday)
      day.setDate(sunday.getDate() + i)
      return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`
    })
  }, [selectedDate])

  const weekLabel = React.useMemo(() => {
    const fmt = (iso: string) => iso.split('-').reverse().join('/')
    return `${fmt(weekDays[0])} — ${fmt(weekDays[6])}`
  }, [weekDays])

  const shiftWeek = (delta: number) => {
    const [y, m, d] = weekDays[3].split('-').map(Number)
    const next = new Date(y, (m || 1) - 1, (d || 1) + delta * 7)
    const pad = (n: number) => String(n).padStart(2, '0')
    setSelectedDate(`${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}`)
  }

  // Estado do Modal de Agendamento Sobreposto
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [modalTimeSlot, setModalTimeSlot] = useState('09:00')
  const [modalDate, setModalDate] = useState(selectedDate)
  const [selectedTutorId, setSelectedTutorId] = useState('')
  const [selectedPetId, setSelectedPetId] = useState('')
  const [selectedService, setSelectedService] = useState<ServiceType>('banho')
  const [selectedStaffId, setSelectedStaffId] = useState(demoProfiles[0]?.id || '')
  const [durationMinutes, setDurationMinutes] = useState(60)
  const [notes, setNotes] = useState('')
  const [modalError, setModalError] = useState<string | null>(null)

  // Serviços habilitados pelo segmento ativo da empresa (matriz de segmentos)
  const allowedServices = React.useMemo(
    () => getServicesForSegments(activeSegments, currentCompany.services),
    [activeSegments, currentCompany.services],
  )

  // Agendamentos exibidos: DEMO = estado local; HOMOLOGAÇÃO = dados reais da API.
  const sourceAppointments: AppointmentLike[] = isHomolog ? homologAppointments : appointments

  // Filtra agendamentos da empresa e unidade ativas (com filtros de profissional e situação)
  const unitAppointments = React.useMemo(() => {
    let list = sourceAppointments
    if (isHomolog) {
      // Em homologação a base é compartilhada: filtra por empresa/unidade reais.
      list = list.filter((a) => a.companyId === currentCompany.id || a.unitId === currentUnit.id)
    } else {
      list = list.filter((a) => a.companyId === currentCompany.id && a.unitId === currentUnit.id)
    }
    return list.filter(
      (a) =>
        (filterStaff === 'all' || a.staffId === filterStaff) &&
        (filterStatus === 'all' || a.status === filterStatus),
    )
  }, [sourceAppointments, isHomolog, currentCompany.id, currentUnit.id, filterStaff, filterStatus])

  const companyAppointments = unitAppointments.filter((a) => a.date === selectedDate)
  const weekAppointments = unitAppointments.filter((a) => weekDays.includes(a.date))

  // Profissionais da unidade com ao menos um atendimento na semana (colunas da grade)
  const staffColumns = React.useMemo(() => {
    const seen: { id: string; name: string }[] = []
    weekAppointments.forEach((apt) => {
      if (!seen.some((s) => s.id === apt.staffId)) {
        seen.push({ id: apt.staffId, name: apt.staffName })
      }
    })
    return seen
  }, [weekAppointments])

  // Pets do tutor selecionado no formulário
  const tutorPets = pets.filter((p) => p.tutorId === selectedTutorId)

  const handleOpenBooking = (slot: string, day: string) => {
    setModalError(null)
    setModalTimeSlot(slot)
    setModalDate(day)
    const firstTutor = tutors[0]?.id || ''
    setSelectedTutorId(firstTutor)
    const firstPet = pets.find((p) => p.tutorId === firstTutor)?.id || pets[0]?.id || ''
    setSelectedPetId(firstPet)

    // Escolhe primeiro serviço habilitado para a empresa (respeitando o segmento ativo)
    const defaultSvc = allowedServices[0] || currentCompany.services[0] || 'banho'
    setSelectedService(defaultSvc)
    const svcDef = DEMO_SERVICES.find((s) => s.id === defaultSvc)
    setDurationMinutes(svcDef ? svcDef.defaultDurationMin : 60)
    setNotes('')
    setIsModalOpen(true)
  }

  const handleTutorChange = (tutorId: string) => {
    setSelectedTutorId(tutorId)
    const matchingPet = pets.find((p) => p.tutorId === tutorId)
    if (matchingPet) {
      setSelectedPetId(matchingPet.id)
    }
  }

  const handleServiceChange = (serviceId: ServiceType) => {
    setSelectedService(serviceId)
    const svcDef = DEMO_SERVICES.find((s) => s.id === serviceId)
    if (svcDef) {
      setDurationMinutes(svcDef.defaultDurationMin)
    }
  }

  // ===== HOMOLOGAÇÃO: criação REAL (POST com idempotencyKey, JWT da sessão) =====
  const createHomolog = async () => {
    if (homologacaoSemSessao) {
      setModalError('Sessão expirada — faça login novamente.')
      return false
    }
    setCreatingRemote(true)
    setModalError(null)
    try {
      const svcDef = DEMO_SERVICES.find((s) => s.id === selectedService)
      const payload = withIdempotencyKey({
        companyId: currentCompany.id,
        unitId: currentUnit.id,
        tutorId: selectedTutorId,
        tutorName: tutors.find((t) => t.id === selectedTutorId)?.name || '',
        tutorPhone: tutors.find((t) => t.id === selectedTutorId)?.phone || '',
        petId: selectedPetId,
        petName: pets.find((p) => p.id === selectedPetId)?.name || '',
        service: selectedService,
        serviceLabel: svcDef?.label || selectedService,
        staffId: selectedStaffId,
        staffName: demoProfiles.find((p) => p.id === selectedStaffId)?.name || '',
        date: modalDate,
        timeSlot: modalTimeSlot,
        durationMinutes,
        notes,
        price: svcDef?.price ?? 0,
      })
      const res = await buildAdapter().createAgendamento(payload)
      if (!res.success) {
        setModalError(res.message)
        toast({
          title:
            res.message === AGENDA_CONFLICT_MESSAGE
              ? 'Conflito de horário (409)'
              : 'Falha na criação (HOMOLOGAÇÃO)',
          description: res.message,
          variant: 'destructive',
        })
        return false
      }
      toast({ title: 'Agendamento criado na base de HOMOLOGAÇÃO', description: res.message })
      await loadHomolog()
      return true
    } finally {
      setCreatingRemote(false)
    }
  }

  const createDemo = (): boolean => {
    // Concorrência local (DEMO): bloqueia sobreposição com mensagem canônica.
    const janela = {
      inicioMin: slotToMinutes(modalTimeSlot),
      fimMin: slotToMinutes(modalTimeSlot) + durationMinutes,
    }
    const sameDay = appointments.filter((a) => a.date === modalDate && a.unitId === currentUnit.id)
    const conflicts = findAgendaConflicts(
      { ...janela },
      sameDay.map((a) => ({
        ...a,
        status: a.status,
      })),
    )
    if (conflicts.length > 0) {
      setModalError(AGENDA_CONFLICT_MESSAGE)
      return false
    }
    const res = createAppointment({
      tutorId: selectedTutorId,
      petId: selectedPetId,
      service: selectedService,
      staffId: selectedStaffId,
      unitId: currentUnit.id,
      date: modalDate,
      timeSlot: modalTimeSlot,
      durationMinutes,
      notes,
    })
    if (!res.success) {
      setModalError(res.message || AGENDA_CONFLICT_MESSAGE)
      return false
    }
    return true
  }

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedTutorId || !selectedPetId || !selectedStaffId) {
      return
    }
    if (isHomolog) {
      const okRemote = await createHomolog()
      if (okRemote) setIsModalOpen(false)
      return
    }
    if (createDemo()) {
      setIsModalOpen(false)
    }
  }

  // Ponto colorido da legenda/bloco (cor sólida do serviço)
  const getDotColor = (service: string) => {
    switch (service) {
      case 'banho':
        return 'bg-blue-500'
      case 'tosa':
        return 'bg-rose-500'
      case 'banho_e_tosa':
        return 'bg-purple-500'
      case 'consulta':
        return 'bg-emerald-500'
      case 'daycare':
        return 'bg-amber-500'
      case 'hospedagem':
        return 'bg-cyan-500'
      case 'passeio':
        return 'bg-teal-500'
      case 'adestramento':
        return 'bg-orange-500'
      default:
        return 'bg-primary'
    }
  }

  const handleModeChange = (next: AgendaMode) => {
    setMode(next)
    setHomologError(null)
    if (next === 'homologacao' && homologacaoSemSessao) {
      toast({
        title: 'HOMOLOGAÇÃO sem sessão',
        description: 'Sessão expirada — faça login novamente.',
        variant: 'destructive',
      })
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Barra de Filtros e Legenda de Cores dos Serviços */}
      <div className="flex flex-col gap-4 p-4 rounded-lg border bg-card/60 backdrop-blur-sm shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-foreground flex items-center gap-2">
              <CalendarIcon className="w-5 h-5 text-muted-foreground" />
              Agenda
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Unidade: <span className="text-foreground font-medium">{currentUnit.name}</span> •
              toque num horário livre para marcar. Atendimentos longos ocupam a sua duração na
              grade.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Seletor de modo: DEMO × HOMOLOGAÇÃO — explicitamente separados */}
            <div
              className="flex items-center rounded-md border border-border p-0.5 gap-0.5"
              role="group"
              aria-label="Modo de operação da agenda"
            >
              {(Object.keys(AGENDA_MODE_LABELS) as AgendaMode[]).map((m) => (
                <Button
                  key={m}
                  size="sm"
                  variant={mode === m ? 'default' : 'ghost'}
                  className="h-7 text-[11px] px-2"
                  onClick={() => handleModeChange(m)}
                  aria-pressed={mode === m}
                >
                  {AGENDA_MODE_LABELS[m]}
                </Button>
              ))}
            </div>
            {isHomolog && (
              <Badge
                variant={homologacaoSemSessao ? 'destructive' : 'secondary'}
                className="text-[10px]"
              >
                {homologacaoSemSessao
                  ? 'Sessão expirada — faça login novamente.'
                  : 'Dados reais da base de homologação'}
              </Badge>
            )}

            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                className="h-8 w-8 p-0"
                onClick={() => shiftWeek(-1)}
                aria-label="Semana anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 w-8 p-0"
                onClick={() => shiftWeek(1)}
                aria-label="Próxima semana"
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
              <Label htmlFor="date-picker" className="sr-only">
                Data
              </Label>
              <Input
                id="date-picker"
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-36 h-8 text-xs"
              />
            </div>

            <Select value={filterStaff} onValueChange={setFilterStaff}>
              <SelectTrigger className="w-40 h-8 text-xs">
                <SelectValue placeholder="Profissional" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os Profissionais</SelectItem>
                {demoProfiles.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-36 h-8 text-xs">
                <SelectValue placeholder="Situação" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas Situações</SelectItem>
                <SelectItem value="confirmed">Confirmados</SelectItem>
                <SelectItem value="in_progress">Em Andamento</SelectItem>
                <SelectItem value="completed">Concluídos</SelectItem>
                <SelectItem value="cancelled">Cancelados</SelectItem>
              </SelectContent>
            </Select>

            {isHomolog && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs"
                onClick={() => void loadHomolog()}
                disabled={homologLoading}
              >
                {homologLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : null}
                Recarregar
              </Button>
            )}
          </div>
        </div>

        {/* Erro REAL da homologação (rede/401/409/conteúdo) — SEM fallback para demo */}
        {isHomolog && homologError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            <span className="font-semibold">Erro da API de homologação:</span>
            <span>{homologError}</span>
          </div>
        )}

        {/* Legenda Oficial das Cores */}
        <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-border/50 text-[11px]">
          <span className="font-medium uppercase tracking-wide text-muted-foreground">
            Legenda:
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-blue-500/50 bg-blue-500/10 text-blue-600 dark:text-blue-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-blue-500" /> Banho
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-rose-500/50 bg-rose-500/10 text-rose-600 dark:text-rose-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-rose-500" /> Tosa
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-purple-500/50 bg-purple-500/10 text-purple-600 dark:text-purple-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-purple-500" /> Banho e tosa
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-500" /> Consulta
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-500/50 bg-amber-500/10 text-amber-600 dark:text-amber-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-amber-500" /> Creche
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-cyan-500/50 bg-cyan-500/10 text-cyan-600 dark:text-cyan-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-cyan-500" /> Hotel
          </span>
        </div>
      </div>

      {/* Grade de Calendário Semanal */}
      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/60">
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="text-base font-semibold">
              Calendário da semana {weekLabel}
            </CardTitle>
            <div className="flex items-center gap-3 flex-wrap">
              {/* Filtro rápido por profissional da semana (colunas da grade) */}
              {staffColumns.length > 0 && (
                <div className="flex items-center gap-1 flex-wrap">
                  <Button
                    size="sm"
                    variant={filterStaff === 'all' ? 'default' : 'outline'}
                    className="h-7 text-[11px] px-2"
                    onClick={() => setFilterStaff('all')}
                  >
                    Todos ({weekAppointments.length})
                  </Button>
                  {staffColumns.map((s) => (
                    <Button
                      key={s.id}
                      size="sm"
                      variant={filterStaff === s.id ? 'default' : 'outline'}
                      className="h-7 text-[11px] px-2"
                      onClick={() => setFilterStaff(filterStaff === s.id ? 'all' : s.id)}
                      aria-pressed={filterStaff === s.id}
                    >
                      {s.name.split(' ')[0]}
                    </Button>
                  ))}
                </div>
              )}
              <span className="text-xs text-muted-foreground">
                {companyAppointments.length} em {selectedDate.split('-').reverse().join('/')} •{' '}
                {weekAppointments.length} na semana
              </span>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isHomolog && homologLoading ? (
            <div
              className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground"
              role="status"
            >
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              Carregando agendamentos da base de homologação…
            </div>
          ) : (
            <AgendaWeekGrid
              weekDays={weekDays}
              selectedDate={selectedDate}
              weekAppointments={weekAppointments}
              onSelectAppointment={(id) => onSelectAppointmentForCare?.(id)}
              onOpenBooking={handleOpenBooking}
              onSelectDay={setSelectedDate}
              getDotColor={getDotColor}
            />
          )}
        </CardContent>
      </Card>

      {/* MODAL / FORMULÁRIO SOBREPOSTO DE AGENDAMENTO (Conforme especificação) */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-lg bg-card text-foreground border-border">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <CalendarIcon className="w-5 h-5 text-muted-foreground" />
              Marcação — {modalDate.split('-').reverse().join('/')} às {modalTimeSlot}
            </DialogTitle>
            <DialogDescription>
              Unidade {currentUnit.name} •{' '}
              {isHomolog
                ? 'HOMOLOGAÇÃO: criação real na base do backend.'
                : 'DEMO: encaixe no horário livre da grade.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitBooking} className="space-y-4 py-2">
            {/* Erro real (409 de conflito, 401, rede…) — sem fallback silencioso */}
            {modalError && (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {modalError}
              </div>
            )}

            {/* 1. Tutor */}
            <div className="space-y-1.5">
              <Label htmlFor="booking-tutor" className="text-xs">
                Tutor <span className="text-destructive">*</span>
              </Label>
              <Select value={selectedTutorId} onValueChange={handleTutorChange}>
                <SelectTrigger id="booking-tutor" className="text-xs">
                  <SelectValue placeholder="Selecione o tutor" />
                </SelectTrigger>
                <SelectContent>
                  {tutors.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name} ({t.phone})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* 2. Pet */}
            <div className="space-y-1.5">
              <Label htmlFor="booking-pet" className="text-xs">
                Pet <span className="text-destructive">*</span>
              </Label>
              <Select value={selectedPetId} onValueChange={setSelectedPetId}>
                <SelectTrigger id="booking-pet" className="text-xs">
                  <SelectValue placeholder="Selecione o pet" />
                </SelectTrigger>
                <SelectContent>
                  {tutorPets.length > 0 ? (
                    tutorPets.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} ({p.species} • {p.breed})
                      </SelectItem>
                    ))
                  ) : (
                    <SelectItem value="none" disabled>
                      Nenhum pet encontrado para este tutor
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>

            {/* 3. Serviço e Profissional */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="booking-service" className="text-xs">
                  Serviço <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={selectedService}
                  onValueChange={(val) => handleServiceChange(val as ServiceType)}
                >
                  <SelectTrigger id="booking-service" className="text-xs">
                    <SelectValue placeholder="Serviço" />
                  </SelectTrigger>
                  <SelectContent>
                    {DEMO_SERVICES.filter((s) => allowedServices.includes(s.id)).map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="booking-staff" className="text-xs">
                  Profissional <span className="text-destructive">*</span>
                </Label>
                <Select value={selectedStaffId} onValueChange={setSelectedStaffId}>
                  <SelectTrigger id="booking-staff" className="text-xs">
                    <SelectValue placeholder="Profissional" />
                  </SelectTrigger>
                  <SelectContent>
                    {demoProfiles.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} ({p.roleLabel})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* 4. Duração */}
            <div className="space-y-1.5">
              <Label htmlFor="booking-duration" className="text-xs">
                Duração prevista (min) <span className="text-destructive">*</span>
              </Label>
              <Input
                id="booking-duration"
                type="number"
                min={10}
                max={480}
                step={5}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="text-xs"
                required
              />
            </div>

            {/* 5. Observações */}
            <div className="space-y-1.5">
              <Label htmlFor="booking-notes" className="text-xs">
                Observações de manejo / pedido do tutor
              </Label>
              <Textarea
                id="booking-notes"
                placeholder="Ex.: Cão idoso, cuidado com a coluna, secador brando, corte de unhas..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="text-xs min-h-[70px]"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsModalOpen(false)}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                className="text-xs bg-primary hover:bg-primary/90"
                disabled={creatingRemote}
              >
                {creatingRemote && (
                  <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" aria-hidden="true" />
                )}
                {isHomolog ? 'Marcar na base real' : 'Marcar'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
