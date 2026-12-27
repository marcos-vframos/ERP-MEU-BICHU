import React, { useMemo, useState } from 'react'
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  CircleDashed,
  Plus,
  RotateCcw,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
import { useAppState } from '@/contexts/AppStateContext'
import { EmptyState } from '@/components/EmptyState'
import {
  COMMISSION_STATUS_LABELS,
  FINANCE_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  financeCashDate,
  financeDisplayStatus,
  type CommissionEntry,
  type FinanceDisplayStatus,
  type FinanceEntry,
  type PaymentMethod,
} from '@/types/finance'

const brl = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

const todayISO = () => new Date().toISOString().slice(0, 10)

const fmtDate = (isoDate?: string) => {
  if (!isoDate) return '—'
  const [y, m, d] = isoDate.split('-')
  return d ? `${d}/${m}/${y}` : isoDate
}

type FinanceTab = 'pagar' | 'receber' | 'caixa' | 'comissoes'

const TAB_LABELS: Record<FinanceTab, string> = {
  pagar: 'Contas a Pagar',
  receber: 'Contas a Receber',
  caixa: 'Fluxo de Caixa',
  comissoes: 'Comissões',
}

const STATUS_STYLES: Record<FinanceDisplayStatus, string> = {
  aberto: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200',
  pago: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  vencido: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200',
}

const ORIGIN_LABELS: Record<FinanceEntry['origin'], string> = {
  venda_pdv: 'PDV',
  atendimento: 'Atendimento',
  manual: 'Manual',
}

/* ------------------------------------------------------------------ */
/* Formulário inline de novo lançamento                                */
/* ------------------------------------------------------------------ */

const NewEntryForm: React.FC<{
  kind: FinanceEntry['kind']
  onSubmit: (data: {
    party: string
    category: string
    description: string
    amount: number
    dueDate: string
  }) => void
  onCancel: () => void
}> = ({ kind, onSubmit, onCancel }) => {
  const [party, setParty] = useState('')
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [dueDate, setDueDate] = useState(todayISO())

  const submit = () => {
    const value = Number(amount.replace(',', '.'))
    if (!party.trim() || !Number.isFinite(value) || value <= 0 || !dueDate) {
      toast.error('Preencha parte, valor (> 0) e vencimento.')
      return
    }
    onSubmit({
      party: party.trim(),
      category: category.trim() || (kind === 'receita' ? 'Receita avulsa' : 'Despesa avulsa'),
      description: description.trim() || (kind === 'receita' ? 'Receita manual' : 'Despesa manual'),
      amount: value,
      dueDate,
    })
  }

  return (
    <div className="grid gap-3 rounded-lg border bg-muted/30 p-4 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor={`nf-party-${kind}`}>
          {kind === 'receita' ? 'Cliente / tutor' : 'Fornecedor'}
        </Label>
        <Input
          id={`nf-party-${kind}`}
          value={party}
          onChange={(e) => setParty(e.target.value)}
          autoComplete="off"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`nf-cat-${kind}`}>Categoria</Label>
        <Input
          id={`nf-cat-${kind}`}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder={kind === 'receita' ? 'Consulta, vacina…' : 'Aluguel, insumos…'}
          autoComplete="off"
        />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor={`nf-desc-${kind}`}>Descrição</Label>
        <Input
          id={`nf-desc-${kind}`}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          autoComplete="off"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`nf-amount-${kind}`}>Valor (R$)</Label>
        <Input
          id={`nf-amount-${kind}`}
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0,00"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`nf-due-${kind}`}>Vencimento</Label>
        <Input
          id={`nf-due-${kind}`}
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
        />
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <Button size="sm" onClick={submit}>
          Lançar
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Linha de conta com baixa manual                                     */
/* ------------------------------------------------------------------ */

const EntryRow: React.FC<{
  entry: FinanceEntry
  onSettle: (entry: FinanceEntry, method: PaymentMethod) => void
  onReopen: (entry: FinanceEntry) => void
}> = ({ entry, onSettle, onReopen }) => {
  const [method, setMethod] = useState<PaymentMethod>('pix')
  const display = financeDisplayStatus(entry, todayISO())
  const paid = display === 'pago'

  return (
    <div
      className={cn(
        'flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center',
        paid && 'bg-muted/40 opacity-80',
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-sm font-medium">{entry.description}</p>
          <Badge variant="outline" className="text-[10px]">
            {ORIGIN_LABELS[entry.origin]}
          </Badge>
        </div>
        <p className="truncate text-xs text-muted-foreground">
          {entry.party} • {entry.category} • Venc. {fmtDate(entry.dueDate)}
          {entry.paidAt ? ` • Pago em ${fmtDate(entry.paidAt)}` : ''}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
        <span
          className={cn(
            'text-sm font-semibold tabular-nums',
            entry.kind === 'receita' ? 'text-emerald-600' : 'text-red-600',
          )}
        >
          {entry.kind === 'receita' ? '+' : '−'}
          {brl(entry.amount)}
        </span>
        <Badge className={cn('text-[10px]', STATUS_STYLES[display])}>
          {FINANCE_STATUS_LABELS[display]}
        </Badge>
        {paid ? (
          <Button
            size="sm"
            variant="ghost"
            className="gap-1 text-xs"
            onClick={() => onReopen(entry)}
          >
            <RotateCcw className="h-3 w-3" /> Estornar
          </Button>
        ) : (
          <div className="flex items-center gap-1">
            <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
              <SelectTrigger aria-label="Forma de pagamento" className="h-8 w-[110px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button size="sm" className="gap-1 text-xs" onClick={() => onSettle(entry, method)}>
              <CheckCircle2 className="h-3 w-3" /> Baixar
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Painel de contas (usado por Pagar e Receber)                        */
/* ------------------------------------------------------------------ */

const EntriesPanel: React.FC<{
  title: string
  description: string
  kind: FinanceEntry['kind']
  entries: FinanceEntry[]
  totalAberto: number
  totalPago: number
  onSettle: (entry: FinanceEntry, method: PaymentMethod) => void
  onReopen: (entry: FinanceEntry) => void
  onCreate: (data: {
    party: string
    category: string
    description: string
    amount: number
    dueDate: string
  }) => void
}> = (props) => {
  const [creating, setCreating] = useState(false)

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <CardTitle className="flex items-center gap-2 text-base">
            {props.kind === 'receita' ? (
              <ArrowUpCircle className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ArrowDownCircle className="h-4 w-4 text-muted-foreground" />
            )}
            {props.title}
          </CardTitle>
          <CardDescription>{props.description}</CardDescription>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="text-muted-foreground">
            Aberto:{' '}
            <strong
              className={cn(
                'tabular-nums',
                props.kind === 'receita' ? 'text-emerald-600' : 'text-red-600',
              )}
            >
              {brl(props.totalAberto)}
            </strong>
          </span>
          <span className="text-muted-foreground">
            Pago: <strong className="text-emerald-600 tabular-nums">{brl(props.totalPago)}</strong>
          </span>
          <Button
            size="sm"
            variant="outline"
            className="gap-1 text-xs"
            onClick={() => setCreating((v) => !v)}
          >
            <Plus className="h-3 w-3" /> Novo
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        {creating && (
          <NewEntryForm
            kind={props.kind}
            onCancel={() => setCreating(false)}
            onSubmit={(data) => {
              props.onCreate(data)
              setCreating(false)
            }}
          />
        )}
        {props.entries.length === 0 ? (
          <EmptyState
            icon={Wallet}
            title="Nenhum lançamento nesta conta"
            description="Use “Novo lançamento” para registrar a primeira entrada ou despesa."
          />
        ) : (
          props.entries.map((entry) => (
            <EntryRow
              key={entry.id}
              entry={entry}
              onSettle={props.onSettle}
              onReopen={props.onReopen}
            />
          ))
        )}
      </CardContent>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/* Fluxo de caixa por período                                          */
/* ------------------------------------------------------------------ */

const CashFlowPanel: React.FC<{ entries: FinanceEntry[] }> = ({ entries }) => {
  const monthStart = todayISO().slice(0, 8) + '01'
  const [from, setFrom] = useState(monthStart)
  const [to, setTo] = useState(todayISO())

  const { inflows, outflows } = useMemo(() => {
    const inPeriod = entries.filter((e) => {
      const d = financeCashDate(e)
      return d >= from && d <= to
    })
    return {
      inflows: inPeriod.filter((e) => e.kind === 'receita'),
      outflows: inPeriod.filter((e) => e.kind === 'despesa'),
    }
  }, [entries, from, to])

  const totalIn = inflows.reduce((acc, e) => acc + e.amount, 0)
  const totalOut = outflows.reduce((acc, e) => acc + e.amount, 0)
  const balance = totalIn - totalOut

  const Row: React.FC<{ entry: FinanceEntry }> = ({ entry }) => (
    <div className="flex items-center gap-2 rounded-lg border p-2.5">
      {entry.kind === 'receita' ? (
        <ArrowUpCircle className="h-4 w-4 shrink-0 text-emerald-600" />
      ) : (
        <ArrowDownCircle className="h-4 w-4 shrink-0 text-red-600" />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm">{entry.description}</p>
        <p className="truncate text-xs text-muted-foreground">
          {fmtDate(financeCashDate(entry))} • {entry.party}
          {entry.status === 'pago' ? ' • baixado' : ' • previsto'}
        </p>
      </div>
      <span
        className={cn(
          'text-sm font-semibold tabular-nums',
          entry.kind === 'receita' ? 'text-emerald-600' : 'text-red-600',
        )}
      >
        {entry.kind === 'receita' ? '+' : '−'}
        {brl(entry.amount)}
      </span>
    </div>
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <TrendingUp className="h-4 w-4 text-primary" /> Fluxo de Caixa
        </CardTitle>
        <CardDescription>Entradas, saídas e saldo do período (baixa ou vencimento)</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="cf-from">De</Label>
            <Input
              id="cf-from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cf-to">Até</Label>
            <Input id="cf-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Entradas</p>
            <p className="text-lg font-semibold text-emerald-600 tabular-nums">{brl(totalIn)}</p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Saídas</p>
            <p className="text-lg font-semibold text-red-600 tabular-nums">{brl(totalOut)}</p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Saldo do período</p>
            <p
              className={cn(
                'text-lg font-semibold tabular-nums',
                balance >= 0 ? 'text-emerald-600' : 'text-red-600',
              )}
            >
              {brl(balance)}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          {[...inflows, ...outflows]
            .sort((a, b) => financeCashDate(a).localeCompare(financeCashDate(b)))
            .map((e) => (
              <Row key={e.id} entry={e} />
            ))}
          {inflows.length === 0 && outflows.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Sem lançamentos no período selecionado.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/* Comissões por profissional                                          */
/* ------------------------------------------------------------------ */

const CommissionsPanel: React.FC<{
  commissions: CommissionEntry[]
  percents: Record<string, number>
  onPay: (id: string) => void
  onPercent: (professionalId: string, percent: number) => void
}> = ({ commissions, percents, onPay, onPercent }) => {
  const groups = useMemo(() => {
    const map = new Map<string, CommissionEntry[]>()
    for (const c of commissions) {
      const list = map.get(c.professionalId) ?? []
      list.push(c)
      map.set(c.professionalId, list)
    }
    return [...map.entries()].map(([professionalId, list]) => ({
      professionalId,
      name: list[0]?.professionalName ?? professionalId,
      list: list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    }))
  }, [commissions])

  if (groups.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Wallet className="h-4 w-4 text-primary" /> Comissões
          </CardTitle>
          <CardDescription>Geradas automaticamente na conclusão de atendimentos</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="py-6 text-center text-sm text-muted-foreground">
            Nenhuma comissão registrada ainda.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      {groups.map((g) => {
        const aberto = g.list.filter((c) => c.status !== 'pago')
        const totalAberto = aberto.reduce((acc, c) => acc + c.amount, 0)
        const totalPago = g.list
          .filter((c) => c.status === 'pago')
          .reduce((acc, c) => acc + c.amount, 0)
        return (
          <Card key={g.professionalId}>
            <CardHeader className="flex flex-row flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1">
                <CardTitle className="text-base">{g.name}</CardTitle>
                <CardDescription>
                  A pagar: <strong className="text-red-600">{brl(totalAberto)}</strong> • Pagas:{' '}
                  <strong className="text-emerald-600">{brl(totalPago)}</strong>
                </CardDescription>
              </div>
              <div className="flex items-end gap-2">
                <div className="space-y-1">
                  <Label htmlFor={`pct-${g.professionalId}`} className="text-xs">
                    Comissão (%)
                  </Label>
                  <Input
                    id={`pct-${g.professionalId}`}
                    inputMode="numeric"
                    className="h-8 w-20"
                    defaultValue={String(percents[g.professionalId] ?? 10)}
                    onBlur={(e) => {
                      const v = Number(e.target.value.replace(',', '.'))
                      if (Number.isFinite(v) && v >= 0 && v <= 100) onPercent(g.professionalId, v)
                    }}
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {g.list.map((c) => (
                <div key={c.id} className="flex items-center gap-2 rounded-lg border p-2.5">
                  {c.status === 'pago' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <CircleDashed className="h-4 w-4 shrink-0 text-amber-500" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">
                      {c.appointmentId
                        ? `Atendimento ${c.appointmentId}`
                        : c.saleId
                          ? `Venda ${c.saleId}`
                          : 'Comissão'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {fmtDate(c.createdAt)} • base {brl(c.baseAmount)} • {c.percent}%
                    </p>
                  </div>
                  <Badge
                    className={cn(
                      'text-[10px]',
                      c.status === 'pago'
                        ? STATUS_STYLES.pago
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
                    )}
                  >
                    {COMMISSION_STATUS_LABELS[c.status]}
                  </Badge>
                  <span className="text-sm font-semibold tabular-nums">{brl(c.amount)}</span>
                  {c.status !== 'pago' && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs"
                      onClick={() => onPay(c.id)}
                    >
                      Pagar
                    </Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Tela principal                                                      */
/* ------------------------------------------------------------------ */

export const FinanceiroView: React.FC = () => {
  const {
    financeEntries,
    commissions,
    commissionPercents,
    currentCompany,
    addFinanceEntry,
    settleFinanceEntry,
    reopenFinanceEntry,
    payCommission,
    setCommissionPercent,
  } = useAppState()

  const [tab, setTab] = useState<FinanceTab>('receber')
  const today = todayISO()

  const payable = useMemo(
    () =>
      financeEntries
        .filter((e) => e.kind === 'despesa' && e.companyId === currentCompany.id)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [financeEntries, currentCompany.id],
  )
  const receivable = useMemo(
    () =>
      financeEntries
        .filter((e) => e.kind === 'receita' && e.companyId === currentCompany.id)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [financeEntries, currentCompany.id],
  )

  const totals = (list: FinanceEntry[]) => ({
    aberto: list
      .filter((e) => financeDisplayStatus(e, today) !== 'pago')
      .reduce((acc, e) => acc + e.amount, 0),
    pago: list.filter((e) => e.status === 'pago').reduce((acc, e) => acc + e.amount, 0),
  })

  const payableTotals = totals(payable)
  const receivableTotals = totals(receivable)

  const lastUpdateLabel = new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 text-lg font-semibold">
            <Wallet className="h-5 w-5 text-muted-foreground" /> Financeiro
          </h1>
          <p className="text-xs text-muted-foreground">
            {currentCompany.name} • contas, caixa e comissões da operação • DEMO
          </p>
          <p className="text-[10px] text-muted-foreground tabular-nums">
            Última atualização {lastUpdateLabel}
          </p>
        </div>
        <div className="flex gap-3 text-xs">
          <span className="rounded-lg border px-3 py-1.5">
            A receber (aberto):{' '}
            <strong className="text-emerald-600 tabular-nums">
              {brl(receivableTotals.aberto)}
            </strong>
          </span>
          <span className="rounded-lg border px-3 py-1.5">
            A pagar (aberto):{' '}
            <strong className="text-red-600 tabular-nums">{brl(payableTotals.aberto)}</strong>
          </span>
        </div>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as FinanceTab)}>
        <TabsList className="flex w-full flex-wrap sm:w-auto">
          {(Object.keys(TAB_LABELS) as FinanceTab[]).map((t) => (
            <TabsTrigger key={t} value={t} className="text-xs sm:text-sm">
              {TAB_LABELS[t]}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="pagar" className="mt-4">
          <EntriesPanel
            kind="despesa"
            title="Contas a Pagar"
            description="Despesas da operação: fornecedores, aluguel, utilidades"
            entries={payable}
            totalAberto={payableTotals.aberto}
            totalPago={payableTotals.pago}
            onSettle={(e, m) => settleFinanceEntry(e.id, { paymentMethod: m })}
            onReopen={(e) => reopenFinanceEntry(e.id)}
            onCreate={(data) =>
              addFinanceEntry({ companyId: currentCompany.id, kind: 'despesa', ...data })
            }
          />
        </TabsContent>

        <TabsContent value="receber" className="mt-4">
          <EntriesPanel
            kind="receita"
            title="Contas a Receber"
            description="Receitas de atendimentos e vendas do PDV + lançamentos manuais"
            entries={receivable}
            totalAberto={receivableTotals.aberto}
            totalPago={receivableTotals.pago}
            onSettle={(e, m) => settleFinanceEntry(e.id, { paymentMethod: m })}
            onReopen={(e) => reopenFinanceEntry(e.id)}
            onCreate={(data) =>
              addFinanceEntry({ companyId: currentCompany.id, kind: 'receita', ...data })
            }
          />
        </TabsContent>

        <TabsContent value="caixa" className="mt-4">
          <CashFlowPanel
            entries={financeEntries.filter((e) => e.companyId === currentCompany.id)}
          />
        </TabsContent>

        <TabsContent value="comissoes" className="mt-4">
          <CommissionsPanel
            commissions={commissions.filter((c) => c.companyId === currentCompany.id)}
            percents={commissionPercents}
            onPay={payCommission}
            onPercent={setCommissionPercent}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
