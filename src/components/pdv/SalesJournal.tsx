import type { Movement } from '@/services/finance/financeApi'
import { useState } from 'react'
import { Download, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { methods, type PosData } from '@/services/pdv/posApi'

const reais = (n: number) =>
  (n / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
function download(name: string, content: string, type: string) {
  const a = document.createElement('a')
  const url = URL.createObjectURL(new Blob(['\ufeff', content], { type: type + ';charset=utf-8' }))
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
function entries(data: PosData, timezone: string) {
  const dates = new Intl.DateTimeFormat('sv-SE', { timeZone: timezone })
  const purchases = new Map(data.purchases.map((p) => [p.id, p]))
  const payments = new Map<string, Movement>()
  for (const movement of data.movements ?? []) payments.set(movement.id, movement)
  const names = new Map(data.tutors.map((t) => [t.id, t.name]))
  return data.sales.map((s) => {
    const tutor = names.get(s.tutorId) ?? s.tutorId
    const date = new Date(s.createdAt)
    const day = dates.format(date)
    const stamp = date.toLocaleString('pt-BR', { timeZone: timezone })
    const method = s.paidCents ? methods[s.method] : 'Sem cobrança'
    const p = purchases.get(s.purchaseId)
    const m = s.settlementId ? payments.get(s.settlementId) : undefined
    const balanced = s.grossCents === s.paidCents + s.cashbackAppliedCents + s.voucherDiscountCents
    const matches =
      p &&
      p.tutorId === s.tutorId &&
      p.externalRef === s.reference &&
      p.paidCents === s.paidCents &&
      p.grossCents === s.grossCents &&
      p.items.reduce((a, i) => a + i.amountCents, 0) === s.grossCents &&
      p.cashbackAppliedCents === s.cashbackAppliedCents &&
      p.voucherDiscountCents === s.voucherDiscountCents &&
      p.cashbackEarnedCents === s.cashbackEarnedCents
    const status =
      !balanced || (p && !matches)
        ? 'Divergência no CRM'
        : !p
          ? 'Comprovante CRM indisponível'
          : !s.paidCents
            ? s.titleId || s.settlementId
              ? 'Conferir caixa'
              : 'Sem entrada prevista'
            : !m
              ? 'Recebimento não verificado'
              : m.kind === 'settlement' &&
                  m.direction === 'in' &&
                  !m.reversed &&
                  m.titleId === s.titleId &&
                  m.amountCents === s.paidCents &&
                  m.method === s.method &&
                  m.reference === s.reference
                ? 'Conferido'
                : 'Divergência no caixa'
    const items = matches ? p.items : []
    return {
      s,
      day,
      stamp,
      method,
      status,
      tutor,
      items,
      search: fold([tutor, s.id, s.reference, ...items.map((i) => i.name)].join(' ')),
    }
  })
}
type Entry = ReturnType<typeof entries>[number]
function csv(rows: Entry[]) {
  const decimal = (n: number) => (n / 100).toFixed(2).replace('.', ',')
  return [
    'Data local;Venda;Meio;Bruto;Voucher;Cashback usado;Liquido;Cashback gerado;Conferencia',
    ...rows.map(({ stamp, s, method, status }) =>
      [
        stamp,
        s.id,
        method,
        ...[
          s.grossCents,
          s.voucherDiscountCents,
          s.cashbackAppliedCents,
          s.paidCents,
          s.cashbackEarnedCents,
        ].map(decimal),
        status,
      ]
        .map((x) => '"' + (/^[\s=+@-]/.test(x) ? "'" : '') + x.replaceAll('"', '""') + '"')
        .join(';'),
    ),
  ].join('\r\n')
}
export function SalesJournal({
  data,
  timezone,
  unitName,
}: {
  data: PosData
  timezone: string
  unitName: string
}) {
  const [query, setQuery] = useState(''),
    [day, setDay] = useState(''),
    [payment, setPayment] = useState('')
  const all = entries(data, timezone)
  const rows = all.filter(
    (r) =>
      (!day || r.day === day) &&
      (!payment || r.method === payment) &&
      r.search.includes(fold(query.trim())),
  )
  const sum = (key: 'grossCents' | 'paidCents' | 'voucherDiscountCents' | 'cashbackAppliedCents') =>
    rows.reduce((a, r) => a + r.s[key], 0)
  const pending = rows.filter(
    (r) => !['Conferido', 'Sem entrada prevista'].includes(r.status),
  ).length
  return (
    <section className="space-y-4 pt-6" aria-label="Histórico do PDV">
      <h3 className="text-xl font-semibold">Vendas recentes</h3>
      <p className="text-sm text-muted-foreground">
        Até 100 vendas mais recentes desta unidade. Os totais e o arquivo seguem os filtros. A
        conferência compara CRM e caixa interno, sem consultar o banco ou a operadora.
      </p>
      <div className="grid gap-3 md:grid-cols-3">
        <label htmlFor="journal-query" className="min-w-0">
          <span className="flex items-center gap-2">
            <Search size={16} />
            Buscar venda
          </span>
          <Input
            id="journal-query"
            placeholder="Tutor, produto ou referência"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label htmlFor="journal-day" className="min-w-0">
          Data da venda
          <Input
            id="journal-day"
            type="date"
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </label>
        <label>
          Pagamento
          <select
            className="block h-10 w-full rounded-md bg-background px-2 ring-1 ring-input"
            value={payment}
            onChange={(e) => setPayment(e.target.value)}
          >
            <option value="">Todos os meios</option>
            {[...new Set(all.map((r) => r.method))].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          onClick={() => {
            setDay('')
            setQuery('')
            setPayment('')
          }}
        >
          Limpar filtros
        </Button>
        <Button
          disabled={!rows.length}
          onClick={() => download('vendas-pdv.csv', csv(rows), 'text/csv')}
        >
          <Download />
          Exportar CSV
        </Button>
      </div>
      <div role="status" className="space-y-1">
        <strong>
          {rows.length} venda(s) · Líquido {reais(sum('paidCents'))}
        </strong>
        <p>
          Bruto {reais(sum('grossCents'))} · Vouchers {reais(sum('voucherDiscountCents'))} ·
          Cashback usado {reais(sum('cashbackAppliedCents'))}
        </p>
        {pending > 0 && (
          <p className="font-semibold">
            {pending} venda(s) para conferir. Atualize o PDV e consulte o Financeiro antes de
            qualquer novo lançamento.
          </p>
        )}
      </div>
      {!rows.length && <p>Nenhuma venda encontrada.</p>}
      {rows.map(({ s, stamp, tutor, items, status, method }) => {
        const lines = [
          ...items.map((i) => i.name + ' · ' + reais(i.amountCents)),
          'Subtotal · ' + reais(s.grossCents),
          'Voucher · − ' + reais(s.voucherDiscountCents),
          'Cashback utilizado · − ' + reais(s.cashbackAppliedCents),
          'Total pago · ' + reais(s.paidCents),
          'Cashback gerado · ' + reais(s.cashbackEarnedCents),
        ]
        return (
          <details key={s.id} className="py-2 text-sm [overflow-wrap:anywhere]">
            <summary className="cursor-pointer rounded-lg p-2 transition-colors hover:bg-muted">
              <strong>{tutor}</strong> · {stamp} · {s.id.slice(0, 8)}
              <span className="block">
                {method} · {reais(s.paidCents)}
              </span>
              <span>{status}</span>
            </summary>
            <div className="space-y-2 px-3 py-3">
              <h4 className="font-semibold">Comprovante não fiscal</h4>
              <p>
                {unitName} · {s.reference}
              </p>
              {!items.length && <p>Itens indisponíveis para conferência.</p>}
              {lines.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
              <Button
                disabled={!items.length || status.startsWith('Divergência')}
                variant="secondary"
                onClick={() =>
                  download(
                    'venda-' + s.id + '.txt',
                    [
                      'COMPROVANTE NÃO FISCAL',
                      unitName,
                      stamp,
                      s.reference,
                      tutor,
                      method,
                      ...lines,
                    ].join('\r\n'),
                    'text/plain',
                  )
                }
              >
                Baixar comprovante
              </Button>
            </div>
          </details>
        )
      })}
    </section>
  )
}
