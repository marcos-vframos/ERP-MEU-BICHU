import React, { useMemo, useState } from 'react'
import {
  BarChart3,
  Building2,
  CheckCircle2,
  CircleDashed,
  Package,
  Plus,
  Send,
  ShoppingBag,
  Truck,
  XCircle,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { EmptyState } from '@/components/EmptyState'
import { usePurchaseState } from '@/contexts/PurchaseStateContext'
import { useAppState } from '@/contexts/AppStateContext'
import {
  PURCHASE_STATUS_LABELS,
  purchaseOrderTotal,
  type AbcLine,
  type PurchaseOrder,
  type PurchaseStatus,
  type ReorderSuggestion,
  type Supplier,
} from '@/types/purchase'

const brl = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

const fmtDate = (iso?: string) => {
  if (!iso) return '—'
  const [y, m, d] = iso.split('-')
  return d ? `${d}/${m}/${y}` : iso
}

const STATUS_STYLES: Record<PurchaseStatus, string> = {
  rascunho: 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
  enviado: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200',
  recebido: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  cancelado: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200',
}

const CLASS_STYLES: Record<AbcLine['class'], string> = {
  A: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  B: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
  C: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
}

type PurchaseTab = 'sugestoes' | 'pedidos' | 'fornecedores' | 'abc'

/* ------------------------------------------------------------------ */
/* Aba Sugestões de recompra                                           */
/* ------------------------------------------------------------------ */

const SuggestionsPanel: React.FC = () => {
  const { reorderSuggestions, suppliers, createOrderFromSuggestions } = usePurchaseState()

  const [selected, setSelected] = useState<Record<string, boolean>>({})
  const [supplierId, setSupplierId] = useState('')

  const selectedList = useMemo(
    () => reorderSuggestions.filter((s) => selected[s.catalogItemId + '|' + s.locationId]),
    [reorderSuggestions, selected],
  )
  const estimatedTotal = selectedList.reduce((acc, s) => acc + s.suggestedQuantity * s.unitPrice, 0)

  const toggle = (s: ReorderSuggestion) => {
    const key = s.catalogItemId + '|' + s.locationId
    setSelected((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const generate = () => {
    if (!supplierId) {
      toast.error('Selecione o fornecedor do pedido.')
      return
    }
    if (selectedList.length === 0) {
      toast.error('Marque ao menos uma sugestão.')
      return
    }
    const order = createOrderFromSuggestions({ supplierId, suggestions: selectedList })
    if (order) {
      setSelected({})
      setSupplierId('')
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Package className="h-4 w-4 text-muted-foreground" /> Sugestões de Recompra
          </CardTitle>
          <CardDescription className="text-xs">
            Itens com estoque abaixo do mínimo. Quantidade sugerida repõe até 2× o mínimo; críticos
            (abaixo de metade do mínimo) vêm primeiro.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {reorderSuggestions.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              Nenhum item abaixo do mínimo — estoque saudável.
            </p>
          ) : (
            <div className="divide-y divide-border/40">
              {reorderSuggestions.map((s) => {
                const key = s.catalogItemId + '|' + s.locationId
                const checked = !!selected[key]
                return (
                  <label
                    key={key}
                    htmlFor={`sug-${key}`}
                    className="flex cursor-pointer flex-col gap-2 p-3.5 sm:flex-row sm:items-center hover:bg-muted/30"
                  >
                    <Checkbox
                      id={`sug-${key}`}
                      checked={checked}
                      onCheckedChange={() => toggle(s)}
                      className="mr-1"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium">{s.catalogItemName}</p>
                        <Badge
                          className={cn(
                            'text-[10px]',
                            s.priority === 'critico'
                              ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
                          )}
                        >
                          {s.priority === 'critico' ? 'Crítico' : 'Atenção'}
                        </Badge>
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {s.locationName} • saldo {s.currentQuantity} {s.unit} (mín. {s.minQuantity})
                        • sugerido {s.suggestedQuantity} {s.unit} × {brl(s.unitPrice)}
                      </p>
                    </div>
                    <span className="text-sm font-semibold tabular-nums sm:w-28 sm:text-right">
                      {brl(s.suggestedQuantity * s.unitPrice)}
                    </span>
                  </label>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {reorderSuggestions.length > 0 && (
        <Card>
          <CardContent className="grid gap-3 p-4 sm:grid-cols-[1fr_auto] sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="sug-supplier">Fornecedor do pedido</Label>
              <Select value={supplierId} onValueChange={setSupplierId}>
                <SelectTrigger id="sug-supplier" className="w-full sm:w-80">
                  <SelectValue placeholder="Selecione o fornecedor" />
                </SelectTrigger>
                <SelectContent>
                  {suppliers.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {selectedList.length} item(ns) selecionado(s) • estimativa{' '}
                <strong className="text-foreground">{brl(estimatedTotal)}</strong>
              </p>
            </div>
            <Button onClick={generate} className="gap-1.5">
              <Plus className="h-4 w-4" /> Gerar pedido
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Aba Pedidos                                                         */
/* ------------------------------------------------------------------ */

const OrderRow: React.FC<{
  order: PurchaseOrder
  supplierName: string
  onSend: () => void
  onReceive: () => void
  onCancel: () => void
}> = ({ order, supplierName, onSend, onReceive, onCancel }) => (
  <div className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center">
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-semibold">{order.number}</p>
        <Badge className={cn('text-[10px]', STATUS_STYLES[order.status])}>
          {PURCHASE_STATUS_LABELS[order.status]}
        </Badge>
      </div>
      <p className="truncate text-xs text-muted-foreground">
        {supplierName} • {order.items.length} item(ns) • criado {fmtDate(order.createdAt)}
        {order.sentAt ? ` • enviado ${fmtDate(order.sentAt)}` : ''}
        {order.receivedAt ? ` • recebido ${fmtDate(order.receivedAt)}` : ''}
      </p>
      <ul className="mt-1.5 space-y-0.5 text-xs text-muted-foreground">
        {order.items.map((it, idx) => (
          <li key={idx} className="truncate">
            {it.quantity} {it.unit} × {brl(it.unitPrice)} — {it.catalogItemName}
          </li>
        ))}
      </ul>
    </div>
    <div className="flex items-center gap-2 sm:flex-col sm:items-end">
      <span className="text-sm font-bold tabular-nums">{brl(purchaseOrderTotal(order))}</span>
      <div className="flex gap-1.5">
        {order.status === 'rascunho' && (
          <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={onSend}>
            <Send className="h-3 w-3" /> Enviar
          </Button>
        )}
        {order.status === 'enviado' && (
          <Button size="sm" className="h-7 gap-1 text-xs" onClick={onReceive}>
            <Truck className="h-3 w-3" /> Receber
          </Button>
        )}
        {(order.status === 'rascunho' || order.status === 'enviado') && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 gap-1 text-xs text-red-600 hover:text-red-600"
            onClick={onCancel}
          >
            <XCircle className="h-3 w-3" /> Cancelar
          </Button>
        )}
        {order.status === 'recebido' && (
          <span className="flex items-center gap-1 text-xs text-emerald-600">
            <CheckCircle2 className="h-3.5 w-3.5" /> Estoque baixado
          </span>
        )}
        {order.status === 'cancelado' && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <CircleDashed className="h-3.5 w-3.5" /> Sem efeito no estoque
          </span>
        )}
      </div>
    </div>
  </div>
)

const OrdersPanel: React.FC = () => {
  const { orders, supplierName, sendOrder, receiveOrder, cancelOrder } = usePurchaseState()

  return (
    <Card>
      <CardHeader className="pb-3 border-b border-border/50">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <ShoppingBag className="h-4 w-4 text-muted-foreground" /> Pedidos de Compra
        </CardTitle>
        <CardDescription className="text-xs">
          Ciclo rascunho → enviado → recebido. O recebimento lança a entrada no estoque da
          unidade/loja.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {orders.length === 0 ? (
          <EmptyState
            title="Nenhum pedido de compra"
            description="Gere um pedido a partir das sugestões de reposição para iniciar uma compra."
          />
        ) : (
          <div className="divide-y divide-border/40">
            {orders.map((o) => (
              <OrderRow
                key={o.id}
                order={o}
                supplierName={supplierName(o.supplierId)}
                onSend={() => sendOrder(o.id)}
                onReceive={() => receiveOrder(o.id)}
                onCancel={() => cancelOrder(o.id)}
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/* Aba Fornecedores                                                    */
/* ------------------------------------------------------------------ */

const SuppliersPanel: React.FC = () => {
  const { suppliers, addSupplier } = usePurchaseState()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [cnpj, setCnpj] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [supplies, setSupplies] = useState('')

  const submit = () => {
    const supplier = addSupplier({
      name,
      cnpj,
      phone,
      email,
      supplies: supplies
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    })
    if (supplier) {
      setOpen(false)
      setName('')
      setCnpj('')
      setPhone('')
      setEmail('')
      setSupplies('')
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3 border-b border-border/50">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Building2 className="h-4 w-4 text-muted-foreground" /> Fornecedores
            </CardTitle>
            <CardDescription className="text-xs">
              Parceiros de reposição e os produtos que fornecem.
            </CardDescription>
          </div>
          <Button size="sm" className="gap-1.5" onClick={() => setOpen((o) => !o)}>
            <Plus className="h-3.5 w-3.5" /> {open ? 'Fechar' : 'Novo fornecedor'}
          </Button>
        </CardHeader>
        {open && (
          <CardContent className="grid gap-3 border-b bg-muted/30 p-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sup-name">Nome</Label>
              <Input
                id="sup-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sup-cnpj">CNPJ</Label>
              <Input
                id="sup-cnpj"
                value={cnpj}
                onChange={(e) => setCnpj(e.target.value)}
                inputMode="numeric"
                placeholder="00.000.000/0001-00"
                autoComplete="off"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sup-phone">Telefone</Label>
              <Input
                id="sup-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                type="tel"
                autoComplete="off"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sup-email">E-mail</Label>
              <Input
                id="sup-email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                autoComplete="off"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="sup-supplies">Produtos fornecidos (separados por vírgula)</Label>
              <Input
                id="sup-supplies"
                value={supplies}
                onChange={(e) => setSupplies(e.target.value)}
                placeholder="Rações, Petiscos, Areia Higiênica"
                autoComplete="off"
              />
            </div>
            <div className="sm:col-span-2">
              <Button size="sm" onClick={submit}>
                Salvar fornecedor
              </Button>
            </div>
          </CardContent>
        )}
        <CardContent className="p-0">
          {suppliers.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              Nenhum fornecedor cadastrado para esta empresa.
            </p>
          ) : (
            <div className="divide-y divide-border/40">
              {suppliers.map((s: Supplier) => (
                <div key={s.id} className="p-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium">{s.name}</p>
                    <Badge variant="outline" className="text-[10px]">
                      {s.cnpj || 'CNPJ não informado'}
                    </Badge>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {s.phone || '—'} • {s.email || '—'}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {s.supplies.map((p) => (
                      <Badge key={p} variant="secondary" className="text-[10px]">
                        {p}
                      </Badge>
                    ))}
                  </div>
                  {s.notes && (
                    <p className="mt-1 text-[11px] italic text-muted-foreground">{s.notes}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Aba Curva ABC                                                       */
/* ------------------------------------------------------------------ */

const AbcPanel: React.FC = () => {
  const { abcLines } = usePurchaseState()

  return (
    <Card>
      <CardHeader className="pb-3 border-b border-border/50">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <BarChart3 className="h-4 w-4 text-muted-foreground" /> Curva ABC — valor consumido
        </CardTitle>
        <CardDescription className="text-xs">
          Itens por valor consumido no período demo (vendas do PDV + consumo clínico). A: até 80%
          acumulado • B: até 95% • C: resto.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {abcLines.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            Sem consumo registrado no período.
          </p>
        ) : (
          <div className="divide-y divide-border/40">
            {abcLines.map((line, idx) => (
              <div key={line.catalogItemId} className="flex items-center gap-3 p-3.5">
                <span className="w-6 text-right text-xs tabular-nums text-muted-foreground">
                  {idx + 1}.
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{line.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {line.sharePercent.toFixed(1)}% do total • acumulado{' '}
                    {line.cumulativePercent.toFixed(1)}%
                  </p>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary/70"
                      style={{ width: `${Math.min(line.sharePercent, 100)}%` }}
                    />
                  </div>
                </div>
                <span className="text-sm font-semibold tabular-nums">{brl(line.value)}</span>
                <Badge className={cn('w-7 justify-center text-[11px]', CLASS_STYLES[line.class])}>
                  {line.class}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/* Tela Compras                                                        */
/* ------------------------------------------------------------------ */

const TAB_LABELS: Record<PurchaseTab, string> = {
  sugestoes: 'Sugestões de Recompra',
  pedidos: 'Pedidos',
  fornecedores: 'Fornecedores',
  abc: 'Curva ABC',
}

export const ComprasView: React.FC = () => {
  const { currentCompany, currentProfile } = useAppState()
  const { reorderSuggestions, orders } = usePurchaseState()
  const [tab, setTab] = useState<PurchaseTab>('sugestoes')

  const openOrders = orders.filter((o) => o.status === 'rascunho' || o.status === 'enviado').length

  const lastUpdateLabel = new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
            <ShoppingBag className="h-5 w-5 text-muted-foreground" /> Compras
          </h1>
          <p className="text-xs text-muted-foreground">
            {currentCompany.name} • recompra, pedidos, fornecedores e curva ABC •{' '}
            {currentProfile.name}
          </p>
          <p className="text-[10px] text-muted-foreground tabular-nums">
            Última atualização {lastUpdateLabel}
          </p>
        </div>
        <div className="flex gap-3 text-xs">
          <span className="rounded-lg border px-3 py-1.5">
            Sugestões:{' '}
            <strong className="text-amber-600 tabular-nums">{reorderSuggestions.length}</strong>
          </span>
          <span className="rounded-lg border px-3 py-1.5">
            Pedidos abertos: <strong className="text-foreground tabular-nums">{openOrders}</strong>
          </span>
        </div>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as PurchaseTab)}>
        <TabsList className="flex w-full flex-wrap sm:w-auto">
          {(Object.keys(TAB_LABELS) as PurchaseTab[]).map((t) => (
            <TabsTrigger key={t} value={t} className="text-xs sm:text-sm">
              {TAB_LABELS[t]}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="sugestoes" className="mt-4">
          <SuggestionsPanel />
        </TabsContent>
        <TabsContent value="pedidos" className="mt-4">
          <OrdersPanel />
        </TabsContent>
        <TabsContent value="fornecedores" className="mt-4">
          <SuppliersPanel />
        </TabsContent>
        <TabsContent value="abc" className="mt-4">
          <AbcPanel />
        </TabsContent>
      </Tabs>
    </div>
  )
}
