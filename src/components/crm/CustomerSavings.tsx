import { useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Button } from '@/components/ui/button'
import type { CrmWorkspaceData } from '@/services/crm/crmApi'

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const money = (cents: number) => currency.format(cents / 100)

export function CustomerSavings({
  name,
  timezone,
  purchases,
}: {
  name: string
  timezone: string
  purchases: CrmWorkspaceData['purchases']
}) {
  const [notice, setNotice] = useState('')
  const monthKey = new Intl.DateTimeFormat('sv-SE', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
  })
  const months = new Map<
    string,
    { month: string; paid: number; saved: number; purchases: number }
  >()
  let paid = 0
  let saved = 0
  for (const p of purchases) {
    const key = monthKey.format(new Date(p.createdAt))
    const row = months.get(key) ?? { month: key, paid: 0, saved: 0, purchases: 0 }
    const benefit = p.voucherDiscountCents + p.cashbackAppliedCents
    row.paid += p.paidCents
    row.saved += benefit
    row.purchases += 1
    months.set(key, row)
    paid += p.paidCents
    saved += benefit
  }
  const series = [...months.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((row) => ({
      ...row,
      month: row.month.split('-').reverse().join('/'),
      paid: row.paid / 100,
      saved: row.saved / 100,
    }))
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        'Olá, ' +
          name +
          '! Agradecemos por escolher nossa empresa. No histórico recente, registramos ' +
          purchases.length +
          ' compra(s), com ' +
          money(paid) +
          ' pagos e ' +
          money(saved) +
          ' economizados em vouchers e cashback usados.',
      )
      setNotice('Mensagem copiada para revisão e compartilhamento manual.')
    } catch {
      setNotice('Não foi possível copiar. Confira as permissões do navegador.')
    }
  }
  return (
    <section
      className="space-y-3 rounded-xl border border-border p-4"
      aria-label="Consumo e economia"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold">Consumo e economia</h3>
          <p className="text-sm text-muted-foreground">
            Histórico recente do cliente. Economia inclui vouchers e cashback efetivamente usados.
          </p>
        </div>
        <Button variant="outline" disabled={!purchases.length} onClick={() => void copy()}>
          Copiar agradecimento
        </Button>
      </header>
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {series.length ? (
        <>
          <dl className="grid gap-3 sm:grid-cols-3">
            <div>
              <dt className="text-sm text-muted-foreground">Compras no histórico</dt>
              <dd className="text-lg font-semibold">{purchases.length}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Total pago</dt>
              <dd className="text-lg font-semibold">{money(paid)}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Total economizado</dt>
              <dd className="text-lg font-semibold">{money(saved)}</dd>
            </div>
          </dl>
          <div className="h-64 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series} accessibilityLayer>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="month" />
                <YAxis
                  yAxisId="money"
                  tickFormatter={(value: number) => 'R$ ' + value.toLocaleString('pt-BR')}
                />
                <YAxis yAxisId="count" orientation="right" allowDecimals={false} />
                <Tooltip
                  formatter={(value, key) =>
                    key === 'Compras' ? Number(value) : currency.format(Number(value))
                  }
                />
                <Legend />
                <Bar yAxisId="money" dataKey="paid" name="Pago" fill="#15867c" />
                <Bar yAxisId="money" dataKey="saved" name="Economizado" fill="#d38a27" />
                <Bar yAxisId="count" dataKey="purchases" name="Compras" fill="#8170c6" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          Os indicadores aparecem após o primeiro consumo registrado.
        </p>
      )}
    </section>
  )
}
