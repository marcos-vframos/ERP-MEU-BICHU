import { useState } from 'react'
import { Search, ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import type { Ledger, Report, Title } from '@/services/finance/financeApi'
import { day, methods, money, ratio, selectClass, type Draft } from './FinanceDialog'

const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()
const names = { open: 'Em aberto', partial: 'Parcial', settled: 'Quitada', cancelled: 'Cancelada' }
const late = (t: Title, today: string) => t.openCents > 0 && t.dueDate < today
type Controls = { open: (draft: Draft) => void; disabled: boolean }
const item =
  'grid grid-cols-1 gap-3 rounded-2xl bg-card p-4 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center'
function SearchBar({
  cash,
  value,
  change,
}: {
  cash: boolean
  value: string
  change: (s: string) => void
}) {
  return (
    <div className="relative min-w-0">
      <Search className="absolute left-3 top-3 size-4 text-muted-foreground" aria-hidden />
      <Input
        type="search"
        value={value}
        onChange={(e) => change(e.target.value)}
        className="pl-9"
        aria-label={cash ? 'Buscar movimentação' : 'Buscar conta'}
        placeholder="Nome, descrição ou referência"
      />
    </div>
  )
}
export function Overview({ data, cash }: { data: Ledger; cash: boolean }) {
  const t = data.totals
  const overdue = (v: number) => (v ? money(v) + ' em atraso' : 'Sem atraso')
  const stats = [
    {
      icon: ArrowDownLeft,
      name: cash ? 'Entradas' : 'A receber',
      amount: cash ? t.inflowCents : t.receivableCents,
      detail: cash ? 'Recebimentos e estornos de pagamentos' : overdue(t.overdueReceivableCents),
    },
    {
      icon: ArrowUpRight,
      name: cash ? 'Saídas' : 'A pagar',
      amount: cash ? t.outflowCents : t.payableCents,
      detail: cash ? 'Pagamentos e estornos de recebimentos' : overdue(t.overduePayableCents),
    },
    {
      icon: Wallet,
      name: 'Movimento líquido',
      amount: t.netCents,
      detail: 'Entradas menos saídas no período',
    },
  ]
  return (
    <dl className="grid gap-4 rounded-2xl bg-primary/5 p-5 sm:grid-cols-3">
      {stats.map(({ icon: Icon, name, amount, detail }) => (
        <div key={name} className="space-y-1">
          <dt className="flex items-center gap-2 text-sm font-medium">
            <Icon aria-hidden className="size-4 text-primary" />
            {name}
          </dt>
          <dd className="text-xl font-semibold tabular-nums lg:text-2xl">{money(amount)}</dd>
          <dd className="text-xs text-muted-foreground">{detail}</dd>
        </div>
      ))}
    </dl>
  )
}
export function Accounts({ data, open, disabled }: { data: Ledger } & Controls) {
  const [term, search] = useState(''),
    [type, filter] = useState('all'),
    [status, select] = useState('all')
  const rows = data.titles.filter(
    (t) =>
      (type === 'all' || type === t.direction) &&
      (status === 'all' || status === t.status || (status === 'late' && late(t, data.asOf))) &&
      normalize([t.description, t.counterparty, t.reference].join(' ')).includes(normalize(term)),
  )
  return (
    <div className="space-y-3">
      <div className="grid gap-2 md:grid-cols-[1fr_auto_auto]">
        <SearchBar cash={false} value={term} change={search} />
        <select
          className={selectClass}
          aria-label="Tipo"
          value={type}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="all">Todos os tipos</option>
          <option value="payable">A pagar</option>
          <option value="receivable">A receber</option>
        </select>
        <select
          className={selectClass}
          aria-label="Situação"
          value={status}
          onChange={(e) => select(e.target.value)}
        >
          <option value="all">Toda situação</option>
          <option value="open">Em aberto</option>
          <option value="partial">Parciais</option>
          <option value="late">Em atraso</option>
          <option value="settled">Quitadas</option>
          <option value="cancelled">Canceladas</option>
        </select>
      </div>
      <p className="text-sm text-muted-foreground">
        {!data.titles.length
          ? 'Nenhuma conta neste período.'
          : !rows.length
            ? 'Nenhuma conta corresponde à busca.'
            : rows.length +
              ' de ' +
              data.titles.length +
              ' · Os filtros da lista não alteram os totais.'}
      </p>
      <ul className="space-y-2">
        {rows.map((t) => (
          <li key={t.id} className={item}>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span>{t.direction === 'payable' ? 'A pagar' : 'A receber'}</span>
                <Badge variant="secondary">{names[t.status]}</Badge>
                {late(t, data.asOf) && <Badge variant="destructive">Em atraso</Badge>}
                {t.source === 'purchase' && <Badge variant="secondary">Compras</Badge>}
              </div>
              {t.source === 'purchase' ? (
                <>
                  <p className="text-base font-semibold">{t.counterparty}</p>
                  <details>
                    <summary className="cursor-pointer text-muted-foreground">
                      Pedido e referência
                    </summary>
                    {t.description} · {t.reference}
                  </details>
                </>
              ) : (
                <>
                  <p className="text-base font-semibold">{t.description}</p>
                  <p>
                    {t.counterparty} · {t.reference}
                  </p>
                </>
              )}
              <p className="text-muted-foreground">
                Vencimento {day(t.dueDate)} · Total {money(t.amountCents)}
                {t.settledCents > 0 ? ' · Baixado ' + money(t.settledCents) : ''}
              </p>
              {t.cancelReason && <p>Motivo do cancelamento · {t.cancelReason}</p>}
            </div>
            {t.openCents > 0 && (
              <div className="flex flex-col items-start gap-2 sm:items-end">
                <p>
                  Saldo <strong className="text-lg">{money(t.openCents)}</strong>
                </p>
                <div className="flex flex-wrap gap-1">
                  <Button
                    disabled={disabled}
                    variant="secondary"
                    size="sm"
                    onClick={() => open({ action: 'title.settle', title: t })}
                  >
                    Registrar baixa
                  </Button>
                  {t.source === 'manual' && t.status === 'open' && (
                    <Button
                      disabled={disabled}
                      variant="ghost"
                      size="sm"
                      onClick={() => open({ action: 'title.cancel', title: t })}
                    >
                      Cancelar conta
                    </Button>
                  )}
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
export function Cash({ data, open, disabled }: { data: Ledger } & Controls) {
  const [term, search] = useState('')
  const rows = data.movements.filter((m) =>
    normalize(
      [m.description, m.counterparty, m.reference, m.reason, methods[m.method]].join(' '),
    ).includes(normalize(term)),
  )
  return (
    <div className="space-y-3">
      <SearchBar cash value={term} change={search} />
      {!rows.length && (
        <p className="text-sm text-muted-foreground">
          {data.movements.length
            ? 'Nenhuma movimentação corresponde à busca.'
            : 'Ainda não há baixas neste período.'}
        </p>
      )}
      <ul className="space-y-2">
        {rows.map((m) => (
          <li key={m.id} className={item}>
            <div className="min-w-0 space-y-1">
              <p>
                {day(m.paidOn)} · {methods[m.method]} ·{' '}
                {m.kind === 'reversal' ? 'Estorno' : m.reversed ? 'Baixa estornada' : 'Baixa'}
              </p>
              <p className="font-semibold">{m.description}</p>
              <p>
                {m.counterparty} · {m.reference}
              </p>
              {m.reason && <p>Motivo do estorno · {m.reason}</p>}
            </div>
            <div className="space-y-1 sm:text-right">
              <p>
                {m.direction === 'in' ? 'Entrada' : 'Saída'}{' '}
                <strong className="text-lg">{money(m.amountCents)}</strong>
              </p>
              {m.kind === 'settlement' &&
                !m.reversed &&
                (/^PDV:[a-f0-9-]{36}$/i.test(m.reference) ? (
                  <span>Venda integrada · estorno avulso indisponível</span>
                ) : (
                  <Button
                    disabled={disabled}
                    size="sm"
                    variant="secondary"
                    onClick={() => open({ action: 'settlement.reverse', movement: m })}
                  >
                    Estornar
                  </Button>
                ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
export function Discounts({
  data,
  open,
  disabled,
  offset,
  page,
}: { data: Report; offset: number; page: (o: number) => void } & Controls) {
  const stats = [
    ['Valor bruto', data.grossCents],
    ['Vouchers', data.voucherCents],
    ['Cashback usado', data.redeemedCents],
    ['Valor pago', data.paidCents],
  ] as const
  return (
    <section className="space-y-4" aria-label="Descontos do CRM">
      <p className="text-sm">
        Esta análise inclui vendas do PDV e comprovantes externos. Os descontos já estão deduzidos
        do valor pago.
      </p>
      <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {stats.map(([name, v]) => (
          <div key={name} className="rounded-xl bg-muted/60 p-3">
            <dt className="text-sm text-muted-foreground">{name}</dt>
            <dd className="text-lg font-semibold">{money(v)}</dd>
          </div>
        ))}
      </dl>
      <div className="space-y-1 rounded-2xl bg-primary/5 p-4 text-sm">
        <p>Cashback gerado para compras futuras · {money(data.earnedCents)}</p>
        <p>Descontos aplicados · {money(data.grossCents - data.paidCents)}</p>
        {!data.total ? (
          <p>Sem comprovantes no período.</p>
        ) : data.contributionCents === null ? (
          <p>
            Margem do período pendente. Custos informados em {data.covered} de {data.total}{' '}
            comprovantes.
          </p>
        ) : (
          <p>
            Resultado após custos informados{' '}
            <strong>
              {money(data.contributionCents)} ({ratio(data.contributionCents, data.paidCents)})
            </strong>
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Margem sobre o valor pago. Despesas não registradas ficam fora do cálculo.
        </p>
      </div>
      {data.entries.map((r) => {
        const cost = r.revision ? r.directCents + r.otherCents : null
        return (
          <article className={item} key={r.id}>
            <div className="min-w-0 space-y-1">
              <h4 className="font-semibold">
                {r.reference} · {day(r.date)}
              </h4>
              <p>
                Bruto {money(r.grossCents)} · Voucher {money(r.voucherCents)} · Cashback usado{' '}
                {money(r.redeemedCents)} · Pago {money(r.paidCents)}
              </p>
              {cost === null ? (
                <p>Custos pendentes</p>
              ) : (
                <>
                  <p>
                    Resultado sem desconto {money(r.grossCents - cost)} · Com desconto{' '}
                    {money(r.paidCents - cost)} ({ratio(r.paidCents - cost, r.paidCents)})
                  </p>
                  <p className="text-muted-foreground">
                    Custos {money(cost)} · Revisão {r.revision} · {r.reason}
                  </p>
                </>
              )}
            </div>
            <Button
              disabled={disabled}
              className="justify-self-start"
              variant="secondary"
              onClick={() => open({ action: 'cost.record', receipt: r })}
            >
              {cost === null ? 'Informar custos' : 'Revisar custos'}
            </Button>
          </article>
        )
      })}
      {data.total > 50 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <Button variant="secondary" disabled={!offset} onClick={() => page(offset - 50)}>
            Anterior
          </Button>
          {offset + 1}–{offset + data.entries.length} de {data.total}
          <Button
            variant="secondary"
            disabled={offset + data.entries.length >= data.total}
            onClick={() => page(offset + 50)}
          >
            Próxima
          </Button>
        </div>
      )}
    </section>
  )
}
