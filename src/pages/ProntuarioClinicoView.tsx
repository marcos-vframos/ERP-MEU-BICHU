import React, { useEffect, useState } from 'react'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { ClinicalRecordScope, PrescriptionKind, PrescriptionRecord } from '@/types/petErp'
import {
  Activity,
  AlertTriangle,
  ClipboardList,
  FileText,
  FlaskConical,
  HeartPulse,
  History,
  Pill,
  Printer,
  Search,
  ShieldCheck,
  Syringe,
  Weight,
} from 'lucide-react'
import { toast } from 'sonner'
import { PrintDocument } from '@/components/PrintDocument'
import { normalizeParam } from '@/lib/clinicalRules'

/** Rótulos amigáveis por parâmetro canônico (espelha clinicalRules) */
const PARAM_LABEL_MAP: Record<string, string> = {
  hemoglobina: 'Hemoglobina',
  hematocrito: 'Hematócrito',
  eritrocitos: 'Eritrócitos',
  leucocitos: 'Leucócitos',
  neutrofilos: 'Neutrófilos',
  linfocitos: 'Linfócitos',
  plaquetas: 'Plaquetas',
  creatinina: 'Creatinina',
  ureia: 'Ureia',
  alt: 'ALT (TGP)',
  alk: 'FA (ALK)',
  glicose: 'Glicose',
  'proteinas totais': 'Proteínas totais',
  t4: 'T4 total',
  tsh: 'TSH',
}

const APPETITE_LABEL: Record<string, string> = {
  normal: 'Normal',
  reduzido: 'Reduzido',
  ausente: 'Ausente',
  aumentado: 'Aumentado',
}

const WATER_LABEL: Record<string, string> = {
  normal: 'Normal',
  aumentado: 'Aumentado',
  reduzido: 'Reduzido',
}

const searchableName = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('pt-BR')
    .trim()

const SHIFT_NAMES = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' }

export const ProntuarioClinicoView: React.FC<{
  initialPetId?: string
  initialTab?: 'anamnese' | 'historico'
}> = ({ initialPetId, initialTab = 'anamnese' }) => {
  const {
    pets,
    tutors,
    currentCompany,
    currentUnit,
    currentProfile,
    appointments,
    clinicalDocuments,
    beds,
    stays,
    evolutions,
    anamnesisRecords,
    weightEntries,
    vaccines,
    exams,
    prescriptions,
    treatments,
    tutorFeedbacks,
    clinicalNotes,
    addAnamnesis,
    addWeightEntry,
    addVaccine,
    addPrescription,
    addTutorFeedback,
    addExamResult,
    analyzeExamResults,
    canEditClinical,
    focusedPetId,
    clearFocusedPet,
  } = useAppState()
  const [selectedPetId, setSelectedPetId] = useState<string>(
    initialPetId ||
      focusedPetId ||
      pets.find((p) => p.authorizedCompanies.includes(currentCompany.id))?.id ||
      '',
  )
  const [searchTerm, setSearchTerm] = useState('')
  const [viewTab, setViewTab] = useState<string>(initialTab)

  // Quando outra tela pede foco em um pet (ex.: Tutores e Pets → Prontuário),
  // aplica a seleção e limpa o pedido para não re focar em visitas seguintes
  useEffect(() => {
    if (
      focusedPetId &&
      pets.some((p) => p.id === focusedPetId && p.authorizedCompanies.includes(currentCompany.id))
    ) {
      setSelectedPetId(focusedPetId)
      clearFocusedPet()
    }
  }, [focusedPetId, pets, clearFocusedPet, currentCompany.id])

  // Dialogs do módulo clínico
  const [anamnesisOpen, setAnamnesisOpen] = useState(false)
  const [complaint, setComplaint] = useState('')
  const [appetite, setAppetite] = useState<'normal' | 'reduzido' | 'ausente' | 'aumentado'>(
    'normal',
  )
  const [waterIntake, setWaterIntake] = useState<'normal' | 'aumentado' | 'reduzido'>('normal')
  const [vomiting, setVomiting] = useState(false)
  const [diarrhea, setDiarrhea] = useState(false)
  const [lethargy, setLethargy] = useState(false)
  const [medsInUse, setMedsInUse] = useState('')
  const [envNotes, setEnvNotes] = useState('')

  const [weightOpen, setWeightOpen] = useState(false)
  const [weightKg, setWeightKg] = useState('')
  const [bcs, setBcs] = useState('5')

  const [vaccineOpen, setVaccineOpen] = useState(false)
  const [vacName, setVacName] = useState('')
  const [vacBatch, setVacBatch] = useState('')
  const [vacAppliedAt, setVacAppliedAt] = useState(new Date().toISOString().slice(0, 10))
  const [vacNextDue, setVacNextDue] = useState('')

  const [prescriptionOpen, setPrescriptionOpen] = useState(false)
  const [rxKind, setRxKind] = useState<PrescriptionKind>('medicamento')
  const [rxMedication, setRxMedication] = useState('')
  const [rxDose, setRxDose] = useState('')
  const [rxFrequency, setRxFrequency] = useState('')
  const [rxDuration, setRxDuration] = useState('7')
  const [rxInstructions, setRxInstructions] = useState('')
  const [rxSessions, setRxSessions] = useState('4')
  const [rxPeriodicity, setRxPeriodicity] = useState('Semanal')

  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [fbSummary, setFbSummary] = useState('')
  const [fbHomeCare, setFbHomeCare] = useState('')
  const [fbReturnWarning, setFbReturnWarning] = useState('')

  const [examOpen, setExamOpen] = useState(false)
  const [exTitle, setExTitle] = useState('')
  const [exLab, setExLab] = useState('')
  const [exSummary, setExSummary] = useState('')
  const [exStatus, setExStatus] = useState<'normal' | 'alterado' | 'pendente'>('normal')

  const [openedExamId, setOpenedExamId] = useState<string | null>(null)
  const [printRx, setPrintRx] = useState<PrescriptionRecord | null>(null)

  const filteredPets = pets.filter(
    (p) =>
      p.authorizedCompanies.includes(currentCompany.id) &&
      (searchableName(p.name).includes(searchableName(searchTerm)) ||
        searchableName(tutors.find((t) => t.id === p.tutorId)?.name || '').includes(
          searchableName(searchTerm),
        )),
  )

  const pet = filteredPets.find((p) => p.id === selectedPetId) || filteredPets[0]
  const tutor = pet ? tutors.find((t) => t.id === pet.tutorId) : undefined
  // The demo has shared pet identities; clinical records are only shown at their recorded origin.
  const inScope = (r: ClinicalRecordScope & { petId: string }) =>
    r.petId === pet?.id && r.companyId === currentCompany.id && r.unitId === currentUnit.id
  const petAnamnesis = anamnesisRecords.filter(inScope)
  const petWeights = weightEntries.filter(inScope)
  const petVaccines = vaccines.filter(inScope)
  const petExams = exams.filter(inScope)
  const petPrescriptions = prescriptions.filter(inScope)
  const petTreatments = treatments.filter(inScope)
  const petFeedbacks = tutorFeedbacks.filter(inScope)
  const petNotes = clinicalNotes.filter(inScope)
  const petDocuments = clinicalDocuments.filter(inScope)
  const petAppointments = appointments.filter((a) => inScope(a) && a.status !== 'cancelled')
  const petStays = stays.filter(
    (stay) =>
      stay.petId === pet?.id &&
      beds.some(
        (b) =>
          b.id === stay.bedId && b.companyId === currentCompany.id && b.unitId === currentUnit.id,
      ),
  )
  const historyRows = [
    ...petAppointments.map((a) => ({
      id: a.id,
      date: a.date + ' ' + a.timeSlot,
      label: 'Atendimento',
      title: a.serviceLabel,
      body: a.staffName + ' · ' + a.status,
    })),
    ...petNotes.map((n) => ({
      id: n.id,
      date: n.date,
      label: 'Anotação clínica',
      title: n.title,
      body: n.body + ' · ' + n.authorName,
    })),
    ...petAnamnesis.map((n) => ({
      id: n.id,
      date: n.date,
      label: 'Anamnese',
      title: n.chiefComplaint,
      body: n.authorName,
    })),
    ...petVaccines.map((v) => ({
      id: v.id,
      date: v.appliedAt,
      label: 'Vacina aplicada',
      title: v.name,
      body: v.veterinarian + ' · Lote: ' + v.batch,
    })),
    ...petExams.map((e) => ({
      id: e.id,
      date: e.date,
      label: 'Exame',
      title: e.title,
      body: e.resultsSummary,
    })),
    ...petPrescriptions.map((r) => ({
      id: r.id,
      date: r.date,
      label: 'Prescrição (não comprova administração)',
      title: r.medication,
      body: r.dose + ' · ' + r.frequency + ' · ' + r.authorName,
    })),
    ...petTreatments.map((r) => ({
      id: r.id,
      date: r.date,
      label: 'Tratamento prescrito',
      title: r.name,
      body: r.notes,
    })),
    ...petWeights.map((w) => ({
      id: w.id,
      date: w.date,
      label: 'Peso / BCS',
      title: w.weightKg + ' kg · BCS ' + w.bcs,
      body: w.authorName,
    })),
    ...petFeedbacks.map((f) => ({
      id: f.id,
      date: f.date,
      label: 'Devolutiva',
      title: f.summary,
      body: f.authorName,
    })),
    ...petDocuments.map((d) => ({
      id: d.id,
      date: d.date,
      label: 'Documento clínico',
      title: d.title,
      body: d.content,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date))

  const todayStr = new Date().toISOString().slice(0, 10)
  const in30Days = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  const soonDueVaccines = petVaccines.filter(
    (v) => v.nextDueDate >= todayStr && v.nextDueDate <= in30Days,
  )
  const overdueVaccines = petVaccines.filter((v) => v.nextDueDate < todayStr)

  const handleSubmitAnamnesis = () => {
    if (!pet) return
    if (!complaint.trim()) {
      toast.error('Informe a queixa principal da anamnese.')
      return
    }
    const ok = addAnamnesis({
      petId: pet.id,
      chiefComplaint: complaint.trim(),
      appetite,
      waterIntake,
      vomiting,
      diarrhea,
      lethargy,
      medicationsInUse: medsInUse.trim() || 'Nenhuma medicação em uso relatada.',
      environmentNotes: envNotes.trim() || 'Sem observações de ambiente.',
    })
    if (ok) {
      setAnamnesisOpen(false)
      setComplaint('')
      setMedsInUse('')
      setEnvNotes('')
    }
  }

  const handleSubmitWeight = () => {
    if (!pet) return
    const w = Number(weightKg)
    if (!w || w <= 0) {
      toast.error('Informe um peso válido em quilos.')
      return
    }
    const ok = addWeightEntry({ petId: pet.id, weightKg: w, bcs: Number(bcs) || 5 })
    if (ok) setWeightOpen(false)
  }

  const handleSubmitVaccine = () => {
    if (!pet) return
    if (!vacName.trim() || !vacBatch.trim() || !vacNextDue) {
      toast.error('Preencha vacina, lote e próxima data de reforço.')
      return
    }
    const ok = addVaccine({
      petId: pet.id,
      name: vacName.trim(),
      appliedAt: vacAppliedAt,
      nextDueDate: vacNextDue,
      batch: vacBatch.trim(),
    })
    if (ok) {
      setVaccineOpen(false)
      setVacName('')
      setVacBatch('')
      setVacNextDue('')
    }
  }

  const handleSubmitPrescription = () => {
    if (!pet) return
    if (!rxMedication.trim() || !rxDose.trim() || !rxFrequency.trim()) {
      toast.error('Preencha medicamento, dose e frequência.')
      return
    }
    const isTreatment = rxKind === 'tratamento'
    if (isTreatment) {
      if (!rxMedication.trim() || !rxSessions) {
        toast.error('Preencha o nome do tratamento e o número de sessões.')
        return
      }
    } else if (!rxMedication.trim() || !rxDose.trim() || !rxFrequency.trim()) {
      toast.error('Preencha medicamento, dose e frequência.')
      return
    }
    const ok = addPrescription({
      petId: pet.id,
      kind: rxKind,
      medication: rxMedication.trim(),
      dose: rxKind === 'tratamento' ? `${rxSessions} sessão(ões)` : rxDose.trim(),
      frequency: rxKind === 'tratamento' ? rxPeriodicity.trim() || 'A definir' : rxFrequency.trim(),
      durationDays: Number(rxDuration) || 7,
      instructions: rxInstructions.trim() || 'Administrar conforme orientação veterinária.',
      ...(rxKind === 'tratamento'
        ? { treatmentSessions: Number(rxSessions) || 1, treatmentPeriodicity: rxPeriodicity.trim() }
        : {}),
    })
    if (ok) {
      setPrescriptionOpen(false)
      setRxKind('medicamento')
      setRxMedication('')
      setRxDose('')
      setRxFrequency('')
      setRxInstructions('')
      setRxSessions('4')
      setRxPeriodicity('Semanal')
    }
  }

  const handleSubmitFeedback = () => {
    if (!pet) return
    if (!fbSummary.trim() || !fbHomeCare.trim()) {
      toast.error('Preencha o resumo clínico e as orientações de cuidado em casa.')
      return
    }
    const ok = addTutorFeedback({
      petId: pet.id,
      summary: fbSummary.trim(),
      homeCareInstructions: fbHomeCare.trim(),
      returnWarning: fbReturnWarning.trim() || 'Retorne se houver piora do quadro clínico.',
    })
    if (ok) {
      setFeedbackOpen(false)
      setFbSummary('')
      setFbHomeCare('')
      setFbReturnWarning('')
    }
  }

  const handleSubmitExam = () => {
    if (!pet) return
    if (!exTitle.trim() || !exSummary.trim()) {
      toast.error('Preencha o título e o resumo do resultado.')
      return
    }
    const ok = addExamResult({
      petId: pet.id,
      title: exTitle.trim(),
      laboratory: exLab.trim() || 'Laboratório interno',
      resultsSummary: exSummary.trim(),
      status: exStatus,
    })
    if (ok) {
      setExamOpen(false)
      setExTitle('')
      setExLab('')
      setExSummary('')
      setExStatus('normal')
    }
  }

  const examStatusBadge = (status: string) =>
    status === 'normal'
      ? 'border-emerald-500/50 text-emerald-400'
      : status === 'alterado'
        ? 'border-amber-500/50 text-amber-400'
        : 'border-sky-500/50 text-sky-400'

  const examLineBadge = (status: string) =>
    status === 'critico'
      ? 'border-red-500/60 text-red-400'
      : status === 'acima' || status === 'abaixo'
        ? 'border-amber-500/50 text-amber-400'
        : 'border-emerald-500/50 text-emerald-400'

  const examLineLabel = (status: string) =>
    status === 'critico'
      ? 'Crítico'
      : status === 'acima'
        ? 'Acima'
        : status === 'abaixo'
          ? 'Abaixo'
          : status === 'dentro'
            ? 'Dentro'
            : 'Sem faixa'

  const labelForParameter = (parameter: string) =>
    // normalizeParam dá o formato canônico usado por clinicalRules (sem acento, minúsculas)
    PARAM_LABEL_MAP[normalizeParam(parameter)] ?? parameter

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-lg border bg-card/60 backdrop-blur-sm shadow-sm">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground flex items-center gap-2">
            <FileText className="w-5 h-5 text-muted-foreground" />
            Prontuário Clínico Completo
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Anamnese estruturada, evolução de peso/BCS, vacinas com lote, exames, prescrições e
            devolutiva ao tutor — {currentCompany.name} / {currentUnit.name}. Dados fictícios da
            sessão demo.
          </p>
        </div>
        {canEditClinical ? (
          <Badge
            variant="outline"
            className="text-[10px] text-emerald-400 border-emerald-500/40 gap-1.5"
          >
            <ShieldCheck className="w-3 h-3" /> CRMV ativo — {currentProfile.name}
          </Badge>
        ) : (
          <Badge
            variant="outline"
            className="text-[10px] border-amber-500/50 text-amber-400 gap-1.5"
          >
            <AlertTriangle className="w-3 h-3" /> Somente leitura — sem CRMV
          </Badge>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Lista de pacientes */}
        <Card className="border shadow-sm h-fit lg:col-span-1">
          <CardHeader className="pb-3 border-b border-border/50 space-y-2">
            <CardTitle className="text-sm font-semibold">Pacientes</CardTitle>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
              <Input
                placeholder="Buscar pet ou tutor..."
                aria-label="Buscar histórico por animal ou tutor"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8 text-xs h-8"
              />
            </div>
          </CardHeader>
          <CardContent className="p-0 max-h-[560px] overflow-y-auto">
            {filteredPets.length === 0 && (
              <p className="p-3 text-xs text-muted-foreground">
                Nenhum paciente encontrado nesta empresa.
              </p>
            )}
            {filteredPets.map((p) => {
              const isActive = p.id === pet?.id
              return (
                <button
                  key={p.id}
                  type="button"
                  className={cn(
                    'w-full text-left p-3 border-b border-border/40 transition-colors text-xs',
                    isActive ? 'bg-primary/15 border-l-4 border-l-primary' : 'hover:bg-muted/40',
                  )}
                  onClick={() => setSelectedPetId(p.id)}
                >
                  <div className="font-semibold text-foreground">{p.name}</div>
                  <div className="text-[10px] text-muted-foreground">
                    {tutors.find((t) => t.id === p.tutorId)?.name} • {p.species}
                  </div>
                </button>
              )
            })}
          </CardContent>
        </Card>

        {/* Prontuário do pet selecionado */}
        <div className="lg:col-span-3 space-y-4">
          {!pet ? (
            <Card className="p-12 text-center text-xs text-muted-foreground">
              Selecione um paciente para visualizar o prontuário clínico.
            </Card>
          ) : (
            <>
              <Card className="border shadow-sm">
                <CardHeader className="pb-3 border-b border-border/50 bg-muted/20">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <CardTitle className="text-lg font-semibold flex items-center gap-2">
                        {pet.name}
                        <Badge variant="outline" className="text-[10px] capitalize">
                          {pet.species}
                        </Badge>
                      </CardTitle>
                      <CardDescription className="text-xs">
                        {pet.breed} • {pet.gender === 'macho' ? 'Macho' : 'Fêmea'} • Tutor:{' '}
                        {tutor?.name} • Peso atual: {pet.weightKg} kg (BCS {pet.bcs}/9)
                      </CardDescription>
                    </div>
                    <img
                      src={pet.avatar}
                      alt={`Foto de ${pet.name}`}
                      width={48}
                      height={48}
                      className="w-12 h-12 rounded-full object-cover border border-border"
                    />
                  </div>
                </CardHeader>
              </Card>

              <Tabs value={viewTab} onValueChange={setViewTab} className="space-y-4">
                <TabsList className="bg-muted/50 p-1 border border-border flex-wrap h-auto">
                  <TabsTrigger value="historico" className="text-xs gap-1.5">
                    <History className="w-3.5 h-3.5" /> Histórico
                  </TabsTrigger>
                  <TabsTrigger value="anamnese" className="text-xs gap-1.5">
                    <ClipboardList className="w-3.5 h-3.5" /> Anamnese
                  </TabsTrigger>
                  <TabsTrigger value="peso" className="text-xs gap-1.5">
                    <Weight className="w-3.5 h-3.5" /> Peso / BCS
                  </TabsTrigger>
                  <TabsTrigger value="vacinas" className="text-xs gap-1.5">
                    <Syringe className="w-3.5 h-3.5" /> Vacinas
                  </TabsTrigger>
                  <TabsTrigger value="exames" className="text-xs gap-1.5">
                    <Activity className="w-3.5 h-3.5" /> Exames
                  </TabsTrigger>
                  <TabsTrigger value="prescricoes" className="text-xs gap-1.5">
                    <Pill className="w-3.5 h-3.5" /> Prescrições
                  </TabsTrigger>
                  <TabsTrigger value="tratamentos" className="text-xs gap-1.5">
                    <HeartPulse className="w-3.5 h-3.5" /> Tratamentos
                  </TabsTrigger>
                  <TabsTrigger value="devolutiva" className="text-xs gap-1.5">
                    <FileText className="w-3.5 h-3.5" /> Devolutiva
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="historico" className="space-y-4">
                  <h2 className="text-sm font-semibold">Histórico de {pet.name}</h2>
                  {petStays.length > 0 && (
                    <section className="space-y-2">
                      <h3 className="text-sm font-medium">Internações e evolução de turno</h3>
                      {petStays.map((stay) => (
                        <Card key={stay.id} className="p-4 space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <strong>Internação · {stay.admittedAt}</strong>
                            <Badge variant="outline">
                              {stay.status === 'internado' ? 'Internado' : 'Alta concedida'}
                            </Badge>
                          </div>
                          <p>{stay.reason}</p>
                          {evolutions
                            .filter((ev) => ev.stayId === stay.id)
                            .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
                            .map((ev) => (
                              <div key={ev.id} className="bg-muted/40 rounded-md p-3 space-y-1">
                                <p className="font-medium">
                                  {SHIFT_NAMES[ev.shift]}
                                  {ev.shiftDate ? ' · ' + ev.shiftDate : ''}
                                </p>
                                <p className="text-muted-foreground">
                                  {ev.recordedAt} · {ev.authorName}
                                </p>
                                <p>{ev.observation}</p>
                                {ev.medicationAdministrations?.length ? (
                                  <div className="pt-2 space-y-1">
                                    <p className="font-medium">
                                      Medicamentos administrados neste turno
                                    </p>
                                    {ev.medicationAdministrations.map((m) => (
                                      <div key={m.id}>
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
                                  <p className="text-muted-foreground">
                                    Medicação indicada no registro anterior, sem detalhes de nome e
                                    dose.
                                  </p>
                                ) : (
                                  <p className="text-muted-foreground">
                                    Nenhuma administração detalhada neste registro.
                                  </p>
                                )}
                              </div>
                            ))}
                        </Card>
                      ))}
                    </section>
                  )}
                  <section className="space-y-2">
                    <h3 className="text-sm font-medium">Registros clínicos</h3>
                    {historyRows.length === 0 && (
                      <p className="text-xs text-muted-foreground">
                        Não há registros clínicos desta origem para este animal.
                      </p>
                    )}
                    {historyRows.map((row) => (
                      <div className="rounded-lg bg-muted/30 p-3 space-y-1 text-xs" key={row.id}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge variant="outline">{row.label}</Badge>
                          <time className="text-muted-foreground">{row.date}</time>
                        </div>
                        <p className="font-medium">{row.title}</p>
                        <p className="whitespace-pre-wrap">{row.body}</p>
                      </div>
                    ))}
                  </section>
                </TabsContent>

                {/* Anamnese */}
                <TabsContent value="anamnese" className="space-y-3">
                  {canEditClinical && (
                    <Button
                      size="sm"
                      className="text-xs gap-1.5"
                      onClick={() => setAnamnesisOpen(true)}
                    >
                      <ClipboardList className="w-3.5 h-3.5" /> Nova anamnese
                    </Button>
                  )}
                  {petAnamnesis.length === 0 ? (
                    <Card className="p-8 text-center text-xs text-muted-foreground">
                      Nenhuma anamnese registrada para este paciente.
                    </Card>
                  ) : (
                    petAnamnesis.map((rec) => (
                      <Card key={rec.id} className="border shadow-sm p-4 text-xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-foreground">{rec.date}</span>
                          <span className="text-[10px] text-muted-foreground">
                            Por: {rec.authorName}
                          </span>
                        </div>
                        <p className="text-[11px]">
                          <strong className="font-semibold">Queixa:</strong> {rec.chiefComplaint}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge variant="secondary" className="text-[10px]">
                            Apetite: {APPETITE_LABEL[rec.appetite]}
                          </Badge>
                          <Badge variant="secondary" className="text-[10px]">
                            Água: {WATER_LABEL[rec.waterIntake]}
                          </Badge>
                          {rec.vomiting && (
                            <Badge
                              variant="outline"
                              className="text-[10px] border-amber-500/50 text-amber-400"
                            >
                              Vômitos
                            </Badge>
                          )}
                          {rec.diarrhea && (
                            <Badge
                              variant="outline"
                              className="text-[10px] border-amber-500/50 text-amber-400"
                            >
                              Diarreia
                            </Badge>
                          )}
                          {rec.lethargy && (
                            <Badge
                              variant="outline"
                              className="text-[10px] border-amber-500/50 text-amber-400"
                            >
                              Apatia
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          <strong className="text-foreground">Medicamentos em uso:</strong>{' '}
                          {rec.medicationsInUse}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          <strong className="text-foreground">Ambiente:</strong>{' '}
                          {rec.environmentNotes}
                        </p>
                      </Card>
                    ))
                  )}
                </TabsContent>

                {/* Peso / BCS */}
                <TabsContent value="peso" className="space-y-3">
                  {canEditClinical && (
                    <Button
                      size="sm"
                      className="text-xs gap-1.5"
                      onClick={() => setWeightOpen(true)}
                    >
                      <Weight className="w-3.5 h-3.5" /> Novo registro peso/BCS
                    </Button>
                  )}
                  <div className="divide-y divide-border/40">
                    {petWeights.map((w) => (
                      <div key={w.id} className="py-2.5 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-semibold text-foreground">
                            {w.weightKg.toFixed(1)} kg
                          </span>{' '}
                          <span className="text-muted-foreground">BCS {w.bcs}/9</span>
                        </div>
                        <span className="text-[10px] text-muted-foreground">
                          {w.date} • {w.authorName}
                        </span>
                      </div>
                    ))}
                  </div>
                </TabsContent>

                {/* Vacinas */}
                <TabsContent value="vacinas" className="space-y-3">
                  {canEditClinical && (
                    <Button
                      size="sm"
                      className="text-xs gap-1.5"
                      onClick={() => setVaccineOpen(true)}
                    >
                      <Syringe className="w-3.5 h-3.5" /> Aplicar nova dose
                    </Button>
                  )}
                  {overdueVaccines.length > 0 && (
                    <Badge variant="outline" className="text-[10px] border-red-500/50 text-red-400">
                      {overdueVaccines.length} vacina(s) vencida(s) para este paciente
                    </Badge>
                  )}
                  {soonDueVaccines.length > 0 && (
                    <Badge
                      variant="outline"
                      className="text-[10px] border-amber-500/50 text-amber-400"
                    >
                      {soonDueVaccines.length} vacina(s) vencendo em 30 dias
                    </Badge>
                  )}
                  <div className="divide-y divide-border/40">
                    {petVaccines.map((v) => (
                      <div key={v.id} className="py-2.5 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-foreground">{v.name}</span>
                          <Badge
                            variant="outline"
                            className={cn(
                              'text-[10px]',
                              v.nextDueDate < todayStr
                                ? 'border-red-500/50 text-red-400'
                                : v.nextDueDate <= in30Days
                                  ? 'border-amber-500/50 text-amber-400'
                                  : 'border-emerald-500/50 text-emerald-400',
                            )}
                          >
                            {v.nextDueDate < todayStr
                              ? `Vencida (${v.nextDueDate})`
                              : `Reforço: ${v.nextDueDate}`}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          Aplicada em {v.appliedAt} • Lote: {v.batch} • {v.veterinarian} ({v.crmv})
                        </p>
                      </div>
                    ))}
                  </div>
                </TabsContent>

                {/* Exames */}
                <TabsContent value="exames" className="space-y-3">
                  {canEditClinical && (
                    <Button size="sm" className="text-xs gap-1.5" onClick={() => setExamOpen(true)}>
                      <Activity className="w-3.5 h-3.5" /> Anexar resultado
                    </Button>
                  )}
                  {petExams.length === 0 && (
                    <Card className="p-8 text-center text-xs text-muted-foreground">
                      Nenhum exame anexado para este paciente.
                    </Card>
                  )}
                  {petExams.map((e) => {
                    const isOpen = openedExamId === e.id
                    // Análise regrada ao abrir o exame (faixas + discrepâncias vs anteriores)
                    const analysis = isOpen
                      ? analyzeExamResults(e.petId, e.resultsSummary)
                      : undefined
                    return (
                      <Card key={e.id} className="border shadow-sm p-4 text-xs space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-foreground">{e.title}</span>
                          <div className="flex items-center gap-2">
                            <Badge
                              variant="outline"
                              className={cn('text-[10px]', examStatusBadge(e.status))}
                            >
                              {e.status}
                            </Badge>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 gap-1.5 text-[11px]"
                              aria-expanded={isOpen}
                              aria-label={`${isOpen ? 'Fechar' : 'Abrir'} leitura do exame ${e.title}`}
                              onClick={() => setOpenedExamId(isOpen ? null : e.id)}
                            >
                              <FlaskConical className="w-3.5 h-3.5" />
                              {isOpen ? 'Ocultar leitura' : 'Ler exame'}
                            </Button>
                          </div>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {e.date} • {e.laboratory}
                        </p>
                        <p className="text-[11px]">{e.resultsSummary}</p>
                        {isOpen && analysis && (
                          <div className="mt-2 space-y-1.5 rounded-md border border-border/60 bg-muted/30 p-3">
                            <p className="text-[11px] font-semibold text-foreground">
                              <FlaskConical className="mr-1.5 inline w-3.5 h-3.5 text-muted-foreground" />
                              Leitura regrada: {analysis.summary}
                            </p>
                            {analysis.analysis.length === 0 ? (
                              <p className="text-[11px] text-muted-foreground">
                                Nenhum parâmetro numérico reconhecido no formato "parâmetro: valor"
                                — nada a analisar contra as faixas de referência.
                              </p>
                            ) : (
                              <div className="overflow-x-auto">
                                <table className="w-full text-[11px]">
                                  <thead>
                                    <tr className="text-left text-[10px] uppercase tracking-wide text-muted-foreground">
                                      <th className="py-1 pr-3 font-medium">Parâmetro</th>
                                      <th className="py-1 pr-3 font-medium">Valor</th>
                                      <th className="py-1 pr-3 font-medium">Referência</th>
                                      <th className="py-1 pr-3 font-medium">Situação</th>
                                      <th className="py-1 font-medium">Discrepância</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {analysis.analysis.map((line) => (
                                      <tr
                                        key={line.parameter}
                                        className={cn(
                                          'border-t border-border/40',
                                          line.status === 'critico' && 'bg-red-500/10',
                                          (line.status === 'acima' || line.status === 'abaixo') &&
                                            'bg-amber-500/10',
                                        )}
                                      >
                                        <td className="py-1.5 pr-3 font-medium">
                                          {labelForParameter(line.parameter)}
                                        </td>
                                        <td className="py-1.5 pr-3">
                                          {line.value}
                                          {line.unit ? ` ${line.unit}` : ''}
                                        </td>
                                        <td className="py-1.5 pr-3 text-muted-foreground">
                                          {line.reference
                                            ? `${line.reference.min} – ${line.reference.max} ${line.unit}`
                                            : '—'}
                                        </td>
                                        <td className="py-1.5 pr-3">
                                          <Badge
                                            variant="outline"
                                            className={cn(
                                              'text-[10px]',
                                              examLineBadge(line.status),
                                            )}
                                          >
                                            {examLineLabel(line.status)}
                                          </Badge>
                                        </td>
                                        <td className="py-1.5">
                                          {line.deltaFromPrevious
                                            ? `${line.deltaFromPrevious.changePercent.toFixed(0)}% vs ${line.deltaFromPrevious.previousValue} (${line.deltaFromPrevious.previousDate})`
                                            : '—'}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        )}
                      </Card>
                    )
                  })}
                </TabsContent>

                {/* Prescrições */}
                <TabsContent value="prescricoes" className="space-y-3">
                  <div className="flex gap-2 flex-wrap">
                    {canEditClinical && (
                      <Button
                        size="sm"
                        className="text-xs gap-1.5"
                        onClick={() => setPrescriptionOpen(true)}
                      >
                        <Pill className="w-3.5 h-3.5" /> Nova prescrição
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => setViewTab('historico')}>
                      <Search className="w-3.5 h-3.5" /> Buscar histórico
                    </Button>
                  </div>
                  {petPrescriptions.map((p) => (
                    <Card key={p.id} className="border shadow-sm p-4 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground">{p.medication}</span>
                        <span className="text-[10px] text-muted-foreground">{p.date}</span>
                      </div>
                      <Badge variant="outline" className="text-[10px] gap-1 w-fit">
                        {p.kind === 'tratamento' ? 'Tratamento' : 'Medicamento'}
                      </Badge>
                      <p className="text-[11px]">
                        {p.kind === 'tratamento' ? (
                          <>
                            <strong className="font-semibold">Sessões:</strong> {p.dose} •{' '}
                            <strong className="font-semibold">Periodicidade:</strong> {p.frequency}{' '}
                            • <strong className="font-semibold">Duração:</strong> {p.durationDays}{' '}
                            dia(s)
                          </>
                        ) : (
                          <>
                            <strong className="font-semibold">Dose:</strong> {p.dose} •{' '}
                            <strong className="font-semibold">Frequência:</strong> {p.frequency} •{' '}
                            <strong className="font-semibold">Duração:</strong> {p.durationDays}{' '}
                            dia(s)
                          </>
                        )}
                      </p>
                      <p className="text-[11px] text-muted-foreground">{p.instructions}</p>
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] text-muted-foreground">
                          Assinado por: {p.authorName} ({p.authorLicense})
                        </p>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 gap-1.5 text-[11px]"
                          onClick={() => setPrintRx(p)}
                          aria-label={`Imprimir receita de ${p.medication}`}
                        >
                          <Printer className="w-3.5 h-3.5" /> Imprimir receita
                        </Button>
                      </div>
                    </Card>
                  ))}
                </TabsContent>

                {/* Tratamentos (alimentado por prescrições do tipo Tratamento) */}
                <TabsContent value="tratamentos" className="space-y-3">
                  {petTreatments.length === 0 ? (
                    <Card className="p-8 text-center text-xs text-muted-foreground">
                      Nenhum tratamento ativo. Prescreva pelo tipo "Tratamento" na aba Prescrições.
                    </Card>
                  ) : (
                    petTreatments.map((t) => (
                      <Card key={t.id} className="border shadow-sm p-4 text-xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-foreground">{t.name}</span>
                          <span className="text-[10px] text-muted-foreground">{t.date}</span>
                        </div>
                        <p className="text-[11px]">
                          <strong className="font-semibold">Sessões:</strong> {t.sessions} •{' '}
                          <strong className="font-semibold">Periodicidade:</strong> {t.periodicity}
                        </p>
                        <p className="text-[11px] text-muted-foreground">{t.notes}</p>
                        <p className="text-[10px] text-muted-foreground">
                          Prescrito por: {t.authorName} ({t.authorLicense})
                        </p>
                      </Card>
                    ))
                  )}
                </TabsContent>

                {/* Devolutiva */}
                <TabsContent value="devolutiva" className="space-y-3">
                  {canEditClinical && (
                    <Button
                      size="sm"
                      className="text-xs gap-1.5"
                      onClick={() => setFeedbackOpen(true)}
                    >
                      <FileText className="w-3.5 h-3.5" /> Nova devolutiva
                    </Button>
                  )}
                  {petFeedbacks.map((f) => (
                    <Card key={f.id} className="border shadow-sm p-4 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground">{f.date}</span>
                        <span className="text-[10px] text-muted-foreground">
                          Por: {f.authorName}
                        </span>
                      </div>
                      <p className="text-[11px]">
                        <strong className="font-semibold">Resumo clínico:</strong> {f.summary}
                      </p>
                      <p className="text-[11px]">
                        <strong className="font-semibold">Cuidados em casa:</strong>{' '}
                        {f.homeCareInstructions}
                      </p>
                      <p className="text-[11px] text-amber-400">{f.returnWarning}</p>
                    </Card>
                  ))}
                </TabsContent>
              </Tabs>

              {petNotes.length > 0 && (
                <Card className="border shadow-sm">
                  <CardHeader className="pb-3 border-b border-border/50">
                    <CardTitle className="text-sm font-semibold">
                      Histórico geral de anotações ({petNotes.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0 divide-y divide-border/40 text-xs">
                    {petNotes.map((n) => (
                      <div key={n.id} className="p-3.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-foreground">{n.title}</span>
                          <span className="text-[10px] text-muted-foreground">
                            {n.date} • {n.authorName}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-1">{n.body}</p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </div>
      </div>

      {/* Dialogs do módulo clínico */}
      <Dialog open={anamnesisOpen} onOpenChange={setAnamnesisOpen}>
        <DialogContent className="sm:max-w-lg bg-card text-foreground max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">Nova anamnese estruturada</DialogTitle>
            <DialogDescription className="text-xs">
              Registro privativo de médico veterinário com CRMV ativo.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label htmlFor="ana-complaint">Queixa principal *</Label>
              <Textarea
                id="ana-complaint"
                value={complaint}
                onChange={(e) => setComplaint(e.target.value)}
                placeholder="Ex.: tosse seca há 5 dias, piora à noite."
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="ana-appetite">Apetite</Label>
                <Select value={appetite} onValueChange={(v) => setAppetite(v as typeof appetite)}>
                  <SelectTrigger id="ana-appetite">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="normal">Normal</SelectItem>
                    <SelectItem value="reduzido">Reduzido</SelectItem>
                    <SelectItem value="ausente">Ausente</SelectItem>
                    <SelectItem value="aumentado">Aumentado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="ana-water">Ingestão de água</Label>
                <Select
                  value={waterIntake}
                  onValueChange={(v) => setWaterIntake(v as typeof waterIntake)}
                >
                  <SelectTrigger id="ana-water">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="normal">Normal</SelectItem>
                    <SelectItem value="aumentado">Aumentado</SelectItem>
                    <SelectItem value="reduzido">Reduzido</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={vomiting}
                  onChange={(e) => setVomiting(e.target.checked)}
                  className="accent-primary"
                />
                Vômitos
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={diarrhea}
                  onChange={(e) => setDiarrhea(e.target.checked)}
                  className="accent-primary"
                />
                Diarreia
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={lethargy}
                  onChange={(e) => setLethargy(e.target.checked)}
                  className="accent-primary"
                />
                Apatia
              </label>
            </div>
            <div className="space-y-1">
              <Label htmlFor="ana-meds">Medicamentos em uso</Label>
              <Input
                id="ana-meds"
                value={medsInUse}
                onChange={(e) => setMedsInUse(e.target.value)}
                placeholder="Ex.: fenobarbital 25mg 12/12h"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ana-env">Observações de ambiente e rotina</Label>
              <Textarea
                id="ana-env"
                value={envNotes}
                onChange={(e) => setEnvNotes(e.target.value)}
                placeholder="Ex.: vive em apartamento, contato com outros 2 cães."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAnamnesisOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSubmitAnamnesis}>Registrar anamnese</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={weightOpen} onOpenChange={setWeightOpen}>
        <DialogContent className="sm:max-w-sm bg-card text-foreground">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">Novo registro peso/BCS</DialogTitle>
            <DialogDescription className="text-xs">
              Aferição que compõe a evolução nutricional do paciente.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3 py-2 text-xs">
            <div className="space-y-1">
              <Label htmlFor="weight-kg">Peso (kg) *</Label>
              <Input
                id="weight-kg"
                type="number"
                step="0.1"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="weight-bcs">BCS (1-9)</Label>
              <Input
                id="weight-bcs"
                type="number"
                min={1}
                max={9}
                value={bcs}
                onChange={(e) => setBcs(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWeightOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSubmitWeight}>Registrar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={vaccineOpen} onOpenChange={setVaccineOpen}>
        <DialogContent className="sm:max-w-md bg-card text-foreground">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">Aplicar nova dose</DialogTitle>
            <DialogDescription className="text-xs">
              Registro com lote e próxima data de reforço — assinado com seu CRMV.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label htmlFor="vac-name">Vacina *</Label>
              <Input
                id="vac-name"
                value={vacName}
                onChange={(e) => setVacName(e.target.value)}
                placeholder="Ex.: V10 (polivalente)"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="vac-batch">Lote *</Label>
                <Input
                  id="vac-batch"
                  value={vacBatch}
                  onChange={(e) => setVacBatch(e.target.value)}
                  placeholder="Ex.: L2025A07"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="vac-applied">Data de aplicação</Label>
                <Input
                  id="vac-applied"
                  type="date"
                  value={vacAppliedAt}
                  onChange={(e) => setVacAppliedAt(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="vac-next">Próxima dose *</Label>
              <Input
                id="vac-next"
                type="date"
                value={vacNextDue}
                onChange={(e) => setVacNextDue(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVaccineOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSubmitVaccine}>Registrar dose</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={prescriptionOpen} onOpenChange={setPrescriptionOpen}>
        <DialogContent className="sm:max-w-md bg-card text-foreground max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">Nova prescrição</DialogTitle>
            <DialogDescription className="text-xs">
              Medicamento ou tratamento — ato privativo de médico veterinário. Tratamentos caem
              diretamente na área de Tratamentos do pet e são despachados ao Meu Bichu.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label htmlFor="rx-kind">Tipo de prescrição *</Label>
              <Select value={rxKind} onValueChange={(v) => setRxKind(v as PrescriptionKind)}>
                <SelectTrigger id="rx-kind">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="medicamento">Medicamento</SelectItem>
                  <SelectItem value="tratamento">Tratamento</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="rx-med">
                {rxKind === 'tratamento' ? 'Tratamento *' : 'Medicamento *'}
              </Label>
              <Input
                id="rx-med"
                value={rxMedication}
                onChange={(e) => setRxMedication(e.target.value)}
                placeholder={
                  rxKind === 'tratamento'
                    ? 'Ex.: Sessões de fisioterapia'
                    : 'Ex.: Amoxicilina 50mg/mL'
                }
              />
            </div>
            {rxKind === 'tratamento' ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="rx-sessions">Sessões *</Label>
                  <Input
                    id="rx-sessions"
                    type="number"
                    min={1}
                    value={rxSessions}
                    onChange={(e) => setRxSessions(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="rx-periodicity">Periodicidade *</Label>
                  <Input
                    id="rx-periodicity"
                    value={rxPeriodicity}
                    onChange={(e) => setRxPeriodicity(e.target.value)}
                    placeholder="Ex.: Semanal, Quinzenal, 2 dias"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="rx-dose">Dose *</Label>
                  <Input
                    id="rx-dose"
                    value={rxDose}
                    onChange={(e) => setRxDose(e.target.value)}
                    placeholder="Ex.: 1 mL"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="rx-freq">Frequência *</Label>
                  <Input
                    id="rx-freq"
                    value={rxFrequency}
                    onChange={(e) => setRxFrequency(e.target.value)}
                    placeholder="Ex.: 12/12h"
                  />
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="rx-duration">Duração (dias)</Label>
                <Input
                  id="rx-duration"
                  type="number"
                  min={1}
                  value={rxDuration}
                  onChange={(e) => setRxDuration(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rx-instructions">Instruções</Label>
                <Input
                  id="rx-instructions"
                  value={rxInstructions}
                  onChange={(e) => setRxInstructions(e.target.value)}
                  placeholder="Ex.: aplicar após alimentação"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPrescriptionOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSubmitPrescription}>
              {rxKind === 'tratamento' ? 'Prescrever tratamento' : 'Assinar prescrição'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={feedbackOpen} onOpenChange={setFeedbackOpen}>
        <DialogContent className="sm:max-w-md bg-card text-foreground max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">Devolutiva ao tutor</DialogTitle>
            <DialogDescription className="text-xs">
              Resumo clínico e orientações que o tutor receberá sobre a consulta.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label htmlFor="fb-summary">Resumo clínico *</Label>
              <Textarea
                id="fb-summary"
                value={fbSummary}
                onChange={(e) => setFbSummary(e.target.value)}
                placeholder="Ex.: quadro de otite média bilateral, em melhora."
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="fb-home">Orientações de cuidado em casa *</Label>
              <Textarea
                id="fb-home"
                value={fbHomeCare}
                onChange={(e) => setFbHomeCare(e.target.value)}
                placeholder="Ex.: manter limpeza diária da orelha com solução específica."
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="fb-return">Aviso de retorno</Label>
              <Textarea
                id="fb-return"
                value={fbReturnWarning}
                onChange={(e) => setFbReturnWarning(e.target.value)}
                placeholder="Ex.: retornar em 7 dias para reavaliação."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFeedbackOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSubmitFeedback}>Registrar devolutiva</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={examOpen} onOpenChange={setExamOpen}>
        <DialogContent className="sm:max-w-md bg-card text-foreground max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">Anexar resultado de exame</DialogTitle>
            <DialogDescription className="text-xs">
              Resultado textual anexado ao prontuário com status de interpretação.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label htmlFor="ex-title">Título *</Label>
              <Input
                id="ex-title"
                value={exTitle}
                onChange={(e) => setExTitle(e.target.value)}
                placeholder="Ex.: Hemograma completo"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="ex-lab">Laboratório</Label>
                <Input
                  id="ex-lab"
                  value={exLab}
                  onChange={(e) => setExLab(e.target.value)}
                  placeholder="Ex.: Lab São Francisco"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ex-status">Status</Label>
                <Select value={exStatus} onValueChange={(v) => setExStatus(v as typeof exStatus)}>
                  <SelectTrigger id="ex-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="normal">Normal</SelectItem>
                    <SelectItem value="alterado">Alterado</SelectItem>
                    <SelectItem value="pendente">Pendente</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="ex-summary">Resumo do resultado *</Label>
              <Textarea
                id="ex-summary"
                value={exSummary}
                onChange={(e) => setExSummary(e.target.value)}
                placeholder="Ex.: eritrograma dentro da normalidade, leucocitose com neutrofilia."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExamOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSubmitExam}>Anexar resultado</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PrintDocument
        prescription={printRx}
        clinicName={currentCompany.name}
        clinicAddress="Rua das Acácias, 245 — São Paulo/SP • Fone (11) 4002-8922"
        tutorName={tutors.find((t) => t.id === pet?.tutorId)?.name ?? '—'}
        petName={pet?.name ?? '—'}
        petSpecies={pet?.species === 'felino' ? 'Felino' : 'Canino'}
        petBreed={pet?.breed ?? ''}
        onClose={() => setPrintRx(null)}
      />
    </div>
  )
}
