import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  issueExchange,
  registerFiscalReceipt,
  searchExchangeSales,
  type ExchangeFilters,
  type ExchangeResult,
  type ExchangeSale,
} from '@/services/pdv/posApi'

const money = (cents: number) =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Não foi possível confirmar a operação.'

export function ExchangeDesk({
  unitId,
  onIssued,
  onBusyChange,
}: {
  unitId: string
  onIssued: () => void
  onBusyChange?: (busy: boolean) => void
}) {
  const [fiscal, setFiscal] = useState('')
  const [date, setDate] = useState('')
  const [cpf, setCpf] = useState('')
  const [paid, setPaid] = useState('')
  const [usedFilters, setUsedFilters] = useState<ExchangeFilters>()
  const [sales, setSales] = useState<ExchangeSale[] | null>(null)
  const [saleId, setSale] = useState('')
  const [lineNo, setLine] = useState<number>()
  const [quantity, setQuantity] = useState('1')
  const [reason, setReason] = useState('')
  const [receipt, setReceipt] = useState('')
  const [error, setError] = useState('')
  const [issued, setIssued] = useState<ExchangeResult>()
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const intent = useRef<{ fingerprint: string; key: string } | null>(null)
  const sale = sales?.find((item) => item.id === saleId)
  const line = sale?.lines.find((item) => item.lineNo === lineNo)

  async function run(action: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    onBusyChange?.(true)
    setError('')
    try {
      await action()
    } catch (cause) {
      setError(errorText(cause))
    } finally {
      lock.current = false
      setBusy(false)
      onBusyChange?.(false)
    }
  }

  function search(event: FormEvent) {
    event.preventDefault()
    const raw = paid.trim()
    const cpfDigits = cpf.replace(/[.-]/g, '')
    if (raw && !/^\d{1,8}([,.]\d{1,2})?$/.test(raw)) {
      setError('Informe o valor pago em reais, com até duas casas decimais.')
      return
    }
    if (cpfDigits && !/^\d{11}$/.test(cpfDigits)) {
      setError('Informe os 11 dígitos do CPF.')
      return
    }
    const filters: ExchangeFilters = {
      ...(fiscal.trim() ? { fiscalReceipt: fiscal.trim() } : {}),
      ...(date ? { date } : {}),
      ...(cpfDigits ? { cpf: cpfDigits } : {}),
      ...(raw ? { paidCents: Math.round(Number(raw.replace(',', '.')) * 100) } : {}),
    }
    if (!Object.keys(filters).length) {
      setError('Informe pelo menos um filtro.')
      return
    }
    void run(async () => {
      const matches = await searchExchangeSales(unitId, filters)
      setUsedFilters(filters)
      setSales(matches)
      setSale('')
      setLine(undefined)
      setIssued(undefined)
    })
  }

  function issue(event: FormEvent) {
    event.preventDefault()
    if (!sale || !line || !usedFilters) return
    const raw = quantity.trim()
    const value = Number(raw.replace(',', '.'))
    if (
      !/^\d{1,8}([,.]\d{1,3})?$/.test(raw) ||
      value <= 0 ||
      value > line.remaining ||
      !reason.trim()
    ) {
      setError('Confira a quantidade disponível e informe o motivo.')
      return
    }
    void run(async () => {
      const fingerprint = JSON.stringify([sale.id, line.lineNo, value, reason.trim()])
      if (intent.current?.fingerprint !== fingerprint)
        intent.current = { fingerprint, key: crypto.randomUUID() }
      const result = await issueExchange(
        unitId,
        sale.id,
        line.lineNo,
        value,
        reason.trim(),
        intent.current.key,
      )
      setIssued(result)
      setLine(undefined)
      setReason('')
      intent.current = null
      onIssued()
      setSales(await searchExchangeSales(unitId, usedFilters))
    })
  }

  return (
    <section className="space-y-5" aria-label="Trocas do PDV">
      <div>
        <h3 className="text-lg font-semibold">Trocas de clientes</h3>
        <p className="text-sm text-muted-foreground">
          Localize a compra, escolha apenas a linha devolvida e emita um vale pelo valor líquido
          proporcional à quantidade. O vale é vinculado ao cliente e à filial e pode ser usado uma
          vez, em uma compra de valor igual ou superior.
        </p>
      </div>
      <form className="grid gap-3 md:grid-cols-4" onSubmit={search}>
        <label htmlFor="exchange-field-0" className="space-y-1 text-sm">
          Número do cupom fiscal
          <Input
            id="exchange-field-0"
            inputMode="numeric"
            maxLength={44}
            value={fiscal}
            disabled={busy}
            onChange={(e) => setFiscal(e.target.value)}
          />
        </label>
        <label htmlFor="exchange-field-1" className="space-y-1 text-sm">
          Data da compra
          <Input
            id="exchange-field-1"
            type="date"
            value={date}
            disabled={busy}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label htmlFor="exchange-field-2" className="space-y-1 text-sm">
          CPF do cliente
          <Input
            id="exchange-field-2"
            inputMode="numeric"
            maxLength={14}
            value={cpf}
            disabled={busy}
            onChange={(e) => setCpf(e.target.value)}
          />
        </label>
        <label htmlFor="exchange-field-3" className="space-y-1 text-sm">
          Valor pago (R$)
          <Input
            id="exchange-field-3"
            inputMode="decimal"
            maxLength={11}
            value={paid}
            disabled={busy}
            onChange={(e) => setPaid(e.target.value)}
          />
        </label>
        <Button type="submit" disabled={busy}>
          Buscar vendas
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {issued && (
        <div role="status" className="space-y-1 rounded-lg border p-4">
          <p className="font-semibold">Vale emitido · {money(issued.amountCents)}</p>
          <p className="text-sm break-all">Código {issued.voucherId}</p>
          <p className="text-sm text-muted-foreground">
            Selecione o cliente em Nova venda para usar o vale. O item devolvido precisa de
            destinação no estoque.
          </p>
        </div>
      )}
      {sales?.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Nenhuma venda corresponde à combinação de filtros.
        </p>
      )}
      {!!sales?.length && (
        <label className="block space-y-1 text-sm">
          Venda
          <select
            className="block w-full rounded-md border bg-background p-2"
            value={saleId}
            disabled={busy}
            onChange={(e) => {
              setSale(e.target.value)
              setLine(undefined)
              setIssued(undefined)
              setReceipt('')
            }}
          >
            <option value="">Selecione a venda</option>
            {sales.map((item) => (
              <option key={item.id} value={item.id}>
                {item.date.split('-').reverse().join('/')} · {item.customer} ·{' '}
                {money(item.paidCents)} ·{' '}
                {item.fiscalReceipt ? 'Cupom ' + item.fiscalReceipt : item.reference}
              </option>
            ))}
          </select>
        </label>
      )}
      {sale && !sale.fiscalReceipt && (
        <div className="flex flex-wrap items-end gap-2 rounded-lg border p-3">
          <label htmlFor="exchange-field-4" className="space-y-1 text-sm">
            Vincular número do cupom já emitido
            <Input
              id="exchange-field-4"
              inputMode="numeric"
              maxLength={44}
              value={receipt}
              disabled={busy}
              onChange={(e) => setReceipt(e.target.value)}
            />
          </label>
          <Button
            type="button"
            variant="outline"
            disabled={busy || !/^\d{1,44}$/.test(receipt)}
            onClick={() =>
              void run(async () => {
                await registerFiscalReceipt(unitId, sale.id, receipt)
                setSales(
                  (current) =>
                    current?.map((item) =>
                      item.id === sale.id ? { ...item, fiscalReceipt: receipt } : item,
                    ) ?? null,
                )
                setReceipt('')
              })
            }
          >
            Vincular cupom
          </Button>
        </div>
      )}
      {sale && (
        <form className="space-y-3 rounded-lg border p-4" onSubmit={issue}>
          <h4 className="font-semibold">Item devolvido</h4>
          {sale.lines.map((item) => (
            <label
              key={item.lineNo}
              className="flex flex-wrap items-center gap-2 border-b pb-2 text-sm"
            >
              <input
                type="radio"
                name="exchange-line"
                disabled={busy || item.remaining <= 0}
                checked={lineNo === item.lineNo}
                onChange={() => {
                  setLine(item.lineNo)
                  setQuantity(String(Math.min(item.remaining, 1)))
                  setIssued(undefined)
                }}
              />
              <span className="flex-1">{item.name}</span>
              <span>
                {money(item.grossCents)} bruto · saldo para troca {item.remaining} de{' '}
                {item.quantity}
              </span>
            </label>
          ))}
          <div className="grid gap-2 sm:grid-cols-[1fr_3fr]">
            <label htmlFor="exchange-field-5" className="space-y-1 text-sm">
              Quantidade
              <Input
                id="exchange-field-5"
                inputMode="decimal"
                value={quantity}
                disabled={busy || !line}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </label>
            <label htmlFor="exchange-field-6" className="space-y-1 text-sm">
              Motivo
              <Input
                id="exchange-field-6"
                value={reason}
                maxLength={300}
                disabled={busy || !line}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          </div>
          <p className="text-xs text-muted-foreground">
            O valor final é calculado no servidor, considerando os descontos e o cashback
            registrados na compra.
          </p>
          <Button disabled={busy || !line || !reason.trim()} type="submit">
            Registrar troca e gerar vale
          </Button>
        </form>
      )}
    </section>
  )
}
