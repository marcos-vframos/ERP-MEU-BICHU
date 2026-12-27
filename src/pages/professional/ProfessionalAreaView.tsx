import React, { useMemo, useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { ProntuarioClinicoView } from '@/pages/ProntuarioClinicoView'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import { toast } from 'sonner'
import { CalendarPlus, Pill, UsersRound, Stethoscope, Smartphone, History } from 'lucide-react'

/**
 * Painel ENXUTO do Profissional de saúde (Fase 1).
 * Só existe aqui: agendamento de retorno, emissão de receitas,
 * conexão com outros profissionais e o acesso às marcações/procedimentos
 * que o balcão enviou (via Meu Bichu, conector health_professional).
 */
export const ProfessionalAreaView: React.FC = () => {
  const {
    appointments,
    tutors,
    pets,
    currentCompany,
    currentUnit,
    currentProfile,
    createAppointment,
    addPrescription,
    shareClinicalDocument,
    clinicalDocuments,
  } = useAppState()

  const [tab, setTab] = useState<'retorno' | 'receitas' | 'historico' | 'conexoes'>('retorno')

  // Atendimentos do próprio profissional logado (marcações vindas do balcão)
  const myAppointments = useMemo(
    () =>
      appointments
        .filter(
          (a) =>
            a.companyId === currentCompany.id &&
            a.unitId === currentUnit.id &&
            a.staffId === currentProfile.id &&
            a.status !== 'cancelled',
        )
        .sort((a, b) => (a.date < b.date ? 1 : -1)),
    [appointments, currentCompany.id, currentUnit.id, currentProfile.id],
  )

  // Outros profissionais de saúde cadastrados no estabelecimento
  const colleagues = useMemo(
    () =>
      [
        { id: 'prof_owner', name: 'Dra. Helena Cavalcanti', license: 'CRMV-SP 18.420' },
        ...clinicalDocuments
          .filter((d) => d.authorName !== currentProfile.name)
          .map((d) => ({ id: d.authorName, name: d.authorName, license: d.authorRole })),
      ].filter((c, i, arr) => arr.findIndex((x) => x.id === c.id) === i),
    [clinicalDocuments, currentProfile.name],
  )

  // --- Formulário de retorno ---
  const [retPetId, setRetPetId] = useState('')
  const [retDate, setRetDate] = useState('2025-05-17')
  const [retTime, setRetTime] = useState('09:00')
  const [retNotes, setRetNotes] = useState('')

  const handleReturn = () => {
    const pet = pets.find((p) => p.id === retPetId)
    if (!pet) {
      toast.error('Selecione um paciente para o retorno.')
      return
    }
    const tutor = tutors.find((t) => t.id === pet.tutorId)
    if (!tutor) {
      toast.error('Tutor do pet não encontrado.')
      return
    }
    const result = createAppointment({
      tutorId: tutor.id,
      petId: pet.id,
      service: 'retorno',
      staffId: currentProfile.id,
      unitId: currentProfile.unitId,
      date: retDate,
      timeSlot: retTime,
      durationMinutes: 60,
      notes: retNotes || 'Retorno agendado diretamente pelo profissional.',
    })
    if (result.success) {
      toast.success(`Retorno de ${pet.name} agendado para ${retDate} às ${retTime}.`)
      setRetNotes('')
    } else {
      toast.error(result.message)
    }
  }

  // --- Formulário de receita ---
  const [rxPetId, setRxPetId] = useState('')
  const [rxMedication, setRxMedication] = useState('')
  const [rxDose, setRxDose] = useState('')
  const [rxFrequency, setRxFrequency] = useState('')
  const [rxDuration, setRxDuration] = useState('7')
  const [rxInstructions, setRxInstructions] = useState('')

  const handlePrescription = () => {
    if (!rxPetId || !rxMedication.trim() || !rxDose.trim() || !rxFrequency.trim()) {
      toast.error('Preencha paciente, medicamento, dose e frequência.')
      return
    }
    const ok = addPrescription({
      petId: rxPetId,
      kind: 'medicamento',
      medication: rxMedication.trim(),
      dose: rxDose.trim(),
      frequency: rxFrequency.trim(),
      durationDays: Number(rxDuration) || 7,
      instructions: rxInstructions.trim(),
    })
    if (ok) {
      toast.success('Receita emitida e registrada no prontuário do paciente.')
      setRxMedication('')
      setRxDose('')
      setRxFrequency('')
      setRxInstructions('')
    }
  }

  const patients = pets.filter(
    (p) =>
      p.authorizedCompanies.includes(currentCompany.id) &&
      appointments.some(
        (a) =>
          a.petId === p.id &&
          a.companyId === currentCompany.id &&
          a.unitId === currentUnit.id &&
          a.staffId === currentProfile.id,
      ),
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-lg border bg-card/60 shadow-sm">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground flex items-center gap-2">
            <Stethoscope className="w-5 h-5 text-muted-foreground" />
            Área do Profissional
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {currentProfile.name} • {currentProfile.roleLabel}
          </p>
        </div>
        <Badge variant="outline" className="text-[11px] w-fit">
          Acesso enxuto: prontuário, internação, retorno, receitas, conexões e Meu Bichu
        </Badge>
      </div>

      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Áreas do profissional">
        {(
          [
            { id: 'retorno', label: 'Agendar retorno', icon: CalendarPlus },
            { id: 'receitas', label: 'Emitir receitas', icon: Pill },
            { id: 'historico', label: 'Buscar histórico', icon: History },
            { id: 'conexoes', label: 'Conexão entre profissionais', icon: UsersRound },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
              tab === t.id
                ? 'border-primary bg-primary/10 text-foreground'
                : 'border-border text-muted-foreground hover:bg-muted/60'
            }`}
          >
            <t.icon className="w-3.5 h-3.5" aria-hidden="true" />
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'retorno' && (
        <Card className="border shadow-sm">
          <CardHeader className="pb-3 border-b border-border/50">
            <CardTitle className="text-sm font-semibold">Agendar retorno</CardTitle>
            <CardDescription className="text-xs">
              O retorno ocupa o quadro de horário na agenda e passa pela checagem de conflito.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label htmlFor="ret-pet">Paciente</Label>
                <Select value={retPetId} onValueChange={setRetPetId}>
                  <SelectTrigger id="ret-pet" aria-label="Selecionar paciente">
                    <SelectValue placeholder="Selecione o paciente" />
                  </SelectTrigger>
                  <SelectContent>
                    {patients.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="ret-date">Data</Label>
                <Input
                  id="ret-date"
                  type="date"
                  value={retDate}
                  onChange={(e) => setRetDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ret-time">Horário</Label>
                <Select value={retTime} onValueChange={setRetTime}>
                  <SelectTrigger id="ret-time" aria-label="Selecionar horário">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {['08:00', '09:00', '10:00', '11:00', '14:00', '15:00', '16:00', '17:00'].map(
                      (h) => (
                        <SelectItem key={h} value={h}>
                          {h}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="ret-notes">Observações</Label>
              <Textarea
                id="ret-notes"
                value={retNotes}
                onChange={(e) => setRetNotes(e.target.value)}
                placeholder="Orientações para o retorno"
              />
            </div>
            <Button type="button" onClick={handleReturn} className="gap-1.5 text-xs">
              <CalendarPlus className="w-3.5 h-3.5" /> Agendar retorno
            </Button>
          </CardContent>
        </Card>
      )}

      {tab === 'receitas' && (
        <Card className="border shadow-sm">
          <CardHeader className="pb-3 border-b border-border/50">
            <CardTitle className="text-sm font-semibold">Emitir receita</CardTitle>
            <CardDescription className="text-xs">
              A receita exige CRMV ativo e cai no prontuário do paciente.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="rx-pet">Paciente</Label>
                <Select value={rxPetId} onValueChange={setRxPetId}>
                  <SelectTrigger id="rx-pet" aria-label="Selecionar paciente">
                    <SelectValue placeholder="Selecione o paciente" />
                  </SelectTrigger>
                  <SelectContent>
                    {patients.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="rx-med">Medicamento</Label>
                <Input
                  id="rx-med"
                  value={rxMedication}
                  onChange={(e) => setRxMedication(e.target.value)}
                  autoComplete="off"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rx-dose">Dose</Label>
                <Input
                  id="rx-dose"
                  value={rxDose}
                  onChange={(e) => setRxDose(e.target.value)}
                  autoComplete="off"
                  placeholder="Ex.: 1 comprimido"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rx-freq">Frequência</Label>
                <Input
                  id="rx-freq"
                  value={rxFrequency}
                  onChange={(e) => setRxFrequency(e.target.value)}
                  autoComplete="off"
                  placeholder="Ex.: a cada 12h"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rx-dur">Duração (dias)</Label>
                <Input
                  id="rx-dur"
                  inputMode="numeric"
                  value={rxDuration}
                  onChange={(e) => setRxDuration(e.target.value)}
                  autoComplete="off"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rx-instr">Instruções</Label>
                <Input
                  id="rx-instr"
                  value={rxInstructions}
                  onChange={(e) => setRxInstructions(e.target.value)}
                  autoComplete="off"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={handlePrescription} className="gap-1.5 text-xs">
                <Pill className="w-3.5 h-3.5" /> Emitir receita
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setTab('historico')}
                className="gap-1.5 text-xs"
              >
                <History className="w-3.5 h-3.5" /> Buscar histórico
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {tab === 'historico' && (
        <ProntuarioClinicoView initialPetId={rxPetId} initialTab="historico" />
      )}

      {tab === 'conexoes' && (
        <div className="space-y-4">
          <Card className="border shadow-sm">
            <CardHeader className="pb-3 border-b border-border/50">
              <CardTitle className="text-sm font-semibold">
                Profissionais do estabelecimento
              </CardTitle>
              <CardDescription className="text-xs">
                Compartilhe documentos clínicos e receba auxílio de outro profissional.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-border/40 text-xs">
              {colleagues.map((c) => {
                const shareable = clinicalDocuments.filter(
                  (d) => d.authorName === currentProfile.name,
                )
                return (
                  <div key={c.id} className="flex items-center justify-between gap-3 p-3.5">
                    <div>
                      <div className="font-medium text-foreground">{c.name}</div>
                      <div className="text-[10px] text-muted-foreground">{c.license}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      {shareable.length === 0 && (
                        <span className="text-[10px] text-muted-foreground">
                          Nenhum documento seu para compartilhar
                        </span>
                      )}
                      {shareable.map((d) => (
                        <Button
                          key={d.id}
                          size="sm"
                          variant="outline"
                          className="h-7 text-[10px]"
                          onClick={() => shareClinicalDocument(d.id, c.id)}
                        >
                          Compartilhar “{d.title}”
                        </Button>
                      ))}
                    </div>
                  </div>
                )
              })}
            </CardContent>
          </Card>
          <Card className="border shadow-sm">
            <CardHeader className="pb-3 border-b border-border/50">
              <CardTitle className="text-sm font-semibold">Documentos recebidos</CardTitle>
              <CardDescription className="text-xs">
                Documentos que colegas compartilharam com você.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-border/40 text-xs">
              {clinicalDocuments.filter((d) => d.sharedWith.includes(currentProfile.name))
                .length === 0 && (
                <p className="p-6 text-center text-muted-foreground">
                  Nenhum documento compartilhado com você ainda.
                </p>
              )}
              {clinicalDocuments
                .filter((d) => d.sharedWith.includes(currentProfile.name))
                .map((d) => (
                  <div key={d.id} className="p-3.5">
                    <div className="font-medium text-foreground">{d.title}</div>
                    <div className="text-[10px] text-muted-foreground">
                      {d.authorName} • {d.date}
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">{d.content}</p>
                  </div>
                ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Marcações e procedimentos que o balcão enviou */}
      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-muted-foreground" /> Marcações do balcão (
            {myAppointments.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Consultas e procedimentos solicitados pela recepção para você.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 divide-y divide-border/40 text-xs">
          {myAppointments.length === 0 && (
            <p className="p-6 text-center text-muted-foreground">
              Nenhuma marcação do balcão para hoje.
            </p>
          )}
          {myAppointments.slice(0, 10).map((a) => (
            <div key={a.id} className="flex items-center justify-between gap-3 p-3.5">
              <div>
                <div className="font-medium text-foreground">
                  {a.petName} — {a.serviceLabel}
                </div>
                <div className="text-[10px] text-muted-foreground">
                  {a.date.split('-').reverse().join('/')} às {a.timeSlot} • tutor {a.tutorName} •{' '}
                  {a.durationMinutes} min
                </div>
              </div>
              <Badge
                variant="outline"
                className="text-[10px] border-border text-muted-foreground gap-1"
              >
                <History className="w-3 h-3" />
                {a.status === 'completed'
                  ? 'Concluído'
                  : a.status === 'in_progress'
                    ? 'Em andamento'
                    : 'Confirmado'}
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      <p className="text-[10px] text-muted-foreground flex items-center gap-1.5">
        <Smartphone className="w-3 h-3" /> Receitas e retornos também geram eventos no canal Meu
        Bichu (conector Profissional de saúde).
      </p>
    </div>
  )
}
