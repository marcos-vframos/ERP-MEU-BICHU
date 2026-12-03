import React, { createContext, useContext, useState, useEffect } from 'react'
import {
  BusinessCompany,
  BusinessUnit,
  DemoProfile,
  AppointmentRecord,
  TutorContact,
  PetRecord,
  ClinicalVaccine,
  ClinicalExam,
  ClinicalNote,
  CatalogProduct,
  AppointmentStatus,
  ServiceType,
} from '@/types/petErp'
import {
  DEMO_COMPANIES,
  DEMO_PROFILES,
  DEMO_APPOINTMENTS,
  DEMO_TUTORS,
  DEMO_PETS,
  DEMO_VACCINES,
  DEMO_EXAMS,
  DEMO_NOTES,
  DEMO_PRODUCTS,
  DEMO_SERVICES,
} from '@/data/demoData'
import { toast } from 'sonner'

interface AppStateContextType {
  // Autenticação e Perfis
  currentProfile: DemoProfile
  setProfile: (profileId: string) => void
  demoProfiles: DemoProfile[]

  // Empresa e Unidade ativas
  currentCompany: BusinessCompany
  setCompany: (companyId: string) => void
  currentUnit: BusinessUnit
  setUnit: (unitId: string) => void
  companies: BusinessCompany[]

  // Dados operacionais
  appointments: AppointmentRecord[]
  tutors: TutorContact[]
  pets: PetRecord[]
  vaccines: ClinicalVaccine[]
  exams: ClinicalExam[]
  clinicalNotes: ClinicalNote[]
  products: CatalogProduct[]

  // Ações da Agenda e Atendimentos
  createAppointment: (data: {
    tutorId: string
    petId: string
    service: ServiceType
    staffId: string
    unitId: string
    date: string
    timeSlot: string
    durationMinutes: number
    notes: string
    idempotencyKey?: string
  }) => { success: boolean; message: string; appointment?: AppointmentRecord }

  updateAppointmentStatus: (
    appointmentId: string,
    action: 'start' | 'complete' | 'cancel' | 'no_show' | 'reschedule',
    params?: { newDate?: string; newTime?: string; reason?: string },
  ) => { success: boolean; message: string }

  // Cadastro rápido 360°
  registerTutorAndPet: (data: {
    tutorName: string
    tutorPhone: string
    tutorEmail: string
    tutorDocument: string
    tutorAddress: string
    petName: string
    species: 'canino' | 'felino' | 'outro'
    breed: string
    gender: 'macho' | 'femea'
    birthDate: string
    weightKg: number
    bcs: number
    coatDescription: string
    allergies?: string
  }) => { tutor: TutorContact; pet: PetRecord }

  // Prontuário
  addClinicalNote: (data: {
    petId: string
    title: string
    body: string
    category: 'anamnese' | 'exame_fisico' | 'prescricao' | 'evolucao' | 'rotina'
  }) => boolean

  addVaccine: (data: {
    petId: string
    name: string
    appliedAt: string
    nextDueDate: string
    batch: string
  }) => boolean
}

const AppStateContext = createContext<AppStateContextType | undefined>(undefined)

const IDEMPOTENCY_STORAGE_KEY = 'meubichu_idempotency_cache'

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentProfile, setCurrentProfile] = useState<DemoProfile>(DEMO_PROFILES[0])
  const [currentCompanyId, setCurrentCompanyId] = useState<string>(DEMO_COMPANIES[0].id)
  const [currentUnitId, setCurrentUnitId] = useState<string>(DEMO_COMPANIES[0].units[0].id)

  const [appointments, setAppointments] = useState<AppointmentRecord[]>(DEMO_APPOINTMENTS)
  const [tutors, setTutors] = useState<TutorContact[]>(DEMO_TUTORS)
  const [pets, setPets] = useState<PetRecord[]>(DEMO_PETS)
  const [vaccines, setVaccines] = useState<ClinicalVaccine[]>(DEMO_VACCINES)
  const [exams] = useState<ClinicalExam[]>(DEMO_EXAMS)
  const [clinicalNotes, setClinicalNotes] = useState<ClinicalNote[]>(DEMO_NOTES)
  const [products] = useState<CatalogProduct[]>(DEMO_PRODUCTS)

  // Idempotência local: mapa de chaves executadas
  const [idempotencyMap, setIdempotencyMap] = useState<Record<string, any>>(() => {
    try {
      const stored = localStorage.getItem(IDEMPOTENCY_STORAGE_KEY)
      return stored ? JSON.parse(stored) : {}
    } catch {
      return {}
    }
  })

  const saveIdempotent = (key: string, result: any) => {
    setIdempotencyMap((prev) => {
      const next = { ...prev, [key]: result }
      try {
        localStorage.setItem(IDEMPOTENCY_STORAGE_KEY, JSON.stringify(next))
      } catch {
        /* ignore */
      }
      return next
    })
  }

  const currentCompany = DEMO_COMPANIES.find((c) => c.id === currentCompanyId) ?? DEMO_COMPANIES[0]

  const currentUnit =
    currentCompany.units.find((u) => u.id === currentUnitId) ?? currentCompany.units[0]

  const handleSetCompany = (companyId: string) => {
    const comp = DEMO_COMPANIES.find((c) => c.id === companyId)
    if (comp) {
      setCurrentCompanyId(comp.id)
      setCurrentUnitId(comp.units[0].id)
      toast.info(`Empresa selecionada: ${comp.name}`)
    }
  }

  const handleSetUnit = (unitId: string) => {
    const un = currentCompany.units.find((u) => u.id === unitId)
    if (un) {
      setCurrentUnitId(un.id)
      toast.info(`Unidade ativa: ${un.name}`)
    }
  }

  const handleSetProfile = (profileId: string) => {
    const prof = DEMO_PROFILES.find((p) => p.id === profileId)
    if (prof) {
      setCurrentProfile(prof)
      // Ajusta empresa correspondente ao perfil se compatível
      const targetCompany = DEMO_COMPANIES.find((c) => c.id === prof.companyId)
      if (targetCompany) {
        setCurrentCompanyId(targetCompany.id)
        setCurrentUnitId(prof.unitId)
      }
      toast.success(`Acesso com perfil: ${prof.name} (${prof.roleLabel})`)
    }
  }

  // Criação de agendamento com checagem de conflito e idempotência
  const createAppointment = (data: {
    tutorId: string
    petId: string
    service: ServiceType
    staffId: string
    unitId: string
    date: string
    timeSlot: string
    durationMinutes: number
    notes: string
    idempotencyKey?: string
  }) => {
    // 1. Checagem de idempotência
    const idempotencyKey =
      data.idempotencyKey ||
      `book_${currentCompany.id}_${data.unitId}_${data.date}_${data.timeSlot}_${data.petId}`

    if (idempotencyMap[idempotencyKey]) {
      const cached = idempotencyMap[idempotencyKey]
      toast.info('Ação já executada anteriormente. Retornando resultado idempotente.')
      return cached
    }

    // 2. Checagem de conflito (dupla reserva no mesmo profissional/horário e unidade)
    const hasConflict = appointments.some(
      (a) =>
        a.companyId === currentCompany.id &&
        a.unitId === data.unitId &&
        a.date === data.date &&
        a.timeSlot === data.timeSlot &&
        a.staffId === data.staffId &&
        !['cancelled', 'no_show'].includes(a.status),
    )

    if (hasConflict) {
      const failRes = {
        success: false,
        message:
          'Conflito de horário: Este profissional já possui atendimento reservado nesta vaga.',
      }
      toast.error(failRes.message)
      return failRes
    }

    const tutor = tutors.find((t) => t.id === data.tutorId)
    const pet = pets.find((p) => p.id === data.petId)
    const staff = DEMO_PROFILES.find((p) => p.id === data.staffId) || currentProfile
    const serviceDef = DEMO_SERVICES.find((s) => s.id === data.service)

    const newApt: AppointmentRecord = {
      id: `apt_${Date.now()}`,
      companyId: currentCompany.id,
      unitId: data.unitId,
      tutorId: data.tutorId,
      tutorName: tutor ? tutor.name : 'Tutor não informado',
      tutorPhone: tutor ? tutor.phone : '',
      petId: data.petId,
      petName: pet ? pet.name : 'Pet',
      service: data.service,
      serviceLabel: serviceDef ? serviceDef.label : data.service,
      staffId: staff.id,
      staffName: staff.name,
      date: data.date,
      timeSlot: data.timeSlot,
      durationMinutes: data.durationMinutes,
      status: 'confirmed',
      notes: data.notes,
      price: data.service === 'banho_e_tosa' ? 180 : data.service === 'consulta' ? 220 : 120,
      historyLog: [
        `${new Date().toISOString().slice(0, 16).replace('T', ' ')} - Agendamento criado por ${currentProfile.name}`,
      ],
    }

    setAppointments((prev) => [newApt, ...prev])

    const successRes = {
      success: true,
      message: 'Agendamento confirmado com sucesso!',
      appointment: newApt,
    }
    saveIdempotent(idempotencyKey, successRes)
    toast.success(successRes.message)
    return successRes
  }

  // Ações de atendimento: iniciar, concluir, cancelar, falta, reagendar
  const updateAppointmentStatus = (
    appointmentId: string,
    action: 'start' | 'complete' | 'cancel' | 'no_show' | 'reschedule',
    params?: { newDate?: string; newTime?: string; reason?: string },
  ) => {
    const apt = appointments.find((a) => a.id === appointmentId)
    if (!apt) {
      return { success: false, message: 'Atendimento não encontrado.' }
    }

    let nextStatus: AppointmentStatus = apt.status
    let logMessage = ''

    const timestamp = new Date().toISOString().slice(0, 16).replace('T', ' ')

    if (action === 'start') {
      if (apt.status !== 'confirmed') {
        toast.error('Somente atendimento confirmado pode ser iniciado.')
        return { success: false, message: 'Status incompatível para iniciar.' }
      }
      nextStatus = 'in_progress'
      logMessage = `${timestamp} - Atendimento iniciado por ${currentProfile.name}`
    } else if (action === 'complete') {
      if (apt.status !== 'in_progress' && apt.status !== 'confirmed') {
        toast.error('Atendimento deve estar em andamento ou confirmado para ser concluído.')
        return { success: false, message: 'Atendimento não está em andamento.' }
      }
      nextStatus = 'completed'
      logMessage = `${timestamp} - Atendimento concluído com sucesso por ${currentProfile.name}`
    } else if (action === 'cancel') {
      nextStatus = 'cancelled'
      logMessage = `${timestamp} - Cancelado por ${currentProfile.name}${params?.reason ? `: ${params.reason}` : ''}`
    } else if (action === 'no_show') {
      nextStatus = 'no_show'
      logMessage = `${timestamp} - Falta registrada (No-show) pelo operador ${currentProfile.name}`
    } else if (action === 'reschedule') {
      nextStatus = 'rescheduled'
      logMessage = `${timestamp} - Reagendado para ${params?.newDate || ''} ${params?.newTime || ''} por ${currentProfile.name}`
    }

    setAppointments((prev) =>
      prev.map((item) => {
        if (item.id === appointmentId) {
          return {
            ...item,
            status: nextStatus,
            date: action === 'reschedule' && params?.newDate ? params.newDate : item.date,
            timeSlot: action === 'reschedule' && params?.newTime ? params.newTime : item.timeSlot,
            historyLog: [...(item.historyLog || []), logMessage],
          }
        }
        return item
      }),
    )

    toast.success(`Situação atualizada: ${logMessage}`)
    return { success: true, message: 'Atualizado com sucesso.' }
  }

  // Cadastro rápido 360° (Tutor + Pet)
  const registerTutorAndPet = (data: {
    tutorName: string
    tutorPhone: string
    tutorEmail: string
    tutorDocument: string
    tutorAddress: string
    petName: string
    species: 'canino' | 'felino' | 'outro'
    breed: string
    gender: 'macho' | 'femea'
    birthDate: string
    weightKg: number
    bcs: number
    coatDescription: string
    allergies?: string
  }) => {
    const newTutorId = `tut_${Date.now()}`
    const newPetId = `pet_${Date.now()}`

    const newTutor: TutorContact = {
      id: newTutorId,
      name: data.tutorName,
      phone: data.tutorPhone,
      email: data.tutorEmail,
      document: data.tutorDocument,
      address: data.tutorAddress,
      consentGranted: true,
      consentScopes: ['identity', 'health'],
      notes: 'Cadastro rápido realizado na recepção.',
    }

    const newPet: PetRecord = {
      id: newPetId,
      tutorId: newTutorId,
      name: data.petName,
      species: data.species,
      breed: data.breed,
      gender: data.gender,
      birthDate: data.birthDate,
      weightKg: data.weightKg,
      bcs: data.bcs,
      coatDescription: data.coatDescription,
      allergies: data.allergies || 'Nenhuma alergia relatada',
      behaviorNotes: 'Avaliação inicial em andamento',
      authorizedCompanies: [currentCompany.id],
      avatar:
        data.species === 'felino'
          ? 'https://img.usecurling.com/p/200/200?q=cat'
          : 'https://img.usecurling.com/p/200/200?q=dog',
    }

    setTutors((prev) => [newTutor, ...prev])
    setPets((prev) => [newPet, ...prev])

    toast.success(`Tutor ${newTutor.name} e pet ${newPet.name} cadastrados com sucesso!`)
    return { tutor: newTutor, pet: newPet }
  }

  // Prontuário: Adicionar anotação (respeita credencial clínica quando vet)
  const addClinicalNote = (data: {
    petId: string
    title: string
    body: string
    category: 'anamnese' | 'exame_fisico' | 'prescricao' | 'evolucao' | 'rotina'
  }) => {
    // Se a categoria for anamnese, exame_fisico ou prescricao, checa se é vet ou proprietário
    const isClinical = ['anamnese', 'exame_fisico', 'prescricao'].includes(data.category)
    if (isClinical && currentProfile.profession !== 'vet' && currentProfile.role !== 'owner') {
      toast.error(
        'Apenas médicos veterinários habilitados podem emitir notas clínicas e prescrições.',
      )
      return false
    }

    const newNote: ClinicalNote = {
      id: `note_${Date.now()}`,
      petId: data.petId,
      authorName: currentProfile.name,
      authorRole: currentProfile.roleLabel,
      authorLicense: currentProfile.licenseNumber,
      date: new Date().toISOString().slice(0, 10),
      title: data.title,
      body: data.body,
      category: data.category,
    }

    setClinicalNotes((prev) => [newNote, ...prev])
    toast.success('Anotação registrada no prontuário!')
    return true
  }

  const addVaccine = (data: {
    petId: string
    name: string
    appliedAt: string
    nextDueDate: string
    batch: string
  }) => {
    if (currentProfile.profession !== 'vet' && currentProfile.role !== 'owner') {
      toast.error(
        'Apenas médicos veterinários habilitados com CRMV podem assinar registros vacinais.',
      )
      return false
    }

    const newVac: ClinicalVaccine = {
      id: `vac_${Date.now()}`,
      petId: data.petId,
      name: data.name,
      appliedAt: data.appliedAt,
      nextDueDate: data.nextDueDate,
      batch: data.batch,
      veterinarian: currentProfile.name,
      crmv: currentProfile.licenseNumber || 'CRMV-SP 00.000',
    }

    setVaccines((prev) => [newVac, ...prev])
    toast.success('Vacina aplicada e registrada no prontuário!')
    return true
  }

  return (
    <AppStateContext.Provider
      value={{
        currentProfile,
        setProfile: handleSetProfile,
        demoProfiles: DEMO_PROFILES,
        currentCompany,
        setCompany: handleSetCompany,
        currentUnit,
        setUnit: handleSetUnit,
        companies: DEMO_COMPANIES,
        appointments,
        tutors,
        pets,
        vaccines,
        exams,
        clinicalNotes,
        products,
        createAppointment,
        updateAppointmentStatus,
        registerTutorAndPet,
        addClinicalNote,
        addVaccine,
      }}
    >
      {children}
    </AppStateContext.Provider>
  )
}

export const useAppState = () => {
  const context = useContext(AppStateContext)
  if (!context) {
    throw new Error('useAppState deve ser usado dentro de um AppStateProvider')
  }
  return context
}
