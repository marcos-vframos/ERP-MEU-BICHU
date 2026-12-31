import { useEffect, useState } from 'react'
import { z } from 'zod'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { supabase } from '@/lib/supabase/client'

const reportSchema = z.object({
  month: z.string(),
  summary: z.object({
    gross: z.number(),
    net: z.number(),
    discounts: z.number(),
    items: z.number(),
    sales: z.number(),
    customers: z.number(),
  }),
  daily: z.array(
    z.object({ period: z.number(), day: z.number(), volume: z.number(), net: z.number() }),
  ),
  heat: z.array(
    z.object({ weekday: z.number(), hour: z.number(), volume: z.number(), net: z.number() }),
  ),
})
const currency = (cents: number) =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export function MonthlySales({ unitId, version }: { unitId: string; version: number }) {
  const [data, setData] = useState<z.infer<typeof reportSchema>>()
  const [error, setError] = useState(false)
  const [previous, setPrevious] = useState(false)
  const [lastYear, setLastYear] = useState(false)
  const [revenue, setRevenue] = useState(false)

  useEffect(() => {
    let current = true
    setData(undefined)
    setError(false)
    async function load() {
      const result = await supabase.rpc('erp_monthly_sales_indicators_v1', { p_unit_id: unitId })
      if (!current) return
      const parsed = reportSchema.safeParse(result.data)
      if (result.error || !parsed.success) setError(true)
      else setData(parsed.data)
    }
    void load().catch(() => {
      if (current) setError(true)
    })
    return () => {
      current = false
    }
  }, [unitId, version])

  if (error) return <p role="alert">Indicadores mensais indisponíveis para esta filial.</p>
  if (!data) return <p role="status">Consultando vendas do mês…</p>
  const { summary, heat, daily } = data
  const [year, month] = data.month.split('-').map(Number)
  const lastDay = (offset: number) => new Date(Date.UTC(year, month - offset, 0)).getUTCDate()
  const series = Array.from(
    { length: Math.max(lastDay(0), previous ? lastDay(1) : 0, lastYear ? lastDay(12) : 0) },
    (_, index) => {
      const day = index + 1
      const value = (period: number) => {
        if (day > lastDay(period)) return null
        const match = daily.find((row) => row.period === period && row.day === day)
        return revenue ? (match?.net ?? 0) / 100 : (match?.volume ?? 0)
      }
      return { day, current: value(0), previous: value(1), lastYear: value(12) }
    },
  )
  const maxHeat = Math.max(1, ...heat.map((row) => row.volume))

  return (
    <section
      className="space-y-4 rounded-2xl border p-4 sm:p-5"
      aria-label="Indicadores mensais de vendas"
    >
      <h3 className="text-lg font-semibold">
        Vendas do PDV · {String(month).padStart(2, '0')}/{year}
      </h3>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Faturamento bruto', currency(summary.gross)],
          ['Descontos e cashback', currency(summary.discounts)],
          ['Valor líquido recebido', currency(summary.net)],
          ['Ticket médio líquido', currency(summary.sales ? summary.net / summary.sales : 0)],
          ['Vendas', summary.sales],
          ['Unidades vendidas', summary.items],
          ['Clientes distintos', summary.customers],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg bg-muted/50 p-3">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-lg font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-4 text-sm">
        <label>
          <input
            type="checkbox"
            checked={previous}
            onChange={(e) => setPrevious(e.target.checked)}
          />{' '}
          Mês anterior
        </label>
        <label>
          <input
            type="checkbox"
            checked={lastYear}
            onChange={(e) => setLastYear(e.target.checked)}
          />{' '}
          Mesmo mês do ano anterior
        </label>
        <label>
          <input type="checkbox" checked={revenue} onChange={(e) => setRevenue(e.target.checked)} />{' '}
          Mostrar valor líquido (R$)
        </label>
      </div>
      <div style={{ height: 260 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={series}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
            <XAxis dataKey="day" />
            <YAxis allowDecimals={revenue} />
            <Tooltip />
            <Legend />
            <Line dataKey="current" name="Mês atual" stroke="#22a973" strokeWidth={2} dot={false} />
            {previous && (
              <Line dataKey="previous" name="Mês anterior" stroke="#558cf5" dot={false} />
            )}
            {lastYear && (
              <Line
                dataKey="lastYear"
                name="Mesmo mês do ano anterior"
                stroke="#e6a237"
                dot={false}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <h4 className="font-semibold">Mapa de calor · vendas por dia e hora</h4>
      {heat.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-center text-xs">
            <thead>
              <tr>
                <th scope="col">Dia</th>
                {Array.from({ length: 24 }, (_, hour) => (
                  <th key={hour} scope="col" className="px-1 py-1">
                    {hour}h
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((day, index) => (
                <tr key={day}>
                  <th scope="row" className="pr-2">
                    {day}
                  </th>
                  {Array.from({ length: 24 }, (_, hour) => {
                    const cell = heat.find((row) => row.weekday === index + 1 && row.hour === hour)
                    const count = cell?.volume ?? 0
                    return (
                      <td
                        key={hour}
                        className="border border-border p-1"
                        style={{
                          backgroundColor: `rgb(34 169 115 / ${0.05 + (0.6 * count) / maxHeat})`,
                        }}
                        title={`${day} ${hour}h · ${count} venda(s) · ${currency(cell?.net ?? 0)}`}
                      >
                        {count || '·'}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Nenhuma venda do PDV neste mês.</p>
      )}
    </section>
  )
}
