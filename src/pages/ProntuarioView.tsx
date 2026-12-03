import React, { useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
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
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  FileText,
  Syringe,
  Microscope,
  Scale,
  Plus,
  ShieldCheck,
  ShieldAlert,
  Calendar,
  User,
  PawPrint,
  Clock,
  Sparkles,
} from 'lucide-react'

interface ProntuarioViewProps {
  initialPetId?: string
  onSelectPet?: (petId: string) => void
}

export const ProntuarioView: React.FC<ProntuarioViewProps> = ({ initialPetId, onSelectPet }) => {
  const {
    pets,
    tutors,
    vaccines,
    exams,
    clinicalNotes,
    currentProfile,
    addClinicalNote,
    addVaccine,
  } = useAppState()

  const [selectedPetId, setSelectedPetId] = useState<string>(() => {
    if (initialPetId) return initialPetId
    return pets[0]?.id || ''
  })

  // Modal de Nova Anotação Clínica
  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false)
  const [noteTitle, setNoteTitle] = useState('')
  const [noteBody, setNoteBody] = useState('')
  const [noteCategory, setNoteCategory] = useState<
    'anamnese' | 'exame_fisico' | 'prescricao' | 'evolucao' | 'rotina'
  >('exame_fisico')

  // Modal de Nova Vacina
  const [isVacModalOpen, setIsVacModalOpen] = useState(false)
  const [vacName, setVacName] = useState('Vacina V10 Múltipla')
  const [vacAppliedAt, setVacAppliedAt] = useState(new Date().toISOString().slice(0, 10))
  const [vacNextDue, setVacNextDue] = useState('2026-05-10')
  const [vacBatch, setVacBatch] = useState('BR-2025-V1')

  const activePet = pets.find((p) => p.id === selectedPetId) || pets[0]
  const activeTutor = activePet ? tutors.find((t) => t.id === activePet.tutorId) : null

  // Filtra registros do pet
  const petVaccines = vaccines.filter((v) => v.petId === activePet?.id)
  const petExams = exams.filter((e) => e.petId === activePet?.id)
  const petNotes = clinicalNotes.filter((n) => n.petId === activePet?.id)

  // Checagem de permissão clínica conforme especificação
  const canWriteClinical = currentProfile.profession === 'vet' || currentProfile.role === 'owner'

  const handleSelectPet = (id: string) => {
    setSelectedPetId(id)
    if (onSelectPet) onSelectPet(id)
  }

  const handleSubmitNote = (e: React.FormEvent) => {
    e.preventDefault()
    if (!activePet || !noteTitle || !noteBody) return

    const success = addClinicalNote({
      petId: activePet.id,
      title: noteTitle,
      body: noteBody,
      category: noteCategory,
    })

    if (success) {
      setNoteTitle('')
      setNoteBody('')
      setIsNoteModalOpen(false)
    }
  }

  const handleSubmitVac = (e: React.FormEvent) => {
    e.preventDefault()
    if (!activePet || !vacName) return

    const success = addVaccine({
      petId: activePet.id,
      name: vacName,
      appliedAt: vacAppliedAt,
      nextDueDate: vacNextDue,
      batch: vacBatch,
    })

    if (success) {
      setIsVacModalOpen(false)
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Cabeçalho do Prontuário */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-lg border bg-card/60 backdrop-blur-sm shadow-sm">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <FileText className="w-5 h-5 text-primary" />
            Prontuário Clínico & Vida Pet
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Histórico de saúde, vacinas, exames, escore corporal (BCS), anotações e boletins com
            controle de credencial.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {canWriteClinical ? (
            <Badge className="bg-emerald-600/20 text-emerald-400 border-emerald-500/40 text-xs font-mono gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Acesso Clínico Habilitado ({currentProfile.licenseNumber || 'CRMV'})
            </Badge>
          ) : (
            <Badge variant="outline" className="text-amber-400 border-amber-500/40 text-xs gap-1">
              <ShieldAlert className="w-3.5 h-3.5" />
              Visualização Operacional ({currentProfile.roleLabel})
            </Badge>
          )}

          <Button
            size="sm"
            className="gap-1.5 text-xs bg-primary hover:bg-primary/90 text-primary-foreground"
            onClick={() => setIsNoteModalOpen(true)}
          >
            <Plus className="w-3.5 h-3.5" />
            Nova Anotação / Boletim
          </Button>

          {canWriteClinical && (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 text-xs border-emerald-500/50 text-emerald-400 hover:bg-emerald-500/10"
              onClick={() => setIsVacModalOpen(true)}
            >
              <Syringe className="w-3.5 h-3.5" />
              Registrar Vacina
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Seletor Lateral de Pets */}
        <Card className="border shadow-sm h-fit">
          <CardHeader className="pb-3 border-b border-border/50">
            <CardTitle className="text-sm font-semibold">Selecione o Pet</CardTitle>
            <CardDescription className="text-xs">Pets cadastrados na rede</CardDescription>
          </CardHeader>
          <CardContent className="p-0 divide-y divide-border/50 max-h-[500px] overflow-y-auto">
            {pets.map((pet) => {
              const isSelected = pet.id === activePet?.id
              return (
                <div
                  key={pet.id}
                  className={`p-3 cursor-pointer transition-colors text-xs flex items-center gap-3 ${
                    isSelected ? 'bg-primary/15 border-l-4 border-l-primary' : 'hover:bg-muted/40'
                  }`}
                  onClick={() => handleSelectPet(pet.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      handleSelectPet(pet.id)
                    }
                  }}
                  role="button"
                  tabIndex={0}
                >
                  <img
                    src={pet.avatar}
                    alt={pet.name}
                    className="w-10 h-10 rounded-full object-cover border border-border shrink-0"
                    width={40}
                    height={40}
                  />
                  <div>
                    <div className="font-semibold text-foreground">{pet.name}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {pet.species} • {pet.breed}
                    </div>
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>

        {/* Detalhes do Prontuário do Pet Selecionado */}
        <div className="lg:col-span-3 space-y-6">
          {activePet && (
            <>
              {/* Card Resumo do Paciente / Pet */}
              <Card className="border shadow-sm bg-card">
                <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <img
                      src={activePet.avatar}
                      alt={activePet.name}
                      className="w-16 h-16 rounded-full object-cover border-2 border-primary/50 shrink-0"
                      width={64}
                      height={64}
                    />
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h2 className="text-xl font-bold text-foreground">{activePet.name}</h2>
                        <Badge variant="outline" className="text-xs capitalize font-medium">
                          {activePet.species} • {activePet.gender === 'macho' ? 'Macho' : 'Fêmea'}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Raça: <strong className="text-foreground">{activePet.breed}</strong> •
                        Tutor: {activeTutor?.name} ({activeTutor?.phone})
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Nascimento: {activePet.birthDate.split('-').reverse().join('/')} •
                        Microchip: {activePet.microchip || 'Não informado'}
                      </p>
                    </div>
                  </div>

                  {/* Escore Corporal e Peso */}
                  <div className="flex items-center gap-3 sm:border-l sm:border-border/60 sm:pl-4">
                    <div className="p-2.5 rounded-lg bg-primary/10 border border-primary/30 text-center">
                      <div className="text-xs text-muted-foreground flex items-center justify-center gap-1 font-medium">
                        <Scale className="w-3.5 h-3.5 text-primary" /> Peso
                      </div>
                      <div className="text-lg font-bold text-foreground">
                        {activePet.weightKg} kg
                      </div>
                    </div>

                    <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-center">
                      <div className="text-xs text-muted-foreground font-medium">Escore BCS</div>
                      <div className="text-lg font-bold text-emerald-400">{activePet.bcs}/9</div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Abas do Prontuário: Vacinas, Exames, Anotações Clínicas e Rotina */}
              <Tabs defaultValue="notas" className="space-y-4">
                <TabsList className="bg-muted/50 p-1 border border-border">
                  <TabsTrigger value="notas" className="text-xs gap-1.5">
                    <FileText className="w-3.5 h-3.5" />
                    Anotações & Evolução ({petNotes.length})
                  </TabsTrigger>
                  <TabsTrigger value="vacinas" className="text-xs gap-1.5">
                    <Syringe className="w-3.5 h-3.5" />
                    Carteira de Vacinação ({petVaccines.length})
                  </TabsTrigger>
                  <TabsTrigger value="exames" className="text-xs gap-1.5">
                    <Microscope className="w-3.5 h-3.5" />
                    Exames Laboratoriais ({petExams.length})
                  </TabsTrigger>
                </TabsList>

                {/* Aba 1: Anotações Clínicas */}
                <TabsContent value="notas" className="space-y-4">
                  {petNotes.length === 0 ? (
                    <Card className="p-8 text-center text-xs text-muted-foreground">
                      Nenhuma anotação registrada ainda para {activePet.name}.
                    </Card>
                  ) : (
                    petNotes.map((note) => (
                      <Card key={note.id} className="border shadow-sm">
                        <CardHeader className="pb-2 bg-muted/20 border-b border-border/50">
                          <div className="flex items-center justify-between">
                            <CardTitle className="text-sm font-bold flex items-center gap-2">
                              <span>{note.title}</span>
                              <Badge variant="secondary" className="text-[10px] capitalize">
                                {note.category.replace('_', ' ')}
                              </Badge>
                            </CardTitle>
                            <span className="text-xs text-muted-foreground flex items-center gap-1 font-mono">
                              <Clock className="w-3.5 h-3.5" />
                              {note.date.split('-').reverse().join('/')}
                            </span>
                          </div>
                          <CardDescription className="text-[11px]">
                            Autor: <strong className="text-foreground">{note.authorName}</strong> (
                            {note.authorRole}
                            {note.authorLicense ? ` • ${note.authorLicense}` : ''})
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="pt-3 text-xs leading-relaxed text-foreground whitespace-pre-line">
                          {note.body}
                        </CardContent>
                      </Card>
                    ))
                  )}
                </TabsContent>

                {/* Aba 2: Vacinas */}
                <TabsContent value="vacinas" className="space-y-4">
                  {petVaccines.length === 0 ? (
                    <Card className="p-8 text-center text-xs text-muted-foreground">
                      Nenhuma vacina registrada para este pet.
                    </Card>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {petVaccines.map((vac) => (
                        <Card key={vac.id} className="border shadow-sm">
                          <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-semibold flex items-center gap-1.5 text-primary">
                              <Syringe className="w-4 h-4" />
                              {vac.name}
                            </CardTitle>
                            <CardDescription className="text-xs">
                              Lote: <span className="font-mono text-foreground">{vac.batch}</span>
                            </CardDescription>
                          </CardHeader>
                          <CardContent className="space-y-2 text-xs">
                            <div className="flex justify-between py-1 border-b border-border/40">
                              <span className="text-muted-foreground">Data de Aplicação:</span>
                              <span className="font-medium text-foreground">
                                {vac.appliedAt.split('-').reverse().join('/')}
                              </span>
                            </div>
                            <div className="flex justify-between py-1 border-b border-border/40">
                              <span className="text-muted-foreground">Próximo Reforço:</span>
                              <span className="font-bold text-amber-400">
                                {vac.nextDueDate.split('-').reverse().join('/')}
                              </span>
                            </div>
                            <div className="flex justify-between pt-1 text-[11px] text-muted-foreground">
                              <span>Veterinário: {vac.veterinarian}</span>
                              <span className="font-mono font-semibold">{vac.crmv}</span>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  )}
                </TabsContent>

                {/* Aba 3: Exames */}
                <TabsContent value="exames" className="space-y-4">
                  {petExams.length === 0 ? (
                    <Card className="p-8 text-center text-xs text-muted-foreground">
                      Nenhum exame cadastrado no histórico.
                    </Card>
                  ) : (
                    petExams.map((exam) => (
                      <Card key={exam.id} className="border shadow-sm">
                        <CardHeader className="pb-2">
                          <div className="flex items-center justify-between">
                            <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                              <Microscope className="w-4 h-4 text-primary" />
                              {exam.title}
                            </CardTitle>
                            <Badge
                              variant="outline"
                              className={`text-[10px] ${
                                exam.status === 'normal'
                                  ? 'border-emerald-500/50 text-emerald-400'
                                  : 'border-amber-500/50 text-amber-400'
                              }`}
                            >
                              {exam.status === 'normal' ? 'Normal' : 'Alterado'}
                            </Badge>
                          </div>
                          <CardDescription className="text-xs">
                            Laboratório: {exam.laboratory} • Data:{' '}
                            {exam.date.split('-').reverse().join('/')}
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="text-xs text-foreground bg-muted/10 p-3 rounded mx-4 mb-4">
                          <strong>Laudo / Resumo:</strong> {exam.resultsSummary}
                        </CardContent>
                      </Card>
                    ))
                  )}
                </TabsContent>
              </Tabs>
            </>
          )}
        </div>
      </div>

      {/* Modal de Nova Anotação / Boletim */}
      <Dialog open={isNoteModalOpen} onOpenChange={setIsNoteModalOpen}>
        <DialogContent className="sm:max-w-md bg-card text-foreground">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">
              Nova Anotação no Prontuário
            </DialogTitle>
            <DialogDescription className="text-xs">
              Pet: {activePet?.name} • Registrado por: {currentProfile.name}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitNote} className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label htmlFor="note-cat">Categoria da Anotação</Label>
              <Select
                value={noteCategory}
                onValueChange={(v) =>
                  setNoteCategory(
                    v as 'anamnese' | 'exame_fisico' | 'prescricao' | 'evolucao' | 'rotina',
                  )
                }
              >
                <SelectTrigger id="note-cat" className="text-xs">
                  <SelectValue placeholder="Categoria" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="rotina">Boletim de Rotina / Estética</SelectItem>
                  <SelectItem value="evolucao">Evolução Geral</SelectItem>
                  {canWriteClinical && (
                    <>
                      <SelectItem value="exame_fisico">Exame Clínico Físico (Vet)</SelectItem>
                      <SelectItem value="anamnese">Anamnese Clínica (Vet)</SelectItem>
                      <SelectItem value="prescricao">Prescrição Medicamentosa (Vet)</SelectItem>
                    </>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="note-title">Título do Registro</Label>
              <Input
                id="note-title"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Ex.: Avaliação Dermatológica / Boletim de Banho"
                required
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="note-body">Descrição Detalhada</Label>
              <Textarea
                id="note-body"
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                placeholder="Descreva as observações, sintomas, conduta ou detalhes de comportamento..."
                className="min-h-[100px] text-xs"
                required
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsNoteModalOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" size="sm" className="bg-primary hover:bg-primary/90">
                Salvar Registro
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal de Registro de Vacina */}
      <Dialog open={isVacModalOpen} onOpenChange={setIsVacModalOpen}>
        <DialogContent className="sm:max-w-md bg-card text-foreground">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">Registro de Vacinação</DialogTitle>
            <DialogDescription className="text-xs">
              Assinatura médica: {currentProfile.name} ({currentProfile.licenseNumber || 'CRMV'})
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitVac} className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <Label htmlFor="vac-name">Nome da Vacina</Label>
              <Input
                id="vac-name"
                value={vacName}
                onChange={(e) => setVacName(e.target.value)}
                placeholder="Ex.: Vacina V10 Múltipla"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="vac-date">Data da Aplicação</Label>
                <Input
                  id="vac-date"
                  type="date"
                  value={vacAppliedAt}
                  onChange={(e) => setVacAppliedAt(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="vac-due">Próximo Reforço</Label>
                <Input
                  id="vac-due"
                  type="date"
                  value={vacNextDue}
                  onChange={(e) => setVacNextDue(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="vac-batch">Lote / Fabricante</Label>
              <Input
                id="vac-batch"
                value={vacBatch}
                onChange={(e) => setVacBatch(e.target.value)}
                placeholder="Ex.: BR-9982-A"
                required
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsVacModalOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" size="sm" className="bg-primary hover:bg-primary/90">
                Registrar e Assinar Vacina
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
