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
import type { ClinicalDocument } from '@/types/petErp'
import { FolderOpen, FilePlus2, Share2, Stethoscope, Syringe } from 'lucide-react'

/**
 * Painel do Profissional — onde o próprio profissional:
 * 1. registra os procedimentos realizados em cada atendimento;
 * 2. cria/anexa documentos (raio-x, laudo, encaminhamento, receita…);
 * 3. compartilha documentos com outros profissionais de saúde;
 * 4. consulta o repositório por pet com TODOS os registros de atendimento
 *    (procedimentos, notas clínicas, vacinas, exames, documentos, prescrições).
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
    shareClinicalDocument,
    recordAppointmentProcedures,
  } = useAppState()

  const [selectedPetId, setSelectedPetId] = useState<string>(pets[0]?.id ?? '')
  const [docDialogOpen, setDocDialogOpen] = useState(false)
  const [procDialogOpen, setProcDialogOpen] = useState(false)

  // ---- formulário de documento ----
  const [docKind, setDocKind] = useState<ClinicalDocument['kind']>('laudo')
  const [docTitle, setDocTitle] = useState('')
  const [docContent, setDocContent] = useState('')
  const [docAppointmentId, setDocAppointmentId] = useState<string>('')

  // ---- formulário de procedimentos ----
  const [procAppointmentId, setProcAppointmentId] = useState<string>('')
  const [procText, setProcText] = useState('')
  const [procEvolution, setProcEvolution] = useState('')

  const selectedPet = pets.find((p) => p.id === selectedPetId)
  const tutorOfPet = tutors.find((t) => t.id === selectedPet?.tutorId)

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

  const handleSubmitDocumentWithAppointment = (e: React.FormEvent) => {
    e.preventDefault()
    const ok = addClinicalDocument({
      petId: selectedPetId,
      appointmentId: docAppointmentId || undefined,
      kind: docKind,
      title: docTitle,
      content: docContent,
    })
    if (ok) {
      setDocDialogOpen(false)
      setDocTitle('')
      setDocContent('')
      setDocKind('laudo')
      setDocAppointmentId('')
    }
  }

  const handleShare = (docId: string) => {
    // Compartilha com o primeiro outro profissional de saúde da equipe demo
    const others = demoProfiles.filter((p) => p.id !== currentProfile.id)
    if (others.length === 0) return
    shareClinicalDocument(docId, others[0].id)
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Cabeçalho */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg font-bold flex items-center gap-2">
            <Stethoscope className="w-5 h-5 text-primary" />
            Painel do Profissional — {currentProfile.name}
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Registre procedimentos dos atendimentos, crie e compartilhe documentos e consulte o
            repositório completo por pet.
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
            <FolderOpen className="w-4 h-4 text-primary" />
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
                  <Badge variant="outline" className="text-[10px] capitalize">
                    {doc.kind}
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground whitespace-pre-wrap">
                  {doc.content}
                </p>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[10px] text-muted-foreground">
                    {doc.date} • {doc.authorName} ({doc.authorRole})
                  </span>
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
                          {a.date} às {a.timeSlot} • {a.serviceLabel}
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
                      {v.appliedAt} • {v.name} (reforço: {v.nextDueDate})
                    </p>
                  ))}
                </RecordSection>
              )}
              {petExams.length > 0 && (
                <RecordSection title={`Exames (${petExams.length})`}>
                  {petExams.map((ex) => (
                    <p key={ex.id} className="text-[11px]">
                      {ex.date} • {ex.title} — {ex.resultsSummary}
                    </p>
                  ))}
                </RecordSection>
              )}
              {petPrescriptions.length > 0 && (
                <RecordSection title={`Prescrições (${petPrescriptions.length})`}>
                  {petPrescriptions.map((pr) => (
                    <p key={pr.id} className="text-[11px]">
                      {pr.date} • {pr.medication} — {pr.instructions}
                    </p>
                  ))}
                </RecordSection>
              )}
            </>
          )}
        </CardContent>
      </Card>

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

      {/* Modal: novo documento */}
      <Dialog open={docDialogOpen} onOpenChange={setDocDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Novo documento — {selectedPet?.name}</DialogTitle>
            <DialogDescription>
              Registre um laudo, raio-x (descrição), encaminhamento ou receita. Fica guardado no
              repositório do pet e pode ser compartilhado.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitDocumentWithAppointment} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="doc-kind" className="text-xs font-semibold">
                Tipo <span className="text-destructive">*</span>
              </Label>
              <Select
                value={docKind}
                onValueChange={(v) => setDocKind(v as ClinicalDocument['kind'])}
              >
                <SelectTrigger id="doc-kind" className="text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="raio-x">Raio-X</SelectItem>
                  <SelectItem value="laudo">Laudo</SelectItem>
                  <SelectItem value="encaminhamento">Encaminhamento</SelectItem>
                  <SelectItem value="receita">Receita</SelectItem>
                  <SelectItem value="exame">Exame</SelectItem>
                  <SelectItem value="outro">Outro</SelectItem>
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
            <div className="space-y-1.5">
              <Label htmlFor="doc-content" className="text-xs font-semibold">
                Conteúdo / descrição
              </Label>
              <Textarea
                id="doc-content"
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                placeholder="Descreva o documento, achados, orientações..."
                className="text-xs min-h-[90px]"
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
      <h3 className={cn('text-xs font-bold uppercase tracking-wide text-muted-foreground')}>
        {title}
      </h3>
      <div className="space-y-1.5">{children}</div>
    </div>
  )
}
