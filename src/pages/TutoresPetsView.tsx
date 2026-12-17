import React, { useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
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
import {
  Users,
  PawPrint,
  Plus,
  Phone,
  Mail,
  MapPin,
  Calendar,
  FileText,
  ShieldCheck,
  CheckCircle2,
  Clock,
  ArrowRight,
  Search,
} from 'lucide-react'
import { getPetSectionsForSegments } from '@/lib/segmentServices'
import { EmptyState } from '@/components/EmptyState'
import {
  PetSegmentSections,
  DEFAULT_PET_SEGMENT_STATE,
  PetSegmentSectionsState,
} from '@/components/pet/PetSegmentSections'

interface TutoresPetsViewProps {
  onNavigateToPetRecord: (petId: string) => void
  onNavigateToAgenda?: () => void
}

export const TutoresPetsView: React.FC<TutoresPetsViewProps> = ({
  onNavigateToPetRecord,
  onNavigateToAgenda,
}) => {
  const {
    tutors,
    pets,
    appointments,
    currentCompany,
    activeSegments,
    registerTutorAndPet,
    focusPetInRecord,
    canEditClinical,
  } = useAppState()

  // Seções condicionais do cadastro derivadas dos segmentos ativos da empresa
  const petSections = getPetSectionsForSegments(activeSegments)

  const [searchTerm, setSearchTerm] = useState('')
  const [selectedTutorId, setSelectedTutorId] = useState<string>(tutors[0]?.id || '')

  // Estado do Modal de Cadastro Rápido Local
  const [isRegisterOpen, setIsRegisterOpen] = useState(false)
  const [formTutorName, setFormTutorName] = useState('')
  const [formTutorPhone, setFormTutorPhone] = useState('')
  const [formTutorEmail, setFormTutorEmail] = useState('')
  const [formTutorDoc, setFormTutorDoc] = useState('')
  const [formTutorAddress, setFormTutorAddress] = useState('')

  const [formPetName, setFormPetName] = useState('')
  const [formSpecies, setFormSpecies] = useState<'canino' | 'felino' | 'outro'>('canino')
  const [formBreed, setFormBreed] = useState('')
  const [formGender, setFormGender] = useState<'macho' | 'femea'>('macho')
  const [formBirthDate, setFormBirthDate] = useState('2023-01-01')
  const [formWeight, setFormWeight] = useState(10.5)
  const [formBcs, setFormBcs] = useState(5)
  const [formCoat, setFormCoat] = useState('')
  const [formAllergies, setFormAllergies] = useState('')
  const [formSegment, setFormSegment] = useState<PetSegmentSectionsState>(DEFAULT_PET_SEGMENT_STATE)

  const filteredTutors = tutors.filter(
    (t) =>
      t.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.phone.includes(searchTerm) ||
      pets.some(
        (p) => p.tutorId === t.id && p.name.toLowerCase().includes(searchTerm.toLowerCase()),
      ),
  )

  const activeTutor = tutors.find((t) => t.id === selectedTutorId) || tutors[0]
  const activeTutorPets = activeTutor ? pets.filter((p) => p.tutorId === activeTutor.id) : []

  // Histórico de atendimentos do tutor na empresa
  const tutorAppointments = activeTutor
    ? appointments.filter((a) => a.tutorId === activeTutor.id && a.companyId === currentCompany.id)
    : []

  const handleOpenRegister = () => {
    setFormTutorName('')
    setFormTutorPhone('')
    setFormTutorEmail('')
    setFormTutorDoc('')
    setFormTutorAddress('')
    setFormPetName('')
    setFormSpecies('canino')
    setFormBreed('')
    setFormGender('macho')
    setFormBirthDate('2023-01-01')
    setFormWeight(10.5)
    setFormBcs(5)
    setFormCoat('')
    setFormAllergies('')
    setFormSegment(DEFAULT_PET_SEGMENT_STATE)
    setIsRegisterOpen(true)
  }

  const handleSubmitRegister = (e: React.FormEvent) => {
    e.preventDefault()
    if (!formTutorName || !formPetName || !formBreed) return

    const { tutor } = registerTutorAndPet({
      tutorName: formTutorName,
      tutorPhone: formTutorPhone || '(11) 90000-0000',
      tutorEmail: formTutorEmail || 'tutor@exemplo.com.br',
      tutorDocument: formTutorDoc || '000.000.000-00',
      tutorAddress: formTutorAddress || 'São Paulo/SP',
      petName: formPetName,
      species: formSpecies,
      breed: formBreed,
      gender: formGender,
      birthDate: formBirthDate,
      weightKg: formWeight,
      bcs: formBcs,
      coatDescription: formCoat || 'Pelagem padrão da raça',
      allergies: formAllergies,
      // Seções condicionais: só enviamos o que pertence aos segmentos ativos
      isSterilized: petSections.includes('clinico') ? formSegment.isSterilized : undefined,
      usualFoodBrand: petSections.includes('recompra')
        ? formSegment.foodBrand || undefined
        : undefined,
      usualFoodWeightKg:
        petSections.includes('recompra') && formSegment.foodWeightKg
          ? Number(formSegment.foodWeightKg)
          : undefined,
      feedingNotes: petSections.includes('recompra')
        ? formSegment.feedingNotes || undefined
        : undefined,
      lastPurchaseDate: petSections.includes('recompra')
        ? formSegment.lastPurchase || undefined
        : undefined,
      // Estética e comportamento reaproveitam campos livres existentes no prontuário
      ...(petSections.includes('estetica') && formSegment.groomingNotes
        ? { coatDescription: formCoat || formSegment.groomingNotes }
        : {}),
      ...(petSections.includes('comportamento') && formSegment.behaviorNotes
        ? { allergies: formAllergies || formSegment.behaviorNotes }
        : {}),
    })

    setSelectedTutorId(tutor.id)
    setIsRegisterOpen(false)
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Cabeçalho da Visão 360° */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-lg border bg-card/60 backdrop-blur-sm shadow-sm">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" />
            Tutores e Pets — Visão 360°
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Dados cadastrais, contatos, consentimento de vínculo federado, pets relacionados e
            histórico de serviços. Seções do cadastro reagem ao segmento ativo:{' '}
            {activeSegments.join(', ')}.
          </p>
        </div>

        <Button
          onClick={handleOpenRegister}
          className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-medium"
        >
          <Plus className="w-4 h-4" />
          Cadastrar Novo Tutor & Pet
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Coluna Esquerda: Busca e Lista de Tutores */}
        <Card className="border shadow-sm h-fit">
          <CardHeader className="pb-3 border-b border-border/50 space-y-2">
            <CardTitle className="text-sm font-semibold flex items-center justify-between">
              <span>Diretório de Clientes</span>
              <Badge variant="secondary" className="text-xs">
                {tutors.length}
              </Badge>
            </CardTitle>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
              <Input
                placeholder="Buscar por tutor, telefone ou pet..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8 text-xs h-8"
                aria-label="Buscar tutor por nome, telefone ou pet"
              />
            </div>
          </CardHeader>

          <CardContent className="p-0 divide-y divide-border/50 max-h-[560px] overflow-y-auto">
            {filteredTutors.length === 0 ? (
              <EmptyState
                icon={Search}
                title="Nenhum tutor encontrado"
                description="Confira o nome, o telefone ou o nome do pet na busca, ou cadastre um novo tutor."
              />
            ) : (
              filteredTutors.map((tutor) => {
                const isSelected = tutor.id === activeTutor?.id
                const petList = pets.filter((p) => p.tutorId === tutor.id)

                return (
                  <div
                    key={tutor.id}
                    className={`p-3 cursor-pointer transition-colors text-xs flex items-center justify-between ${
                      isSelected ? 'bg-primary/15 border-l-4 border-l-primary' : 'hover:bg-muted/40'
                    }`}
                    onClick={() => setSelectedTutorId(tutor.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setSelectedTutorId(tutor.id)
                      }
                    }}
                    role="button"
                    tabIndex={0}
                  >
                    <div>
                      <div className="font-semibold text-foreground">{tutor.name}</div>
                      <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1">
                        <Phone className="w-3 h-3" /> {tutor.phone}
                      </div>
                      <div className="text-[10px] text-primary font-medium mt-1 flex items-center gap-1">
                        <PawPrint className="w-3 h-3" />
                        {petList.map((p) => p.name).join(', ') || 'Nenhum pet'}
                      </div>
                    </div>

                    <Badge variant="outline" className="text-[10px]">
                      {petList.length} {petList.length === 1 ? 'pet' : 'pets'}
                    </Badge>
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>

        {/* Coluna Central e Direita: Visão 360° do Tutor Selecionado */}
        <div className="lg:col-span-2 space-y-6">
          {activeTutor ? (
            <>
              {/* Card de Identificação e Consentimento */}
              <Card className="border shadow-sm">
                <CardHeader className="pb-3 border-b border-border/50 bg-muted/20">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-lg font-bold flex items-center gap-2">
                        <span>{activeTutor.name}</span>
                        {activeTutor.consentGranted && (
                          <Badge className="bg-emerald-600/20 text-emerald-400 border-emerald-500/40 text-[10px] font-mono gap-1">
                            <ShieldCheck className="w-3 h-3" /> Vínculo Meu Bichu Autorizado
                          </Badge>
                        )}
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Documento CPF: {activeTutor.document} • ID: {activeTutor.id}
                      </CardDescription>
                    </div>

                    {onNavigateToAgenda && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-xs gap-1.5"
                        onClick={onNavigateToAgenda}
                      >
                        <Calendar className="w-3.5 h-3.5 text-primary" />
                        Agendar Atendimento
                      </Button>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="pt-4 space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <span className="font-semibold text-muted-foreground block">
                        Canais de Contato:
                      </span>
                      <p className="flex items-center gap-1.5 text-foreground font-medium">
                        <Phone className="w-3.5 h-3.5 text-primary" /> {activeTutor.phone}
                      </p>
                      <p className="flex items-center gap-1.5 text-muted-foreground">
                        <Mail className="w-3.5 h-3.5 text-primary" /> {activeTutor.email}
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <span className="font-semibold text-muted-foreground block">
                        Endereço Cadastral:
                      </span>
                      <p className="flex items-start gap-1.5 text-foreground">
                        <MapPin className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                        {activeTutor.address}
                      </p>
                    </div>
                  </div>

                  {activeTutor.notes && (
                    <div className="p-2.5 rounded bg-muted/30 border border-border/50 text-[11px] text-muted-foreground">
                      <strong className="text-foreground">Observações de Atendimento:</strong>{' '}
                      {activeTutor.notes}
                    </div>
                  )}

                  {/* Escopos de consentimento federado */}
                  <div className="pt-2 border-t border-border/50 flex items-center justify-between text-[11px]">
                    <span className="text-muted-foreground">
                      Escopos de dados autorizados pelo tutor:
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {activeTutor.consentScopes.map((scope) => (
                        <Badge key={scope} variant="secondary" className="text-[10px] font-mono">
                          {scope}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Pets Relacionados ao Tutor */}
              <Card className="border shadow-sm">
                <CardHeader className="pb-3 border-b border-border/50">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <PawPrint className="w-4 h-4 text-primary" />
                    Pets Vinculados a este Tutor ({activeTutorPets.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {activeTutorPets.map((pet) => (
                      <div
                        key={pet.id}
                        className="p-3.5 rounded-lg border border-border bg-card flex flex-col justify-between gap-3 hover:border-primary/50 transition-all shadow-sm"
                      >
                        <div className="flex items-start gap-3">
                          <img
                            src={pet.avatar}
                            alt={`Foto de ${pet.name}`}
                            className="w-12 h-12 rounded-full object-cover border border-border shrink-0"
                            width={48}
                            height={48}
                          />
                          <div className="space-y-0.5 text-xs">
                            <div className="font-bold text-foreground text-sm flex items-center gap-1.5">
                              {pet.name}
                              <Badge variant="outline" className="text-[10px] capitalize">
                                {pet.species}
                              </Badge>
                            </div>
                            <p className="text-muted-foreground">
                              {pet.breed} • {pet.gender === 'macho' ? 'Macho' : 'Fêmea'}
                            </p>
                            <p className="text-muted-foreground text-[11px]">
                              Peso: <strong className="text-foreground">{pet.weightKg} kg</strong>{' '}
                              (BCS {pet.bcs}/9)
                            </p>
                            {petSections.includes('clinico') && (
                              <p className="text-[11px] text-amber-400 font-medium">
                                Alergias: {pet.allergies || 'Nenhuma'}
                              </p>
                            )}
                            {/* Resumo condicional por segmento da empresa ativa */}
                            {petSections.includes('recompra') && pet.usualFoodBrand && (
                              <p className="text-[11px] text-muted-foreground">
                                Recompra:{' '}
                                <strong className="text-foreground">
                                  {pet.usualFoodBrand} {pet.usualFoodWeightKg ?? 0} kg
                                </strong>
                              </p>
                            )}
                            {petSections.includes('clinico') && (
                              <p className="text-[11px] text-muted-foreground">
                                Castrado: {pet.isSterilized ? 'Sim' : 'Não'}
                              </p>
                            )}
                          </div>
                        </div>

                        <Button
                          size="sm"
                          variant="secondary"
                          className="w-full text-xs gap-1.5 justify-center hover:bg-primary hover:text-primary-foreground transition-colors"
                          onClick={() => {
                            focusPetInRecord(pet.id)
                            onNavigateToPetRecord(pet.id)
                          }}
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Acessar Prontuário Clínico &rarr;
                        </Button>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Histórico Consolidado de Atendimentos do Cliente nesta Empresa */}
              <Card className="border shadow-sm">
                <CardHeader className="pb-3 border-b border-border/50">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <Clock className="w-4 h-4 text-primary" />
                    Histórico de Serviços do Tutor na {currentCompany.name}
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-3">
                  {tutorAppointments.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-4 text-center">
                      Nenhum serviço registrado para este tutor nesta empresa.
                    </p>
                  ) : (
                    <div className="divide-y divide-border/40 text-xs">
                      {tutorAppointments.map((apt) => (
                        <div key={apt.id} className="py-2.5 flex items-center justify-between">
                          <div>
                            <div className="font-semibold text-foreground flex items-center gap-1.5">
                              <span>Pet: {apt.petName}</span>
                              <span className="text-muted-foreground font-normal">
                                • {apt.serviceLabel}
                              </span>
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              Data: {apt.date.split('-').reverse().join('/')} às {apt.timeSlot} •
                              Profissional: {apt.staffName}
                            </div>
                          </div>

                          <Badge variant="outline" className="text-[10px] capitalize">
                            {apt.status === 'completed'
                              ? 'Concluído'
                              : apt.status === 'in_progress'
                                ? 'Em Andamento'
                                : apt.status === 'confirmed'
                                  ? 'Confirmado'
                                  : apt.status}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          ) : (
            <Card className="p-12 text-center text-muted-foreground">
              Selecione um tutor na lista para ver a visão 360°.
            </Card>
          )}
        </div>
      </div>

      {/* Modal de Cadastro Rápido Local (Tutor + Pet) */}
      <Dialog open={isRegisterOpen} onOpenChange={setIsRegisterOpen}>
        <DialogContent className="sm:max-w-xl bg-card text-foreground max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold flex items-center gap-2">
              <Plus className="w-5 h-5 text-primary" />
              Cadastro Rápido Local — Tutor & Pet
            </DialogTitle>
            <DialogDescription className="text-xs">
              Cadastre o tutor e o pet para agendamento imediato na unidade {currentCompany.name}.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitRegister} className="space-y-4 py-2 text-xs">
            {/* Bloco do Tutor */}
            <div className="p-3 rounded-lg border border-border/70 bg-muted/10 space-y-3">
              <span className="font-bold text-foreground text-xs flex items-center gap-1.5 text-primary">
                <Users className="w-4 h-4" /> 1. Dados do Tutor
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="form-tutor-name">Nome Completo *</Label>
                  <Input
                    id="form-tutor-name"
                    value={formTutorName}
                    onChange={(e) => setFormTutorName(e.target.value)}
                    placeholder="Ex.: Carolina Mendes"
                    autoComplete="name"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="form-tutor-phone">Telefone (WhatsApp) *</Label>
                  <Input
                    id="form-tutor-phone"
                    type="tel"
                    inputMode="tel"
                    value={formTutorPhone}
                    onChange={(e) => setFormTutorPhone(e.target.value)}
                    placeholder="(11) 98888-7777"
                    autoComplete="tel"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="form-tutor-email">E-mail</Label>
                  <Input
                    id="form-tutor-email"
                    type="email"
                    value={formTutorEmail}
                    onChange={(e) => setFormTutorEmail(e.target.value)}
                    placeholder="carolina@exemplo.com.br"
                    autoComplete="email"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="form-tutor-doc">CPF</Label>
                  <Input
                    id="form-tutor-doc"
                    inputMode="numeric"
                    value={formTutorDoc}
                    onChange={(e) => setFormTutorDoc(e.target.value)}
                    placeholder="123.456.789-00"
                    autoComplete="off"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="form-tutor-address">Endereço Completo</Label>
                <Input
                  id="form-tutor-address"
                  value={formTutorAddress}
                  onChange={(e) => setFormTutorAddress(e.target.value)}
                  placeholder="Rua, Número, Bairro, Cidade/UF"
                  autoComplete="street-address"
                />
              </div>
            </div>

            {/* Bloco do Pet */}
            <div className="p-3 rounded-lg border border-border/70 bg-muted/10 space-y-3">
              <span className="font-bold text-foreground text-xs flex items-center gap-1.5 text-primary">
                <PawPrint className="w-4 h-4" /> 2. Dados do Pet
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="form-pet-name">Nome do Pet *</Label>
                  <Input
                    id="form-pet-name"
                    value={formPetName}
                    onChange={(e) => setFormPetName(e.target.value)}
                    placeholder="Ex.: Bob"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="form-pet-species">Espécie *</Label>
                  <Select
                    value={formSpecies}
                    onValueChange={(v) => setFormSpecies(v as 'canino' | 'felino' | 'outro')}
                  >
                    <SelectTrigger id="form-pet-species">
                      <SelectValue placeholder="Espécie" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="canino">Canino</SelectItem>
                      <SelectItem value="felino">Felino</SelectItem>
                      <SelectItem value="outro">Outro</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="form-pet-breed">Raça *</Label>
                  <Input
                    id="form-pet-breed"
                    value={formBreed}
                    onChange={(e) => setFormBreed(e.target.value)}
                    placeholder="Ex.: Shih Tzu"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="form-pet-gender">Sexo</Label>
                  <Select
                    value={formGender}
                    onValueChange={(v) => setFormGender(v as 'macho' | 'femea')}
                  >
                    <SelectTrigger id="form-pet-gender">
                      <SelectValue placeholder="Sexo" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="macho">Macho</SelectItem>
                      <SelectItem value="femea">Fêmea</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="form-pet-weight">Peso (kg)</Label>
                  <Input
                    id="form-pet-weight"
                    type="number"
                    step="0.1"
                    value={formWeight}
                    onChange={(e) => setFormWeight(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="form-pet-bcs">Escore Corporal (BCS 1-9)</Label>
                  <Input
                    id="form-pet-bcs"
                    type="number"
                    min={1}
                    max={9}
                    value={formBcs}
                    onChange={(e) => setFormBcs(Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="form-pet-coat">Descrição da Pelagem / Necessidades</Label>
                <Input
                  id="form-pet-coat"
                  value={formCoat}
                  onChange={(e) => setFormCoat(e.target.value)}
                  placeholder="Ex.: Pelo longo branco com manchas marrons, tosa tesoura..."
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="form-pet-allergies">Alergias ou Cuidados Especiais</Label>
                <Input
                  id="form-pet-allergies"
                  value={formAllergies}
                  onChange={(e) => setFormAllergies(e.target.value)}
                  placeholder="Ex.: Alergia a shampoo perfumado, cuidado com otite..."
                />
              </div>
            </div>

            {/* Seções Condicionais por Segmento Ativo */}
            <PetSegmentSections
              kinds={petSections}
              state={formSegment}
              onChange={(patch) => setFormSegment((prev) => ({ ...prev, ...patch }))}
              canEditClinical={canEditClinical}
            />

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsRegisterOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                className="bg-primary hover:bg-primary/90 text-primary-foreground"
              >
                Salvar Cadastro Rápido
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
