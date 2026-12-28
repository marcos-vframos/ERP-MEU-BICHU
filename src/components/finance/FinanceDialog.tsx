import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import type { Title, Movement, Receipt, Command } from '@/services/finance/financeApi'

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const money = (v: number) => brl.format(v / 100)
export const day = (s: string) => s.split('-').reverse().join('/')
export const methods = {
  pix: 'Pix',
  cash: 'Dinheiro',
  card: 'Cartão',
  transfer: 'Transferência',
  other: 'Outro',
}
export const selectClass =
  'h-10 min-w-0 w-full rounded-md border border-input bg-background px-3 text-sm'
export const ratio = (n: number, d: number) =>
  d
    ? (n / d).toLocaleString('pt-BR', {
        style: 'percent',
        minimumFractionDigits: 1,
        maximumFractionDigits: 2,
      })
    : 'sem base percentual'
export type Draft =
  | { action: 'title.create' }
  | { action: 'title.cancel' | 'title.settle'; title: Title }
  | { action: 'settlement.reverse'; movement: Movement }
  | { action: 'cost.record'; receipt: Receipt }
const names = {
  'title.create': [
    'Nova conta',
    'Informe uma referência única nesta unidade. Criar a conta não movimenta o caixa.',
    'Salvar conta',
  ],
  'title.cancel': [
    'Cancelar conta',
    'O histórico será preservado. Esta ação encerra a cobrança.',
    'Confirmar cancelamento',
  ],
  'title.settle': [
    'Registrar baixa',
    'Registre apenas pagamentos já realizados. Nenhum dinheiro será transferido.',
    'Confirmar baixa',
  ],
  'settlement.reverse': [
    'Estornar baixa',
    'O movimento inverso será registrado hoje e o saldo da conta será reaberto.',
    'Confirmar estorno',
  ],
  'cost.record': [
    'Custos do comprovante',
    'A revisão fica no histórico e não gera movimentação de caixa.',
    'Salvar custos',
  ],
}
function cents(s: string) {
  if (!/^\d{1,8}([.,]\d{1,2})?$/.test(s.trim())) return null
  const [whole, fraction = ''] = s.trim().split(/[.,]/)
  const v = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return v <= 1_000_000_000 ? v : null
}
const format = (v: number | null) => (v == null ? '' : (v / 100).toFixed(2).replace('.', ','))
type Props = {
  draft: Draft
  today: string
  busy: boolean
  pending: Command | null
  error: string
  close: () => void
  send: (c: Command) => void
  check: () => void
  abandon: () => void
}
export function FinanceDialog({
  draft,
  today,
  busy,
  pending,
  error,
  close,
  send,
  check,
  abandon,
}: Props) {
  const [wrong, setWrong] = useState('')
  const receipt = 'receipt' in draft ? draft.receipt : null
  const [direct, setDirect] = useState(format(receipt?.directCents))
  const [other, setOther] = useState(format(receipt?.otherCents))
  const directCents = cents(direct),
    otherCents = cents(other)
  const action = draft.action,
    create = action === 'title.create',
    settle = action === 'title.settle',
    locked = busy || !!pending
  const [label, description, confirm] = names[action]
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (pending) {
      send(pending)
      return
    }
    const form = new FormData(event.currentTarget)
    const get = (name: string) => String(form.get(name) ?? '').trim()
    const reason = get('reason'),
      reference = get('reference'),
      amountCents = cents(get('amount'))
    const payload: Command['payload'] = {}
    if (create || settle) {
      if (!reference || !amountCents)
        return setWrong(
          'Informe a referência e um valor positivo de até R$ 10 milhões com até duas casas decimais.',
        )
      Object.assign(payload, { reference, amountCents })
      if (create) {
        if (!get('description') || !get('counterparty'))
          return setWrong('Preencha a descrição e o fornecedor ou cliente.')
        Object.assign(payload, {
          description: get('description'),
          counterparty: get('counterparty'),
          direction: get('direction'),
          dueDate: get('date'),
        })
      } else {
        if (amountCents > draft.title.openCents)
          return setWrong('A baixa não pode exceder o saldo.')
        Object.assign(payload, {
          titleId: draft.title.id,
          paidOn: get('date'),
          method: get('method'),
        })
      }
    } else {
      if (!reason) return setWrong('Informe o motivo.')
      payload.reason = reason
      if (action === 'cost.record') {
        if (directCents === null || otherCents === null)
          return setWrong(
            'Preencha ambos os custos de zero a R$ 10 milhões, com até duas casas decimais.',
          )
        Object.assign(payload, {
          purchaseId: receipt.id,
          expectedRevision: receipt.revision,
          directCents,
          otherCents,
        })
      } else if (action === 'title.cancel') payload.titleId = draft.title.id
      else if ('movement' in draft) payload.settlementId = draft.movement.id
    }
    setWrong('')
    send({ action, payload, key: crypto.randomUUID() })
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !locked) close()
      }}
    >
      <DialogContent
        className={
          'max-h-[90dvh] w-[calc(100%-1.5rem)] grid-cols-1 rounded-2xl [overflow-wrap:anywhere] ' +
          (locked ? '[&>button]:hidden' : '')
        }
      >
        <DialogHeader className="min-w-0 pr-5">
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {'title' in draft && (
          <p className="text-sm">
            {draft.title.description} · {draft.title.counterparty} · {draft.title.reference}
            <br />
            {draft.title.direction === 'payable' ? 'A pagar' : 'A receber'}{' '}
            <strong>{money(draft.title.openCents)}</strong>
          </p>
        )}
        {'movement' in draft && (
          <p className="text-sm">
            {draft.movement.description} · {draft.movement.reference} · {day(draft.movement.paidOn)}
            <br />
            {draft.movement.direction === 'in' ? 'Entrada' : 'Saída'}{' '}
            <strong>{money(draft.movement.amountCents)}</strong>
          </p>
        )}
        {receipt && (
          <p>
            {receipt.reference} · Pago {money(receipt.paidCents)}
          </p>
        )}
        <form onSubmit={submit} className="min-w-0 space-y-4">
          <fieldset
            disabled={locked}
            className="min-w-0 space-y-3 text-sm [&>label]:block [&>label]:space-y-1"
          >
            {create && (
              <>
                <label htmlFor="fin-type">
                  Tipo de conta
                  <select className={selectClass} id="fin-type" name="direction">
                    <option value="payable">A pagar</option>
                    <option value="receivable">A receber</option>
                  </select>
                </label>
                <label htmlFor="fin-desc">
                  Descrição
                  <Input id="fin-desc" name="description" maxLength={200} required />
                </label>
                <label htmlFor="fin-name">
                  Fornecedor ou cliente
                  <Input id="fin-name" name="counterparty" maxLength={200} required />
                </label>
              </>
            )}
            {(create || settle) && (
              <>
                <label htmlFor="fin-ref">
                  {create ? 'Referência da conta' : 'Referência da baixa'}
                  <Input id="fin-ref" name="reference" maxLength={120} required />
                </label>
                <label htmlFor="fin-date">
                  {create ? 'Vencimento' : 'Data da baixa'}
                  <Input
                    className="min-w-0 dark:[color-scheme:dark]"
                    type="date"
                    id="fin-date"
                    name="date"
                    max={settle ? today : undefined}
                    defaultValue={today}
                    required
                  />
                </label>
                <label htmlFor="fin-value">
                  {create ? 'Valor (R$)' : 'Valor da baixa (R$)'}
                  <Input
                    id="fin-value"
                    name="amount"
                    placeholder="0,00"
                    inputMode="decimal"
                    defaultValue={settle ? format(draft.title.openCents) : ''}
                    required
                  />
                </label>
              </>
            )}
            {settle && (
              <label htmlFor="fin-method">
                Forma de pagamento
                <select id="fin-method" name="method" className={selectClass}>
                  {Object.entries(methods).map(([key, v]) => (
                    <option key={key} value={key}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {receipt && (
              <>
                <label htmlFor="finance-cost-direct">
                  Custo dos produtos e serviços (R$)
                  <Input
                    id="finance-cost-direct"
                    inputMode="decimal"
                    value={direct}
                    onChange={(e) => setDirect(e.target.value)}
                    required
                  />
                </label>
                <label htmlFor="finance-cost-other">
                  Tributos, taxas e outros custos (R$)
                  <Input
                    id="finance-cost-other"
                    inputMode="decimal"
                    value={other}
                    onChange={(e) => setOther(e.target.value)}
                    required
                  />
                </label>
                {directCents !== null && otherCents !== null && (
                  <p>
                    Resultado previsto{' '}
                    <strong>{money(receipt.paidCents - directCents - otherCents)}</strong>
                  </p>
                )}
              </>
            )}
            {!create && !settle && (
              <label htmlFor="fin-reason">
                {receipt ? 'Referência ou motivo da revisão' : 'Justificativa'}
                <Input id="fin-reason" name="reason" maxLength={receipt ? 300 : 500} required />
              </label>
            )}
          </fieldset>
          {(wrong || error) && (
            <p role="alert" className="text-sm text-destructive">
              {wrong || error}
            </p>
          )}
          <DialogFooter className="flex-wrap gap-2">
            {pending && !receipt && (
              <Button type="button" disabled={busy} variant="ghost" onClick={abandon}>
                Resolver pendência
              </Button>
            )}
            {!pending ? (
              <Button type="button" disabled={busy} variant="secondary" onClick={close}>
                Voltar
              </Button>
            ) : (
              !receipt && (
                <Button type="button" disabled={busy} variant="secondary" onClick={check}>
                  Conferir registro
                </Button>
              )
            )}
            <Button disabled={busy} type="submit">
              {busy
                ? 'Aguarde…'
                : pending
                  ? receipt
                    ? 'Reenviar mesma revisão'
                    : 'Reenviar mesma operação'
                  : confirm}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
