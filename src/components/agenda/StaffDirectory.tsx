import { useEffect, useRef, useState } from 'react'
import { Plus, RefreshCw, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { HomologUnit } from '@/services/agenda/homologCatalog'
import {
  loadStaffDirectory,
  registerStaff,
  StaffRegistrationError,
  type StaffDirectoryData,
} from '@/services/agenda/staffDirectory'

const normal = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .trim()

export function StaffDirectory({
  unit,
  onBusyChange,
  onAgenda,
}: {
  unit: HomologUnit
  onAgenda?: (staffId: string) => void
  onBusyChange: (busy: boolean) => void
}) {
  const [data, setData] = useState<StaffDirectoryData | null>(null)
  const [loading, setLoading] = useState(true)
  const [refresh, setRefresh] = useState(0)
  const [query, setQuery] = useState('')
  const [procedure, setProcedure] = useState('')
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [services, setServices] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const lock = useRef(false)
  const intent = useRef<{ fingerprint: string; command: string } | null>(null)
  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    void loadStaffDirectory(unit)
      .then((result) => {
        if (active) setData(result)
      })
      .catch((e) => {
        if (active) {
          setData(null)
          setError(e instanceof Error ? e.message : 'Falha ao carregar profissionais.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [unit, refresh])

  useEffect(() => {
    if (!busy && !pending) return
    const preventUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', preventUnload)
    return () => window.removeEventListener('beforeunload', preventUnload)
  }, [busy, pending])

  function newProfessional() {
    setName('')
    setServices([])
    setFormError('')
    setNotice('')
    intent.current = null
    setOpen(true)
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (lock.current || !data) return
    const normalizedName = name.trim().replace(/\s+/g, ' ')
    if (normalizedName.length < 2) {
      setFormError('Informe o nome completo do profissional.')
      return
    }
    const selected = [...services].sort()
    if (!selected.length) {
      setFormError('Selecione ao menos um serviço para disponibilizar o profissional na agenda.')
      return
    }
    const fingerprint = JSON.stringify([normalizedName, selected])
    if (pending && intent.current?.fingerprint !== fingerprint) return
    if (intent.current?.fingerprint !== fingerprint)
      intent.current = { fingerprint, command: crypto.randomUUID() }
    lock.current = true
    setBusy(true)
    onBusyChange(true)
    setFormError('')
    setNotice('')
    let uncertain = false
    try {
      const staffId = await registerStaff(unit, normalizedName, selected, intent.current.command)
      const saved = await loadStaffDirectory(unit)
      const registered = saved.staff.find((s) => s.id === staffId)
      if (!registered || !selected.every((id) => registered.serviceIds.includes(id)))
        throw Error(
          'Cadastro ainda não disponível no catálogo. Tente novamente sem alterar os dados.',
        )
      setData(saved)
      setQuery('')
      setNotice(
        'Profissional cadastrado. Já está disponível para os serviços associados na agenda.',
      )
      setPending(false)
      setOpen(false)
      intent.current = null
    } catch (e) {
      uncertain = pending || !(e instanceof StaffRegistrationError) || e.uncertain
      setPending(uncertain)
      if (!uncertain) intent.current = null
      setFormError(e instanceof Error ? e.message : 'Falha ao confirmar o cadastro.')
    } finally {
      lock.current = false
      setBusy(false)
      onBusyChange(uncertain)
    }
  }

  const visible =
    data?.staff.filter(
      (s) =>
        normal(s.name).includes(normal(query)) && (!procedure || s.serviceIds.includes(procedure)),
    ) ?? []
  return (
    <section className="space-y-5" aria-label="Equipe da unidade">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Profissionais</h2>
          <p className="text-sm text-muted-foreground">
            {unit.name} · Profissionais e respectivos serviços na agenda.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label="Recarregar profissionais"
            disabled={loading || busy}
            onClick={() => setRefresh((n) => n + 1)}
          >
            <RefreshCw className="size-4" />
          </Button>
          <Button
            disabled={loading || busy || pending || !data || !data.services.length}
            onClick={newProfessional}
          >
            <Plus className="mr-2 size-4" /> Novo profissional
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-green-600 dark:text-green-400">
          {notice}
        </p>
      )}
      {loading ? (
        <p role="status">Carregando profissionais…</p>
      ) : (
        data && (
          <>
            {data.services.length === 0 && (
              <p role="status" className="text-sm text-muted-foreground">
                Cadastre ao menos um serviço na unidade antes de incluir profissionais na agenda.
              </p>
            )}
            <div className="relative max-w-md">
              <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
              <Input
                className="pl-9"
                aria-label="Buscar profissional"
                placeholder="Buscar pelo nome"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="max-w-md space-y-1">
              <Label htmlFor="staff-procedure-filter">Procedimento</Label>
              <select
                id="staff-procedure-filter"
                className="w-full rounded-md border bg-background p-2 text-sm"
                value={procedure}
                onChange={(event) => setProcedure(event.target.value)}
              >
                <option value="">Todos os procedimentos</option>
                {data.services.map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.name}
                  </option>
                ))}
              </select>
            </div>
            {visible.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {query
                  ? 'Nenhum profissional encontrado.'
                  : 'Nenhum profissional cadastrado nesta unidade.'}
              </p>
            ) : (
              <ul className="space-y-2">
                {visible.map((s) => (
                  <li key={s.id} className="rounded-lg bg-muted/40 px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">{s.name}</p>
                      {onAgenda && (
                        <Button variant="outline" size="sm" onClick={() => onAgenda(s.id)}>
                          Ver agenda
                        </Button>
                      )}
                    </div>
                    <details className="mt-1 text-sm text-muted-foreground">
                      <summary className="cursor-pointer py-1">
                        {
                          data.services.filter((service) => s.serviceIds.includes(service.id))
                            .length
                        }{' '}
                        procedimentos vinculados
                      </summary>
                      <ul className="mt-2 grid gap-1 pl-4 sm:grid-cols-2">
                        {data.services
                          .filter((service) => s.serviceIds.includes(service.id))
                          .map((service) => (
                            <li key={service.id}>{service.name}</li>
                          ))}
                      </ul>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </>
        )
      )}
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!lock.current && !pending) setOpen(next)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo profissional</DialogTitle>
            <DialogDescription>
              Cadastre a pessoa na equipe desta unidade. O cadastro não cria login nem concede
              acesso ao prontuário.
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={submit}>
            <div className="space-y-1">
              <Label htmlFor="staff-name">Nome completo</Label>
              <Input
                id="staff-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
                required
                disabled={busy || pending}
              />
            </div>
            <fieldset disabled={busy || pending} className="space-y-2">
              <legend className="text-sm font-medium mb-1">Serviços que realiza</legend>
              {data?.services.length ? (
                data.services.map((svc) => (
                  <div key={svc.id} className="flex items-center gap-2">
                    <Checkbox
                      id={'staff-service-' + svc.id}
                      checked={services.includes(svc.id)}
                      onCheckedChange={(checked) =>
                        setServices((old) =>
                          checked === true
                            ? [...new Set([...old, svc.id])]
                            : old.filter((s) => s !== svc.id),
                        )
                      }
                    />
                    <Label htmlFor={'staff-service-' + svc.id}>{svc.name}</Label>
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">
                  Não existem serviços cadastrados nesta unidade.
                </p>
              )}
              {services.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Selecione ao menos um serviço para habilitar o profissional na agenda.
                </p>
              )}
            </fieldset>
            {formError && (
              <p role="alert" className="text-sm text-destructive">
                {formError}
              </p>
            )}
            {pending && (
              <p className="text-sm text-muted-foreground">
                A confirmação da operação está pendente. Reenvie o mesmo cadastro para evitar
                duplicidade.
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={busy || pending}
                onClick={() => setOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={busy || name.trim().length < 2 || !services.length}>
                {busy ? 'Salvando…' : pending ? 'Reenviar mesma operação' : 'Salvar profissional'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  )
}
