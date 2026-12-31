import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  listStockTransformations,
  recordStockTransformation,
  type StockTransformation,
  type StockWorkspaceData,
} from '@/services/stock/stockApi'

export function StockTransformations({
  unitId,
  data,
  canWrite,
  reload,
}: {
  unitId: string
  data: StockWorkspaceData
  canWrite: boolean
  reload: () => void
}) {
  const [rows, setRows] = useState<StockTransformation[]>([])
  const [lotId, setLot] = useState('')
  const [targetId, setTarget] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const guard = useRef(false)
  const intent = useRef<{ signature: string; key: string } | null>(null)
  useEffect(() => {
    let active = true
    void listStockTransformations(unitId)
      .then((records) => {
        if (active) setRows(records)
      })
      .catch((error: unknown) => {
        if (active) setMessage(error instanceof Error ? error.message : 'Consulta indisponível.')
      })
    return () => {
      active = false
    }
  }, [unitId])
  const products = new Map(data.products.map((product) => [product.id, product]))
  const lots = data.lots.filter(
    (lot) => lot.quantity > 0 && (lot.expiresOn === null || lot.expiresOn > data.asOf),
  )
  const origin = lots.find((lot) => lot.id === lotId)
  const target = products.get(targetId)
  return (
    <section className="space-y-4">
      <h3 className="text-lg font-semibold">Transformações de produtos</h3>
      {canWrite && (
        <form
          className="grid gap-3 rounded-xl border p-4 md:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (guard.current || !origin || !target) return
            const form = new FormData(event.currentTarget)
            const payload = {
              lotId,
              targetProductId: targetId,
              inputQuantity: Number(String(form.get('input')).replace(',', '.')),
              outputQuantity: Number(String(form.get('output')).replace(',', '.')),
              reason: String(form.get('reason') ?? '').trim(),
            }
            if (
              !(
                payload.inputQuantity > 0 &&
                payload.inputQuantity <= origin.quantity &&
                payload.outputQuantity > 0 &&
                payload.reason
              )
            ) {
              setMessage('Revise o saldo, o rendimento e o motivo.')
              return
            }
            const signature = JSON.stringify(payload)
            if (intent.current?.signature !== signature)
              intent.current = { signature, key: crypto.randomUUID() }
            guard.current = true
            setBusy(true)
            setMessage('')
            void recordStockTransformation(unitId, { ...payload, commandId: intent.current.key })
              .then((row) => {
                setRows((old) =>
                  [row, ...old.filter((item) => item.number !== row.number)].slice(0, 50),
                )
                setMessage('Transformação nº ' + row.number + ' registrada.')
                intent.current = null
                reload()
              })
              .catch((error: unknown) =>
                setMessage(
                  error instanceof Error ? error.message : 'Transformação não confirmada.',
                ),
              )
              .finally(() => {
                setBusy(false)
                guard.current = false
              })
          }}
        >
          <div>
            <Label htmlFor="transform-lot">Insumo e lote de origem</Label>
            <select
              id="transform-lot"
              className="block w-full rounded-md border bg-background p-2"
              required
              value={lotId}
              onChange={(event) => {
                setLot(event.target.value)
                setTarget('')
              }}
            >
              <option value="">Selecione</option>
              {lots.map((lot) => (
                <option key={lot.id} value={lot.id}>
                  {products.get(lot.productId)?.name} · {lot.lotCode ?? 'Sem lote'} · {lot.quantity}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="transform-target">Produto resultante</Label>
            <select
              id="transform-target"
              className="block w-full rounded-md border bg-background p-2"
              required
              value={targetId}
              onChange={(event) => setTarget(event.target.value)}
            >
              <option value="">Selecione</option>
              {data.products
                .filter((product) => product.id !== origin?.productId)
                .map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name} · {product.sku}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <Label htmlFor="transform-input">
              Quantidade consumida {origin && products.get(origin.productId)?.unit}
            </Label>
            <Input
              id="transform-input"
              name="input"
              type="number"
              min="0.001"
              step="0.001"
              max={origin?.quantity}
              required
            />
          </div>
          <div>
            <Label htmlFor="transform-output">Quantidade produzida {target?.unit}</Label>
            <Input
              id="transform-output"
              name="output"
              type="number"
              min="0.001"
              step="0.001"
              required
            />
          </div>
          <div>
            <Label htmlFor="transform-reason">Motivo ou rendimento conferido</Label>
            <Input id="transform-reason" name="reason" maxLength={250} required />
          </div>
          <Button type="submit" className="self-end" disabled={busy || !origin || !target}>
            Registrar transformação
          </Button>
          <p className="text-sm text-muted-foreground md:col-span-2">
            A saída e a entrada são registradas juntas. O novo lote mantém a validade do insumo.
          </p>
        </form>
      )}
      {message && <p role="status">{message}</p>}
      <ul className="divide-y rounded-xl border">
        {rows.length === 0 && (
          <li className="p-3 text-sm text-muted-foreground">Nenhuma transformação registrada.</li>
        )}
        {rows.map((row) => (
          <li key={row.number} className="p-3">
            <strong>
              #{row.number} · {row.lotCode}
            </strong>
            <p>
              {row.source} ({row.inputQuantity} {row.inputUnit}) → {row.target} (
              {row.outputQuantity} {row.outputUnit})
            </p>
            <p className="text-sm text-muted-foreground">{row.reason}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
