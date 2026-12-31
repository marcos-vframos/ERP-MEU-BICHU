import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { loadAuthorizedUnits, type HomologUnit } from '@/services/agenda/homologCatalog'
import {
  listStockTransfers,
  recordStockTransfer,
  type StockTransfer,
  type StockWorkspaceData,
} from '@/services/stock/stockApi'

export function StockTransfers({
  unitId,
  actorId,
  data,
  canWrite,
  reload,
}: {
  unitId: string
  actorId: string
  data: StockWorkspaceData
  canWrite: boolean
  reload: () => void
}) {
  const [units, setUnits] = useState<HomologUnit[]>([])
  const [records, setRecords] = useState<StockTransfer[]>([])
  const [query, setQuery] = useState('')
  const [unit, setUnit] = useState('')
  const [lotId, setLotId] = useState('')
  const [qty, setQty] = useState('')
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const intent = useRef<{ signature: string; key: string } | null>(null)
  useEffect(() => {
    let active = true
    void Promise.all([loadAuthorizedUnits(actorId), listStockTransfers(unitId)])
      .then(([allUnits, transfers]) => {
        if (!active) return
        const current = allUnits.find((item) => item.id === unitId)
        setUnits(
          allUnits.filter(
            (item) => current && item.id !== unitId && item.companyId === current.companyId,
          ),
        )
        setRecords(transfers)
      })
      .catch((error: unknown) => {
        if (active)
          setMessage(error instanceof Error ? error.message : 'Transferências indisponíveis.')
      })
    return () => {
      active = false
    }
  }, [unitId, actorId])
  const products = new Map(data.products.map((product) => [product.id, product]))
  const choices = data.lots.filter((item) => {
    if (item.quantity <= 0 || (item.expiresOn !== null && item.expiresOn <= data.asOf)) return false
    const product = products.get(item.productId)
    const haystack = [product?.name, product?.sku, item.lotCode].join(' ').toLowerCase()
    return item.id === lotId || haystack.includes(query.trim().toLowerCase())
  })
  const lot = choices.find((item) => item.id === lotId)
  const amount = Number(qty.replace(',', '.'))
  const valid = Boolean(
    unit &&
    lot &&
    /^\d+(?:[.,]\d{1,3})?$/.test(qty) &&
    amount > 0 &&
    amount <= lot.quantity &&
    reason.trim(),
  )
  async function transfer() {
    if (!valid || lock.current || !canWrite) return
    const input = { destinationUnitId: unit, lotId, quantity: amount, reason: reason.trim() }
    const signature = JSON.stringify(input)
    if (intent.current?.signature !== signature)
      intent.current = { signature, key: crypto.randomUUID() }
    lock.current = true
    setBusy(true)
    setMessage('')
    try {
      const result = await recordStockTransfer(unitId, { ...input, commandId: intent.current.key })
      setRecords((old) =>
        [result, ...old.filter((item) => item.number !== result.number)].slice(0, 50),
      )
      setQty('')
      setReason('')
      intent.current = null
      setMessage('Transferência nº ' + result.number + ' registrada.')
      reload()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Transferência não confirmada.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return (
    <section className="space-y-4" aria-label="Transferências entre filiais">
      {canWrite && units.length > 0 && (
        <form
          className="grid gap-3 rounded-xl border p-4 md:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault()
            void transfer()
          }}
        >
          <div className="space-y-1">
            <Label htmlFor="transfer-destination">Filial de destino</Label>
            <select
              className="block w-full rounded-md border bg-background p-2"
              id="transfer-destination"
              value={unit}
              disabled={busy}
              onChange={(event) => setUnit(event.target.value)}
            >
              <option value="">Escolha a filial</option>
              {units.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="transfer-search">Buscar por produto, SKU ou lote</Label>
            <Input
              id="transfer-search"
              value={query}
              disabled={busy}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="transfer-lot">Lote de origem</Label>
            <select
              className="block w-full rounded-md border bg-background p-2"
              id="transfer-lot"
              value={lotId}
              disabled={busy}
              onChange={(event) => setLotId(event.target.value)}
            >
              <option value="">Escolha o lote</option>
              {choices.map((item) => (
                <option key={item.id} value={item.id}>
                  {products.get(item.productId)?.name} · {item.lotCode ?? 'Sem código'} · saldo{' '}
                  {item.quantity}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="transfer-quantity">Quantidade</Label>
            <Input
              id="transfer-quantity"
              inputMode="decimal"
              value={qty}
              disabled={busy}
              onChange={(event) => setQty(event.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="transfer-reason">Motivo</Label>
            <Input
              id="transfer-reason"
              maxLength={250}
              value={reason}
              disabled={busy}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
          <div className="flex flex-col items-start justify-end gap-1">
            <Button type="submit" disabled={!valid || busy}>
              Transferir saldo
            </Button>
            <p className="text-sm text-muted-foreground">
              O destino precisa ter o mesmo SKU e unidade de medida.
            </p>
          </div>
        </form>
      )}
      {message && <p role="status">{message}</p>}
      <h3 className="font-semibold">Transferências recentes da filial</h3>
      <ul className="divide-y rounded-xl border">
        {!records.length && (
          <li className="p-3 text-sm text-muted-foreground">Nenhuma transferência registrada.</li>
        )}
        {records.map((item) => (
          <li key={item.number} className="p-3">
            <strong>
              #{item.number} · {item.name} · {item.quantity} {item.unit}
            </strong>
            <p className="text-sm text-muted-foreground">
              {item.source} → {item.destination} · {item.sku} · {item.reason}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}
