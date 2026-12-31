import { useEffect, useRef, useState } from 'react'
import { Plus, RefreshCw, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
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
import type { ServiceType } from '@/types/petErp'
import {
  catalogServiceTypes,
  loadServiceCatalog,
  parseServicePrice,
  registerService,
  type ServiceCatalogEntry,
} from '@/services/agenda/serviceCatalogDirectory'

const normal = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .trim()
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export function ServiceCatalogDirectory({
  unit,
  onBook,
  onBusyChange,
}: {
  unit: HomologUnit
  onBook?: (serviceId: string) => void
  onBusyChange: (busy: boolean) => void
}) {
  const [data, setData] = useState<ServiceCatalogEntry[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [refresh, setRefresh] = useState(0)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [type, setType] = useState<ServiceType | ''>('')
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [duration, setDuration] = useState('60')
  const [capacity, setCapacity] = useState('10')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const lock = useRef(false)
  const intent = useRef<{ fingerprint: string; command: string } | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    void loadServiceCatalog(unit)
      .then((result) => {
        if (active) setData(result)
      })
      .catch((e) => {
        if (active) {
          setData(null)
          setError(e instanceof Error ? e.message : 'Falha ao carregar serviços.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [unit, refresh])
  const available = catalogServiceTypes
  const visible = data?.filter((s) => normal(s.name).includes(normal(query))) || []

  function newService() {
    setType('')
    setName('')
    setPrice('')
    setDuration('60')
    setCapacity('10')
    setFormError('')
    setNotice('')
    intent.current = null
    setOpen(true)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (lock.current || !data) return
    const priceCents = parseServicePrice(price)
    const durationMinutes = Number(duration)
    const simultaneous = Number(capacity)
    const normalizedName = name.trim().replace(/\s+/g, ' ')
    if (
      !type ||
      !available.some((t) => t.value === type) ||
      normalizedName.length < 2 ||
      normalizedName.length > 120 ||
      priceCents === null ||
      !Number.isInteger(durationMinutes) ||
      durationMinutes < 1 ||
      durationMinutes > 600 ||
      !Number.isInteger(simultaneous) ||
      simultaneous < 1 ||
      simultaneous > 200
    ) {
      setFormError('Preencha os campos válidos: nome, tipo, valor, duração e capacidade.')
      return
    }
    const draft = {
      type,
      name: normalizedName,
      priceCents,
      duration: durationMinutes,
      capacity: simultaneous,
    }
    const fingerprint = JSON.stringify(draft)
    if (intent.current?.fingerprint !== fingerprint)
      intent.current = { fingerprint, command: crypto.randomUUID() }
    lock.current = true
    setBusy(true)
    onBusyChange(true)
    setFormError('')
    setNotice('')
    try {
      const serviceId = await registerService(unit, draft, intent.current.command)
      const saved = await loadServiceCatalog(unit)
      const registered = saved.find((s) => s.id === serviceId)
      if (
        !registered ||
        registered.duration_minutes !== draft.duration ||
        registered.price_cents !== draft.priceCents ||
        registered.capacity !== draft.capacity
      )
        throw Error(
          'Serviço ainda não disponível no catálogo. Tente novamente sem alterar os dados.',
        )
      setData(saved)
      setQuery('')
      setNotice('Serviço cadastrado. Vincule um profissional na área de equipe para agendar.')
      setOpen(false)
      intent.current = null
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Falha ao confirmar o cadastro.')
    } finally {
      lock.current = false
      setBusy(false)
      onBusyChange(false)
    }
  }

  return (
    <section className="space-y-5" aria-label="Catálogo de serviços">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Serviços e procedimentos</h2>
          <p className="text-sm text-muted-foreground">
            {unit.name} · Cadastre o serviço antes de vinculá-lo a um profissional.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label="Recarregar serviços"
            disabled={loading || busy}
            onClick={() => setRefresh((n) => n + 1)}
          >
            <RefreshCw className="size-4" />
          </Button>
          <Button
            disabled={loading || busy || !data || available.length === 0}
            onClick={newService}
          >
            <Plus className="mr-2 size-4" /> Novo serviço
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
        <p role="status">Carregando serviços…</p>
      ) : (
        data && (
          <>
            <div className="relative max-w-md">
              <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
              <Input
                className="pl-9"
                aria-label="Buscar serviço"
                placeholder="Buscar pelo nome"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            {visible.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {query ? 'Nenhum serviço encontrado.' : 'Nenhum serviço cadastrado nesta unidade.'}
              </p>
            ) : (
              <div className="space-y-2">
                {catalogServiceTypes.map((category) => {
                  const services = visible.filter(
                    (service) => service.service_type === category.value,
                  )
                  if (!services.length) return null
                  return (
                    <details
                      key={category.value}
                      open={Boolean(query.trim()) || undefined}
                      className="rounded-lg bg-muted/40 px-4 py-3"
                    >
                      <summary className="cursor-pointer font-medium">
                        {category.label} · {services.length}
                      </summary>
                      <ul className="mt-2 divide-y divide-border">
                        {services.map((service) => (
                          <li
                            key={service.id}
                            className="flex flex-wrap items-center justify-between gap-3 py-3"
                          >
                            <div>
                              <p className="font-medium">{service.name}</p>
                              <p className="text-sm text-muted-foreground">
                                {service.duration_minutes} min · {service.capacity} simultâneo(s)
                              </p>
                            </div>
                            <div className="flex items-center gap-3">
                              <p className="font-medium">
                                {currency.format(service.price_cents / 100)}
                              </p>
                              {onBook && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => onBook(service.id)}
                                >
                                  Agendar
                                </Button>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )
                })}
              </div>
            )}
          </>
        )
      )}
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!lock.current) setOpen(next)
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Novo serviço</DialogTitle>
            <DialogDescription>
              Defina o procedimento, preço e duração padrão. Uma alteração na agenda poderá usar até
              600 minutos.
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={submit}>
            <div className="space-y-1">
              <Label htmlFor="catalog-service-type">Tipo de procedimento</Label>
              <select
                id="catalog-service-type"
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={type}
                required
                disabled={busy}
                onChange={(e) => {
                  const value = e.target.value as ServiceType | ''
                  setType(value)
                  if (available.some((t) => t.value === value))
                    setName(available.find((t) => t.value === value)?.label ?? '')
                }}
              >
                <option value="">Selecione</option>
                {available.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">
                A agenda atual utiliza um serviço ativo por tipo.
              </p>
            </div>
            <div className="space-y-1">
              <Label htmlFor="catalog-service-name">Nome do serviço</Label>
              <Input
                id="catalog-service-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
                required
                disabled={busy}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="catalog-service-price">Preço (R$)</Label>
              <Input
                id="catalog-service-price"
                inputMode="decimal"
                placeholder="0,00"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                required
                disabled={busy}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="catalog-service-duration">Duração padrão (minutos)</Label>
              <Input
                id="catalog-service-duration"
                type="number"
                min={1}
                max={600}
                step={1}
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                required
                disabled={busy}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="catalog-service-capacity">Capacidade simultânea</Label>
              <Input
                id="catalog-service-capacity"
                type="number"
                min={1}
                max={200}
                step={1}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                required
                disabled={busy}
              />
              <p className="text-xs text-muted-foreground">
                Limite de atendimentos deste serviço no mesmo horário, respeitando a disponibilidade
                de profissionais. Ajuste conforme a estrutura da unidade.
              </p>
            </div>
            {formError && (
              <p role="alert" className="text-sm text-destructive">
                {formError}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={busy || !type || name.trim().length < 2}>
                {busy ? 'Salvando…' : 'Salvar serviço'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  )
}
