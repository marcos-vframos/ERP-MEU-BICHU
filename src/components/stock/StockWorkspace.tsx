import { StockTransformations } from './StockTransformations'
import { StockTransfers } from './StockTransfers'
import { StockExchangeBatches } from './StockExchangeBatches'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CalendarClock,
  ClipboardList,
  Package,
  RefreshCw,
  Search,
  TriangleAlert,
} from 'lucide-react'
import { StockReceiptLookup } from './StockReceiptLookup'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  executeStock,
  loadStock,
  loadStockReceipt,
  type StockReceipt,
  stockCommandStatus,
  StockApiError,
  type StockWorkspaceData,
  type StockIntent,
  type StockLot,
  type StockPurpose,
} from '@/services/stock/stockApi'

const formatQty = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 3 })
const formatMoney = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const formatDay = (value: string) => value.split('-').reverse().join('/')
const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .trim()
const matches = (query: string, ...values: (string | null | undefined)[]) =>
  values.some((value) => value && normalize(value).includes(normalize(query)))
const selectClass =
  'h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50'
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Não foi possível confirmar a operação.'
const movementNames: Record<string, string> = {
  'purchase.receipt': 'Recebimento de compra',
  'stock.in': 'Entrada manual',
  'stock.out': 'Saída manual',
  'lot.assign.out': 'Identificação de lote · origem',
  'lot.assign.in': 'Identificação de lote · destino',
}
const purposes: { value: StockPurpose; label: string }[] = [
  { value: 'consumption', label: 'Consumo interno' },
  { value: 'sale', label: 'Venda já realizada (registro de estoque)' },
  { value: 'loss', label: 'Perda' },
  { value: 'damage', label: 'Avaria' },
  { value: 'expired', label: 'Descarte por vencimento' },
  { value: 'adjustment', label: 'Ajuste de inventário' },
]

const outgoingReasons: { label: string; purpose: StockPurpose }[] = [
  { label: 'Consumo interno', purpose: 'consumption' },
  { label: 'Venda já realizada', purpose: 'sale' },
  { label: 'Entrada indevida', purpose: 'adjustment' },
  { label: 'Estorno de entrada (baixa manual)', purpose: 'adjustment' },
  { label: 'Furto', purpose: 'loss' },
  { label: 'Morte de mercadoria viva', purpose: 'loss' },
  { label: 'Produto avariado', purpose: 'damage' },
  { label: 'Produto com infestação', purpose: 'damage' },
  { label: 'Produto embolorado', purpose: 'damage' },
  { label: 'Produto errado', purpose: 'adjustment' },
  { label: 'Produto vencido', purpose: 'expired' },
  { label: 'Sem data de validade', purpose: 'loss' },
  { label: 'Tamanho incorreto', purpose: 'adjustment' },
  { label: 'Troca 0800', purpose: 'adjustment' },
  { label: 'Outra perda', purpose: 'loss' },
  { label: 'Ajuste de inventário', purpose: 'adjustment' },
]

type Draft =
  | { kind: 'stock.in'; productId?: string }
  | { kind: 'stock.out'; lotId: string }
  | { kind: 'lot.assign'; lotId: string }
type Attempt = { intent: StockIntent; key: string; marker: string; resumed: boolean }
type Filter = 'all' | 'unknown' | 'near' | 'expired'
const prefix = (actor: string, unit: string) => `erp-stock-v1:${actor}:${unit}:`
function markers(actor: string, unit: string) {
  const result: string[] = []
  for (let i = 0; i < sessionStorage.length; i++) {
    const marker = sessionStorage.key(i)
    if (marker?.startsWith(prefix(actor, unit))) result.push(marker)
  }
  return result
}
function hasUnresolved(actor: string, unit: string) {
  try {
    return markers(actor, unit).length > 0
  } catch {
    return false
  }
}
async function reserve(actor: string, unit: string, intent: StockIntent): Promise<Attempt> {
  // Only store an intent digest and idempotency key, never product notes or reasons.
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(JSON.stringify(intent)),
  )
  const marker =
    prefix(actor, unit) +
    Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
  const existing = sessionStorage.getItem(marker)
  if (!existing && markers(actor, unit).length)
    throw new StockApiError(
      'Uma operação anterior ainda não foi confirmada. Atualize o estoque ou reenvie exatamente a mesma operação.',
    )
  const key = existing ?? crypto.randomUUID()
  sessionStorage.setItem(marker, key)
  return { intent, key, marker, resumed: Boolean(existing) }
}
function clearAttempt(attempt: Attempt) {
  try {
    if (sessionStorage.getItem(attempt.marker) === attempt.key)
      sessionStorage.removeItem(attempt.marker)
  } catch {
    /* preserve marker if storage fails */
  }
}
async function reconcile(actor: string, unit: string, active: () => boolean) {
  let confirmed = 0
  try {
    for (const marker of markers(actor, unit)) {
      if (!active()) break
      const key = sessionStorage.getItem(marker)
      if (!key) continue
      try {
        if (
          (await stockCommandStatus(unit, key)) &&
          active() &&
          sessionStorage.getItem(marker) === key
        ) {
          sessionStorage.removeItem(marker)
          confirmed++
        }
      } catch {
        /* absence or failure is never proof of rollback */
      }
    }
  } catch {
    /* no alternative writes when storage is unavailable */
  }
  return confirmed
}

function Stat({
  name,
  value,
  icon,
  subtitle,
  action,
}: {
  name: string
  value: number
  icon: ReactNode
  subtitle: string
  action?: () => void
}) {
  const content = (
    <>
      <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground font-medium">
        {name}
        {icon}
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{value.toLocaleString('pt-BR')}</p>
      <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
    </>
  )
  return action ? (
    <button
      type="button"
      onClick={action}
      className="min-w-0 text-left rounded-xl bg-muted/35 px-4 py-3 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {content}
    </button>
  ) : (
    <div className="min-w-0 rounded-xl bg-muted/35 px-4 py-3">{content}</div>
  )
}
function Empty({ children }: { children: ReactNode }) {
  return <p className="py-10 text-center text-sm text-muted-foreground">{children}</p>
}
function LotStatus({ lot, today }: { lot: StockLot; today: string }) {
  if (!lot.quantity) return <span className="text-muted-foreground">Esgotado</span>
  if (!lot.expiresOn) return <span className="text-muted-foreground">Validade não informada</span>
  if (lot.expiresOn <= today)
    return (
      <span className="font-medium text-destructive">
        {lot.expiresOn === today ? 'Vence hoje · bloqueado' : 'Vencido · bloqueado'}
      </span>
    )
  if (lot.discountPercent)
    return (
      <span className="rounded-md bg-amber-100 px-2 py-1 font-medium text-amber-950 dark:bg-amber-950 dark:text-amber-100">
        Sugestão {lot.discountPercent}%
      </span>
    )
  return <span className="text-muted-foreground">Regular</span>
}
function StockDialog({
  draft,
  data,
  busy,
  pending,
  formError,
  onClose,
  onSubmit,
  onRetry,
}: {
  draft: Draft
  data: StockWorkspaceData
  busy: boolean
  pending: boolean
  formError: string
  onClose: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onRetry: () => void
}) {
  const unique = useId()
  const lot = 'lotId' in draft ? data.lots.find((item) => item.id === draft.lotId) : undefined
  const product = lot ? data.products.find((item) => item.id === lot.productId) : undefined
  const expired = Boolean(lot?.expiresOn && lot.expiresOn <= data.asOf)
  const title =
    draft.kind === 'stock.in'
      ? 'Registrar entrada manual'
      : draft.kind === 'stock.out'
        ? 'Registrar saída'
        : 'Identificar lote e validade'
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy && !pending) onClose()
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {draft.kind === 'stock.in'
              ? 'Ajuste de entrada física. Registre apenas estoque físico conferido. Compras recebidas já entram automaticamente; não registre duas vezes.'
              : draft.kind === 'stock.out'
                ? 'Retirada de um lote específico. Não emite venda, pagamento ou nota fiscal.'
                : 'Identifique somente as unidades cuja validade foi conferida fisicamente. O saldo total do produto não muda.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          <fieldset className="space-y-4" disabled={busy || pending}>
            {draft.kind === 'stock.in' ? (
              <div className="space-y-1.5">
                <Label htmlFor={unique + '-product'}>Produto</Label>
                <select
                  id={unique + '-product'}
                  name="productId"
                  className={selectClass}
                  required
                  defaultValue={draft.productId ?? ''}
                >
                  <option value="" disabled>
                    Selecione o produto
                  </option>
                  {data.products.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · {item.sku} ({item.unit})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="rounded-lg bg-muted/40 px-3 py-2.5 text-sm">
                <p className="font-medium">
                  {product?.name ?? 'Produto indisponível'} ·{' '}
                  {lot?.lotCode || 'Lote não identificado'}
                </p>
                <p className="mt-1 text-muted-foreground">
                  Saldo: {formatQty(lot?.quantity ?? 0)} {product?.unit} · Validade:{' '}
                  {lot?.expiresOn ? formatDay(lot.expiresOn) : 'Não informada'}
                </p>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor={unique + '-qty'}>Quantidade</Label>
              <Input
                id={unique + '-qty'}
                name="quantity"
                required
                type="number"
                inputMode="decimal"
                step="0.001"
                min="0.001"
                max={lot ? Math.min(lot.quantity, 100000000) : 100000000}
                placeholder="0,000"
              />
            </div>
            {draft.kind !== 'stock.out' ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor={unique + '-lot'}>
                    Código do lote {draft.kind === 'stock.in' && '(opcional)'}
                  </Label>
                  <Input
                    id={unique + '-lot'}
                    name="lotCode"
                    maxLength={120}
                    required={draft.kind === 'lot.assign'}
                    placeholder="Código na embalagem"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={unique + '-expiry'}>
                    Validade {draft.kind === 'stock.in' && '(opcional)'}
                  </Label>
                  <Input
                    id={unique + '-expiry'}
                    name="expiresOn"
                    type="date"
                    required={draft.kind === 'lot.assign'}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor={unique + '-purpose'}>Motivo da baixa</Label>
                <select
                  id={unique + '-purpose'}
                  name="purpose"
                  className={selectClass}
                  required
                  defaultValue=""
                >
                  <option value="" disabled>
                    Selecione o motivo
                  </option>
                  {outgoingReasons.map((item) => (
                    <option
                      key={item.label}
                      value={item.label}
                      disabled={expired && ['sale', 'consumption'].includes(item.purpose)}
                    >
                      {item.label}
                    </option>
                  ))}
                </select>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor={unique + '-sector'}>Setor operacional</Label>
                    <Input
                      id={unique + '-sector'}
                      name="sector"
                      maxLength={60}
                      placeholder="Ex.: Recebimento"
                    />
                  </div>
                  <label className="space-y-1 text-sm">
                    <span>Destino</span>
                    <select className={selectClass} name="destination" defaultValue="" required>
                      <option value="" disabled>
                        Selecione o destino
                      </option>
                      <option>Separação em loja</option>
                      <option>Descarte</option>
                      <option>Sem destinação física</option>
                    </select>
                  </label>
                </div>
                {expired && (
                  <p className="text-xs text-destructive">
                    Lote vencido ou que vence hoje não pode ser usado para venda ou consumo.
                  </p>
                )}
                {!lot?.expiresOn && (
                  <p className="text-xs text-muted-foreground">
                    Validade não informada. Antes de usar ou vender, verifique fisicamente se há
                    validade aplicável.
                  </p>
                )}
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor={unique + '-reason'}>
                {draft.kind === 'stock.out' ? 'Ocorrência da baixa' : 'Motivo / referência'}
              </Label>
              <Textarea
                id={unique + '-reason'}
                name="reason"
                required
                maxLength={500}
                placeholder="Descreva a conferência ou documento de origem"
              />
            </div>
          </fieldset>
          {formError && (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {formError}
            </p>
          )}
          {pending && (
            <p role="status" className="text-sm text-muted-foreground">
              Não registre outra movimentação até confirmar esta. O reenvio usa a mesma chave, sem
              duplicar o lançamento.
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose} disabled={busy || pending}>
              Cancelar
            </Button>
            {pending ? (
              <Button type="button" disabled={busy} onClick={onRetry}>
                {busy ? 'Confirmando...' : 'Reenviar mesma operação'}
              </Button>
            ) : (
              <Button type="submit" disabled={busy}>
                {busy ? 'Registrando...' : 'Confirmar registro'}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function StockWorkspace({
  unitId,
  actorId,
  timezone,
  onBusyChange,
}: {
  unitId: string
  actorId: string
  timezone: string
  onBusyChange?: (busy: boolean) => void
}) {
  const [data, setData] = useState<StockWorkspaceData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [lastRead, setLastRead] = useState<number | null>(null)
  const [refresh, setRefresh] = useState(0)
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState('products')
  const [receipt, setReceipt] = useState<StockReceipt | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<Attempt | null>(null)
  const [unresolved, setUnresolved] = useState(() => hasUnresolved(actorId, unitId))
  const lock = useRef(false)
  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    const read = async () => {
      try {
        const count = await reconcile(actorId, unitId, () => active)
        const result = await loadStock(unitId)
        if (active) {
          setData(result)
          setLastRead(Date.now())
          setUnresolved(hasUnresolved(actorId, unitId))
          if (count) setNotice('Movimentação anterior localizada e confirmada pelo servidor.')
        }
      } catch (error) {
        if (active) setError(errorText(error))
      } finally {
        if (active) setLoading(false)
      }
    }
    void read()
    return () => {
      active = false
    }
  }, [unitId, actorId, refresh])
  useEffect(() => {
    if (draft || busy || pending || loading) return
    const timer = window.setTimeout(() => {
      if (document.visibilityState === 'visible') setRefresh((value) => value + 1)
    }, 30000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') setRefresh((value) => value + 1)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [draft, busy, pending, loading, refresh])
  useEffect(() => {
    if (!busy && !pending) return
    const preventUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', preventUnload)
    return () => window.removeEventListener('beforeunload', preventUnload)
  }, [busy, pending])

  const refreshNow = () => {
    setNotice('')
    setRefresh((value) => value + 1)
  }
  const run = async (intent: StockIntent, previous?: Attempt) => {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    onBusyChange?.(true)
    setFormError('')
    setNotice('')
    let attempt = previous
    let uncertain = false
    try {
      attempt ??= await reserve(actorId, unitId, intent)
      const recordId = await executeStock(unitId, attempt.intent, attempt.key)
      clearAttempt(attempt)
      setDraft(null)
      setPending(null)
      setNotice('Movimentação confirmada pelo servidor.')
      setRefresh((value) => value + 1)
      if (attempt.intent.action === 'stock.out') {
        const record = await loadStockReceipt(unitId, recordId).catch(() => null)
        if (record) {
          setReceipt(record)
          setTab('receipts')
          setNotice('Baixa confirmada. Número ' + record.number + '.')
        } else {
          setNotice(
            'Baixa confirmada. O comprovante está indisponível no momento. ID ' + recordId + '.',
          )
        }
      }
    } catch (error) {
      if (!attempt) {
        setFormError(
          error instanceof StockApiError
            ? error.message
            : 'Não foi possível preservar a chave de confirmação neste navegador. Permita o armazenamento de sessão.',
        )
      } else {
        setFormError(errorText(error))
        uncertain = Boolean(
          previous || attempt.resumed || !(error instanceof StockApiError) || error.uncertain,
        )
        if (uncertain) setPending(attempt)
        else {
          clearAttempt(attempt)
          setPending(null)
        }
      }
    } finally {
      lock.current = false
      setBusy(false)
      setUnresolved(hasUnresolved(actorId, unitId))
      onBusyChange?.(uncertain)
    }
  }
  const createIntent = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft || !data || !data.canWrite || error || loading || busy || pending) return
    setFormError('')
    const values = new FormData(event.currentTarget)
    const get = (key: string) => String(values.get(key) ?? '').trim()
    const quantity = Number(get('quantity'))
    const reason = get('reason')
    if (!Number.isFinite(quantity) || quantity <= 0 || !reason) {
      setFormError('Informe uma quantidade positiva e o motivo do registro.')
      return
    }
    if (draft.kind === 'stock.in') {
      const productId = get('productId'),
        lotCode = get('lotCode'),
        expiresOn = get('expiresOn')
      if (expiresOn && !lotCode) {
        setFormError('Para registrar validade, informe também o código do lote.')
        return
      }
      void run({
        action: draft.kind,
        payload: {
          productId,
          quantity,
          reason,
          ...(lotCode ? { lotCode } : {}),
          ...(expiresOn ? { expiresOn } : {}),
        },
      })
    } else if (draft.kind === 'stock.out') {
      const classification = outgoingReasons.find((item) => item.label === get('purpose'))
      const destination = get('destination')
      const sector = get('sector')
      if (!classification || !destination) {
        setFormError('Selecione o motivo da saída e o destino.')
        return
      }
      const auditedReason = [
        classification.label,
        destination,
        sector ? 'Setor: ' + sector : '',
        reason,
      ]
        .filter(Boolean)
        .join(' · ')
      if (auditedReason.length > 500) {
        setFormError('Encurte a ocorrência ou o setor para registrar o motivo completo.')
        return
      }
      void run({
        action: draft.kind,
        payload: {
          lotId: draft.lotId,
          quantity,
          reason: auditedReason,
          purpose: classification.purpose,
        },
      })
    } else {
      void run({
        action: draft.kind,
        payload: {
          lotId: draft.lotId,
          quantity,
          lotCode: get('lotCode'),
          expiresOn: get('expiresOn'),
          reason,
        },
      })
    }
  }
  const open = (next: Draft) => {
    setFormError('')
    setDraft(next)
    setNotice('')
  }
  const showLots = (nextFilter: Filter = 'all', productSearch = '') => {
    setFilter(nextFilter)
    setSearch(productSearch)
    setTab('lots')
  }
  const canWrite = Boolean(data?.canWrite && !loading && !error && !busy && !pending)
  const products = data?.products ?? []
  const lots = data?.lots ?? []
  const byId = new Map(products.map((product) => [product.id, product]))
  const productRows = products.filter((item) => !search || matches(search, item.name, item.sku))
  const availableLots = lots.filter((item) => item.quantity > 0)
  const nearLots = availableLots.filter((item) => item.discountPercent > 0)
  const expiredLots = availableLots.filter(
    (item) => item.expiresOn && data && item.expiresOn <= data.asOf,
  )
  const unknownLots = availableLots.filter((item) => !item.expiresOn)
  const filteredLots = lots
    .filter((item) => {
      const product = byId.get(item.productId)
      if (
        search &&
        !matches(search, product?.name, product?.sku, item.lotCode, item.sourceReceiptItemId)
      )
        return false
      if (filter === 'unknown') return item.quantity > 0 && !item.expiresOn
      if (filter === 'near') return item.quantity > 0 && item.discountPercent > 0
      if (filter === 'expired')
        return item.quantity > 0 && item.expiresOn && data && item.expiresOn <= data.asOf
      return true
    })
    .sort((a, b) => (a.expiresOn ?? '9999-12-31').localeCompare(b.expiresOn ?? '9999-12-31'))
  const filteredMoves = (data?.movements ?? []).filter((item) => {
    const product = byId.get(item.productId)
    return (
      !search ||
      matches(
        search,
        product?.name,
        product?.sku,
        item.reason,
        movementNames[item.kind] ?? item.kind,
      )
    )
  })
  const low = products.filter(
    (item) => item.quantity - item.expiredQuantity <= item.minQuantity,
  ).length
  const fmtTimestamp = (value: string | number) =>
    new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: timezone,
    }).format(new Date(value))
  return (
    <section
      className="space-y-5 min-w-0 rounded-2xl bg-background p-3 sm:p-5"
      aria-labelledby="stock-heading"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2
            id="stock-heading"
            className="flex items-center gap-2 text-2xl font-semibold tracking-tight"
          >
            <Package className="h-5 w-5 text-primary" />
            Estoque
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Saldos, lotes, validade e movimentações da unidade selecionada.
          </p>
          {lastRead && (
            <p className="mt-1 text-xs text-muted-foreground">
              Consulta: {fmtTimestamp(lastRead)} · atualização automática a cada 30 s com a tela
              ativa.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={refreshNow}
            disabled={loading || busy || Boolean(draft)}
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            Atualizar
          </Button>
          {data?.canWrite && (
            <Button
              disabled={!canWrite || !products.length}
              onClick={() => open({ kind: 'stock.in' })}
            >
              <ArrowDownToLine className="mr-2 h-4 w-4" />
              Entrada manual
            </Button>
          )}
        </div>
      </header>
      {loading && (
        <p role="status" className="text-sm text-muted-foreground">
          Consultando estoque...
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {error}
          {data &&
            ' Os saldos exibidos são da última consulta; movimentações bloqueadas até atualizar.'}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-lg bg-muted p-3 text-sm font-medium">
          {notice}
        </p>
      )}
      {unresolved && (
        <p role="status" className="rounded-lg bg-muted p-3 text-sm">
          Existe uma movimentação sem confirmação. Atualize os dados ou reenvie exatamente os mesmos
          dados antes de registrar outra.
        </p>
      )}
      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Stat
              name="Produtos"
              value={products.length}
              icon={<Package className="h-4 w-4 shrink-0" />}
              subtitle="Catálogo da unidade"
              action={() => {
                setTab('products')
                setSearch('')
              }}
            />
            <Stat
              name="Reposição"
              value={low}
              icon={<TriangleAlert className="h-4 w-4 shrink-0" />}
              subtitle="No mínimo ou abaixo"
            />
            <Stat
              name="Até 90 dias"
              value={nearLots.length}
              icon={<CalendarClock className="h-4 w-4 shrink-0" />}
              subtitle="Lotes para ação comercial"
              action={() => showLots('near')}
            />
            <Stat
              name="Vencidos / hoje"
              value={expiredLots.length}
              icon={<TriangleAlert className="h-4 w-4 shrink-0" />}
              subtitle="Bloqueados para venda e consumo"
              action={() => showLots('expired')}
            />
          </div>
          {unknownLots.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/35 p-3 text-sm">
              <span className="flex-1 min-w-[160px]">
                <strong>{unknownLots.length} lote(s)</strong> com saldo e validade não informada.
                Confira pela embalagem quando houver validade aplicável; lotes sem validade não
                geram sugestões.
              </span>
              <Button size="sm" variant="outline" onClick={() => showLots('unknown')}>
                Conferir lotes
              </Button>
            </div>
          )}
          {!data.canWrite && (
            <p className="text-sm text-muted-foreground">
              Seu perfil permite consulta. Movimentações exigem perfil autorizado.
            </p>
          )}
          <Tabs
            value={tab}
            onValueChange={(next) => {
              setTab(next)
              setSearch('')
              setFilter('all')
            }}
            className="space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <TabsList className="max-w-full overflow-x-auto justify-start">
                <TabsTrigger value="products">Produtos</TabsTrigger>
                <TabsTrigger value="lots">Lotes e validade</TabsTrigger>
                <TabsTrigger value="moves">Movimentações</TabsTrigger>
                <TabsTrigger value="receipts">Baixas individuais</TabsTrigger>
                <TabsTrigger value="exchange-batches">Lotes de troca</TabsTrigger>
                <TabsTrigger value="transfers">Transferências</TabsTrigger>
                <TabsTrigger value="transformations">Transformações</TabsTrigger>
              </TabsList>
              {tab !== 'receipts' &&
                tab !== 'exchange-batches' &&
                tab !== 'transfers' &&
                tab !== 'transformations' && (
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      aria-label="Pesquisar estoque"
                      placeholder={
                        tab === 'lots' ? 'Produto, SKU ou lote' : 'Buscar produto ou SKU'
                      }
                      className="pl-9"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </div>
                )}
            </div>
            <TabsContent value="transformations">
              <StockTransformations
                key={unitId}
                unitId={unitId}
                data={data}
                canWrite={canWrite}
                reload={refreshNow}
              />
            </TabsContent>
            <TabsContent value="transfers">
              <StockTransfers
                key={unitId}
                unitId={unitId}
                actorId={actorId}
                data={data}
                canWrite={canWrite}
                reload={refreshNow}
              />
            </TabsContent>
            <TabsContent value="exchange-batches">
              <StockExchangeBatches
                key={unitId}
                unitId={unitId}
                data={data}
                canWrite={canWrite}
                reload={refreshNow}
              />
            </TabsContent>
            <TabsContent value="receipts">
              <StockReceiptLookup
                key={unitId + ':' + (receipt?.number ?? '')}
                unitId={unitId}
                timezone={timezone}
                initial={receipt}
              />
            </TabsContent>
            <TabsContent value="products" className="space-y-3">
              {!products.length ? (
                <Empty>
                  Nenhum produto cadastrado. Crie produtos no módulo Compras; os recebimentos entram
                  automaticamente no estoque.
                </Empty>
              ) : !productRows.length ? (
                <Empty>Nenhum produto corresponde à pesquisa.</Empty>
              ) : (
                <Table className="min-w-[640px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Produto</TableHead>
                      <TableHead>Saldo físico</TableHead>
                      <TableHead>Vencido</TableHead>
                      <TableHead>Mínimo</TableHead>
                      <TableHead>Custo ref.</TableHead>
                      <TableHead>Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {productRows.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell>
                          <p className="font-medium">{item.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {item.sku} · {item.unit}
                          </p>
                        </TableCell>
                        <TableCell>
                          <p className="font-semibold tabular-nums">{formatQty(item.quantity)}</p>
                          {item.unknownQuantity > 0 && (
                            <p className="text-xs text-muted-foreground">
                              {formatQty(item.unknownQuantity)} sem validade
                            </p>
                          )}
                        </TableCell>
                        <TableCell
                          className={
                            item.expiredQuantity > 0
                              ? 'text-destructive font-medium tabular-nums'
                              : 'tabular-nums'
                          }
                        >
                          {formatQty(item.expiredQuantity)}
                        </TableCell>
                        <TableCell>
                          <p className="tabular-nums">{formatQty(item.minQuantity)}</p>
                          {item.quantity - item.expiredQuantity <= item.minQuantity && (
                            <p className="text-xs text-muted-foreground">Repor</p>
                          )}
                        </TableCell>
                        <TableCell>{formatMoney(item.referenceCost)}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => showLots('all', item.sku)}
                            >
                              Ver lotes
                            </Button>
                            {data.canWrite && (
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={!canWrite}
                                onClick={() => open({ kind: 'stock.in', productId: item.id })}
                              >
                                Entrada
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              <p className="text-xs text-muted-foreground">
                Saldo físico registrado inclui lotes vencidos, que vencem hoje e com validade não
                informada. Recebimentos anteriores foram importados sem baixas históricas: confira o
                inventário físico. Reposição considera saldo menos lotes bloqueados por validade.
                Custo de referência não equivale ao custo contábil.
              </p>
            </TabsContent>
            <TabsContent value="lots" className="space-y-4">
              <div className="flex flex-wrap gap-2" aria-label="Filtros de lote">
                {(
                  [
                    ['all', 'Todos'],
                    ['unknown', 'Sem validade'],
                    ['near', 'Até 90 dias'],
                    ['expired', 'Vencidos / hoje'],
                  ] as const
                ).map(([key, label]) => (
                  <Button
                    key={key}
                    size="sm"
                    variant={filter === key ? 'default' : 'outline'}
                    aria-pressed={filter === key}
                    onClick={() => setFilter(key)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
              <div className="rounded-lg bg-muted/35 p-3 text-sm">
                <p className="font-medium">Desconto sugerido por validade</p>
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-muted-foreground">
                  <span>
                    Até 90 dias: <strong className="text-foreground">10%</strong>
                  </span>
                  <span>
                    Até 60 dias: <strong className="text-foreground">20%</strong>
                  </span>
                  <span>
                    Até 30 dias: <strong className="text-foreground">30%</strong>
                  </span>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Aplica-se a lotes identificados que ainda tenham saldo e tenham vencimento após a
                  data de hoje. Não cria voucher nem dispara campanha automaticamente.
                </p>
              </div>
              {!filteredLots.length ? (
                <Empty>Nenhum lote encontrado neste filtro.</Empty>
              ) : (
                <Table className="min-w-[640px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Produto / lote</TableHead>
                      <TableHead>Saldo físico</TableHead>
                      <TableHead>Validade</TableHead>
                      <TableHead>Situação</TableHead>
                      <TableHead>Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredLots.map((item) => {
                      const product = byId.get(item.productId)
                      return (
                        <TableRow key={item.id}>
                          <TableCell>
                            <p className="font-medium">{product?.name ?? item.productId}</p>
                            <p className="text-xs text-muted-foreground">
                              {item.lotCode || 'Lote sem código'} ·{' '}
                              {item.sourceReceiptItemId ? 'Recebimento' : 'Entrada / identificação'}
                            </p>
                          </TableCell>
                          <TableCell className="tabular-nums font-medium">
                            {formatQty(item.quantity)} {product?.unit}
                          </TableCell>
                          <TableCell>
                            {item.expiresOn ? formatDay(item.expiresOn) : 'Não informada'}
                          </TableCell>
                          <TableCell>
                            <LotStatus lot={item} today={data.asOf} />
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {data.canWrite && item.quantity > 0 && (
                                <>
                                  {!item.expiresOn && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      disabled={!canWrite}
                                      onClick={() => open({ kind: 'lot.assign', lotId: item.id })}
                                    >
                                      Identificar
                                    </Button>
                                  )}
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={!canWrite}
                                    onClick={() => open({ kind: 'stock.out', lotId: item.id })}
                                  >
                                    <ArrowUpFromLine className="mr-1 h-3.5 w-3.5" />
                                    Saída
                                  </Button>
                                </>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              )}
            </TabsContent>
            <TabsContent value="moves" className="space-y-3">
              <h3 className="flex items-center gap-2 text-base font-semibold">
                <ClipboardList className="h-4 w-4" />
                Histórico de movimentações
              </h3>
              {data.movementsTruncated && (
                <p role="status" className="text-xs text-muted-foreground">
                  Últimas 200 movimentações; a pesquisa se limita a este histórico carregado.
                </p>
              )}
              {!filteredMoves.length ? (
                <Empty>Nenhuma movimentação encontrada.</Empty>
              ) : (
                <Table className="min-w-[640px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Data</TableHead>
                      <TableHead>Produto / operação</TableHead>
                      <TableHead>Quantidade</TableHead>
                      <TableHead>Motivo</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredMoves.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="whitespace-nowrap text-muted-foreground">
                          {fmtTimestamp(item.createdAt)}
                        </TableCell>
                        <TableCell>
                          <p className="font-medium">
                            {byId.get(item.productId)?.name ?? item.productId}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {movementNames[item.kind] ?? item.kind}
                            {item.purpose
                              ? ' · ' +
                                (purposes.find((p) => p.value === item.purpose)?.label ??
                                  item.purpose)
                              : ''}
                          </p>
                        </TableCell>
                        <TableCell
                          className={
                            'font-medium tabular-nums ' +
                            (item.quantity < 0 ? 'text-destructive' : '')
                          }
                        >
                          {item.quantity > 0 ? '+' : ''}
                          {formatQty(item.quantity)} {byId.get(item.productId)?.unit}
                        </TableCell>
                        <TableCell className="max-w-[300px] break-words">{item.reason}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              <p className="text-xs text-muted-foreground">
                Identificar lote transfere quantidades entre registros de lote, sem alterar saldo
                total. Saídas de estoque não geram faturamento.
              </p>
            </TabsContent>
          </Tabs>
          {draft && (
            <StockDialog
              key={draft.kind + ('lotId' in draft ? draft.lotId : (draft.productId ?? ''))}
              draft={draft}
              data={data}
              busy={busy}
              pending={Boolean(pending)}
              formError={formError}
              onClose={() => setDraft(null)}
              onSubmit={createIntent}
              onRetry={() => {
                if (pending) void run(pending.intent, pending)
              }}
            />
          )}
        </>
      )}
    </section>
  )
}
