import { FiscalLookup, ReceivingDock } from './ReceivingDock'
import {
  cloneElement,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactElement,
  type ReactNode,
} from 'react'
import {
  ArrowDownToLine,
  BarChart3,
  Check,
  ChevronRight,
  CircleDollarSign,
  ClipboardList,
  Package,
  Plus,
  RefreshCw,
  ShoppingCart,
  Truck,
  X,
} from 'lucide-react'
import { BranchStock } from './BranchStock'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  executePurchase,
  loadPurchases,
  purchaseCommandStatus,
  PurchaseApiError,
  type PurchaseIntent,
  type PurchaseOrderData,
  type PurchaseWorkspaceData,
} from '@/services/purchase/purchaseApi'

const money = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const quantity = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 3 })
const roundQty = (n: number) => Math.round(n * 1000) / 1000
const cents = (value: number) => Math.round(value * 100)
const orderLimitCents = 1000000000000n
const lineCents = (qty: number, cost: number) => {
  if (
    !Number.isFinite(qty) ||
    !Number.isFinite(cost) ||
    qty < 0 ||
    cost < 0 ||
    qty > 1e8 ||
    cost > 1e8
  )
    return 0
  const value = (BigInt(Math.round(qty * 1000)) * BigInt(Math.round(cost * 100)) + 500n) / 1000n
  // Cap sentinel for drafts above the server limit, never convert an unsafe integer.
  return Number(value > orderLimitCents ? orderLimitCents + 1n : value)
}
const draftAmount = (n: number) =>
  n > Number(orderLimitCents) / 100 ? 'Acima do limite' : money(n)
const shortDate = (v: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(v)
    ? v.split('-').reverse().join('/')
    : new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' }).format(new Date(v))
const orderLabel = (id: string) => `#${id.slice(0, 8).toUpperCase()}`
const selectClass =
  'h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50'
const statusNames: Record<PurchaseOrderData['status'], string> = {
  draft: 'Rascunho',
  approved: 'Aprovado',
  partially_received: 'Recebimento parcial',
  received: 'Recebido',
  cancelled: 'Cancelado',
}
const statusColors: Record<PurchaseOrderData['status'], string> = {
  draft: 'bg-muted text-muted-foreground',
  approved: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
  partially_received: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  received: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  cancelled: 'bg-muted text-muted-foreground',
}
const adminRoles = ['owner', 'admin', 'manager']
const activeOrder = (order: PurchaseOrderData) =>
  ['approved', 'partially_received'].includes(order.status)
const orderTotal = (order: PurchaseOrderData) =>
  order.items.reduce((sum, item) => sum + lineCents(item.quantity, item.unitCost), 0) / 100
const errText = (e: unknown) =>
  e instanceof Error ? e.message : 'Não foi possível concluir a operação.'
const textValue = (form: FormData, key: string) => String(form.get(key) ?? '').trim()
const numberValue = (form: FormData, key: string) => Number(textValue(form, key))

type Tab =
  | 'orders'
  | 'quotes'
  | 'catalog'
  | 'stock'
  | 'finance'
  | 'branches'
  | 'receiving'
  | 'fiscal'
type DraftLine = { key: number; productId: string; quantity: string; unitCost: string }
type Draft =
  | { kind: 'supplier' }
  | { kind: 'product' }
  | { kind: 'quote' }
  | { kind: 'order'; supplierId?: string; lines?: DraftLine[] }
  | { kind: 'approve' | 'cancel' | 'receive'; order: PurchaseOrderData }

type Permissions = { create: boolean; approve: boolean; receive: boolean }
type Pending = { intent: PurchaseIntent; key: string; storageKey: string; resumed: boolean }
const intentPrefix = (actorId: string, unitId: string) => `erp-purchase-v1:${actorId}:${unitId}:`
async function reserveIntent(
  actorId: string,
  unitId: string,
  intent: PurchaseIntent,
): Promise<Pending> {
  // Guardar apenas o hash da operação e a chave, nunca telefone/e-mail ou o payload.
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(JSON.stringify(intent)),
  )
  const storageKey =
    intentPrefix(actorId, unitId) +
    Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
  const existing = sessionStorage.getItem(storageKey)
  if (
    !existing &&
    Object.keys(sessionStorage).some((key) => key.startsWith(intentPrefix(actorId, unitId)))
  ) {
    throw new PurchaseApiError(
      'Existe uma operação anterior sem confirmação. Atualize os dados ou reenvie exatamente a mesma operação antes de registrar outra.',
    )
  }
  const key = existing ?? crypto.randomUUID()
  sessionStorage.setItem(storageKey, key)
  return { intent, key, storageKey, resumed: Boolean(existing) }
}
function unresolvedIntents(actorId: string, unitId: string) {
  try {
    return Object.keys(sessionStorage).some((key) => key.startsWith(intentPrefix(actorId, unitId)))
  } catch {
    return false
  }
}
async function reconcileStoredIntents(actorId: string, unitId: string, isActive: () => boolean) {
  let confirmed = 0
  try {
    const storageKeys = Object.keys(sessionStorage).filter((key) =>
      key.startsWith(intentPrefix(actorId, unitId)),
    )
    for (const storageKey of storageKeys) {
      if (!isActive()) break
      const key = sessionStorage.getItem(storageKey)
      if (!key) continue
      // Absência de confirmação ou falha de rede nunca descartam a chave original.
      try {
        if (
          (await purchaseCommandStatus(unitId, key)) &&
          isActive() &&
          sessionStorage.getItem(storageKey) === key
        ) {
          sessionStorage.removeItem(storageKey)
          confirmed++
        }
      } catch {
        // Preservar marcador para reconciliação posterior.
      }
    }
  } catch {
    // Armazenamento indisponível: não iniciar nenhuma escrita alternativa.
  }
  return confirmed
}
function clearIntent(attempt: Pending) {
  // Não transformar falha de armazenamento local em outra tentativa de escrita.
  try {
    sessionStorage.removeItem(attempt.storageKey)
  } catch {
    /* chave permanece para revisão */
  }
}
const dialogTitles: Record<Draft['kind'], string> = {
  supplier: 'Novo fornecedor',
  product: 'Novo produto',
  quote: 'Nova cotação',
  order: 'Criar pedido de compra',
  approve: 'Aprovar pedido',
  cancel: 'Cancelar pedido',
  receive: 'Registrar recebimento',
}
const dialogDescriptions: Record<Draft['kind'], string> = {
  supplier: 'Informe os dados do fornecedor.',
  product: 'Cadastre o item para cotação, compra e controle de saldo.',
  quote: 'Registre o preço ofertado para comparar propostas.',
  order: 'Selecione o fornecedor e os itens. O pedido nasce como rascunho.',
  approve:
    'A aprovação libera o pedido para recebimento, mas ainda não movimenta estoque ou financeiro.',
  cancel: 'O pedido será cancelado. Esta ação não pode ser desfeita.',
  receive:
    'Informe somente as quantidades efetivamente recebidas. A entrada de estoque e a conta a pagar são registradas na mesma operação.',
}
function Field({ name, children }: { name: string; children: ReactElement<{ id?: string }> }) {
  const id = useId()
  const fieldId = children.props.id ?? id
  return (
    <div className="min-w-0 space-y-1.5 text-sm font-medium">
      <label htmlFor={fieldId} className="block">
        {name}
      </label>
      {cloneElement(children, { id: fieldId })}
    </div>
  )
}
function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl bg-muted/40 p-5 text-center text-sm text-muted-foreground">
      {children}
    </p>
  )
}
function SectionTitle({
  title,
  subtitle,
  action,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}
function Stat({ name, value, icon }: { name: string; value: string; icon: ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl bg-muted/35 px-4 py-3">
      <div className="flex items-center justify-between gap-2 text-muted-foreground">
        <p className="text-xs font-medium sm:text-sm">{name}</p>
        {icon}
      </div>
      <p className="mt-2 break-words text-xl font-semibold tracking-tight sm:text-2xl">{value}</p>
    </div>
  )
}
function PendingOrder({
  order,
  data,
  permissions,
  blocked,
  open,
}: {
  order: PurchaseOrderData
  data: PurchaseWorkspaceData
  permissions: Permissions
  blocked: boolean
  open: (draft: Draft) => void
}) {
  const completedItems = order.items.filter(
    (line) => line.receivedQuantity === line.quantity,
  ).length
  return (
    <details className="group rounded-xl bg-muted/25 p-4 transition-colors open:bg-muted/45">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <div className="flex min-w-0 items-center gap-2">
          <ChevronRight
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
          />
          <div className="min-w-0">
            <p className="break-words font-semibold">
              {data.suppliers.find((s) => s.id === order.supplierId)?.name ??
                'Fornecedor indisponível'}
            </p>
            <p className="text-xs text-muted-foreground">
              {orderLabel(order.id)} · {shortDate(order.createdAt)}
            </p>
          </div>
        </div>
        <div className="shrink-0 space-y-1 text-right">
          <Badge variant="secondary" className={statusColors[order.status]}>
            {statusNames[order.status]}
          </Badge>
          <p className="text-sm font-semibold tabular-nums">{money(orderTotal(order))}</p>
        </div>
      </summary>
      <div className="mt-4 space-y-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Produto</TableHead>
              <TableHead className="text-right">Pedido</TableHead>
              <TableHead className="text-right">Recebido</TableHead>
              <TableHead className="text-right">Preço un.</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {order.items.map((line) => (
              <TableRow key={line.id}>
                <TableCell className="font-medium">
                  {data.products.find((p) => p.id === line.productId)?.name ?? line.productId}
                </TableCell>
                <TableCell className="text-right tabular-nums">{quantity(line.quantity)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {quantity(line.receivedQuantity)}
                </TableCell>
                <TableCell className="text-right tabular-nums">{money(line.unitCost)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {order.notes && (
          <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">
            {order.notes}
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          {completedItems} de {order.items.length} itens integralmente recebidos.
        </p>
        <div className="flex flex-wrap gap-2">
          {permissions.approve && order.status === 'draft' && (
            <Button disabled={blocked} onClick={() => open({ kind: 'approve', order })}>
              <Check className="mr-1.5 h-4 w-4" />
              Aprovar
            </Button>
          )}
          {permissions.receive && activeOrder(order) && (
            <Button disabled={blocked} onClick={() => open({ kind: 'receive', order })}>
              <ArrowDownToLine className="mr-1.5 h-4 w-4" />
              Receber itens
            </Button>
          )}
          {permissions.approve && (order.status === 'draft' || order.status === 'approved') && (
            <Button
              disabled={blocked}
              variant="outline"
              onClick={() => open({ kind: 'cancel', order })}
            >
              <X className="mr-1.5 h-4 w-4" />
              Cancelar pedido
            </Button>
          )}
        </div>
      </div>
    </details>
  )
}
function Quotes({
  data,
  create,
  blocked,
  open,
}: {
  data: PurchaseWorkspaceData
  create: boolean
  blocked: boolean
  open: (draft: Draft) => void
}) {
  const [product, setProduct] = useState('')
  const [qty, setQty] = useState('')
  const filtered = data.quotes
    .filter((q) => (!product || q.productId === product) && (!qty || q.quantity === Number(qty)))
    .sort((a, b) => a.unitCost - b.unitCost)
  const best = product && qty && filtered.length ? filtered[0].unitCost : null
  return (
    <div className="space-y-4">
      <SectionTitle
        title="Cotações"
        subtitle="Compare o preço unitário de ofertas para o mesmo produto e quantidade."
        action={
          create && (
            <Button
              disabled={blocked || !data.products.length || !data.suppliers.length}
              onClick={() => open({ kind: 'quote' })}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Nova cotação
            </Button>
          )
        }
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field name="Produto">
          <select
            value={product}
            className={selectClass}
            onChange={(e) => setProduct(e.target.value)}
          >
            <option value="">Todos os produtos</option>
            {data.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field name="Quantidade da oferta">
          <Input
            type="number"
            min="0.001"
            step="0.001"
            placeholder="Todas"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
        </Field>
      </div>
      {!filtered.length ? (
        <Empty>Nenhuma cotação encontrada. Cadastre fornecedores e produtos para começar.</Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fornecedor / produto</TableHead>
              <TableHead>Quantidade</TableHead>
              <TableHead>Preço unitário</TableHead>
              <TableHead>Total</TableHead>
              <TableHead>Data</TableHead>
              {create && <TableHead>Ação</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((q) => (
              <TableRow key={q.id}>
                <TableCell>
                  <p className="font-semibold">
                    {data.suppliers.find((s) => s.id === q.supplierId)?.name ??
                      'Fornecedor indisponível'}
                  </p>
                  <p className="text-muted-foreground">
                    {data.products.find((p) => p.id === q.productId)?.name ??
                      'Produto indisponível'}
                  </p>
                </TableCell>
                <TableCell>{quantity(q.quantity)}</TableCell>
                <TableCell>
                  <p className="font-medium">{money(q.unitCost)}</p>
                  {best === q.unitCost && (
                    <Badge
                      variant="secondary"
                      className="mt-1 bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
                    >
                      Melhor preço
                    </Badge>
                  )}
                </TableCell>
                <TableCell>{money(lineCents(q.quantity, q.unitCost) / 100)}</TableCell>
                <TableCell>{shortDate(q.createdAt)}</TableCell>
                {create && (
                  <TableCell>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={blocked}
                      onClick={() =>
                        open({
                          kind: 'order',
                          supplierId: q.supplierId,
                          lines: [
                            {
                              key: 0,
                              productId: q.productId,
                              quantity: String(q.quantity),
                              unitCost: String(q.unitCost),
                            },
                          ],
                        })
                      }
                    >
                      Criar pedido
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}
function Catalog({
  data,
  create,
  blocked,
  open,
}: {
  data: PurchaseWorkspaceData
  create: boolean
  blocked: boolean
  open: (draft: Draft) => void
}) {
  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <SectionTitle
          title="Fornecedores"
          subtitle="Fornecedores disponíveis na unidade."
          action={
            create && (
              <Button disabled={blocked} onClick={() => open({ kind: 'supplier' })}>
                <Plus className="mr-1.5 h-4 w-4" />
                Novo fornecedor
              </Button>
            )
          }
        />
        {!data.suppliers.length ? (
          <Empty>Nenhum fornecedor registrado.</Empty>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.suppliers.map((s) => (
              <article key={s.id} className="space-y-1 rounded-xl bg-muted/35 p-4">
                <p className="break-words font-semibold">{s.name}</p>
                {s.document && (
                  <p className="break-words text-sm text-muted-foreground">{s.document}</p>
                )}
                {s.phone && <p className="break-words text-sm">{s.phone}</p>}
                {s.email && <p className="break-all text-sm">{s.email}</p>}
              </article>
            ))}
          </div>
        )}
      </section>
      <section className="space-y-4">
        <SectionTitle
          title="Produtos"
          subtitle="Catálogo de compras e reposição."
          action={
            create && (
              <Button disabled={blocked} onClick={() => open({ kind: 'product' })}>
                <Plus className="mr-1.5 h-4 w-4" />
                Novo produto
              </Button>
            )
          }
        />
        {!data.products.length ? (
          <Empty>Nenhum produto registrado.</Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Produto</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead>Unidade</TableHead>
                <TableHead>Estoque mínimo</TableHead>
                <TableHead>Custo referência</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.products.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{p.name}</TableCell>
                  <TableCell>{p.sku}</TableCell>
                  <TableCell>{p.unit}</TableCell>
                  <TableCell>{quantity(p.minQuantity)}</TableCell>
                  <TableCell>{money(p.referenceCost)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  )
}
function replenishment(data: PurchaseWorkspaceData) {
  return data.products.map((product) => {
    const row = data.stock.find((s) => s.productId === product.id)
    const total = row?.quantity ?? 0
    const expired = row?.expiredQuantity ?? 0
    const unknown = row?.unknownQuantity ?? 0
    const stock = Math.max(0, roundQty(total - expired))
    const pending = data.orders
      .filter(activeOrder)
      .flatMap((order) => order.items)
      .filter((item) => item.productId === product.id)
      .reduce((sum, item) => sum + item.quantity - item.receivedQuantity, 0)
    const suggested =
      stock < product.minQuantity
        ? Math.max(0, roundQty(product.minQuantity * 2 - stock - pending))
        : 0
    return { product, stock, total, expired, unknown, pending: roundQty(pending), suggested }
  })
}
function Stock({
  data,
  create,
  blocked,
  open,
}: {
  data: PurchaseWorkspaceData
  create: boolean
  blocked: boolean
  open: (draft: Draft) => void
}) {
  const rows = replenishment(data)
  const suggestions = rows.filter((row) => row.suggested > 0)
  return (
    <div className="space-y-5">
      <SectionTitle
        title="Estoque e reposição"
        subtitle={
          data.stockBasis === 'physical'
            ? 'Saldo físico registrado da unidade. A reposição exclui produtos vencidos.'
            : 'Entradas de compras acumuladas, não saldo físico. Confirme o inventário antes de repor.'
        }
        action={
          create && (
            <Button
              variant="outline"
              disabled={
                blocked ||
                data.stockBasis !== 'physical' ||
                !suggestions.length ||
                !data.suppliers.length
              }
              onClick={() =>
                open({
                  kind: 'order',
                  lines: suggestions.slice(0, 100).map((row, i) => ({
                    key: i,
                    productId: row.product.id,
                    quantity: String(row.suggested),
                    unitCost: String(row.product.referenceCost),
                  })),
                })
              }
            >
              <ShoppingCart className="mr-1.5 h-4 w-4" />
              Pedido de reposição
            </Button>
          )
        }
      />
      <p className="text-sm text-muted-foreground">
        Ao ficar abaixo do mínimo, a sugestão repõe até duas vezes o mínimo, descontando saldo e
        itens ainda não recebidos de pedidos aprovados. Cada pedido aceita até 100 itens. Revise
        quantidades e preço antes de salvar. Lotes sem validade registrada entram no saldo
        provisório e precisam de conferência física.
      </p>
      {!rows.length ? (
        <Empty>Nenhum produto no catálogo.</Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Produto</TableHead>
              <TableHead>
                {data.stockBasis === 'physical'
                  ? 'Saldo não vencido registrado'
                  : 'Entradas acumuladas'}
              </TableHead>
              <TableHead>Mínimo</TableHead>
              <TableHead>A receber</TableHead>
              <TableHead>Reposição sugerida</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ product, stock, total, expired, unknown, pending, suggested }) => (
              <TableRow key={product.id}>
                <TableCell>
                  <p className="font-semibold">{product.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {product.sku} · {product.unit}
                  </p>
                </TableCell>
                <TableCell>
                  <p>{quantity(stock)}</p>
                  {data.stockBasis === 'physical' && (
                    <p className="text-xs text-muted-foreground">
                      Físico {quantity(total)} · Vencido {quantity(expired)} · Sem validade{' '}
                      {quantity(unknown)}
                    </p>
                  )}
                  {data.stockBasis === 'physical' && stock < product.minQuantity && (
                    <Badge
                      variant="secondary"
                      className="mt-1 bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200"
                    >
                      Abaixo do mínimo
                    </Badge>
                  )}
                </TableCell>
                <TableCell>{quantity(product.minQuantity)}</TableCell>
                <TableCell>{quantity(pending)}</TableCell>
                <TableCell className="font-medium">
                  {data.stockBasis === 'physical' && suggested > 0 ? quantity(suggested) : '—'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}
function Finance({ data }: { data: PurchaseWorkspaceData }) {
  const total = data.abc.reduce((sum, item) => sum + cents(item.value), 0)
  let cumulative = 0
  const abc = [...data.abc]
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value)
    .map((item) => {
      const valueCents = cents(item.value)
      const share = total ? (valueCents * 100) / total : 0
      const classification =
        BigInt(cumulative) * 100n < BigInt(total) * 80n
          ? 'A'
          : BigInt(cumulative) * 100n < BigInt(total) * 95n
            ? 'B'
            : 'C'
      cumulative += valueCents
      return { ...item, share, cumulative: total ? (cumulative * 100) / total : 0, classification }
    })
  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <SectionTitle
          title="Contas a pagar de compras"
          subtitle="Títulos gerados pelos recebimentos confirmados; não representam pagamento efetuado."
        />
        {!data.canReadPayables ? (
          <Empty>Seu perfil não tem acesso aos títulos financeiros.</Empty>
        ) : !data.payables.length ? (
          <Empty>Nenhuma conta a pagar gerada por recebimento.</Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pedido</TableHead>
                <TableHead>Fornecedor</TableHead>
                <TableHead>Emissão</TableHead>
                <TableHead>Vencimento</TableHead>
                <TableHead>Valor</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.payables.map((payable) => (
                <TableRow key={payable.id}>
                  <TableCell className="font-medium">{orderLabel(payable.orderId)}</TableCell>
                  <TableCell>
                    {data.suppliers.find(
                      (s) => s.id === data.orders.find((o) => o.id === payable.orderId)?.supplierId,
                    )?.name ?? '—'}
                  </TableCell>
                  <TableCell>{shortDate(payable.createdAt)}</TableCell>
                  <TableCell>{shortDate(payable.dueDate)}</TableCell>
                  <TableCell className="font-semibold">{money(payable.amount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
      <section className="space-y-4">
        <SectionTitle
          title="Curva ABC de compras"
          subtitle="Participação pelo valor adquirido em recebimentos registrados, não por consumo ou margem de venda. A até 80%, B até 95%, incluindo o item que cruza cada limite."
        />
        {!abc.length ? (
          <Empty>Receba pedidos para calcular a curva ABC de compras.</Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Produto</TableHead>
                <TableHead>Valor adquirido</TableHead>
                <TableHead>Participação</TableHead>
                <TableHead>Acumulado</TableHead>
                <TableHead>Classe</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {abc.map((item) => (
                <TableRow key={item.productId}>
                  <TableCell className="font-medium">
                    {data.products.find((p) => p.id === item.productId)?.name ??
                      'Produto indisponível'}
                  </TableCell>
                  <TableCell>{money(item.value)}</TableCell>
                  <TableCell className="min-w-28">
                    <p>{item.share.toFixed(1)}%</p>
                    <div className="mt-1 h-1.5 rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${item.share}%` }}
                      />
                    </div>
                  </TableCell>
                  <TableCell>{Math.min(item.cumulative, 100).toFixed(1)}%</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{item.classification}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  )
}
function PurchaseForm({
  draft,
  data,
  busy,
  pending,
  error,
  onClose,
  onSubmit,
  onRetry,
}: {
  draft: Draft
  data: PurchaseWorkspaceData
  busy: boolean
  pending: boolean
  error: string
  onClose: () => void
  onSubmit: (intent: PurchaseIntent) => void
  onRetry: () => void
}) {
  const ref = useRef(draft.kind === 'order' ? (draft.lines?.length ?? 0) + 1 : 1)
  const [lines, setLines] = useState<DraftLine[]>(
    draft.kind === 'order' && draft.lines?.length
      ? draft.lines
      : [{ key: 0, productId: '', quantity: '1', unitCost: '' }],
  )
  const [supplier, setSupplier] = useState(draft.kind === 'order' ? (draft.supplierId ?? '') : '')
  const [formError, setFormError] = useState('')
  const updateLine = (key: number, patch: Partial<DraftLine>) =>
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)))
  const blocked = busy || pending
  const total =
    lines.reduce((sum, line) => sum + lineCents(Number(line.quantity), Number(line.unitCost)), 0) /
    100
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (blocked) return
    const fields = new FormData(event.currentTarget)
    setFormError('')
    switch (draft.kind) {
      case 'supplier':
        onSubmit({
          action: 'supplier.create',
          payload: {
            name: textValue(fields, 'name'),
            document: textValue(fields, 'document'),
            phone: textValue(fields, 'phone'),
            email: textValue(fields, 'email'),
          },
        })
        break
      case 'product':
        onSubmit({
          action: 'product.create',
          payload: {
            name: textValue(fields, 'name'),
            sku: textValue(fields, 'sku'),
            unit: textValue(fields, 'unit'),
            minQuantity: numberValue(fields, 'minQuantity'),
            referenceCost: numberValue(fields, 'referenceCost'),
          },
        })
        break
      case 'quote':
        onSubmit({
          action: 'quote.create',
          payload: {
            supplierId: textValue(fields, 'supplier'),
            productId: textValue(fields, 'product'),
            quantity: numberValue(fields, 'quantity'),
            unitCost: numberValue(fields, 'unitCost'),
          },
        })
        break
      case 'order': {
        if (new Set(lines.map((line) => line.productId)).size !== lines.length) {
          setFormError('Inclua cada produto uma única vez no pedido.')
          return
        }
        const items = lines.map((line) => ({
          productId: line.productId,
          quantity: Number(line.quantity),
          unitCost: Number(line.unitCost),
        }))
        if (
          !supplier ||
          items.some(
            (item) =>
              !item.productId ||
              !Number.isFinite(item.quantity) ||
              item.quantity <= 0 ||
              !Number.isFinite(item.unitCost) ||
              item.unitCost < 0,
          )
        ) {
          setFormError('Revise os produtos, quantidades e valores do pedido.')
          return
        }
        if (total > Number(orderLimitCents) / 100) {
          setFormError('Valor total do pedido acima do limite permitido.')
          return
        }
        onSubmit({
          action: 'order.create',
          payload: { supplierId: supplier, items, notes: textValue(fields, 'notes') },
        })
        break
      }
      case 'approve':
        onSubmit({ action: 'order.approve', payload: { orderId: draft.order.id } })
        break
      case 'cancel':
        onSubmit({ action: 'order.cancel', payload: { orderId: draft.order.id } })
        break
      case 'receive': {
        const items = draft.order.items
          .map((item) => ({ itemId: item.id, quantity: numberValue(fields, `receive-${item.id}`) }))
          .filter((item) => item.quantity > 0)
        if (!items.length) {
          setFormError('Informe uma quantidade recebida maior que zero.')
          return
        }
        const dueDate = textValue(fields, 'dueDate')
        onSubmit({
          action: 'order.receive',
          payload: { orderId: draft.order.id, items, ...(dueDate ? { dueDate } : {}) },
        })
        break
      }
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !blocked) onClose()
      }}
    >
      <DialogContent
        className="max-h-[92vh] max-w-[calc(100vw-1.25rem)] overflow-y-auto rounded-xl sm:max-w-2xl"
        onEscapeKeyDown={(e) => {
          if (blocked) e.preventDefault()
        }}
        onPointerDownOutside={(e) => {
          if (blocked) e.preventDefault()
        }}
      >
        <DialogHeader>
          <DialogTitle>{dialogTitles[draft.kind]}</DialogTitle>
          <DialogDescription>{dialogDescriptions[draft.kind]}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <fieldset disabled={blocked} className="space-y-4 disabled:opacity-75">
            {draft.kind === 'supplier' && (
              <>
                <Field name="Nome do fornecedor">
                  <Input name="name" required maxLength={200} autoFocus />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field name="CPF/CNPJ (opcional)">
                    <Input name="document" maxLength={32} />
                  </Field>
                  <Field name="Telefone (opcional)">
                    <Input name="phone" type="tel" maxLength={40} />
                  </Field>
                </div>
                <Field name="E-mail (opcional)">
                  <Input name="email" type="email" maxLength={254} />
                </Field>
              </>
            )}
            {draft.kind === 'product' && (
              <>
                <Field name="Nome do produto">
                  <Input name="name" required maxLength={200} autoFocus />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field name="SKU">
                    <Input name="sku" required maxLength={80} />
                  </Field>
                  <Field name="Unidade de medida">
                    <Input name="unit" required placeholder="un, kg, caixa…" maxLength={40} />
                  </Field>
                  <Field name="Estoque mínimo">
                    <Input
                      name="minQuantity"
                      type="number"
                      required
                      min="0"
                      max="100000000"
                      step="0.001"
                      defaultValue="0"
                    />
                  </Field>
                  <Field name="Custo de referência (R$)">
                    <Input
                      name="referenceCost"
                      type="number"
                      required
                      min="0"
                      max="100000000"
                      step="0.01"
                      defaultValue="0"
                    />
                  </Field>
                </div>
              </>
            )}
            {draft.kind === 'quote' && (
              <>
                <Field name="Fornecedor">
                  <select name="supplier" required className={selectClass} defaultValue="">
                    <option value="" disabled>
                      Selecione um fornecedor
                    </option>
                    {data.suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field name="Produto">
                  <select name="product" required className={selectClass} defaultValue="">
                    <option value="" disabled>
                      Selecione um produto
                    </option>
                    {data.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field name="Quantidade da oferta">
                    <Input
                      name="quantity"
                      type="number"
                      min="0.001"
                      max="100000000"
                      step="0.001"
                      required
                      defaultValue="1"
                    />
                  </Field>
                  <Field name="Preço unitário ofertado (R$)">
                    <Input
                      name="unitCost"
                      type="number"
                      min="0"
                      max="100000000"
                      step="0.01"
                      required
                    />
                  </Field>
                </div>
              </>
            )}
            {draft.kind === 'order' && (
              <>
                <Field name="Fornecedor">
                  <select
                    value={supplier}
                    onChange={(e) => setSupplier(e.target.value)}
                    required
                    className={selectClass}
                  >
                    <option value="" disabled>
                      Selecione um fornecedor
                    </option>
                    {data.suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="space-y-3">
                  {lines.map((line, index) => (
                    <div key={line.key} className="space-y-2 rounded-xl bg-muted/35 p-3">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold">Item {index + 1}</p>
                        {lines.length > 1 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={`Remover item ${index + 1}`}
                            onClick={() =>
                              setLines((current) =>
                                current.filter((entry) => entry.key !== line.key),
                              )
                            }
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                      <Field name={`Produto ${index + 1}`}>
                        <select
                          value={line.productId}
                          onChange={(e) => {
                            const product = data.products.find((p) => p.id === e.target.value)
                            updateLine(line.key, {
                              productId: e.target.value,
                              unitCost: product ? String(product.referenceCost) : '',
                            })
                          }}
                          required
                          className={selectClass}
                        >
                          <option value="" disabled>
                            Selecione um produto
                          </option>
                          {data.products.map((p) => (
                            <option
                              key={p.id}
                              value={p.id}
                              disabled={lines.some(
                                (other) => other.key !== line.key && other.productId === p.id,
                              )}
                            >
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <div className="grid grid-cols-2 gap-3">
                        <Field name={`Quantidade ${index + 1}`}>
                          <Input
                            type="number"
                            min="0.001"
                            max="100000000"
                            step="0.001"
                            required
                            value={line.quantity}
                            onChange={(e) => updateLine(line.key, { quantity: e.target.value })}
                          />
                        </Field>
                        <Field name={`Preço unitário ${index + 1} (R$)`}>
                          <Input
                            type="number"
                            min="0"
                            max="100000000"
                            step="0.01"
                            required
                            value={line.unitCost}
                            onChange={(e) => updateLine(line.key, { unitCost: e.target.value })}
                          />
                        </Field>
                      </div>
                      <p className="text-right text-sm text-muted-foreground">
                        Subtotal:{' '}
                        {draftAmount(lineCents(Number(line.quantity), Number(line.unitCost)) / 100)}
                      </p>
                    </div>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={blocked || lines.length >= Math.min(data.products.length, 100)}
                  onClick={() => {
                    const key = ref.current++
                    setLines((current) => [
                      ...current,
                      { key, productId: '', quantity: '1', unitCost: '' },
                    ])
                  }}
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  Adicionar item
                </Button>
                <Field name="Observações (opcional)">
                  <Textarea name="notes" maxLength={2000} />
                </Field>
                <p className="text-right font-semibold">Total do pedido: {draftAmount(total)}</p>
              </>
            )}
            {(draft.kind === 'approve' || draft.kind === 'cancel' || draft.kind === 'receive') && (
              <div className="rounded-xl bg-muted/40 p-3">
                <p className="font-semibold">
                  {data.suppliers.find((s) => s.id === draft.order.supplierId)?.name ??
                    'Fornecedor'}{' '}
                  · {orderLabel(draft.order.id)}
                </p>
                <p className="text-sm text-muted-foreground">
                  Total original: {money(orderTotal(draft.order))}
                </p>
              </div>
            )}
            {draft.kind === 'receive' && (
              <>
                <div className="space-y-3">
                  {draft.order.items
                    .filter((item) => item.receivedQuantity < item.quantity)
                    .map((item) => {
                      const remaining = roundQty(item.quantity - item.receivedQuantity)
                      return (
                        <div
                          key={item.id}
                          className="grid items-center gap-2 rounded-xl bg-muted/30 p-3 sm:grid-cols-[1fr_11rem]"
                        >
                          <div>
                            <p className="font-semibold">
                              {data.products.find((p) => p.id === item.productId)?.name ??
                                item.productId}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              A receber: {quantity(remaining)} · {money(item.unitCost)} / un.
                            </p>
                          </div>
                          <Field name="Recebido agora">
                            <Input
                              name={`receive-${item.id}`}
                              type="number"
                              min="0"
                              max={remaining}
                              step="0.001"
                              required
                              defaultValue={remaining}
                            />
                          </Field>
                        </div>
                      )
                    })}
                </div>
                <Field name="Vencimento da conta a pagar (opcional)">
                  <Input name="dueDate" type="date" />
                </Field>
                <p className="text-xs text-muted-foreground">
                  Sem vencimento informado, será aplicada a data local da unidade.
                </p>
              </>
            )}
          </fieldset>
          {(formError || error) && (
            <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
              {formError || error}
            </p>
          )}
          {pending && (
            <p className="text-sm text-muted-foreground">
              A confirmação não chegou. Reenvie a mesma operação com a chave original; não será
              criado um recebimento ou pedido extra.
            </p>
          )}
          <DialogFooter>
            {!pending && (
              <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
                Voltar
              </Button>
            )}
            {pending ? (
              <Button type="button" disabled={busy} onClick={onRetry}>
                {busy ? 'Confirmando…' : 'Reenviar mesma operação'}
              </Button>
            ) : (
              <Button
                type="submit"
                variant={draft.kind === 'cancel' ? 'destructive' : 'default'}
                disabled={busy}
              >
                {busy
                  ? 'Registrando…'
                  : draft.kind === 'approve'
                    ? 'Confirmar aprovação'
                    : draft.kind === 'cancel'
                      ? 'Confirmar cancelamento'
                      : draft.kind === 'receive'
                        ? 'Confirmar recebimento'
                        : 'Salvar'}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
export function PurchaseWorkspace({
  unitId,
  actorId,
  roles,
  timezone = 'America/Sao_Paulo',
  onBusyChange,
}: {
  unitId: string
  actorId: string
  roles: readonly string[]
  timezone?: string
  onBusyChange?: (busy: boolean) => void
}) {
  const [data, setData] = useState<PurchaseWorkspaceData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [tab, setTab] = useState<Tab>('orders')
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<Pending | null>(null)
  const [previousIntents, setPreviousIntents] = useState(() => unresolvedIntents(actorId, unitId))
  const lock = useRef(false)
  const permissions: Permissions = {
    create: roles.some((r) => [...adminRoles, 'buyer'].includes(r)),
    approve: roles.some((r) => adminRoles.includes(r)),
    receive: roles.some((r) => [...adminRoles, 'stockkeeper'].includes(r)),
  }
  const canRead = roles.some((r) => [...adminRoles, 'buyer', 'stockkeeper', 'finance'].includes(r))
  useEffect(() => {
    if (!canRead) return
    let active = true
    setLoading(true)
    setError('')
    setData(null)
    void reconcileStoredIntents(actorId, unitId, () => active)
      .then((confirmed) => {
        if (active) {
          setPreviousIntents(unresolvedIntents(actorId, unitId))
          if (confirmed > 0)
            setNotice('Operação anterior confirmada pelo servidor; dados atualizados.')
        }
        return active ? loadPurchases(unitId) : null
      })
      .then((result) => {
        if (active && result) setData(result)
      })
      .catch((e) => {
        if (active) setError(errText(e))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [unitId, actorId, refresh, canRead])
  useEffect(() => {
    if (!busy && !pending) return
    const preventUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', preventUnload)
    return () => window.removeEventListener('beforeunload', preventUnload)
  }, [busy, pending])
  const run = async (intent: PurchaseIntent, existing?: Pending) => {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    onBusyChange?.(true)
    setFormError('')
    setNotice('')
    let attempt = existing
    let uncertain = false
    try {
      attempt ??= await reserveIntent(actorId, unitId, intent)
      await executePurchase(unitId, attempt.intent, attempt.key)
      clearIntent(attempt)
      setPending(null)
      setDraft(null)
      setNotice('Operação confirmada pelo servidor.')
      setRefresh((n) => n + 1)
    } catch (e) {
      if (!attempt) {
        // Nenhum RPC foi enviado se não foi possível reservar uma chave durável.
        setFormError(
          e instanceof PurchaseApiError
            ? e.message
            : 'Não foi possível preservar a chave de confirmação neste navegador. Permita armazenamento de sessão e tente novamente.',
        )
      } else {
        setFormError(errText(e))
        uncertain = Boolean(
          existing || attempt.resumed || !(e instanceof PurchaseApiError) || e.uncertain,
        )
        if (uncertain) setPending(attempt)
        else {
          clearIntent(attempt)
          setPending(null)
        }
      }
    } finally {
      lock.current = false
      setBusy(false)
      setPreviousIntents(unresolvedIntents(actorId, unitId))
      onBusyChange?.(uncertain)
    }
  }
  const submit = (intent: PurchaseIntent) => {
    if (!pending) void run(intent)
  }
  const open = (form: Draft) => {
    setFormError('')
    setDraft(form)
    setNotice('')
  }
  const refreshData = () => {
    setNotice('')
    setRefresh((n) => n + 1)
  }
  if (!canRead) return <Empty>Seu perfil não possui acesso a compras nesta unidade.</Empty>
  if (!data)
    return (
      <section className="space-y-4 rounded-xl bg-background p-5">
        <SectionTitle
          title="Compras"
          action={
            <Button variant="outline" disabled={loading} onClick={refreshData}>
              <RefreshCw className="mr-1.5 h-4 w-4" />
              Recarregar
            </Button>
          }
        />
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground" role="status">
            Carregando dados de compras da unidade…
          </p>
        )}
      </section>
    )
  const blocked = busy || Boolean(pending) || loading
  const openOrders = data.orders.filter((o) => o.status === 'draft' || activeOrder(o))
  const stockAlert =
    data.stockBasis === 'physical'
      ? replenishment(data).filter((row) => row.stock < row.product.minQuantity).length
      : null
  const payablesTotal = data.payables.reduce((sum, payable) => sum + cents(payable.amount), 0) / 100
  const filteredOrders = data.orders.filter(
    (order) =>
      (filter === 'all' || order.status === filter) &&
      (!query.trim() ||
        `${orderLabel(order.id)} ${data.suppliers.find((s) => s.id === order.supplierId)?.name ?? ''}`
          .toLocaleLowerCase('pt-BR')
          .includes(query.trim().toLocaleLowerCase('pt-BR'))),
  )
  return (
    <section
      className="min-w-0 space-y-6 rounded-xl bg-background p-3 sm:p-5 lg:p-7"
      aria-label="Compras da unidade"
    >
      <SectionTitle
        title="Compras"
        subtitle="Fornecedores, cotações, pedidos e recebimentos da unidade."
        action={
          <Button size="sm" variant="outline" disabled={blocked} onClick={refreshData}>
            <RefreshCw className="mr-1.5 h-4 w-4" />
            Atualizar
          </Button>
        }
      />
      {previousIntents && !pending && (
        <p
          role="status"
          className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200"
        >
          Existe uma operação anterior sem confirmação neste navegador. Atualize para conferir o
          registro no servidor. Enquanto a confirmação não chegar, somente o reenvio dos mesmos
          dados será permitido, com a chave original.
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-lg bg-emerald-100 p-3 text-sm text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
        >
          {notice}
        </p>
      )}
      <div
        className={`grid grid-cols-2 gap-3 ${data.canReadPayables ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}
      >
        <Stat
          name="Pedidos em andamento"
          value={String(openOrders.length)}
          icon={<ClipboardList className="h-4 w-4 shrink-0" />}
        />
        <Stat
          name="Fornecedores"
          value={String(data.suppliers.length)}
          icon={<Truck className="h-4 w-4 shrink-0" />}
        />
        <Stat
          name="Abaixo do mínimo"
          value={stockAlert === null ? '—' : String(stockAlert)}
          icon={<Package className="h-4 w-4 shrink-0" />}
        />
        {data.canReadPayables && (
          <Stat
            name="Títulos gerados"
            value={money(payablesTotal)}
            icon={<CircleDollarSign className="h-4 w-4 shrink-0" />}
          />
        )}
      </div>
      <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)} className="space-y-5">
        <div className="overflow-x-auto pb-1">
          <TabsList className="h-auto min-w-max justify-start gap-1 bg-muted/45 p-1.5">
            <TabsTrigger value="orders" className="px-3 py-2">
              <ClipboardList className="mr-1.5 h-4 w-4" />
              Pedidos
            </TabsTrigger>
            <TabsTrigger value="quotes" className="px-3 py-2">
              Cotações
            </TabsTrigger>
            <TabsTrigger value="catalog" className="px-3 py-2">
              Cadastros
            </TabsTrigger>
            <TabsTrigger value="stock" className="px-3 py-2">
              Estoque e reposição
            </TabsTrigger>
            <TabsTrigger value="branches" className="px-3 py-2">
              Estoque por filial
            </TabsTrigger>
            <TabsTrigger value="receiving">Recebimento e descarga</TabsTrigger>
            <TabsTrigger value="fiscal">Consulta fiscal</TabsTrigger>
            <TabsTrigger value="finance" className="px-3 py-2">
              <BarChart3 className="mr-1.5 h-4 w-4" />
              Financeiro e ABC
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="orders" className="space-y-4">
          <SectionTitle
            title="Pedidos de compra"
            subtitle="Acompanhe cada etapa, da solicitação ao recebimento."
            action={
              permissions.create && (
                <Button
                  disabled={blocked || !data.products.length || !data.suppliers.length}
                  onClick={() => open({ kind: 'order' })}
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  Novo pedido
                </Button>
              )
            }
          />
          {permissions.create && (!data.products.length || !data.suppliers.length) && (
            <p className="text-sm text-muted-foreground">
              Cadastre ao menos um produto e um fornecedor na aba{' '}
              <button
                className="font-medium text-primary underline underline-offset-2"
                type="button"
                onClick={() => setTab('catalog')}
              >
                Cadastros
              </button>{' '}
              para criar um pedido.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
            <Field name="Busca de pedidos">
              <Input
                type="search"
                placeholder="Fornecedor ou número"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </Field>
            <Field name="Situação">
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                className={selectClass}
              >
                <option value="all">Todas</option>
                {Object.entries(statusNames).map(([key, value]) => (
                  <option key={key} value={key}>
                    {value}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {!filteredOrders.length ? (
            <Empty>Nenhum pedido encontrado.</Empty>
          ) : (
            <div className="space-y-2">
              {filteredOrders.map((order) => (
                <PendingOrder
                  key={order.id}
                  order={order}
                  data={data}
                  permissions={permissions}
                  blocked={blocked}
                  open={open}
                />
              ))}
            </div>
          )}
        </TabsContent>
        <TabsContent value="quotes">
          <Quotes data={data} create={permissions.create} blocked={blocked} open={open} />
        </TabsContent>
        <TabsContent value="catalog">
          <Catalog data={data} create={permissions.create} blocked={blocked} open={open} />
        </TabsContent>
        <TabsContent value="stock">
          <Stock data={data} create={permissions.create} blocked={blocked} open={open} />
        </TabsContent>
        <TabsContent value="branches">
          <BranchStock key={unitId} unitId={unitId} actorId={actorId} />
        </TabsContent>
        <TabsContent value="receiving">
          <ReceivingDock
            key={unitId}
            unitId={unitId}
            timezone={timezone}
            data={data}
            canReceive={permissions.receive && !blocked}
            openReceipt={(order) => open({ kind: 'receive', order })}
          />
        </TabsContent>
        <TabsContent value="fiscal">
          <FiscalLookup key={unitId} unitId={unitId} timezone={timezone} />
        </TabsContent>
        <TabsContent value="finance">
          <Finance data={data} />
        </TabsContent>
      </Tabs>
      {draft && (
        <PurchaseForm
          draft={draft}
          data={data}
          busy={busy}
          pending={Boolean(pending)}
          error={formError}
          onClose={() => setDraft(null)}
          onSubmit={submit}
          onRetry={() => {
            if (pending) void run(pending.intent, pending)
          }}
        />
      )}
    </section>
  )
}
