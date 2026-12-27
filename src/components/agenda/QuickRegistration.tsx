import { useId, useRef, useState } from 'react'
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
import type { HomologCatalog, HomologUnit } from '@/services/agenda/homologCatalog'
import {
  registerTutorPet,
  type RegistrationInput,
  type RegistrationResult,
  type RegistrationSpecies,
} from '@/services/agenda/quickRegistration'

type Props = {
  unit: HomologUnit
  tutorId: string
  catalog: HomologCatalog
  onRegistered: (tutorId: string, petId: string) => void | Promise<void>
  disabled?: boolean
  onBusyChange?: (busy: boolean) => void
  onActiveChange?: (active: boolean) => void
}

type Mode = 'new-tutor' | 'new-pet'

/** Cadastro real sem submeter ou desmontar o formulário de agendamento pai. */
export function QuickRegistration({
  unit,
  tutorId,
  catalog,
  onRegistered,
  disabled,
  onBusyChange,
  onActiveChange,
}: Props) {
  const id = useId()
  const [mode, setMode] = useState<Mode | null>(null)
  const [tutorName, setTutorName] = useState('')
  const [phone, setPhone] = useState('')
  const [petName, setPetName] = useState('')
  const [species, setSpecies] = useState<RegistrationSpecies>('canino')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [registered, setRegistered] = useState<RegistrationResult | null>(null)
  const lock = useRef(false)
  const intention = useRef<{ fingerprint: string; command: string } | null>(null)
  const tutor = catalog.tutors.find((t) => t.id === tutorId)
  const blocked = disabled || busy
  const hasRegistration = registered !== null

  function open(nextMode: Mode | null) {
    setMode(nextMode)
    onActiveChange?.(nextMode !== null)
    setTutorName('')
    setPhone('')
    setPetName('')
    setSpecies('canino')
    setError('')
    setRegistered(null)
    // Conservar a chave do último payload em caso de resposta de rede incerta.
  }

  async function save() {
    if (disabled || lock.current || !mode) return
    setError('')
    const data: RegistrationInput = {
      tutorId: mode === 'new-pet' ? (tutor?.id ?? null) : null,
      tutorName: mode === 'new-tutor' ? tutorName.trim() : null,
      phone: mode === 'new-tutor' ? phone.trim() : null,
      petName: petName.trim(),
      species,
    }
    if (
      !registered &&
      (!data.petName ||
        (mode === 'new-pet' && !tutor) ||
        (mode === 'new-tutor' &&
          (!data.tutorName ||
            !data.phone ||
            !/^[0-9+().\s-]+$/.test(data.phone) ||
            data.phone.replace(/\D/g, '').length < 10 ||
            data.phone.replace(/\D/g, '').length > 15)))
    ) {
      setError(
        'Preencha o nome do pet e os dados do tutor, incluindo telefone válido, ou selecione um tutor existente.',
      )
      return
    }
    lock.current = true
    setBusy(true)
    onBusyChange?.(true)
    try {
      let result = registered
      if (!result) {
        const fingerprint = JSON.stringify([unit.companyId, unit.id, data])
        if (intention.current?.fingerprint !== fingerprint)
          intention.current = { fingerprint, command: crypto.randomUUID() }
        result = await registerTutorPet(unit, data, intention.current.command)
        setRegistered(result)
      }
      try {
        await onRegistered(result.tutorId, result.petId)
      } catch {
        setError(
          'Cadastro salvo. Não foi possível atualizar a agenda; clique em Atualizar cadastros para continuar.',
        )
        return
      }
      intention.current = null
      open(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível confirmar o cadastro.')
    } finally {
      lock.current = false
      setBusy(false)
      onBusyChange?.(false)
    }
  }

  return (
    <section
      aria-label="Cadastro rápido de tutor e pet"
      className="space-y-3 rounded-lg border p-3"
      onKeyDown={(e) => {
        // Não disparar o submit de reserva ao completar o cadastro com Enter.
        if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
          e.preventDefault()
          void save()
        }
      }}
    >
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={mode === 'new-tutor' ? 'secondary' : 'outline'}
          aria-expanded={mode === 'new-tutor'}
          disabled={blocked || hasRegistration}
          onClick={() => open(mode === 'new-tutor' ? null : 'new-tutor')}
        >
          Novo tutor + pet
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mode === 'new-pet' ? 'secondary' : 'outline'}
          aria-expanded={mode === 'new-pet'}
          disabled={blocked || hasRegistration || !tutor}
          onClick={() => open(mode === 'new-pet' ? null : 'new-pet')}
        >
          Novo pet do tutor
        </Button>
      </div>
      {mode && (
        <>
          {mode === 'new-tutor' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor={`${id}-tutor`}>Nome do tutor</Label>
                <Input
                  id={`${id}-tutor`}
                  value={tutorName}
                  maxLength={120}
                  disabled={blocked || hasRegistration}
                  onChange={(e) => setTutorName(e.target.value)}
                  autoComplete="off"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${id}-phone`}>Telefone do tutor</Label>
                <Input
                  id={`${id}-phone`}
                  value={phone}
                  maxLength={40}
                  type="tel"
                  disabled={blocked || hasRegistration}
                  onChange={(e) => setPhone(e.target.value)}
                  autoComplete="off"
                />
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Tutor selecionado: {tutor?.name ?? 'Selecione um tutor existente'}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor={`${id}-pet`}>Nome do pet</Label>
              <Input
                id={`${id}-pet`}
                value={petName}
                maxLength={120}
                disabled={blocked || hasRegistration}
                onChange={(e) => setPetName(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${id}-species`}>Espécie</Label>
              <Select
                value={species}
                onValueChange={(value) => setSpecies(value as RegistrationSpecies)}
                disabled={blocked || hasRegistration}
              >
                <SelectTrigger id={`${id}-species`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="canino">Canino</SelectItem>
                  <SelectItem value="felino">Felino</SelectItem>
                  <SelectItem value="outro">Outro</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={blocked} onClick={() => void save()}>
              {busy
                ? 'Processando…'
                : hasRegistration
                  ? 'Atualizar cadastros'
                  : 'Cadastrar e selecionar'}
            </Button>
            {!hasRegistration && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={blocked}
                onClick={() => open(null)}
              >
                Voltar
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  )
}
