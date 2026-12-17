import React, { useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react'

const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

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

  const [selectedDate, setSelectedDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10),
  )
  const [filterStaff, setFilterStaff] = useState<string>('all')
  const [filterStatus, setFilterStatus] = useState<string>('all')

  // Semana exibida na grade (domingo a sábado da data selecionada)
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

  // Serviços habilitados pelo segmento ativo da empresa (matriz de segmentos)
  const allowedServices = React.useMemo(
    () => getServicesForSegments(activeSegments, currentCompany.services),
    [activeSegments, currentCompany.services],
  )

  // Filtra agendamentos da empresa e unidade ativas (com filtros de profissional e situação)
  const unitAppointments = appointments.filter(
    (a) =>
      a.companyId === currentCompany.id &&
      a.unitId === currentUnit.id &&
      allowedServices.includes(a.service) &&
      (filterStaff === 'all' || a.staffId === filterStaff) &&
      (filterStatus === 'all' || a.status === filterStatus),
  )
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

  const handleSubmitBooking = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedTutorId || !selectedPetId || !selectedStaffId) {
      return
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

    if (res.success) {
      setIsModalOpen(false)
    }
  }

  // Cores por serviço conforme especificação estrita:
  // banho azul, tosa vermelho, ambos roxo, consulta verde, e demais com legenda
  const getServiceColor = (service: string) => {
    switch (service) {
      case 'banho':
        return 'bg-blue-600/20 text-blue-300 border-blue-500/60 hover:bg-blue-600/30'
      case 'tosa':
        return 'bg-rose-600/20 text-rose-300 border-rose-500/60 hover:bg-rose-600/30'
      case 'banho_e_tosa':
        return 'bg-purple-600/20 text-purple-300 border-purple-500/60 hover:bg-purple-600/30'
      case 'consulta':
        return 'bg-emerald-600/20 text-emerald-300 border-emerald-500/60 hover:bg-emerald-600/30'
      case 'daycare':
        return 'bg-amber-600/20 text-amber-300 border-amber-500/60 hover:bg-amber-500/30'
      case 'hospedagem':
        return 'bg-cyan-600/20 text-cyan-300 border-cyan-500/60 hover:bg-cyan-600/30'
      case 'passeio':
        return 'bg-teal-600/20 text-teal-300 border-teal-500/60 hover:bg-teal-600/30'
      case 'adestramento':
        return 'bg-orange-600/20 text-orange-300 border-orange-500/60 hover:bg-orange-600/30'
      default:
        return 'bg-primary/20 text-primary border-primary/50'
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

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Barra de Filtros e Legenda de Cores dos Serviços */}
      <div className="flex flex-col gap-4 p-4 rounded-lg border bg-card/60 backdrop-blur-sm shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <CalendarIcon className="w-5 h-5 text-primary" />
              Grade de Horários da Agenda
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Unidade: <strong className="text-foreground">{currentUnit.name}</strong> • Clique em
              um horário livre para agendar. Atendimentos mais longos ocupam todos os seus horários
              na grade.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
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
          </div>
        </div>

        {/* Legenda Oficial das Cores */}
        <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-border/50 text-[11px]">
          <span className="font-semibold text-muted-foreground">Legenda dos Serviços:</span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-blue-500/50 bg-blue-500/10 text-blue-400 font-medium">
            <span className="w-2 h-2 rounded-full bg-blue-500" /> Banho (Azul)
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-rose-500/50 bg-rose-500/10 text-rose-400 font-medium">
            <span className="w-2 h-2 rounded-full bg-rose-500" /> Tosa (Vermelho)
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-purple-500/50 bg-purple-500/10 text-purple-400 font-medium">
            <span className="w-2 h-2 rounded-full bg-purple-500" /> Ambos (Roxo)
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-500/50 bg-emerald-500/10 text-emerald-400 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-500" /> Consulta (Verde)
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-500/50 bg-amber-500/10 text-amber-400 font-medium">
            <span className="w-2 h-2 rounded-full bg-amber-500" /> Creche (Âmbar)
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-cyan-500/50 bg-cyan-500/10 text-cyan-400 font-medium">
            <span className="w-2 h-2 rounded-full bg-cyan-500" /> Hotel (Ciano)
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
          <AgendaWeekGrid
            weekDays={weekDays}
            selectedDate={selectedDate}
            weekAppointments={weekAppointments}
            onSelectAppointment={(id) => onSelectAppointmentForCare?.(id)}
            onOpenBooking={handleOpenBooking}
            onSelectDay={setSelectedDate}
            getServiceColor={getServiceColor}
            getDotColor={getDotColor}
          />
        </CardContent>
      </Card>

      {/* MODAL / FORMULÁRIO SOBREPOSTO DE AGENDAMENTO (Conforme especificação) */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-lg bg-card text-foreground border-border">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <CalendarIcon className="w-5 h-5 text-primary" />
              Novo Agendamento — {modalTimeSlot}
            </DialogTitle>
            <DialogDescription>
              Unidade: {currentUnit.name} • Data: {modalDate.split('-').reverse().join('/')}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitBooking} className="space-y-4 py-2">
            {/* 1. Tutor */}
            <div className="space-y-1.5">
              <Label htmlFor="booking-tutor" className="text-xs font-semibold">
                Tutor Responsável <span className="text-destructive">*</span>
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
              <Label htmlFor="booking-pet" className="text-xs font-semibold">
                Pet Atendido <span className="text-destructive">*</span>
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
                <Label htmlFor="booking-service" className="text-xs font-semibold">
                  Serviço / Procedimento <span className="text-destructive">*</span>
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
                <Label htmlFor="booking-staff" className="text-xs font-semibold">
                  Profissional Responsável <span className="text-destructive">*</span>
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
              <Label htmlFor="booking-duration" className="text-xs font-semibold">
                Duração Prevista (minutos) <span className="text-destructive">*</span>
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
              <Label htmlFor="booking-notes" className="text-xs font-semibold">
                Observações de Manejo / Solicitações do Tutor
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
              <Button type="submit" className="text-xs bg-primary hover:bg-primary/90">
                Confirmar Agendamento
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
