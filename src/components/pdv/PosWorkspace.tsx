import { ExchangeDesk } from './ExchangeDesk'
import { SalesJournal } from './SalesJournal'
import { useEffect, useRef, useState } from 'react'
import { Plus, RefreshCw, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  checkPos,
  lineTotal,
  loadPos,
  methods,
  PosRejected,
  quotePos,
  recordPos,
  type PosData,
  type PosItem,
  type Quote,
} from '@/services/pdv/posApi'

type Props = {
  unitName: string
  unitId: string
  actorId: string
  timezone: string
  onBusyChange?: (busy: boolean) => void
}
const money = (n: number) =>
  (n / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const select =
  'mt-1 h-11 w-full min-w-0 truncate rounded-md bg-background px-2 text-base ring-1 ring-input'
function scaled(text: string, places: number) {
  if (!new RegExp('^[0-9]{1,9}([,.][0-9]{1,' + places + '})?$').test(text.trim())) return 0
  const [whole, decimal = ''] = text.trim().split(/[,.]/)
  return Number(whole + decimal.padEnd(places, '0'))
}
export function PosWorkspace(props: Props) {
  return <Workspace key={props.actorId + ':' + props.unitId} {...props} />
}
function Workspace({ unitName, unitId, actorId, timezone, onBusyChange }: Props) {
  const [exchangeBusy, setExchangeBusy] = useState(false)
  const [section, setSection] = useState<'sale' | 'exchanges'>('sale')
  const marker = 'erp-pdv-v1:' + actorId + ':' + unitId
  const [data, setData] = useState<PosData | null>(null),
    [version, refresh] = useState(0)
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [pending, setPending] = useState('')
  const [error, warn] = useState(''),
    [notice, inform] = useState('')
  const [tutorId, tutor] = useState(''),
    [voucherId, voucher] = useState(''),
    [lotId, lot] = useState('')
  const [quantity, qty] = useState('1'),
    [price, amount] = useState(''),
    [items, cart] = useState<PosItem[]>([])
  const [preview, quote] = useState<Quote | null>(null),
    [method, pay] = useState<keyof typeof methods>('cash'),
    [confirmed, confirmPaid] = useState(false)
  const lock = useRef(false)
  const reload = () => refresh((n) => n + 1)
  useEffect(() => {
    let active = true
    setLoading(true)
    setData(null)
    async function read() {
      try {
        const key = sessionStorage.getItem(marker)
        if (key) {
          setPending(key)
          const state = await checkPos(unitId, key)
          if (!active) return
          if (state !== 'pending') {
            if (state === 'confirmed') reset()
            sessionStorage.removeItem(marker)
            setPending('')
            inform(
              state === 'confirmed'
                ? 'Venda confirmada no servidor. Confira as vendas recentes.'
                : 'Tentativa encerrada sem registro.',
            )
          }
        }
        const current = await loadPos(unitId)
        if (active) {
          setData(current)
          tutor((t) => (current.tutors.some((x) => x.id === t) ? t : ''))
          voucher((v) =>
            current.vouchers.some((x) => x.id === v) ||
            current.exchangeCredits.some((x) => x.id === v)
              ? v
              : '',
          )
          lot((l) =>
            current.stock.lots.some(
              (x) =>
                x.id === l && x.quantity > 0 && (!x.expiresOn || x.expiresOn > current.stock.asOf),
            )
              ? l
              : '',
          )
        }
      } catch {
        if (active)
          warn(
            'Falha ao consultar o PDV. Confira a conexão, o acesso à unidade e o armazenamento da sessão.',
          )
      } finally {
        if (active) setLoading(false)
      }
    }
    void read()
    return () => {
      active = false
    }
  }, [marker, unitId, version])
  const lots =
    data?.stock.lots.filter(
      (l) => l.quantity > 0 && (!l.expiresOn || l.expiresOn > data.stock.asOf),
    ) ?? []
  const products = new Map(data?.stock.products.map((p) => [p.id, p]))
  const label = (l: (typeof lots)[number]) => {
    const p = products.get(l.productId)
    return [
      p?.name,
      p?.sku,
      l.lotCode || 'Sem código · ' + l.id.slice(0, 8),
      l.expiresOn?.split('-').reverse().join('/') || 'Sem validade informada',
      l.quantity.toLocaleString('pt-BR') + ' ' + (p?.unit ?? ''),
    ]
      .filter(Boolean)
      .join(' · ')
  }
  const selected = lots.find((l) => l.id === lotId)
  const total = items.reduce((sum, i) => sum + lineTotal(i), 0)
  const basket = { tutorId, items, ...(voucherId ? { voucherId } : {}) }
  const vouchers = data?.vouchers.filter((v) => v.tutorId === tutorId) ?? []
  const credits = data?.exchangeCredits.filter((v) => v.tutorId === tutorId) ?? []
  function edit() {
    quote(null)
    confirmPaid(false)
    warn('')
    inform('')
  }
  function reset() {
    edit()
    tutor('')
    voucher('')
    lot('')
    qty('1')
    amount('')
    cart([])
    pay('cash')
  }
  function add() {
    edit()
    const item = { lotId, quantity: scaled(quantity, 3) / 1000, unitPriceCents: scaled(price, 2) }
    if (!selected || items.some((i) => i.lotId === lotId))
      return warn('Escolha um lote disponível.')
    if (!item.quantity || item.quantity > Math.min(selected.quantity, 100000000))
      return warn('Revise a quantidade e o saldo do lote. Use até três casas decimais.')
    if (
      !item.unitPriceCents ||
      !lineTotal(item) ||
      total + lineTotal(item) > 1000000000 ||
      item.unitPriceCents > 1000000000
    )
      return warn(
        'Use preço positivo com até dois decimais, subtotal mínimo de R$ 0,01 e total máximo de R$ 10 milhões.',
      )
    cart([...items, item])
    lot('')
    qty('1')
    amount('')
  }
  async function run(action: 'review' | 'save' | 'resolve') {
    if (lock.current || loading) return
    lock.current = true
    setBusy(true)
    onBusyChange?.(true)
    warn('')
    inform('')
    let submitted = false
    try {
      if (action === 'resolve') {
        const status = await checkPos(unitId, pending, true)
        if (status === 'pending') throw new Error()
        sessionStorage.removeItem(marker)
        setPending('')
        if (status === 'confirmed') reset()
        else edit()
        inform(
          status === 'confirmed'
            ? 'Venda confirmada no servidor.'
            : 'Tentativa encerrada sem registro. Confira o pagamento externo antes de continuar.',
        )
        reload()
        return
      }
      if (sessionStorage.getItem(marker)) {
        setPending(sessionStorage.getItem(marker) ?? '')
        return
      }
      if (action === 'review') {
        quote(await quotePos(unitId, basket))
        return
      }
      if (!preview || !confirmed) return
      const key = crypto.randomUUID()
      sessionStorage.setItem(marker, key)
      submitted = true
      setPending(key)
      const id = await recordPos(
        unitId,
        {
          ...basket,
          method: preview.paidCents ? method : 'other',
          paidCents: preview.paidCents,
          previewToken: preview.previewToken,
        },
        key,
      )
      sessionStorage.removeItem(marker)
      setPending('')
      reset()
      inform('Venda registrada · ' + id.slice(0, 8))
      reload()
    } catch (e) {
      if (submitted && e instanceof PosRejected) {
        sessionStorage.removeItem(marker)
        setPending('')
      }
      edit()
      warn(
        action === 'resolve'
          ? 'Conciliação indisponível. Tente consultar novamente.'
          : e instanceof PosRejected
            ? e.message
            : submitted
              ? 'A resposta da venda não foi confirmada.'
              : 'Não foi possível validar a operação. Confira a conexão e o armazenamento da sessão.',
      )
    } finally {
      lock.current = false
      setBusy(false)
      onBusyChange?.(false)
    }
  }
  return (
    <section aria-label="Ponto de venda" className="min-w-0 space-y-5 break-words">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Ponto de venda</h2>
        <Button
          variant="secondary"
          disabled={busy || loading}
          onClick={() => {
            edit()
            reload()
          }}
        >
          <RefreshCw />
          Atualizar
        </Button>
      </div>
      <div className="flex flex-wrap gap-2" aria-label="Operações do PDV">
        <Button
          type="button"
          aria-pressed={section === 'sale'}
          variant={section === 'sale' ? 'default' : 'outline'}
          disabled={busy || exchangeBusy}
          onClick={() => setSection('sale')}
        >
          Nova venda
        </Button>
        <Button
          type="button"
          aria-pressed={section === 'exchanges'}
          variant={section === 'exchanges' ? 'default' : 'outline'}
          disabled={busy || exchangeBusy || !!pending || !!preview}
          onClick={() => setSection('exchanges')}
        >
          Trocas
        </Button>
      </div>
      {section === 'exchanges' ? (
        <ExchangeDesk
          unitId={unitId}
          onIssued={reload}
          onBusyChange={(value) => {
            setExchangeBusy(value)
            onBusyChange?.(value)
          }}
        />
      ) : (
        <>
          {loading && <p role="status">Consultando vendas e estoque…</p>}
          {notice && <p role="status">{notice}</p>}
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          {pending && !busy && (
            <div className="space-y-3 rounded-xl bg-muted p-4">
              <p>
                Venda pendente de confirmação. Não cobre novamente. A conciliação mantém vendas
                registradas e encerra a tentativa caso não exista venda.
              </p>
              <Button disabled={loading} onClick={() => void run('resolve')}>
                Conciliar tentativa
              </Button>
            </div>
          )}
          {data && (
            <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <fieldset
                disabled={busy || !!pending || !!preview}
                className="min-w-0 space-y-4 text-sm font-medium"
              >
                <label className="block">
                  Tutor
                  <select
                    className={select}
                    value={tutorId}
                    onChange={(e) => {
                      edit()
                      tutor(e.target.value)
                      voucher('')
                    }}
                  >
                    <option value="">
                      {data.tutors.length ? 'Escolha o tutor' : 'Cadastre um tutor para vender'}
                    </option>
                    {data.tutors.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} · {t.pets.map((p) => p.name).join(', ') || t.id.slice(0, 8)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  Produto e lote
                  <select
                    className={select}
                    value={lotId}
                    onChange={(e) => {
                      lot(e.target.value)
                      amount('')
                      edit()
                    }}
                  >
                    <option value="">
                      {lots.length ? 'Escolha o lote' : 'Nenhum lote disponível'}
                    </option>
                    {lots.map((l) => (
                      <option
                        key={l.id}
                        disabled={items.some((i) => i.lotId === l.id)}
                        value={l.id}
                      >
                        {label(l)}
                      </option>
                    ))}
                  </select>
                </label>
                {selected && <p className="text-muted-foreground">{label(selected)}</p>}
                <div className="grid grid-cols-2 gap-3">
                  <label htmlFor="pdv-quantity">
                    Quantidade
                    <Input
                      id="pdv-quantity"
                      className="mt-1"
                      inputMode="decimal"
                      value={quantity}
                      onChange={(e) => qty(e.target.value)}
                    />
                  </label>
                  <label htmlFor="pdv-price">
                    Preço unitário (R$)
                    <Input
                      id="pdv-price"
                      className="mt-1"
                      inputMode="decimal"
                      placeholder="0,00"
                      value={price}
                      onChange={(e) => amount(e.target.value)}
                    />
                  </label>
                </div>
                <Button
                  variant="secondary"
                  disabled={!selected || items.length >= 100}
                  onClick={add}
                >
                  <Plus />
                  Adicionar item
                </Button>
                <label className="block">
                  Voucher
                  <select
                    className={select}
                    value={voucherId}
                    onChange={(e) => {
                      edit()
                      voucher(e.target.value)
                    }}
                  >
                    <option value="">Sem voucher</option>
                    {credits.map((credit) => (
                      <option key={credit.id} value={credit.id}>
                        Vale de troca · {money(credit.amountCents)} · {credit.id.slice(0, 8)}
                      </option>
                    ))}
                    {vouchers.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.discountPercent}% · {v.targetItem || v.reason} · {v.id.slice(0, 8)}
                      </option>
                    ))}
                  </select>
                </label>
              </fieldset>
              <fieldset
                disabled={busy || !!pending}
                className="min-w-0 space-y-4 rounded-xl bg-muted/60 p-4"
              >
                <legend className="sr-only">Resumo da venda</legend>
                <h3 className="font-semibold">Carrinho · {items.length}</h3>
                {items.map((i) => {
                  const l = lots.find((a) => a.id === i.lotId)
                  return (
                    <div key={i.lotId} className="flex items-center justify-between gap-2 text-sm">
                      <div className="min-w-0">
                        <p>{l ? label(l) : 'Lote indisponível'}</p>
                        <p>
                          {i.quantity.toLocaleString('pt-BR')} × {money(i.unitPriceCents)} ·{' '}
                          {money(lineTotal(i))}
                        </p>
                      </div>
                      {!preview && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={'Remover ' + (l ? label(l) : 'lote')}
                          onClick={() => {
                            cart(items.filter((a) => a !== i))
                            edit()
                          }}
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </div>
                  )
                })}
                <p>Subtotal · {money(total)}</p>
                {!preview ? (
                  <Button
                    disabled={
                      !tutorId ||
                      !items.length ||
                      !!lotId ||
                      items.some(
                        (i) => !lots.some((l) => l.id === i.lotId && l.quantity >= i.quantity),
                      )
                    }
                    onClick={() => void run('review')}
                  >
                    Revisar venda
                  </Button>
                ) : (
                  <>
                    <div className="space-y-2">
                      <p>Voucher · − {money(preview.voucherDiscountCents)}</p>
                      <p>Cashback utilizado · − {money(preview.cashbackAppliedCents)}</p>
                      <p className="text-xl font-semibold">
                        A receber · {money(preview.paidCents)}
                      </p>
                      <p>
                        Próxima compra · {money(preview.cashbackEarnedCents)} de cashback (
                        {preview.cashbackPercent}%)
                      </p>
                    </div>
                    {preview.paidCents > 0 && (
                      <label className="block">
                        Forma de pagamento
                        <select
                          className={select}
                          value={method}
                          onChange={(e) => {
                            pay(e.target.value as keyof typeof methods)
                            confirmPaid(false)
                          }}
                        >
                          {Object.entries(methods).map(([value, title]) => (
                            <option key={value} value={value}>
                              {title}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <p className="text-sm text-muted-foreground">
                      Registro manual. O ERP não realiza transações bancárias nem emite documento
                      fiscal.
                    </p>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        className="size-5"
                        checked={confirmed}
                        onChange={(e) => confirmPaid(e.target.checked)}
                      />
                      {preview.paidCents
                        ? 'Recebimento confirmado'
                        : 'Venda sem saldo a receber conferida'}
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" onClick={edit}>
                        Voltar
                      </Button>
                      <Button disabled={!confirmed} onClick={() => void run('save')}>
                        Registrar venda
                      </Button>
                    </div>
                  </>
                )}
              </fieldset>
            </div>
          )}
          {data && <SalesJournal data={data} timezone={timezone} unitName={unitName} />}
        </>
      )}
    </section>
  )
}
