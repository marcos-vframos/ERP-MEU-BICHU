import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  stockExchangeBatch,
  type StockExchangeBatch,
  type StockWorkspaceData,
} from '@/services/stock/stockApi'

export function StockExchangeBatches({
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
  const [selected, setSelected] = useState<string[]>([])
  const [number, setNumber] = useState('')
  const [batch, setBatch] = useState<StockExchangeBatch | null>(null)
  const [reason, setReason] = useState('')
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const lock = useRef(false)
  const intent = useRef<{ signature: string; key: string } | null>(null)
  const eligible = data.movements.filter(
    (movement) =>
      movement.kind === 'stock.out' &&
      !movement.reason.startsWith('Transferência nº ') &&
      ['loss', 'damage', 'expired', 'adjustment'].includes(movement.purpose ?? ''),
  )
  const products = new Map(data.products.map((product) => [product.id, product]))
  const lots = new Map(data.lots.map((lot) => [lot.id, lot]))
  async function run(action: 'find' | 'record' | 'reverse', payload: Record<string, unknown>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setMessage('')
    try {
      const result = await stockExchangeBatch(unitId, action, payload)
      setBatch(result)
      setChecked(false)
      setReason('')
      if (!result) setMessage('Lote não encontrado nesta filial.')
      else {
        setNumber(result.number)
        if (action === 'record') {
          setSelected([])
          intent.current = null
        } else if (action === 'reverse') reload()
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Falha ao executar a operação.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  function record() {
    const ids = selected.filter((id) => eligible.some((movement) => movement.id === id)).sort()
    if (!ids.length) return
    const signature = ids.join(',')
    if (intent.current?.signature !== signature)
      intent.current = { signature, key: crypto.randomUUID() }
    void run('record', { movementIds: ids, commandId: intent.current.key })
  }
  function print() {
    if (!batch) return
    const popup = window.open('', '_blank')
    if (!popup) {
      setMessage('Permita pop-ups para imprimir.')
      return
    }
    popup.opener = null
    const heading = popup.document.createElement('h1')
    heading.textContent =
      'Lote de troca nº ' + batch.number + (batch.reversedAt ? ' · Estornado' : '')
    const list = popup.document.createElement('ul')
    for (const item of batch.lines) {
      const line = popup.document.createElement('li')
      line.textContent = [
        item.branch,
        item.product,
        item.sku,
        item.lotCode,
        item.expiresOn,
        item.quantity + ' ' + item.unit,
        item.reason,
      ]
        .filter(Boolean)
        .join(' · ')
      list.append(line)
    }
    popup.document.body.append(heading, list)
    popup.focus()
    popup.print()
  }
  return (
    <section className="space-y-5" aria-label="Lotes agrupados de troca">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void run('find', { number })
        }}
      >
        <div className="space-y-1">
          <Label htmlFor="batch-number">Número do lote agrupado</Label>
          <Input
            id="batch-number"
            inputMode="numeric"
            maxLength={18}
            value={number}
            onChange={(event) => setNumber(event.target.value)}
          />
        </div>
        <Button type="submit" variant="outline" disabled={busy || !/^\d{1,18}$/.test(number)}>
          Consultar
        </Button>
      </form>
      {message && <p role="status">{message}</p>}
      {batch && (
        <article className="space-y-3 rounded-xl border p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold">
              Lote nº {batch.number}
              {batch.reversedAt ? ' · Estornado' : ''}
            </h3>
            <Button type="button" variant="outline" onClick={print}>
              Imprimir lote
            </Button>
          </div>
          <ul className="divide-y">
            {batch.lines.map((item) => (
              <li key={item.number} className="py-2">
                <strong>{item.product}</strong> · {item.quantity} {item.unit}
                <p className="text-sm text-muted-foreground">
                  {item.sku} · {item.lotCode ?? 'Lote físico sem código'} · {item.reason}
                </p>
              </li>
            ))}
          </ul>
          {batch.reversalReason && <p>Motivo do estorno: {batch.reversalReason}</p>}
          {canWrite && !batch.reversedAt && (
            <form
              className="space-y-2"
              onSubmit={(event) => {
                event.preventDefault()
                void run('reverse', {
                  number: batch.number,
                  reason: reason.trim(),
                  physicallyVerified: checked,
                })
              }}
            >
              <Label htmlFor="batch-reason">Motivo do estorno</Label>
              <Input
                id="batch-reason"
                value={reason}
                maxLength={300}
                onChange={(event) => setReason(event.target.value)}
              />
              <label htmlFor="batch-verified" className="flex items-start gap-2">
                <input
                  id="batch-verified"
                  type="checkbox"
                  checked={checked}
                  onChange={(event) => setChecked(event.target.checked)}
                />
                Conferi a presença física e o estado dos itens para devolução ao saldo.
              </label>
              <Button
                type="submit"
                variant="destructive"
                disabled={busy || !checked || !reason.trim()}
              >
                Estornar lote
              </Button>
            </form>
          )}
        </article>
      )}
      {canWrite && (
        <div className="space-y-2">
          <h3 className="font-semibold">Agrupar baixas já registradas</h3>
          <p className="text-sm text-muted-foreground">
            Selecione baixas recentes por perda, avaria, vencimento ou ajuste. O agrupamento mantém
            o saldo atual.
          </p>
          <ul className="max-h-72 space-y-1 overflow-auto rounded-lg border p-2">
            {eligible.map((movement) => (
              <li key={movement.id}>
                <label
                  htmlFor={'batch-move-' + movement.id}
                  className="flex items-start gap-2 rounded p-2 hover:bg-muted"
                >
                  <input
                    id={'batch-move-' + movement.id}
                    type="checkbox"
                    checked={selected.includes(movement.id)}
                    disabled={busy || (selected.length >= 40 && !selected.includes(movement.id))}
                    onChange={(event) =>
                      setSelected((items) =>
                        event.target.checked
                          ? [...items, movement.id]
                          : items.filter((id) => id !== movement.id),
                      )
                    }
                  />
                  <span>
                    {products.get(movement.productId)?.name ?? movement.productId} ·{' '}
                    {Math.abs(movement.quantity)}
                    <span className="block text-sm text-muted-foreground">
                      {lots.get(movement.lotId)?.lotCode ?? 'Sem código de lote'} ·{' '}
                      {movement.reason}
                    </span>
                  </span>
                </label>
              </li>
            ))}
            {!eligible.length && (
              <li className="p-2 text-sm text-muted-foreground">
                Não há baixas recentes elegíveis.
              </li>
            )}
          </ul>
          <Button type="button" disabled={busy || !selected.length} onClick={record}>
            Gerar lote ({selected.length})
          </Button>
        </div>
      )}
    </section>
  )
}
