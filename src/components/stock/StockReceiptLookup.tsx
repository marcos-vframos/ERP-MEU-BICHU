import { useState, type FormEvent } from 'react'
import { Printer, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { loadStockReceipt, type StockReceipt } from '@/services/stock/stockApi'

export function StockReceiptLookup({
  unitId,
  timezone,
  initial,
}: {
  unitId: string
  timezone: string
  initial: StockReceipt | null
}) {
  const [query, setQuery] = useState(initial?.number ?? '')
  const [receipt, setReceipt] = useState(initial)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const reference = query.trim()
    if (
      !/^\d{1,18}$/.test(reference) &&
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(reference)
    ) {
      setNotice('Informe o número ou o identificador completo da baixa.')
      return
    }
    setBusy(true)
    setReceipt(null)
    setNotice('')
    try {
      const result = await loadStockReceipt(unitId, reference)
      setReceipt(result)
      if (!result) setNotice('Nenhuma baixa encontrada com este número nesta filial.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Consulta indisponível.')
    } finally {
      setBusy(false)
    }
  }
  const details = receipt && [
    ['Filial', receipt.branch],
    ['Produto', receipt.product],
    ['SKU', receipt.sku],
    ['Lote físico de origem', receipt.lotCode ?? 'Sem identificação'],
    [
      'Validade do produto',
      receipt.expiresOn?.split('-').reverse().join('/') ?? 'Sem validade informada',
    ],
    ['Quantidade baixada', receipt.quantity.toLocaleString('pt-BR') + ' ' + receipt.unit],
    ['Motivo e ocorrência', receipt.reason],
    [
      'Registrada em',
      new Intl.DateTimeFormat('pt-BR', {
        timeZone: timezone,
        dateStyle: 'short',
        timeStyle: 'short',
      }).format(new Date(receipt.createdAt)),
    ],
  ]
  function print() {
    if (!receipt || !details) return
    const popup = window.open('', '_blank')
    if (!popup) {
      setNotice('Permita pop-ups para imprimir o comprovante.')
      return
    }
    popup.opener = null
    const doc = popup.document
    doc.title = 'Comprovante de baixa ' + receipt.number
    const heading = doc.createElement('h1')
    heading.textContent = 'Comprovante de baixa nº ' + receipt.number
    const list = doc.createElement('dl')
    for (const [label, value] of details) {
      const term = doc.createElement('dt')
      term.textContent = label
      const description = doc.createElement('dd')
      description.textContent = value
      list.append(term, description)
    }
    doc.body.append(heading, list)
    popup.focus()
    popup.print()
  }
  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold">Consulta de lote e troca</h3>
        <p className="text-sm text-muted-foreground">
          Informe o número emitido no registro da baixa para consultar e imprimir seu comprovante.
        </p>
      </div>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => void lookup(event)}>
        <div className="space-y-1.5">
          <Label htmlFor="stock-receipt-number">Número ou identificador da baixa</Label>
          <Input
            id="stock-receipt-number"
            maxLength={36}
            required
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <Button type="submit" disabled={busy || !query.trim()}>
          <Search className="mr-2 size-4" />
          Consultar
        </Button>
      </form>
      {busy && <p role="status">Consultando registro…</p>}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {receipt && details && (
        <article className="space-y-4 rounded-xl border border-border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-semibold">Comprovante de baixa nº {receipt.number}</h4>
            <Button variant="outline" onClick={print}>
              <Printer className="mr-2 size-4" />
              Imprimir
            </Button>
          </div>
          <dl className="grid gap-4 sm:grid-cols-2">
            {details.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="break-words">{value}</dd>
              </div>
            ))}
          </dl>
        </article>
      )}
    </section>
  )
}
