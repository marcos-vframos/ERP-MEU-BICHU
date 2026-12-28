import { useEffect, useState, useRef, type FormEvent } from 'react'
import { Plus, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  checkFinance,
  loadFinance,
  discounts,
  execute,
  Rejected,
  type Ledger,
  type Period,
  type Report,
  type Command,
} from '@/services/finance/financeApi'
import { FinanceDialog, day, type Draft } from './FinanceDialog'
import { Accounts, Cash, Discounts, Overview } from './FinanceRecords'
type Props = {
  unitId: string
  actorId: string
  timezone: string
  onBusyChange?: (busy: boolean) => void
}
const success = {
  'title.create': 'Conta cadastrada. Confira o vencimento e os filtros da lista.',
  'title.cancel': 'Conta cancelada.',
  'title.settle': 'Baixa registrada.',
  'settlement.reverse': 'Estorno registrado.',
  'cost.record': 'Custos registrados.',
}
export function FinanceWorkspace(props: Props) {
  return <Workspace key={props.actorId + ':' + props.unitId} {...props} />
}
function Workspace({ unitId, actorId, timezone, onBusyChange }: Props) {
  const marker = 'erp-finance-v1:' + actorId + ':' + unitId
  const [period, changePeriod] = useState<Period>(null),
    [from, setFrom] = useState(''),
    [to, setTo] = useState('')
  const [data, show] = useState<Ledger | null>(null),
    [report, setReport] = useState<Report | null>(null)
  const [offset, page] = useState(0),
    [version, refresh] = useState(0),
    [tab, setTab] = useState('accounts')
  const [error, setError] = useState(''),
    [notice, inform] = useState(''),
    [badDate, invalid] = useState(false)
  const [draft, edit] = useState<Draft | null>(null),
    [message, warn] = useState(''),
    [pending, remember] = useState<Command | null>(null)
  const [busy, setBusy] = useState(false),
    [waiting, wait] = useState(false),
    [unresolved, flag] = useState(''),
    [secure, allow] = useState(false)
  const locked = useRef(false)
  const blocked = busy || !!pending || waiting
  const disableWrite = blocked || !secure || !!unresolved
  const reload = () => refresh((x) => x + 1)
  useEffect(() => {
    let active = true
    show(null)
    setReport(null)
    setError('')
    wait(true)
    async function read() {
      try {
        let key = ''
        try {
          key = sessionStorage.getItem(marker) || ''
          if (active) allow(!!crypto.randomUUID)
        } catch {
          if (active) allow(false)
        }
        if (key) {
          if (active) flag(key)
          const status = await checkFinance(unitId, key)
          if (!active) return
          if (status !== 'pending') {
            sessionStorage.removeItem(marker)
            flag('')
            inform(
              status === 'confirmed'
                ? 'Operação anterior confirmada.'
                : 'Operação encerrada sem lançamento.',
            )
          }
        }
        const next = await loadFinance(unitId, period)
        if (!active) return
        show(next)
        if (tab === 'discounts') {
          const result = await discounts(unitId, period, offset)
          if (active) setReport(result)
        }
      } catch (e) {
        if (active)
          setError(
            e instanceof Rejected
              ? e.message
              : 'Não foi possível validar os dados do financeiro. Atualize antes de continuar.',
          )
      } finally {
        if (active) wait(false)
      }
    }
    void read()
    return () => {
      active = false
    }
  }, [marker, unitId, period, tab, version, offset])
  useEffect(() => {
    if (!busy && !pending) return
    const block = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', block)
    return () => window.removeEventListener('beforeunload', block)
  }, [busy, pending])
  function apply(e: FormEvent) {
    e.preventDefault()
    if (!from || !to || from > to) {
      invalid(true)
      return
    }
    invalid(false)
    changePeriod({ from, to })
    page(0)
    inform('')
  }
  function open(d: Draft) {
    warn('')
    inform('')
    edit(d)
  }
  function begin() {
    locked.current = true
    setBusy(true)
    onBusyChange?.(true)
    warn('')
    setError('')
  }
  function end(uncertain = false) {
    locked.current = false
    setBusy(false)
    onBusyChange?.(uncertain)
  }
  function clear() {
    remember(null)
    edit(null)
    flag('')
    reload()
    try {
      sessionStorage.removeItem(marker)
    } catch {
      allow(false)
    }
  }
  async function resolve(key: string, close: boolean) {
    if (!key || locked.current) return
    begin()
    let uncertain = !!pending
    try {
      const state = await checkFinance(unitId, key, close)
      if (state === 'pending') {
        warn(
          'O servidor ainda não confirmou a baixa. Reenvie a mesma operação ou encerre a tentativa.',
        )
        return
      }
      clear()
      uncertain = false
      inform(
        state === 'confirmed'
          ? 'Operação anterior confirmada.'
          : 'Operação encerrada sem lançamento.',
      )
    } catch {
      const text = 'A resolução ainda não foi confirmada. Confira o registro novamente.'
      if (draft) warn(text)
      else setError(text)
    } finally {
      end(uncertain)
    }
  }
  async function send(c: Command) {
    if (locked.current) return
    if (c.action !== 'cost.record') {
      try {
        const previous = sessionStorage.getItem(marker)
        if (previous && previous !== c.key) {
          warn('Existe uma tentativa anterior. Volte e atualize a lista.')
          return
        }
        sessionStorage.setItem(marker, c.key)
      } catch {
        warn('Habilite o armazenamento da sessão para continuar.')
        return
      }
    }
    begin()
    let uncertain = false
    try {
      await execute(unitId, c)
      clear()
      inform(success[c.action])
      if (c.action === 'title.create') setTab('accounts')
    } catch (e) {
      if (e instanceof Rejected && !pending) {
        try {
          sessionStorage.removeItem(marker)
        } catch {
          allow(false)
        }
        if (['40001', '42501', '23514'].includes(e.code)) {
          edit(null)
          inform(e.message)
          reload()
        } else warn(e.message)
      } else if (e instanceof Rejected && c.action === 'cost.record') {
        clear()
        inform(e.message + ' Confira o comprovante.')
      } else {
        uncertain = true
        remember(c)
        warn('Gravação sem confirmação. Reenvie a mesma operação para evitar duplicidade.')
      }
    } finally {
      end(uncertain)
    }
  }
  const controls = { open, disabled: disableWrite }
  return (
    <section
      className="erp-reveal min-w-0 space-y-5 [overflow-wrap:anywhere]"
      aria-label="Financeiro da unidade"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Financeiro</h2>
          {data && (
            <p className="text-sm text-muted-foreground">
              Hoje, {day(data.asOf)} · {timezone.replaceAll('_', ' ')}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={blocked}
            onClick={() => {
              inform('')
              reload()
            }}
          >
            <RefreshCw aria-hidden />
            Atualizar
          </Button>
          <Button disabled={disableWrite || !data} onClick={() => open({ action: 'title.create' })}>
            <Plus aria-hidden />
            Nova conta
          </Button>
        </div>
      </div>
      <form onSubmit={apply} className="flex flex-wrap items-end gap-2 text-sm">
        <label htmlFor="fin-from" className="min-w-0 flex-[1_1_9rem] space-y-1">
          De
          <Input
            type="date"
            id="fin-from"
            value={from}
            disabled={blocked}
            required
            className="min-w-0 dark:[color-scheme:dark]"
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label htmlFor="fin-to" className="min-w-0 flex-[1_1_9rem] space-y-1">
          Até
          <Input
            type="date"
            id="fin-to"
            value={to}
            disabled={blocked}
            required
            className="min-w-0 dark:[color-scheme:dark]"
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <Button type="submit" variant="secondary" disabled={blocked}>
          Aplicar período
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={blocked}
          onClick={() => {
            invalid(false)
            setFrom('')
            setTo('')
            changePeriod(null)
            page(0)
            inform('')
          }}
        >
          Limpar
        </Button>
      </form>
      {badDate && <p role="alert">A data final deve ser igual ou posterior à data inicial.</p>}
      {notice && (
        <p role="status" className="rounded-xl bg-primary/10 p-3 text-sm">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {waiting ? (
        <p role="status">Conferindo os registros…</p>
      ) : !secure ? (
        <p role="alert">Habilite o armazenamento da sessão para registrar operações.</p>
      ) : (
        unresolved && (
          <div className="space-y-2">
            <p>
              Uma operação anterior aguarda confirmação. Resolva a pendência para confirmar o
              registro ou impedir envios tardios caso não tenha sido salvo.
            </p>
            <Button disabled={blocked} onClick={() => resolve(unresolved, true)}>
              Resolver pendência
            </Button>
          </div>
        )
      )}
      <Tabs
        value={tab}
        onValueChange={(v) => {
          setTab(v)
          inform('')
          page(0)
        }}
        className="space-y-4"
      >
        <TabsList className="h-auto max-w-full flex-wrap justify-start gap-1 rounded-xl">
          {[
            ['accounts', 'Contas'],
            ['cash', 'Fluxo de caixa'],
            ['discounts', 'Descontos e margem'],
          ].map(([key, name]) => (
            <TabsTrigger disabled={blocked} value={key} key={key}>
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
        <p className="text-sm text-muted-foreground">
          {period ? day(period.from) + ' a ' + day(period.to) : 'Todo o período'} ·{' '}
          {tab === 'accounts'
            ? 'Saldos atuais por vencimento e caixa por data da movimentação.'
            : tab === 'cash'
              ? 'Baixas e estornos pela data do movimento.'
              : 'Comprovantes por data da compra.'}
        </p>
        {data && tab !== 'discounts' && <Overview data={data} cash={tab === 'cash'} />}
        <TabsContent value="accounts" className="erp-reveal">
          {data && <Accounts data={data} {...controls} />}
        </TabsContent>
        <TabsContent value="cash" className="erp-reveal">
          {data && <Cash data={data} {...controls} />}
        </TabsContent>
        <TabsContent value="discounts" className="erp-reveal">
          {report && <Discounts data={report} offset={offset} page={page} {...controls} />}
        </TabsContent>
      </Tabs>
      {draft && data && (
        <FinanceDialog
          draft={draft}
          today={data.asOf}
          busy={busy}
          pending={pending}
          close={() => edit(null)}
          send={send}
          check={() => resolve(pending?.key, false)}
          abandon={() => resolve(pending?.key, true)}
          error={message}
        />
      )}
    </section>
  )
}
