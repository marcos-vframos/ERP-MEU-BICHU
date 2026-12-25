import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { AGENDA_CONFLICT_MESSAGE, findAgendaConflicts } from '@/services/agenda/agendaApi'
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

interface AgendaViewProps {
  onSelectAppointmentForCare?: (appointmentId: string) => void
  onConfigure?: () => void
}

export const AgendaView: React.FC<AgendaViewProps> = ({
  onSelectAppointmentForCare,
  onConfigure,
}) => {
  const {
    currentCompany,
    currentUnit,
    activeSegments,
    appointments,
    tutors,
    pets,
    demoProfiles,
    createAppointment,
    updateAppointmentStatus,
  } = useAppState()

  const [selectedDate, setSelectedDate] = useState<string>(() =>
    new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(
      new Date(),
    ),
  )
  const [filterStaff, setFilterStaff] = useState<string>('all')
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [highlightedServices, setHighlightedServices] = useState<string[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [moveError, setMoveError] = useState('')
  const bookingKey = React.useRef('')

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
  const [modalError, setModalError] = useState('')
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
    if (!allowedServices.length) {
      setMoveError(
        'Nenhum serviço habilitado para agendamento nesta empresa. Ative um segmento de serviços em Configurações.',
      )
      return
    }
    bookingKey.current = crypto.randomUUID()
    setMoveError('')
    setModalError('')
    setEditingId(null)
    setSelectedStaffId(demoProfiles[0]?.id || '')
    setModalTimeSlot(slot)
    setModalDate(day)
    const firstTutor = tutors[0]?.id || ''
    setSelectedTutorId(firstTutor)
    const firstPet = pets.find((p) => p.tutorId === firstTutor)?.id || ''
    setSelectedPetId(firstPet)

    // Escolhe primeiro serviço habilitado para a empresa (respeitando o segmento ativo)
    const defaultSvc = allowedServices[0]
    setSelectedService(defaultSvc)
    const svcDef = DEMO_SERVICES.find((s) => s.id === defaultSvc)
    setDurationMinutes(svcDef ? svcDef.defaultDurationMin : 60)
    setNotes('')
    setIsModalOpen(true)
  }

  const handleSelectAppointment = (id: string) => {
    const a = weekAppointments.find((apt) => apt.id === id)
    if (!a || !['confirmed', 'rescheduled'].includes(a.status)) {
      onSelectAppointmentForCare?.(id)
      return
    }
    setModalError('')
    setEditingId(id)
    setModalDate(a.date)
    setModalTimeSlot(a.timeSlot)
    setSelectedTutorId(a.tutorId)
    setSelectedPetId(a.petId)
    setSelectedService(a.service)
    setSelectedStaffId(a.staffId)
    setDurationMinutes(a.durationMinutes)
    setNotes(a.notes)
    setIsModalOpen(true)
  }
  const handleMove = (id: string, slot: string, day: string) => {
    const result = updateAppointmentStatus(id, 'reschedule', { newDate: day, newTime: slot })
    setMoveError(result.success ? '' : result.message)
  }
  const handleTutorChange = (tutorId: string) => {
    setSelectedTutorId(tutorId)
    const matchingPet = pets.find((p) => p.tutorId === tutorId)
    setSelectedPetId(matchingPet?.id || '')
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
      setModalError('Selecione tutor, pet e profissional.')
      return
    }
    if (
      !allowedServices.includes(selectedService) &&
      (!editingId || appointments.find((a) => a.id === editingId)?.service !== selectedService)
    ) {
      setModalError('Selecione um serviço habilitado para esta empresa.')
      return
    }

    const conflicts = findAgendaConflicts(
      appointments.filter(
        (a) => a.id !== editingId && a.date === modalDate && a.unitId === currentUnit.id,
      ),
      {
        companyId: currentCompany.id,
        unitId: currentUnit.id,
        staffId: selectedStaffId,
        date: modalDate,
        timeSlot: modalTimeSlot,
        durationMinutes,
      },
    )
    if (conflicts.length) {
      setModalError(AGENDA_CONFLICT_MESSAGE)
      return
    }
    if (editingId) {
      const res = updateAppointmentStatus(editingId, 'reschedule', {
        newDate: modalDate,
        newTime: modalTimeSlot,
        newService: selectedService,
        newStaffId: selectedStaffId,
        newDurationMinutes: durationMinutes,
      })
      if (res.success) {
        setSelectedDate(modalDate)
        setFilterStaff('all')
        setFilterStatus('all')
        setIsModalOpen(false)
      } else setModalError(res.message)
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
      idempotencyKey: bookingKey.current,
    })

    if (res.success) {
      setSelectedDate(modalDate)
      setFilterStaff('all')
      setFilterStatus('all')
      setIsModalOpen(false)
    } else {
      setModalError(res.message || AGENDA_CONFLICT_MESSAGE)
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
      <div className="flex flex-col gap-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-foreground flex items-center gap-2">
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
            <span className="text-xs font-medium text-muted-foreground">DEMO</span>
            <Button size="sm" variant="outline" asChild>
              <Link to="/homologacao/agenda">Agenda de homologação</Link>
            </Button>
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
                onChange={(e) => {
                  if (e.target.value) setSelectedDate(e.target.value)
                }}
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
        <div className="flex items-center gap-2 flex-wrap pt-2 text-[11px]">
          <span className="font-medium uppercase tracking-wide text-muted-foreground">
            Legenda:
          </span>
          {DEMO_SERVICES.filter(
            (service) =>
              allowedServices.includes(service.id) ||
              unitAppointments.some((a) => a.service === service.id),
          ).map((service) => (
            <Button
              type="button"
              size="sm"
              key={service.id}
              variant={highlightedServices.includes(service.id) ? 'default' : 'outline'}
              aria-pressed={highlightedServices.includes(service.id)}
              onClick={() =>
                setHighlightedServices((old) =>
                  old.includes(service.id)
                    ? old.filter((x) => x !== service.id)
                    : [...old, service.id],
                )
              }
              className="h-7 text-xs gap-1"
            >
              <span className={`w-2 h-2 rounded-full ${getDotColor(service.id)}`} />
              {service.label}
            </Button>
          ))}
          {highlightedServices.length > 0 && (
            <Button size="sm" variant="ghost" onClick={() => setHighlightedServices([])}>
              Limpar destaque
            </Button>
          )}
        </div>
      </div>

      {!allowedServices.length && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-muted p-4">
          <div>
            <p className="font-semibold">Nenhum serviço habilitado nesta unidade</p>
            <p className="text-sm text-muted-foreground">
              Para agendar, habilite um segmento de serviços nas configurações da empresa. Os
              registros existentes permanecem visíveis.
            </p>
          </div>
          {onConfigure && <Button onClick={onConfigure}>Configurar serviços</Button>}
        </div>
      )}
      {moveError && (
        <p role="alert" className="text-sm text-destructive">
          {moveError}
        </p>
      )}
      {/* Grade de Calendário Semanal */}
      <Card className="overflow-hidden bg-card shadow-none">
        <CardHeader className="pb-3">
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
            onSelectAppointment={handleSelectAppointment}
            highlightedServices={highlightedServices}
            onMoveAppointment={handleMove}
            onOpenBooking={handleOpenBooking}
            bookingEnabled={allowedServices.length > 0}
            onSelectDay={setSelectedDate}
            getDotColor={getDotColor}
          />
        </CardContent>
      </Card>

      {/* MODAL / FORMULÁRIO SOBREPOSTO DE AGENDAMENTO (Conforme especificação) */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg bg-card text-foreground border-border">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <CalendarIcon className="w-5 h-5 text-muted-foreground" />
              {editingId ? 'Editar atendimento' : 'Marcação'} —{' '}
              {modalDate.split('-').reverse().join('/')} às {modalTimeSlot}
            </DialogTitle>
            <DialogDescription>
              Unidade {currentUnit.name} • encaixe no horário livre da grade.
            </DialogDescription>
          </DialogHeader>

          {!editingId && isModalOpen && (
            <DemoQuickRegistration
              tutorId={selectedTutorId}
              onRegistered={(tutorId, petId) => {
                setSelectedTutorId(tutorId)
                setSelectedPetId(petId)
              }}
            />
          )}

          <form onSubmit={handleSubmitBooking} className="space-y-4 py-2">
            {modalError && (
              <p
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
              >
                {modalError}
              </p>
            )}
            {/* 1. Tutor */}
            <div className="space-y-1.5">
              <Label htmlFor="booking-tutor" className="text-xs">
                Tutor <span className="text-destructive">*</span>
              </Label>
              <Select
                value={selectedTutorId}
                onValueChange={handleTutorChange}
                disabled={!!editingId}
              >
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
              <Select value={selectedPetId} onValueChange={setSelectedPetId} disabled={!!editingId}>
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
                    {DEMO_SERVICES.filter(
                      (s) =>
                        allowedServices.includes(s.id) ||
                        (!!editingId &&
                          appointments.find((a) => a.id === editingId)?.service === s.id),
                    ).map((s) => (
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
                min={1}
                max={600}
                step={1}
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
                disabled={!!editingId}
                onChange={(e) => setNotes(e.target.value)}
                className="text-xs min-h-[70px]"
              />
            </div>

            {editingId && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="edit-date">Data</Label>
                  <Input
                    id="edit-date"
                    type="date"
                    value={modalDate}
                    onChange={(e) => setModalDate(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="edit-time">Horário</Label>
                  <Input
                    id="edit-time"
                    type="time"
                    value={modalTimeSlot}
                    onChange={(e) => setModalTimeSlot(e.target.value)}
                    required
                  />
                </div>
              </div>
            )}
            <DialogFooter className="pt-2">
              {editingId && onSelectAppointmentForCare && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setIsModalOpen(false)
                    onSelectAppointmentForCare(editingId)
                  }}
                >
                  Abrir atendimento
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsModalOpen(false)}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button type="submit" className="text-xs bg-primary hover:bg-primary/90">
                {editingId ? 'Salvar alterações' : 'Marcar'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

/** O cadastro demo mantém o mesmo estado local do módulo Tutores e Pets; sem chamadas externas. */
function DemoQuickRegistration({
  tutorId,
  onRegistered,
}: {
  tutorId: string
  onRegistered: (tutorId: string, petId: string) => void
}) {
  const { tutors, pets, registerTutorAndPet } = useAppState()
  const [mode, setMode] = useState<'new-tutor' | 'new-pet' | null>(null)
  const [error, setError] = useState('')
  const tutor = tutors.find((t) => t.id === tutorId)
  const norm = (v: string) => v.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR')
  const normalizePhone = (v: string) => {
    const digits = v.replace(/\D/g, '')
    return (digits.length === 12 || digits.length === 13) && digits.startsWith('55')
      ? digits.slice(2)
      : digits
  }
  function selectMode(next: typeof mode) {
    setError('')
    setMode(mode === next ? null : next)
  }
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    const form = new FormData(e.currentTarget)
    const read = (key: string) => String(form.get(key) ?? '').trim()
    const petName = read('petName')
    const tutorName = read('tutorName')
    const tutorPhone = read('tutorPhone')
    const phone = normalizePhone(tutorPhone)
    const species = read('species') as 'canino' | 'felino' | 'outro'
    const weightKg = Number(read('weightKg'))
    const bcs = Number(read('bcs'))
    if (
      !petName ||
      !read('breed') ||
      !read('birthDate') ||
      !read('coatDescription') ||
      !['canino', 'felino', 'outro'].includes(species) ||
      !['macho', 'femea'].includes(read('gender')) ||
      !Number.isFinite(weightKg) ||
      weightKg <= 0 ||
      !Number.isInteger(bcs) ||
      bcs < 1 ||
      bcs > 9
    ) {
      setError('Preencha os dados do animal, inclusive peso e condição corporal informados.')
      return
    }
    if (mode === 'new-tutor') {
      if (
        !tutorName ||
        !/^[0-9+().\s-]+$/.test(tutorPhone) ||
        phone.length < 10 ||
        phone.length > 15
      ) {
        setError('Informe nome e telefone válido para o novo tutor.')
        return
      }
      if (
        tutors.some((t) => norm(t.name) === norm(tutorName) && normalizePhone(t.phone) === phone)
      ) {
        setError('Tutor já cadastrado. Selecione-o e use Novo pet do tutor.')
        return
      }
    } else if (mode === 'new-pet') {
      if (!tutor) {
        setError('Selecione um tutor existente.')
        return
      }
      if (
        pets.some(
          (p) => p.tutorId === tutor.id && p.species === species && norm(p.name) === norm(petName),
        )
      ) {
        setError('Pet com mesmo nome e espécie já cadastrado para este tutor.')
        return
      }
    } else return
    try {
      const result = registerTutorAndPet({
        existingTutorId: mode === 'new-pet' ? tutorId : undefined,
        tutorName,
        tutorPhone,
        tutorEmail: read('tutorEmail'),
        tutorDocument: read('tutorDocument'),
        tutorAddress: read('tutorAddress'),
        petName,
        species,
        breed: read('breed'),
        gender: read('gender') as 'macho' | 'femea',
        birthDate: read('birthDate'),
        weightKg,
        bcs,
        coatDescription: read('coatDescription'),
      })
      onRegistered(result.tutor.id, result.pet.id)
      setMode(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível cadastrar.')
    }
  }
  return (
    <section aria-label="Cadastro rápido demo" className="space-y-3 rounded-lg border p-3">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-expanded={mode === 'new-tutor'}
          onClick={() => selectMode('new-tutor')}
        >
          Novo tutor + pet
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-expanded={mode === 'new-pet'}
          disabled={!tutor}
          onClick={() => selectMode('new-pet')}
        >
          Novo pet do tutor
        </Button>
      </div>
      {mode && (
        <form key={mode} onSubmit={submit} className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Cadastro de demonstração — dados mantidos apenas nesta sessão.
          </p>
          {mode === 'new-tutor' ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <Label>
                Nome do tutor
                <Input name="tutorName" maxLength={120} required />
              </Label>
              <Label>
                Telefone
                <Input name="tutorPhone" type="tel" maxLength={40} required />
              </Label>
              <Label>
                E-mail (opcional)
                <Input name="tutorEmail" type="email" />
              </Label>
              <Label>
                Documento (opcional)
                <Input name="tutorDocument" />
              </Label>
              <Label className="sm:col-span-2">
                Endereço (opcional)
                <Input name="tutorAddress" />
              </Label>
            </div>
          ) : (
            <p className="text-sm">Tutor selecionado: {tutor?.name ?? 'Nenhum'}</p>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            <Label>
              Nome do pet
              <Input name="petName" maxLength={120} required />
            </Label>
            <Label>
              Espécie
              <select
                name="species"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                required
                defaultValue=""
              >
                <option value="" disabled>
                  Selecione
                </option>
                <option value="canino">Canino</option>
                <option value="felino">Felino</option>
                <option value="outro">Outro</option>
              </select>
            </Label>
            <Label>
              Raça
              <Input name="breed" required />
            </Label>
            <Label>
              Sexo
              <select
                name="gender"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                required
                defaultValue=""
              >
                <option value="" disabled>
                  Selecione
                </option>
                <option value="macho">Macho</option>
                <option value="femea">Fêmea</option>
              </select>
            </Label>
            <Label>
              Data de nascimento
              <Input
                name="birthDate"
                type="date"
                max={new Date().toISOString().slice(0, 10)}
                required
              />
            </Label>
            <Label>
              Peso (kg)
              <Input name="weightKg" type="number" min={0.01} step={0.01} required />
            </Label>
            <Label>
              Condição corporal (1–9)
              <Input name="bcs" type="number" min={1} max={9} step={1} required />
            </Label>
            <Label>
              Pelagem
              <Input name="coatDescription" required />
            </Label>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" size="sm">
              Cadastrar e selecionar
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => selectMode(null)}>
              Voltar
            </Button>
          </div>
        </form>
      )}
    </section>
  )
}
