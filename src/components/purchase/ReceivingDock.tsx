import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  localFiscalDocuments,
  receivingCommand,
  receivingList,
  type LocalFiscalDocument,
  type ReceivingSlot,
  type PurchaseOrderData,
  type PurchaseWorkspaceData,
} from '@/services/purchase/purchaseApi'

const label = {
  booked: 'Agendado',
  unloading: 'Em descarga',
  checked: 'Conferido',
  cancelled: 'Cancelado',
}
const active = (order: PurchaseOrderData) =>
  order.status === 'approved' || order.status === 'partially_received'

export function ReceivingDock({
  unitId,
  timezone,
  data,
  canReceive,
  openReceipt,
}: {
  unitId: string
  timezone: string
  data: PurchaseWorkspaceData
  canReceive: boolean
  openReceipt: (order: PurchaseOrderData) => void
}) {
  const [slots, setSlots] = useState<ReceivingSlot[]>([])
  const [focus, setFocus] = useState('')
  const [fiscal, setFiscal] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const guard = useRef(false)
  const intent = useRef<{ signature: string; id: string } | null>(null)
  useEffect(() => {
    let current = true
    void receivingList(unitId)
      .then((items) => {
        if (current) setSlots(items)
      })
      .catch((error: unknown) => {
        if (current) setMessage(error instanceof Error ? error.message : 'Agenda indisponível.')
      })
    return () => {
      current = false
    }
  }, [unitId])
  const suppliers = new Map(data.suppliers.map((supplier) => [supplier.id, supplier.name]))
  const dateFormat = new Intl.DateTimeFormat('pt-BR', {
    timeZone: timezone,
    dateStyle: 'short',
    timeStyle: 'short',
  })
  async function execute(
    action: 'book' | 'unload' | 'finish' | 'cancel',
    payload: Record<string, unknown>,
  ) {
    if (!canReceive || guard.current) return
    guard.current = true
    setBusy(true)
    setMessage('')
    try {
      const slot = await receivingCommand(unitId, action, payload)
      setSlots((old) =>
        [slot, ...old.filter((item) => item.id !== slot.id)].sort((a, b) =>
          b.start_at.localeCompare(a.start_at),
        ),
      )
      setMessage('Recebimento atualizado.')
      setFocus('')
      setFiscal('')
      if (action === 'book') intent.current = null
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Operação não confirmada.')
    } finally {
      guard.current = false
      setBusy(false)
    }
  }
  return (
    <section className="space-y-4">
      <h3 className="text-lg font-semibold">Agenda de recebimento e descarga</h3>
      {canReceive && (
        <form
          className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault()
            const fields = new FormData(event.currentTarget)
            const payload = {
              orderId: String(fields.get('order') ?? ''),
              startAt: String(fields.get('start') ?? ''),
              minutes: Number(fields.get('minutes')),
              dock: String(fields.get('dock') ?? '').trim(),
              notes: String(fields.get('notes') ?? '').trim(),
            }
            const signature = JSON.stringify(payload)
            if (intent.current?.signature !== signature)
              intent.current = { signature, id: crypto.randomUUID() }
            void execute('book', { ...payload, id: intent.current.id })
          }}
        >
          <div>
            <Label htmlFor="dock-order">Pedido aprovado</Label>
            <select
              id="dock-order"
              name="order"
              required
              defaultValue=""
              className="block w-full rounded-md border bg-background p-2"
            >
              <option value="">Selecione</option>
              {data.orders.filter(active).map((order) => (
                <option key={order.id} value={order.id}>
                  {order.id.slice(0, 8)} · {suppliers.get(order.supplierId)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="dock-start">Horário local da filial</Label>
            <Input id="dock-start" type="datetime-local" name="start" required />
          </div>
          <div>
            <Label htmlFor="dock-id">Doca ou área de recebimento</Label>
            <Input id="dock-id" name="dock" defaultValue="Doca 1" maxLength={40} required />
          </div>
          <div>
            <Label htmlFor="dock-minutes">Duração em minutos</Label>
            <Input
              id="dock-minutes"
              name="minutes"
              type="number"
              min={15}
              max={240}
              defaultValue={45}
              required
            />
          </div>
          <div>
            <Label htmlFor="dock-notes">Observação</Label>
            <Input id="dock-notes" name="notes" maxLength={300} />
          </div>
          <Button type="submit" className="self-end" disabled={busy}>
            Agendar recebimento
          </Button>
        </form>
      )}
      {message && <p role="status">{message}</p>}
      {slots.length === 0 && (
        <p className="text-sm text-muted-foreground">Nenhuma descarga programada nesta filial.</p>
      )}
      <ul className="space-y-2">
        {slots.map((slot) => {
          const order = data.orders.find((item) => item.id === slot.order_id)
          return (
            <li key={slot.id} className="space-y-2 rounded-xl border p-3">
              <strong>
                {dateFormat.format(new Date(slot.start_at))} · {slot.dock} · {label[slot.state]}
              </strong>
              <p className="text-sm text-muted-foreground">
                Pedido {slot.order_id.slice(0, 8)}
                {order ? ' · ' + (suppliers.get(order.supplierId) ?? '') : ''} · {slot.minutes} min
                {slot.notes ? ' · ' + slot.notes : ''}
              </p>
              {slot.fiscal_reference && (
                <p className="break-all text-sm">Referência fiscal {slot.fiscal_reference}</p>
              )}
              {canReceive && (
                <div className="flex flex-wrap gap-2">
                  {slot.state === 'booked' && (
                    <>
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => void execute('unload', { id: slot.id })}
                      >
                        Iniciar descarga
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void execute('cancel', { id: slot.id })}
                      >
                        Cancelar
                      </Button>
                    </>
                  )}
                  {slot.state === 'unloading' && (
                    <>
                      {order && active(order) && (
                        <Button size="sm" disabled={busy} onClick={() => openReceipt(order)}>
                          Registrar recebimento
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => {
                          setFocus(slot.id)
                          setFiscal('')
                        }}
                      >
                        Concluir conferência
                      </Button>
                    </>
                  )}
                </div>
              )}
              {focus === slot.id && (
                <form
                  className="flex flex-wrap items-end gap-2"
                  onSubmit={(event) => {
                    event.preventDefault()
                    void execute('finish', { id: slot.id, fiscalReference: fiscal.trim() })
                  }}
                >
                  <div>
                    <Label htmlFor="dock-fiscal">Número ou chave já emitida (opcional)</Label>
                    <Input
                      id="dock-fiscal"
                      value={fiscal}
                      maxLength={44}
                      inputMode="numeric"
                      pattern="[0-9]{1,44}"
                      onChange={(event) => setFiscal(event.target.value)}
                    />
                  </div>
                  <Button type="submit" disabled={busy}>
                    Concluir
                  </Button>
                </form>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function FiscalLookup({ unitId, timezone }: { unitId: string; timezone: string }) {
  const [reference, setReference] = useState('')
  const [results, setResults] = useState<LocalFiscalDocument[]>()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const dateFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: timezone, dateStyle: 'short' })
  return (
    <section className="space-y-3">
      <h3 className="text-lg font-semibold">Referências fiscais da filial</h3>
      <p className="text-sm text-muted-foreground">
        Busca de referências vinculadas a vendas ou a recebimentos conferidos no ERP.
      </p>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (busy || !/^\d{1,44}$/.test(reference)) return
          setBusy(true)
          setMessage('')
          setResults(undefined)
          void localFiscalDocuments(unitId, reference)
            .then(setResults)
            .catch((error: unknown) =>
              setMessage(error instanceof Error ? error.message : 'Consulta indisponível.'),
            )
            .finally(() => setBusy(false))
        }}
      >
        <div>
          <Label htmlFor="fiscal-lookup">Número ou chave</Label>
          <Input
            id="fiscal-lookup"
            value={reference}
            maxLength={44}
            inputMode="numeric"
            pattern="[0-9]{1,44}"
            required
            onChange={(event) => setReference(event.target.value)}
          />
        </div>
        <Button type="submit" disabled={busy}>
          Buscar referência
        </Button>
      </form>
      {message && <p role="alert">{message}</p>}
      {results?.length === 0 && <p>Nenhuma referência encontrada.</p>}
      {results?.map((doc) => (
        <div key={doc.direction + doc.source_id + doc.recorded_at} className="rounded border p-3">
          <strong className="break-all">{doc.reference}</strong>
          <p>
            {doc.direction === 'venda'
              ? 'Cupom registrado no PDV'
              : 'Documento vinculado a recebimento'}{' '}
            · {dateFormat.format(new Date(doc.recorded_at))} · {doc.source_id.slice(0, 8)}
          </p>
        </div>
      ))}
    </section>
  )
}
