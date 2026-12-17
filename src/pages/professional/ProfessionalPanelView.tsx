import React, { useMemo, useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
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
import { cn } from '@/lib/utils'
import type {
  ClinicalDocument,
  ClinicalDocumentKind,
  DocumentFields,
  PrescriptionItem,
} from '@/types/petErp'
import {
  buildDocumentLines,
  PrintClinicalDocument,
} from '@/components/professional/PrintClinicalDocument'
import { buildExamAnalysis, summarizeExamAnalysis } from '@/lib/clinicalRules'
import {
  FolderOpen,
  FilePlus2,
  Share2,
  Stethoscope,
  Syringe,
  Printer,
  PenLine,
  Lock,
} from 'lucide-react'

const KIND_LABELS: Record<ClinicalDocumentKind, string> = {
  'raio-x': 'Raio-X',
  laudo: 'Laudo',
  encaminhamento: 'Encaminhamento',
  receita: 'Receita',
  exame: 'Exame',
  outro: 'Outro',
}

const EMPTY_ITEM: PrescriptionItem = {
  medication: '',
  dosage: '',
  frequency: '',
  duration: '',
  instructions: '',
}

/**
 * Painel do Profissional — onde o próprio profissional:
 * 1. registra os procedimentos realizados em cada atendimento;
 * 2. cria documentos com campos ESPECÍFICOS por tipo (raio-x, laudo,
 *    encaminhamento, receita, exame, outro);
 * 3. assina digitalmente (nome + CRMV + carimbo de data/hora);
 * 4. imprime o documento com o modelo da empresa (logo, cabeçalho, rodapé);
 * 5. consulta o repositório por pet com TODOS os registros de atendimento.
 */
export const ProfessionalPanelView: React.FC = () => {
  const {
    currentProfile,
    appointments,
    pets,
    tutors,
    demoProfiles,
    clinicalDocuments,
    clinicalNotes,
    vaccines,
    exams,
    prescriptions,
    addClinicalDocument,
    signClinicalDocument,
    shareClinicalDocument,
    recordAppointmentProcedures,
    documentTemplate,
  } = useAppState()

  const [selectedPetId, setSelectedPetId] = useState<string>(pets[0]?.id ?? '')
  const [docDialogOpen, setDocDialogOpen] = useState(false)
  const [procDialogOpen, setProcDialogOpen] = useState(false)
  const [printDocId, setPrintDocId] = useState<string | null>(null)

  // ---- formulário de documento (comum) ----
  const [docKind, setDocKind] = useState<ClinicalDocumentKind>('laudo')
  const [docTitle, setDocTitle] = useState('')
  const [docContent, setDocContent] = useState('')
  const [docAppointmentId, setDocAppointmentId] = useState<string>('')

  // ---- campos específicos por tipo ----
  const [fRegion, setFRegion] = useState('')
  const [fProjection, setFProjection] = useState('')
  const [fFindings, setFFindings] = useState('')
  const [fConclusion, setFConclusion] = useState('')
  const [fLabExamRef, setFLabExamRef] = useState('')
  const [fMethodology, setFMethodology] = useState('')
  const [fResults, setFResults] = useState('')
  const [fInterpretation, setFInterpretation] = useState('')
  const [fTarget, setFTarget] = useState('')
  const [fReason, setFReason] = useState('')
  const [fCaseSummary, setFCaseSummary] = useState('')
  const [fUrgency, setFUrgency] = useState<'eletiva' | 'urgente' | 'emergencia'>('eletiva')
  const [fMedItems, setFMedItems] = useState<PrescriptionItem[]>([{ ...EMPTY_ITEM }])
  const [fExamParams, setFExamParams] = useState('')

  // ---- formulário de procedimentos ----
  const [procAppointmentId, setProcAppointmentId] = useState<string>('')
  const [procText, setProcText] = useState('')
  const [procEvolution, setProcEvolution] = useState('')

  const selectedPet = pets.find((p) => p.id === selectedPetId)
  const tutorOfPet = tutors.find((t) => t.id === selectedPet?.tutorId)
  const printDoc = clinicalDocuments.find((d) => d.id === printDocId) ?? null

  // Atendimentos do pet selecionado (base do repositório)
  const petAppointments = useMemo(
    () =>
      appointments
        .filter((a) => a.petId === selectedPetId)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [appointments, selectedPetId],
  )

  // Atendimentos ainda sem registro de procedimentos (para o formulário)
  const pendingAppointments = petAppointments.filter(
    (a) => a.status === 'confirmed' || a.status === 'completed',
  )

  const petDocuments = clinicalDocuments.filter((d) => d.petId === selectedPetId)
  const petNotes = clinicalNotes.filter((n) => n.petId === selectedPetId)
  const petVaccines = vaccines.filter((v) => v.petId === selectedPetId)
  const petExams = exams.filter((e) => e.petId === selectedPetId)
  const petPrescriptions = prescriptions.filter((p) => p.petId === selectedPetId)

  const hasAnyRecord =
    petAppointments.length > 0 ||
    petDocuments.length > 0 ||
    petNotes.length > 0 ||
    petVaccines.length > 0 ||
    petExams.length > 0 ||
    petPrescriptions.length > 0

  const resetDocForm = () => {
    setDocTitle('')
    setDocContent('')
    setDocKind('laudo')
    setDocAppointmentId('')
    setFRegion('')
    setFProjection('')
    setFFindings('')
    setFConclusion('')
    setFLabExamRef('')
    setFMethodology('')
    setFResults('')
    setFInterpretation('')
    setFTarget('')
    setFReason('')
    setFCaseSummary('')
    setFUrgency('eletiva')
    setFMedItems([{ ...EMPTY_ITEM }])
    setFExamParams('')
  }

  const handleSubmitProcedures = (e: React.FormEvent) => {
    e.preventDefault()
    const procedures = procText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
    if (procedures.length === 0 || !procAppointmentId) return
    const ok = recordAppointmentProcedures({
      appointmentId: procAppointmentId,
      procedures,
      evolution: procEvolution.trim(),
    })
    if (ok) {
      setProcDialogOpen(false)
      setProcText('')
      setProcEvolution('')
    }
  }

  const buildFields = (): DocumentFields => {
    switch (docKind) {
      case 'raio-x':
        return {
          bodyRegion: fRegion.trim(),
          projection: fProjection.trim(),
          findings: fFindings.trim(),
          conclusion: fConclusion.trim(),
        }
      case 'laudo':
        return {
          labExamRef: fLabExamRef.trim(),
          methodology: fMethodology.trim(),
          results: fResults.trim(),
          interpretation: fInterpretation.trim(),
        }
      case 'encaminhamento':
        return {
          targetProfessional: fTarget.trim(),
          reason: fReason.trim(),
          caseSummary: fCaseSummary.trim(),
          urgency: fUrgency,
        }
      case 'receita':
        return {
          medicationItems: fMedItems.filter((i) => i.medication.trim() !== ''),
        }
      case 'exame':
        return { examParameters: fExamParams.trim() }
      default:
        return {}
    }
  }

  const handleSubmitDocumentWithAppointment = (e: React.FormEvent) => {
    e.preventDefault()
    const ok = addClinicalDocument({
      petId: selectedPetId,
      appointmentId: docAppointmentId || undefined,
      kind: docKind,
      title: docTitle,
      content: docContent,
      fields: buildFields(),
    })
    if (ok) {
      setDocDialogOpen(false)
      resetDocForm()
    }
  }

  const handleAddMedItem = () => setFMedItems((prev) => [...prev, { ...EMPTY_ITEM }])
  const handleRemoveMedItem = (idx: number) =>
    setFMedItems((prev) => prev.filter((_, i) => i !== idx))
  const handleMedItemChange = (idx: number, patch: Partial<PrescriptionItem>) =>
    setFMedItems((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)))

  const handleShare = (docId: string) => {
    // Compartilha com o primeiro outro profissional de saúde da equipe demo
    const others = demoProfiles.filter((p) => p.id !== currentProfile.id)
    if (others.length === 0) return
    shareClinicalDocument(docId, others[0].id)
  }

  // Análise dos parâmetros do exame pelo motor de regras existente
  const examAnalysis = useMemo(() => {
    if (docKind !== 'exame' || !fExamParams.trim() || !selectedPet) return []
    return buildExamAnalysis(
      fExamParams,
      petExams,
      selectedPet.species === 'felino' ? 'felino' : 'canino',
    )
  }, [docKind, fExamParams, petExams, selectedPet])

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Cabeçalho */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Stethoscope className="w-5 h-5 text-muted-foreground" />
              Painel do Profissional — {currentProfile.name}
            </CardTitle>
            <span className="text-[10px] text-muted-foreground tabular-nums">
              Última atualização{' '}
              {new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Registre procedimentos dos atendimentos, crie documentos com campos específicos por
            tipo, assine digitalmente e imprima com o modelo da empresa.
          </p>
        </CardHeader>
      </Card>

      {/* Seleção do pet + ações rápidas */}
      <Card>
        <CardContent className="pt-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-2 items-end">
            <div className="space-y-1.5">
              <Label htmlFor="panel-pet" className="text-xs font-semibold">
                Pet em foco
              </Label>
              <Select value={selectedPetId} onValueChange={setSelectedPetId}>
                <SelectTrigger id="panel-pet" className="text-xs">
                  <SelectValue placeholder="Selecione o pet" />
                </SelectTrigger>
                <SelectContent>
                  {pets.map((p) => {
                    const tutor = tutors.find((t) => t.id === p.tutorId)
                    return (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} — {tutor?.name ?? 'sem tutor'}
                      </SelectItem>
                    )
                  })}
                </SelectContent>
              </Select>
            </div>
            <Button
              size="sm"
              onClick={() => setProcDialogOpen(true)}
              disabled={pendingAppointments.length === 0}
              className="text-xs"
            >
              <Syringe className="w-3.5 h-3.5 mr-1" />
              Registrar procedimentos
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDocDialogOpen(true)}
              disabled={!selectedPet}
              className="text-xs"
            >
              <FilePlus2 className="w-3.5 h-3.5 mr-1" />
              Novo documento
            </Button>
          </div>
          {selectedPet && tutorOfPet && (
            <p className="text-[11px] text-muted-foreground">
              {selectedPet.name} • {selectedPet.species}/{selectedPet.breed} • Tutor:{' '}
              {tutorOfPet.name} ({tutorOfPet.phone})
            </p>
          )}
        </CardContent>
      </Card>

      {/* Documentos do pet */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-muted-foreground" />
            Documentos ({petDocuments.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {petDocuments.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nenhum documento para este pet ainda.</p>
          ) : (
            petDocuments.map((doc) => (
              <div key={doc.id} className="rounded-md border p-2.5 space-y-1 bg-muted/30">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">{doc.title}</span>
                  <div className="flex items-center gap-1.5">
                    {doc.signature && (
                      <Badge className="text-[10px] gap-1 bg-emerald-600 text-white hover:bg-emerald-600">
                        <PenLine className="w-3 h-3" aria-hidden="true" />
                        Assinado
                      </Badge>
                    )}
                    <Badge variant="outline" className="text-[10px] capitalize">
                      {KIND_LABELS[doc.kind]}
                    </Badge>
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground whitespace-pre-wrap">
                  {doc.content}
                </p>
                {(() => {
                  const lines = buildDocumentLines(doc)
                  return lines.length > 0 ? (
                    <ul className="space-y-0.5">
                      {lines.map((line, i) => (
                        <li key={i} className="text-[11px] text-muted-foreground">
                          <strong className="text-foreground">{line.label}:</strong> {line.value}
                        </li>
                      ))}
                    </ul>
                  ) : null
                })()}
                {doc.signature && (
                  <p className="text-[10px] text-green-700 dark:text-green-400">
                    Assinado digitalmente por {doc.signature.professionalName} (
                    {doc.signature.credential}) em{' '}
                    {new Date(doc.signature.signedAt).toLocaleString('pt-BR')} — conteúdo imutável.
                  </p>
                )}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[10px] text-muted-foreground">
                    {doc.date.split('-').reverse().join('/')} • {doc.authorName} ({doc.authorRole})
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 text-[10px] px-2"
                      onClick={() => setPrintDocId(doc.id)}
                      aria-label={`Imprimir documento ${doc.title}`}
                    >
                      <Printer className="w-3 h-3 mr-1" />
                      Imprimir
                    </Button>
                    {!doc.signature && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 text-[10px] px-2"
                        onClick={() => signClinicalDocument(doc.id)}
                        aria-label={`Assinar digitalmente o documento ${doc.title}`}
                      >
                        <PenLine className="w-3 h-3 mr-1" />
                        Assinar
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 text-[10px] px-2"
                      onClick={() => handleShare(doc.id)}
                      aria-label={`Compartilhar documento ${doc.title}`}
                    >
                      <Share2 className="w-3 h-3 mr-1" />
                      Compartilhar
                      {doc.sharedWith.length > 0 && ` (${doc.sharedWith.length})`}
                    </Button>
                  </div>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Repositório completo por pet */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">
            Repositório de registros — {selectedPet?.name ?? 'pet'}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {!hasAnyRecord ? (
            <p className="text-xs text-muted-foreground">Nenhum registro para este pet ainda.</p>
          ) : (
            <>
              {petAppointments.length > 0 && (
                <RecordSection title={`Atendimentos (${petAppointments.length})`}>
                  {petAppointments.map((a) => (
                    <div key={a.id} className="rounded-md border p-2 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">
                          {a.date.split('-').reverse().join('/')} às {a.timeSlot} • {a.serviceLabel}
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          {a.status}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {a.staffName} • {a.durationMinutes} min
                        {a.notes ? ` • ${a.notes}` : ''}
                      </p>
                      {(a.historyLog ?? []).length > 0 && (
                        <p className="text-[11px] text-foreground">
                          <strong>Histórico:</strong> {(a.historyLog ?? []).join(' | ')}
                        </p>
                      )}
                    </div>
                  ))}
                </RecordSection>
              )}
              {petNotes.length > 0 && (
                <RecordSection title={`Notas clínicas (${petNotes.length})`}>
                  {petNotes.map((n) => (
                    <div key={n.id} className="rounded-md border p-2 space-y-1">
                      <p className="text-xs font-semibold">{n.title}</p>
                      <p className="text-[11px] text-muted-foreground whitespace-pre-wrap">
                        {n.body}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {n.date} • {n.authorName}
                      </p>
                    </div>
                  ))}
                </RecordSection>
              )}
              {petVaccines.length > 0 && (
                <RecordSection title={`Vacinas (${petVaccines.length})`}>
                  {petVaccines.map((v) => (
                    <p key={v.id} className="text-[11px]">
                      {v.appliedAt.split('-').reverse().join('/')} • {v.name} (reforço:{' '}
                      {v.nextDueDate.split('-').reverse().join('/')})
                    </p>
                  ))}
                </RecordSection>
              )}
              {petExams.length > 0 && (
                <RecordSection title={`Exames (${petExams.length})`}>
                  {petExams.map((ex) => (
                    <p key={ex.id} className="text-[11px]">
                      {ex.date.split('-').reverse().join('/')} • {ex.title} — {ex.resultsSummary}
                    </p>
                  ))}
                </RecordSection>
              )}
              {petPrescriptions.length > 0 && (
                <RecordSection title={`Prescrições (${petPrescriptions.length})`}>
                  {petPrescriptions.map((pr) => (
                    <p key={pr.id} className="text-[11px]">
                      {pr.date.split('-').reverse().join('/')} • {pr.medication} — {pr.instructions}
                    </p>
                  ))}
                </RecordSection>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Vista de impressão do documento (modelo da empresa aplicado) */}
      <PrintClinicalDocument
        doc={printDoc}
        template={documentTemplate}
        pet={selectedPet}
        tutor={tutorOfPet}
        onClose={() => setPrintDocId(null)}
      />

      {/* Modal: registrar procedimentos do atendimento */}
      <Dialog open={procDialogOpen} onOpenChange={setProcDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar procedimentos do atendimento</DialogTitle>
            <DialogDescription>
              Um procedimento por linha. Ficam guardados no repositório do pet e no histórico do
              atendimento.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitProcedures} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="proc-appointment" className="text-xs font-semibold">
                Atendimento <span className="text-destructive">*</span>
              </Label>
              <Select value={procAppointmentId} onValueChange={setProcAppointmentId}>
                <SelectTrigger id="proc-appointment" className="text-xs">
                  <SelectValue placeholder="Selecione o atendimento" />
                </SelectTrigger>
                <SelectContent>
                  {pendingAppointments.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.date} {a.timeSlot} — {a.serviceLabel}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="proc-list" className="text-xs font-semibold">
                Procedimentos realizados <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="proc-list"
                value={procText}
                onChange={(e) => setProcText(e.target.value)}
                placeholder={'Ex.:\nLimpeza dentária\nAplicação de vacina V10'}
                className="text-xs min-h-[90px]"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="proc-evolution" className="text-xs font-semibold">
                Evolução clínica
              </Label>
              <Textarea
                id="proc-evolution"
                value={procEvolution}
                onChange={(e) => setProcEvolution(e.target.value)}
                placeholder="Ex.: Paciente aceitou bem o procedimento; alta no mesmo dia."
                className="text-xs min-h-[60px]"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setProcDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" size="sm" disabled={!procAppointmentId || !procText.trim()}>
                Salvar procedimentos
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: novo documento (campos específicos por tipo) */}
      <Dialog open={docDialogOpen} onOpenChange={setDocDialogOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Novo documento — {selectedPet?.name}</DialogTitle>
            <DialogDescription>
              Cada tipo de documento tem seus próprios campos de preenchimento. Depois de salvo, o
              documento pode ser assinado digitalmente e impresso com o modelo da empresa.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitDocumentWithAppointment} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="doc-kind" className="text-xs font-semibold">
                  Tipo <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={docKind}
                  onValueChange={(v) => setDocKind(v as ClinicalDocumentKind)}
                >
                  <SelectTrigger id="doc-kind" className="text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(KIND_LABELS) as ClinicalDocumentKind[]).map((k) => (
                      <SelectItem key={k} value={k}>
                        {KIND_LABELS[k]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="doc-title" className="text-xs font-semibold">
                  Título <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="doc-title"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="Ex.: Raio-X de tórax — 12/05/2025"
                  className="text-xs"
                  required
                />
              </div>
            </div>

            {/* Campos específicos por tipo */}
            {docKind === 'raio-x' && (
              <fieldset className="space-y-3 rounded-md border p-3">
                <legend className="px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Dados do exame de imagem
                </legend>
                <div className="space-y-1.5">
                  <Label htmlFor="doc-region" className="text-xs font-semibold">
                    Região corporal
                  </Label>
                  <Input
                    id="doc-region"
                    value={fRegion}
                    onChange={(e) => setFRegion(e.target.value)}
                    placeholder="Ex.: Tórax, abdômen, membro posterior direito"
                    className="text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="doc-projection" className="text-xs font-semibold">
                    Incidência / projeção
                  </Label>
                  <Input
                    id="doc-projection"
                    value={fProjection}
                    onChange={(e) => setFProjection(e.target.value)}
                    placeholder="Ex.: Lateral direita, ventrodorsal"
                    className="text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="doc-findings" className="text-xs font-semibold">
                    Achados radiográficos
                  </Label>
                  <Textarea
                    id="doc-findings"
                    value={fFindings}
                    onChange={(e) => setFFindings(e.target.value)}
                    placeholder="Descreva as estruturas avaliadas e os achados..."
                    className="text-xs min-h-[70px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="doc-conclusion" className="text-xs font-semibold">
                    Conclusão
                  </Label>
                  <Textarea
                    id="doc-conclusion"
                    value={fConclusion}
                    onChange={(e) => setFConclusion(e.target.value)}
                    placeholder="Conclusão do estudo radiográfico..."
                    className="text-xs min-h-[60px]"
                  />
                </div>
              </fieldset>
            )}

            {docKind === 'laudo' && (
              <fieldset className="space-y-3 rounded-md border p-3">
                <legend className="px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Dados do laudo
                </legend>
                <div className="space-y-1.5">
                  <Label htmlFor="doc-lab-ref" className="text-xs font-semibold">
                    Exame laboratorial referenciado
                  </Label>
                  <Input
                    id="doc-lab-ref"
                    value={fLabExamRef}
                    onChange={(e) => setFLabExamRef(e.target.value)}
                    placeholder="Ex.: Hemograma completo (lab. externo)"
                    className="text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="doc-methodology" className="text-xs font-semibold">
                    Metodologia
                  </Label>
                  <Input
                    id="doc-methodology"
                    value={fMethodology}
                    onChange={(e) => setFMethodology(e.target.value)}
                    placeholder="Ex.: Analisador automatizado, coloração de Wright"
                    className="text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="doc-results" className="text-xs font-semibold">
                    Valores / resultados
                  </Label>
                  <Textarea
                    id="doc-results"
                    value={fResults}
                    onChange={(e) => setFResults(e.target.value)}
                    placeholder={'Um parâmetro por linha, ex.:\nHemácias: 5.2\nLeucócitos: 14.000'}
                    className="text-xs min-h-[70px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="doc-interpretation" className="text-xs font-semibold">
                    Interpretação e conclusão
                  </Label>
                  <Textarea
                    id="doc-interpretation"
                    value={fInterpretation}
                    onChange={(e) => setFInterpretation(e.target.value)}
                    placeholder="Interpretação clínica dos resultados..."
                    className="text-xs min-h-[60px]"
                  />
                </div>
              </fieldset>
            )}

            {docKind === 'encaminhamento' && (
              <fieldset className="space-y-3 rounded-md border p-3">
                <legend className="px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Dados do encaminhamento
                </legend>
                <div className="space-y-1.5">
                  <Label htmlFor="doc-target" className="text-xs font-semibold">
                    Profissional / especialidade de destino
                  </Label>
                  <Input
                    id="doc-target"
                    value={fTarget}
                    onChange={(e) => setFTarget(e.target.value)}
                    placeholder="Ex.: Dra. Ana — oftalmologia veterinária"
                    className="text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="doc-urgency" className="text-xs font-semibold">
                    Urgência
                  </Label>
                  <Select value={fUrgency} onValueChange={(v) => setFUrgency(v as typeof fUrgency)}>
                    <SelectTrigger id="doc-urgency" className="text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="eletiva">Eletiva</SelectItem>
                      <SelectItem value="urgente">Urgente</SelectItem>
                      <SelectItem value="emergencia">Emergência</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="doc-reason" className="text-xs font-semibold">
                    Motivo do encaminhamento
                  </Label>
                  <Textarea
                    id="doc-reason"
                    value={fReason}
                    onChange={(e) => setFReason(e.target.value)}
                    placeholder="Por que o caso está sendo encaminhado..."
                    className="text-xs min-h-[60px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="doc-summary" className="text-xs font-semibold">
                    Resumo do caso
                  </Label>
                  <Textarea
                    id="doc-summary"
                    value={fCaseSummary}
                    onChange={(e) => setFCaseSummary(e.target.value)}
                    placeholder="Histórico, queixa principal, achados relevantes..."
                    className="text-xs min-h-[70px]"
                  />
                </div>
              </fieldset>
            )}

            {docKind === 'receita' && (
              <fieldset className="space-y-3 rounded-md border p-3">
                <legend className="px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Medicações prescritas
                </legend>
                {fMedItems.map((item, idx) => (
                  <div key={idx} className="space-y-2 rounded-md border p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-muted-foreground">
                        Item {idx + 1}
                      </span>
                      {fMedItems.length > 1 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-5 text-[10px] px-1.5"
                          onClick={() => handleRemoveMedItem(idx)}
                          aria-label={`Remover medicação ${idx + 1}`}
                        >
                          Remover
                        </Button>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`med-med-${idx}`} className="text-xs font-semibold">
                        Medicação <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        id={`med-med-${idx}`}
                        value={item.medication}
                        onChange={(e) => handleMedItemChange(idx, { medication: e.target.value })}
                        placeholder="Ex.: Amoxicilina 50mg"
                        className="text-xs"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="space-y-1.5">
                        <Label htmlFor={`med-dose-${idx}`} className="text-xs font-semibold">
                          Dosagem
                        </Label>
                        <Input
                          id={`med-dose-${idx}`}
                          value={item.dosage}
                          onChange={(e) => handleMedItemChange(idx, { dosage: e.target.value })}
                          placeholder="Ex.: 1 comprimido"
                          className="text-xs"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`med-freq-${idx}`} className="text-xs font-semibold">
                          Frequência
                        </Label>
                        <Input
                          id={`med-freq-${idx}`}
                          value={item.frequency}
                          onChange={(e) => handleMedItemChange(idx, { frequency: e.target.value })}
                          placeholder="Ex.: a cada 12 h"
                          className="text-xs"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`med-dur-${idx}`} className="text-xs font-semibold">
                          Duração
                        </Label>
                        <Input
                          id={`med-dur-${idx}`}
                          value={item.duration}
                          onChange={(e) => handleMedItemChange(idx, { duration: e.target.value })}
                          placeholder="Ex.: 7 dias"
                          className="text-xs"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`med-use-${idx}`} className="text-xs font-semibold">
                        Modo de uso
                      </Label>
                      <Input
                        id={`med-use-${idx}`}
                        value={item.instructions}
                        onChange={(e) => handleMedItemChange(idx, { instructions: e.target.value })}
                        placeholder="Ex.: via oral, junto à alimentação"
                        className="text-xs"
                      />
                    </div>
                  </div>
                ))}
                <Button type="button" size="sm" variant="outline" onClick={handleAddMedItem}>
                  + Adicionar medicação
                </Button>
                <p className="text-[10px] text-muted-foreground">
                  A prescrição registrada no prontuário clínico continua sendo a fonte de
                  tratamentos — a receita aqui é o documento formal, assinável e imprimível.
                </p>
              </fieldset>
            )}

            {docKind === 'exame' && (
              <fieldset className="space-y-3 rounded-md border p-3">
                <legend className="px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Parâmetros do exame
                </legend>
                <div className="space-y-1.5">
                  <Label htmlFor="doc-exam-params" className="text-xs font-semibold">
                    Parâmetros / resultados
                  </Label>
                  <Textarea
                    id="doc-exam-params"
                    value={fExamParams}
                    onChange={(e) => setFExamParams(e.target.value)}
                    placeholder={
                      'Um parâmetro por linha, ex.:\nProteína C reativa: 12\nGlicose: 95'
                    }
                    className="text-xs min-h-[90px]"
                  />
                </div>
                {examAnalysis.length > 0 && (
                  <div className="rounded-md bg-muted/50 p-2 text-[11px] space-y-0.5">
                    <p className="font-semibold">{summarizeExamAnalysis(examAnalysis)}</p>
                    {examAnalysis
                      .filter((a) => a.status !== 'dentro' && a.status !== 'desconhecido')
                      .map((a, i) => (
                        <p key={i}>
                          • {a.parameter}: {a.value} {a.status}
                          {a.reference
                            ? ` (ref. ${a.reference.min}–${a.reference.max} ${a.unit})`
                            : ''}
                        </p>
                      ))}
                  </div>
                )}
              </fieldset>
            )}

            {docKind === 'outro' && (
              <p className="rounded-md bg-muted/50 p-2.5 text-[11px] text-muted-foreground flex items-start gap-2">
                <Lock className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
                Documento livre: use o campo abaixo para qualquer outro tipo de documento clínico
                (atestado, declaração, autorização...).
              </p>
            )}

            {/* Observações livres (todos os tipos) */}
            <div className="space-y-1.5">
              <Label htmlFor="doc-content" className="text-xs font-semibold">
                {docKind === 'outro' ? 'Conteúdo do documento' : 'Observações adicionais'}
              </Label>
              <Textarea
                id="doc-content"
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                placeholder="Complemente o documento se necessário..."
                className="text-xs min-h-[70px]"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDocDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" size="sm" disabled={!docTitle.trim()}>
                Anexar documento
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function RecordSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <h3 className={cn('text-[11px] font-semibold uppercase tracking-wide text-muted-foreground')}>
        {title}
      </h3>
      <div className="space-y-1.5">{children}</div>
    </div>
  )
}
