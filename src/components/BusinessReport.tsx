import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { discounts, loadFinance, type Report, type Ledger } from '@/services/finance/financeApi'
import { MonthlySales } from './MonthlySales'
const money = (n: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n / 100)
const short = (s: string) => s.slice(5).split('-').reverse().join('/')
function shift(date: string, days: number) {
  const d = new Date(date + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
export function BusinessReport({ unitId, timezone }: { unitId: string; timezone: string }) {
  const [week, setWeek] = useState(0)
  const [version, reload] = useState(0)
  const [result, show] = useState<{ ledger: Ledger; report: Report; key: string }>()
  const [error, fail] = useState('')
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
  const to = shift(today, -week * 7),
    from = shift(to, -6)
  const key = [unitId, to, version].join(':')
  useEffect(() => {
    let active = true
    fail('')
    Promise.all([loadFinance(unitId, { from, to }), discounts(unitId, { from, to }, 0)])
      .then(([ledger, report]) => {
        if (active) show({ ledger, report, key })
      })
      .catch(() => {
        if (active) fail('Indicadores indisponíveis. Confira sua conexão e tente atualizar.')
      })
    return () => {
      active = false
    }
  }, [unitId, from, to, key])
  const data = result?.key === key ? result : undefined
  const days = Array.from({ length: 7 }, (_, i) => ({ date: shift(from, i), in: 0, out: 0 }))
  for (const m of data?.ledger.movements ?? []) {
    const d = days.find((x) => x.date === m.paidOn)
    if (d) d[m.direction] += m.amountCents
  }
  const peak = Math.max(1, ...days.flatMap((d) => [d.in, d.out]))
  const r = data?.report,
    t = data?.ledger.totals
  return (
    <section className="space-y-6 min-w-0 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <h2 className="text-2xl font-semibold tracking-tight">Indicadores</h2>
        <div className="flex items-center gap-1 flex-wrap">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Sete dias anteriores"
            onClick={() => setWeek(week + 1)}
          >
            <ChevronLeft />
          </Button>
          <span className="text-sm tabular-nums">
            {short(from)} a {short(to)}/{to.slice(0, 4)}
          </span>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Sete dias seguintes"
            disabled={!week}
            onClick={() => setWeek(week - 1)}
          >
            <ChevronRight />
          </Button>
          <Button
            variant="secondary"
            size="icon"
            aria-label="Atualizar indicadores"
            onClick={() => reload((v) => v + 1)}
          >
            <RefreshCw />
          </Button>
        </div>
      </div>
      <MonthlySales key={unitId} unitId={unitId} version={version} />
      {error ? (
        <p role="alert">{error}</p>
      ) : !r || !t ? (
        <p role="status">Consultando a unidade…</p>
      ) : (
        <>
          <dl className="grid gap-4 rounded-2xl bg-primary/5 p-5 sm:grid-cols-3">
            {(
              [
                ['Entradas', t.inflowCents],
                ['Saídas', t.outflowCents],
                ['Movimento líquido', t.netCents],
              ] as const
            ).map(([label, v]) => (
              <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="text-xl font-semibold tabular-nums">{money(v)}</dd>
              </div>
            ))}
          </dl>
          <div className="space-y-3">
            <h3 className="font-semibold text-lg">Caixa diário</h3>
            <p className="text-sm text-muted-foreground">
              Inclui as baixas e os estornos pela data do movimento.
            </p>
            {days.map((d) => (
              <div
                key={d.date}
                className="grid grid-cols-[3rem_1fr_1fr] items-center gap-3 text-sm tabular-nums"
              >
                <time dateTime={d.date}>{short(d.date)}</time>
                {(['in', 'out'] as const).map((k) => (
                  <div key={k} className="min-w-0 space-y-1">
                    <span className="sr-only">{k === 'in' ? 'Entradas' : 'Saídas'}</span>
                    {money(d[k])}
                    <div className="rounded-full bg-muted h-2">
                      <div
                        className={
                          k === 'in'
                            ? 'bg-primary h-full rounded-full'
                            : 'bg-amber-500 h-full rounded-full'
                        }
                        style={{ width: (100 * d[k]) / peak + '%' }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <h3 className="font-semibold text-lg">Vendas do PDV e comprovantes externos</h3>
            <p className="text-sm text-muted-foreground">
              O caixa diário já inclui os recebimentos do PDV. Comprovantes externos entram apenas
              nesta análise.
            </p>
            <dl className="grid gap-3 sm:grid-cols-2">
              {Object.entries({
                Comprovantes: r.total,
                'Valor bruto': money(r.grossCents),
                'Vouchers utilizados': money(r.voucherCents),
                'Cashback resgatado': money(r.redeemedCents),
                'Valor pago': money(r.paidCents),
                'Ticket médio pago': r.total ? money(r.paidCents / r.total) : 'Sem vendas',
                'Resultado após custos informados':
                  r.contributionCents === null
                    ? r.total
                      ? 'Faltam custos'
                      : 'Sem vendas'
                    : money(r.contributionCents),
              }).map(([label, value]) => (
                <div className="flex justify-between gap-2 text-sm" key={label}>
                  <dt>{label}</dt>
                  <dd className="font-medium tabular-nums text-right">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </>
      )}
    </section>
  )
}
