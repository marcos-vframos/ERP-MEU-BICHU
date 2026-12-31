import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Search, Plus, PawPrint, UserRound, RefreshCw, Pencil } from 'lucide-react'
import {
  loadRegistry,
  saveRegistry,
  type RegistryData,
  type RegistryInput,
  type RegistryTutor,
  type RegistryPet,
} from '@/services/agenda/registry'
import type { HomologUnit } from '@/services/agenda/homologCatalog'
const normal = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .trim()
export function RegistryDirectory({
  unit,
  onBusyChange,
  onBook,
  onHistory,
}: {
  unit: HomologUnit
  onBook?: (petId: string) => void
  onHistory?: (petId: string) => void
  onBusyChange: (busy: boolean) => void
}) {
  const [data, setData] = useState<RegistryData | null>(null)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState<RegistryInput | null>(null)
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refresh, setRefresh] = useState(0)
  const lock = useRef(false)
  const intent = useRef<{ fingerprint: string; command: string } | null>(null)
  const reload = useCallback(() => setRefresh((n) => n + 1), [])
  useEffect(() => {
    let alive = true
    setLoading(true)
    setError('')
    void loadRegistry(unit)
      .then((result) => {
        if (alive) {
          setData(result)
          setSelected((v) =>
            result.tutors.some((t) => t.id === v) ? v : (result.tutors[0]?.id ?? ''),
          )
        }
      })
      .catch((e) => {
        if (alive) {
          setData(null)
          setError(e instanceof Error ? e.message : 'Falha ao carregar.')
        }
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [unit, refresh])
  const visible =
    data?.tutors.filter(
      (t) =>
        normal(t.name).includes(normal(query)) ||
        (Boolean(query.replace(/\D/g, '')) &&
          /^[\d\s()+.-]+$/.test(query) &&
          t.phone.replace(/\D/g, '').includes(query.replace(/\D/g, ''))) ||
        data.pets.some((p) => p.tutorId === t.id && normal(p.name).includes(normal(query))),
    ) ?? []
  const tutor = visible.find((t) => t.id === selected) ?? visible[0]
  const pets = data?.pets.filter((p) => p.tutorId === tutor?.id) ?? []
  function editTutor(t?: RegistryTutor) {
    setFormError('')
    setForm({
      entity: 'tutor',
      id: t?.id ?? null,
      tutorId: null,
      name: t?.name ?? '',
      phone: t?.phone ?? '',
      species: null,
      details: { email: '', address: '', document: '', ...t?.details },
      revision: t?.revision ?? null,
    })
  }
  function editPet(p?: RegistryPet) {
    if (!tutor) return
    setFormError('')
    setForm({
      entity: 'pet',
      id: p?.id ?? null,
      tutorId: tutor.id,
      name: p?.name ?? '',
      phone: null,
      species: p?.species ?? 'canino',
      details: { breed: '', sex: '', birthDate: '', ...p?.details },
      revision: p?.revision ?? null,
    })
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!form || lock.current) return
    lock.current = true
    setBusy(true)
    onBusyChange(true)
    setFormError('')
    setNotice('')
    const input = {
      ...form,
      name: form.name.trim(),
      details: Object.fromEntries(Object.entries(form.details).map(([k, v]) => [k, v.trim()])),
    }
    const fingerprint = JSON.stringify(input)
    if (intent.current?.fingerprint !== fingerprint)
      intent.current = { fingerprint, command: crypto.randomUUID() }
    try {
      const result = await saveRegistry(unit, input, intent.current.command)
      intent.current = null
      setSelected(input.entity === 'tutor' ? result.id : (input.tutorId ?? ''))
      setQuery('')
      setForm(null)
      setNotice('Cadastro salvo.')
      reload()
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Falha ao salvar.')
    } finally {
      lock.current = false
      setBusy(false)
      onBusyChange(false)
    }
  }
  const detailField = (key: string, label: string, type = 'text') => (
    <div className="space-y-1">
      <Label htmlFor={'reg-' + key}>{label}</Label>
      <Input
        id={'reg-' + key}
        type={type}
        value={form?.details[key] ?? ''}
        maxLength={300}
        disabled={busy}
        onChange={(e) =>
          setForm((f) => (f ? { ...f, details: { ...f.details, [key]: e.target.value } } : f))
        }
      />
    </div>
  )
  return (
    <section className="erp-reveal space-y-5">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Tutores e animais</h2>
          <p className="text-sm text-muted-foreground">
            {unit.companyName} · {unit.name}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            onClick={reload}
            disabled={loading || busy}
            aria-label="Atualizar cadastros"
          >
            <RefreshCw />
          </Button>
          <Button disabled={!data || loading || busy} onClick={() => editTutor()}>
            <Plus /> Novo tutor
          </Button>
        </div>
      </div>
      {notice && (
        <p role="status" className="text-sm text-primary">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {loading ? (
        <p role="status">Carregando cadastros…</p>
      ) : (
        data && (
          <div className="grid gap-7 lg:grid-cols-[minmax(220px,1fr)_2fr]">
            <div className="space-y-3">
              <div className="relative">
                <Search className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                <Input
                  className="pl-9"
                  aria-label="Buscar tutor ou animal"
                  placeholder="Buscar nome ou telefone"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <p className="text-xs text-muted-foreground">{visible.length} tutores</p>
              {visible.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSelected(t.id)}
                  aria-pressed={tutor?.id === t.id}
                  className={
                    'erp-nav-item w-full flex gap-3 rounded-lg p-3 text-left ' +
                    (tutor?.id === t.id ? 'bg-accent' : 'hover:bg-muted')
                  }
                >
                  <UserRound className="w-5 h-5 shrink-0" />
                  <span>
                    <strong className="block text-sm">{t.name}</strong>
                    <span className="text-xs text-muted-foreground">
                      {t.phone} · {data.pets.filter((p) => p.tutorId === t.id).length} animais
                    </span>
                  </span>
                </button>
              ))}
            </div>
            {tutor ? (
              <div className="space-y-6 min-w-0">
                <div className="flex flex-wrap justify-between gap-3">
                  <div>
                    <h3 className="text-xl font-semibold">{tutor.name}</h3>
                    <p className="text-sm text-muted-foreground">{tutor.phone}</p>
                    <p className="text-sm break-words">{tutor.details.email}</p>
                    <p className="text-sm break-words">{tutor.details.address}</p>
                  </div>
                  <Button variant="secondary" onClick={() => editTutor(tutor)}>
                    <Pencil /> Editar tutor
                  </Button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold">Animais vinculados ({pets.length})</h3>
                  <Button size="sm" onClick={() => editPet()}>
                    <Plus /> Novo animal
                  </Button>
                </div>
                {!pets.length && (
                  <p className="text-muted-foreground">
                    Nenhum animal cadastrado. Cadastre quando houver dados disponíveis.
                  </p>
                )}
                {pets.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3 bg-muted/50 rounded-lg"
                  >
                    <PawPrint className="shrink-0 text-primary" />
                    <div className="flex-1 min-w-0">
                      <strong>{p.name}</strong>
                      <p className="text-sm text-muted-foreground">
                        {[p.species, p.details.breed, p.details.sex, p.details.birthDate]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {onBook && (
                        <Button size="sm" variant="secondary" onClick={() => onBook(p.id)}>
                          Agendar
                        </Button>
                      )}
                      {onHistory && (
                        <Button size="sm" variant="outline" onClick={() => onHistory(p.id)}>
                          Prontuário
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={'Editar animal ' + p.name}
                        onClick={() => editPet(p)}
                      >
                        <Pencil />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground">
                Nenhum tutor encontrado. Cadastre um novo tutor.
              </p>
            )}
          </div>
        )
      )}
      <Dialog
        open={!!form}
        onOpenChange={(open) => {
          if (!open && !busy) setForm(null)
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {form?.id ? 'Editar' : 'Cadastrar'} {form?.entity === 'tutor' ? 'tutor' : 'animal'}
            </DialogTitle>
            <DialogDescription>
              Cadastro da unidade selecionada. Preencha somente informações conhecidas.
            </DialogDescription>
          </DialogHeader>
          {form && (
            <form className="space-y-4" onSubmit={submit}>
              <div className="space-y-1">
                <Label htmlFor="reg-name">Nome *</Label>
                <Input
                  id="reg-name"
                  required
                  maxLength={120}
                  disabled={busy}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              {form.entity === 'tutor' ? (
                <>
                  <div className="space-y-1">
                    <Label htmlFor="reg-phone">Telefone *</Label>
                    <Input
                      id="reg-phone"
                      type="tel"
                      required
                      maxLength={40}
                      disabled={busy}
                      value={form.phone ?? ''}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    />
                  </div>
                  {detailField('email', 'E-mail', 'email')}
                  {detailField('document', 'Documento (opcional)')}
                  {detailField('address', 'Endereço')}
                </>
              ) : (
                <>
                  <div className="space-y-1">
                    <Label htmlFor="reg-species">Espécie *</Label>
                    <select
                      id="reg-species"
                      className="w-full rounded-md border bg-background p-2"
                      value={form.species ?? 'canino'}
                      disabled={busy}
                      onChange={(e) => setForm({ ...form, species: e.target.value })}
                    >
                      <option value="canino">Canino</option>
                      <option value="felino">Felino</option>
                      <option value="outro">Outro</option>
                    </select>
                  </div>
                  {detailField('breed', 'Raça')}
                  <div className="space-y-1">
                    <Label htmlFor="reg-sex">Sexo</Label>
                    <select
                      id="reg-sex"
                      className="w-full rounded-md border bg-background p-2"
                      disabled={busy}
                      value={form.details.sex ?? ''}
                      onChange={(e) =>
                        setForm({ ...form, details: { ...form.details, sex: e.target.value } })
                      }
                    >
                      <option value="">Não informado</option>
                      <option value="macho">Macho</option>
                      <option value="femea">Fêmea</option>
                    </select>
                  </div>
                  {detailField('birthDate', 'Data de nascimento', 'date')}
                </>
              )}
              {formError && (
                <p role="alert" className="text-sm text-destructive">
                  {formError}
                </p>
              )}
              <DialogFooter>
                <Button type="button" variant="ghost" disabled={busy} onClick={() => setForm(null)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy ? 'Salvando…' : 'Salvar cadastro'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}
