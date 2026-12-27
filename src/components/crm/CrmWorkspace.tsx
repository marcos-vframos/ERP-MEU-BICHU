import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  ArrowDownRight,
  ArrowLeft,
  BadgePercent,
  CalendarDays,
  Clock,
  Copy,
  Download,
  Gift,
  HeartHandshake,
  Megaphone,
  PawPrint,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShoppingBag,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  crmCommandStatus,
  CrmApiError,
  executeCrm,
  loadCrm,
  previewCrmPurchase,
  type CrmCampaign,
  type CrmIntent,
  type CrmPurchaseInput,
  type CrmPurchasePreview,
  type CrmTutor,
  type CrmVoucher,
  type CrmWorkspaceData,
} from '@/services/crm/crmApi'

import { downloadCrmFlyer } from '@/services/crm/crmFlyer'

const money = (cents: number) =>
  (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const number = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
const formatDate = (v: string | null, timezone: string) =>
  !v
    ? '—'
    : /^\d{4}-\d{2}-\d{2}$/.test(v)
      ? v.split('-').reverse().join('/')
      : new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: timezone }).format(
          new Date(v),
        )
const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Operação de CRM indisponível.')
const fromBrl = (value: string): number | null => {
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(value.trim())) return null
  const [whole, decimal = ''] = value.trim().replace(',', '.').split('.')
  const cents = Number(whole) * 100 + Number(decimal.padEnd(2, '0'))
  return Number.isSafeInteger(cents) && cents >= 0 && cents <= 1_000_000_000 ? cents : null
}
const adminRoles = ['owner', 'admin', 'manager']
const selectClass =
  'h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50'
const voucherNames: Record<CrmVoucher['status'], string> = {
  active: 'Ativo',
  expired: 'Expirado',
  used: 'Utilizado',
  cancelled: 'Cancelado',
}
const voucherColors: Record<CrmVoucher['status'], string> = {
  active: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  expired: 'bg-muted text-muted-foreground',
  used: 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200',
  cancelled: 'bg-muted text-muted-foreground',
}

type Draft =
  | { kind: 'purchase' | 'voucher' | 'campaign'; tutor: CrmTutor }
  | { kind: 'consent'; tutor: CrmTutor; granted: boolean }
  | { kind: 'credit'; enabled: boolean }
  | { kind: 'cancelVoucher'; voucher: CrmVoucher }
type Pending = { intent: CrmIntent; key: string; storageKey: string; resumed: boolean }
const intentPrefix = (actorId: string, unitId: string) => `erp-crm-v1:${actorId}:${unitId}:`
const intentKeys = (actorId: string, unitId: string) =>
  Object.keys(sessionStorage).filter((key) => key.startsWith(intentPrefix(actorId, unitId)))
async function reserveIntent(actorId: string, unitId: string, intent: CrmIntent): Promise<Pending> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(JSON.stringify(intent)),
  )
  const storageKey =
    intentPrefix(actorId, unitId) +
    Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
  const existing = sessionStorage.getItem(storageKey)
  if (!existing && intentKeys(actorId, unitId).length)
    throw new CrmApiError(
      'Existe operação anterior sem confirmação. Recarregue ou reenvie a mesma solicitação antes de registrar outra.',
    )
  const key = existing ?? crypto.randomUUID()
  // Nunca gravar os dados pessoais ou valores da compra em armazenamento de sessão.
  sessionStorage.setItem(storageKey, key)
  return { intent, key, storageKey, resumed: Boolean(existing) }
}
function unresolvedIntents(actorId: string, unitId: string) {
  try {
    return intentKeys(actorId, unitId).length > 0
  } catch {
    return false
  }
}
async function reconcileStoredIntents(actorId: string, unitId: string, isActive: () => boolean) {
  let confirmed = 0
  try {
    for (const storageKey of intentKeys(actorId, unitId)) {
      if (!isActive()) break
      const key = sessionStorage.getItem(storageKey)
      if (!key) continue
      try {
        if (
          (await crmCommandStatus(unitId, key)) &&
          isActive() &&
          sessionStorage.getItem(storageKey) === key
        ) {
          sessionStorage.removeItem(storageKey)
          confirmed++
        }
      } catch {
        /* Sem confirmação, preservar a chave. */
      }
    }
  } catch {
    /* O comando não pode ser substituído por outra operação. */
  }
  return confirmed
}
function clearIntent(attempt: Pending) {
  try {
    sessionStorage.removeItem(attempt.storageKey)
  } catch {
    /* reconciliação na próxima consulta */
  }
}
function Field({ name, children }: { name: string; children: ReactNode }) {
  return (
    <label className="block min-w-0 space-y-1.5 text-sm font-medium">
      <span className="block">{name}</span>
      {children}
    </label>
  )
}
function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl bg-muted/40 p-5 text-center text-sm text-muted-foreground">
      {children}
    </p>
  )
}
function Heading({
  title,
  subtitle,
  action,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}
function Stat({
  title,
  value,
  detail,
  icon,
}: {
  title: string
  value: string
  detail?: string
  icon: ReactNode
}) {
  return (
    <div className="rounded-xl bg-muted/35 p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground sm:text-sm">
        <span>{title}</span>
        {icon}
      </div>
      <p className="mt-1.5 break-words text-lg font-semibold tracking-tight tabular-nums sm:text-2xl">
        {value}
      </p>
      {detail && <p className="mt-1 text-xs text-muted-foreground">{detail}</p>}
    </div>
  )
}
function MarginEstimate({ voucher }: { voucher: CrmVoucher }) {
  const [price, setPrice] = useState('')
  const [cost, setCost] = useState('')
  const p = fromBrl(price),
    c = fromBrl(cost)
  const discounted = p === null ? null : p - Math.floor((p * voucher.discountPercent + 50) / 100)
  return (
    <details className="rounded-lg bg-muted/40 p-3">
      <summary className="cursor-pointer text-sm font-medium">Simular impacto na margem</summary>
      <div className="mt-3 space-y-3">
        <p className="text-xs text-muted-foreground">
          Estimativa local do desconto do voucher. Informe preço e custo por conta própria; não usa
          custos do estoque, cashback, tributos ou despesas e não gera lançamento financeiro.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Field name="Preço antes do voucher (R$)">
            <Input
              type="number"
              min="0.01"
              max="10000000"
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="0,00"
            />
          </Field>
          <Field name="Custo estimado (R$)">
            <Input
              type="number"
              min="0"
              max="10000000"
              step="0.01"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              placeholder="0,00"
            />
          </Field>
        </div>
        {p !== null && p > 0 && c !== null && discounted !== null && (
          <div className="space-y-1 text-sm">
            <p>
              Preço com voucher: <strong>{money(discounted)}</strong>
            </p>
            <p>
              Margem bruta estimada antes:{' '}
              <strong>
                {money(p - c)} ({number(((p - c) * 100) / p)}%)
              </strong>
            </p>
            <p>
              Depois do voucher:{' '}
              <strong className={discounted < c ? 'text-destructive' : ''}>
                {money(discounted - c)} ({number(((discounted - c) * 100) / discounted)}%)
              </strong>
            </p>
            <p>
              Redução estimada: <strong>{money(p - discounted)}</strong>
            </p>
          </div>
        )}
      </div>
    </details>
  )
}
function VoucherCard({
  voucher,
  unitId,
  timezone,
  consent,
  blocked,
  onCancel,
}: {
  voucher: CrmVoucher
  unitId: string
  timezone: string
  consent: boolean
  blocked: boolean
  onCancel: () => void
}) {
  const [copied, setCopied] = useState('')
  const [copying, setCopying] = useState(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  return (
    <article className="space-y-3 rounded-xl bg-muted/30 p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="break-words font-medium">{voucher.tutorName}</p>
          <p className="text-xs text-muted-foreground">
            {voucher.petNames.join(', ') || 'Sem pet cadastrado'}
          </p>
        </div>
        <Badge variant="secondary" className={voucherColors[voucher.status]}>
          {voucherNames[voucher.status]}
        </Badge>
      </div>
      <div className="flex items-end gap-2">
        <p className="text-3xl font-semibold tracking-tight text-primary">
          {voucher.discountPercent}%
        </p>
        <p className="pb-1 text-sm text-muted-foreground">de desconto</p>
      </div>
      <p className="text-sm">
        Validade: <strong>{formatDate(voucher.expiresAt, timezone)}</strong>
      </p>
      <p className="text-sm text-muted-foreground break-words">
        {voucher.reason}
        {voucher.targetItem && ` · Válido exclusivamente para: ${voucher.targetItem}`}
      </p>
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer">Critérios e código do voucher</summary>
        <p className="mt-2">
          Dias desde última compra: {voucher.scoreDays} · Valor analisado do item:{' '}
          {money(voucher.scoreItemCents)}
        </p>
        {consent && voucher.status === 'active' && (
          <p className="mt-2 break-all font-mono">{voucher.id}</p>
        )}
        <Button
          size="sm"
          variant="ghost"
          type="button"
          disabled={blocked || copying || !consent || voucher.status !== 'active'}
          onClick={async () => {
            try {
              setCopying(true)
              const latest = await loadCrm(unitId)
              if (!mounted.current) return
              if (
                !latest.tutors.some((t) => t.id === voucher.tutorId && t.consent) ||
                !latest.vouchers.some((v) => v.id === voucher.id && v.status === 'active')
              ) {
                setCopied('Autorização ou voucher já não está disponível. Atualize o CRM.')
                return
              }
              await navigator.clipboard.writeText(voucher.id)
              setCopied('Código copiado.')
            } catch {
              setCopied('Não foi possível validar ou copiar o código. Atualize o CRM.')
            } finally {
              if (mounted.current) setCopying(false)
            }
          }}
        >
          <Copy className="mr-1 h-3.5 w-3.5" />
          Copiar código
        </Button>
        {copied && <p role="status">{copied}</p>}
      </details>
      <MarginEstimate voucher={voucher} />
      {!consent && (
        <p className="text-sm text-muted-foreground">
          Autorização de marketing ausente. Voucher indisponível para comunicação.
        </p>
      )}
      {voucher.status === 'active' && (
        <Button size="sm" variant="outline" disabled={blocked} onClick={onCancel}>
          Cancelar voucher
        </Button>
      )}
    </article>
  )
}
function CampaignCard({
  campaign,
  voucher,
  unitId,
  timezone,
  consent,
  blocked,
}: {
  campaign: CrmCampaign
  voucher?: CrmVoucher
  unitId: string
  timezone: string
  consent: boolean
  blocked: boolean
}) {
  const [notice, setNotice] = useState('')
  const [exporting, setExporting] = useState(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const active = consent && voucher?.status === 'active'
  const exportContent = async (kind: 'copy' | 'png') => {
    if (!active || blocked || exporting) return
    setExporting(true)
    setNotice('')
    try {
      // Revalidar consentimento e validade no servidor imediatamente antes de liberar o conteúdo.
      const latest = await loadCrm(unitId)
      if (!mounted.current) return
      const latestCampaign = latest.campaigns.find((c) => c.id === campaign.id)
      const latestVoucher = latest.vouchers.find(
        (v) =>
          v.id === latestCampaign?.voucherId &&
          v.tutorId === campaign.tutorId &&
          v.status === 'active',
      )
      if (
        !latestCampaign ||
        !latestVoucher ||
        !latest.tutors.some((t) => t.id === campaign.tutorId && t.consent)
      ) {
        setNotice('Autorização ou voucher já não está disponível. Atualize o CRM.')
        return
      }
      const validity = formatDate(latestVoucher.expiresAt, timezone)
      if (kind === 'png') {
        await downloadCrmFlyer(latestCampaign, latestVoucher, validity)
        setNotice('Flyer PNG preparado para download. Nenhuma mensagem foi enviada.')
      } else {
        await navigator.clipboard.writeText(`${latestCampaign.title}\n\n${latestCampaign.message}`)
        setNotice('Texto copiado para revisão. Nenhuma mensagem foi enviada.')
      }
    } catch {
      setNotice('Não foi possível validar ou exportar o conteúdo. Atualize o CRM.')
    } finally {
      if (mounted.current) setExporting(false)
    }
  }
  return (
    <article className="overflow-hidden rounded-xl bg-muted/30">
      <div className="bg-primary/10 p-5">
        <div className="flex items-center justify-between gap-2">
          <Badge variant="secondary">Rascunho</Badge>
          <PawPrint className="h-5 w-5 text-primary" />
        </div>
        <p className="mt-4 text-xs font-medium text-muted-foreground">
          Oferta personalizada · {campaign.tutorName}
        </p>
        <h4 className="mt-1 text-xl font-semibold tracking-tight break-words">{campaign.title}</h4>
        {voucher && (
          <p className="mt-3 text-3xl font-semibold tracking-tight text-primary">
            {voucher.discountPercent}%
          </p>
        )}
        {active && (
          <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed">
            {campaign.message}
          </p>
        )}
      </div>
      <div className="space-y-2 p-4">
        <p className="text-xs text-muted-foreground">
          Criado {formatDate(campaign.createdAt, timezone)} · Não enviado
        </p>
        {voucher && (
          <p className="text-xs text-muted-foreground">
            Voucher: {voucherNames[voucher.status]} · {formatDate(voucher.expiresAt, timezone)}
          </p>
        )}
        {!active && (
          <p className="text-sm text-muted-foreground">
            Voucher indisponível ou consentimento ausente. Não compartilhe esta oferta.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={!active || blocked || exporting}
            onClick={() => void exportContent('copy')}
          >
            <Copy className="mr-1.5 h-4 w-4" />
            Copiar conteúdo
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!active || blocked || exporting}
            onClick={() => void exportContent('png')}
          >
            <Download className="mr-1.5 h-4 w-4" />
            Baixar flyer PNG
          </Button>
        </div>
        {notice && (
          <p className="text-xs text-muted-foreground" role="status">
            {notice}
          </p>
        )}
      </div>
    </article>
  )
}
function TutorDetails({
  tutor,
  data,
  unitId,
  timezone,
  blocked,
  open,
}: {
  tutor: CrmTutor
  data: CrmWorkspaceData
  unitId: string
  timezone: string
  blocked: boolean
  open: (draft: Draft) => void
}) {
  const purchases = data.purchases.filter((p) => p.tutorId === tutor.id)
  const vouchers = data.vouchers.filter((v) => v.tutorId === tutor.id)
  const campaigns = data.campaigns.filter((c) => c.tutorId === tutor.id)
  const activeVoucher = vouchers.find((v) => v.status === 'active')
  return (
    <div className="min-w-0 space-y-6">
      <Heading
        title={tutor.name}
        subtitle={tutor.pets.map((p) => p.name).join(' · ') || 'Nenhum pet cadastrado'}
        action={
          <Button disabled={blocked} onClick={() => open({ kind: 'purchase', tutor })}>
            <Plus className="mr-1.5 h-4 w-4" />
            Registrar consumo
          </Button>
        }
      />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat
          title="Compras registradas"
          value={number(tutor.purchaseCount)}
          icon={<ShoppingBag className="h-4 w-4 shrink-0" />}
        />
        <Stat
          title="Ticket médio"
          value={money(tutor.avgTicketCents)}
          icon={<Wallet className="h-4 w-4 shrink-0" />}
        />
        <Stat
          title="Intervalo médio"
          value={tutor.avgVisitDays === null ? '—' : `${number(tutor.avgVisitDays)} dias`}
          icon={<Clock className="h-4 w-4 shrink-0" />}
        />
        <Stat
          title="Última compra registrada"
          value={formatDate(tutor.lastPurchaseAt, timezone)}
          icon={<CalendarDays className="h-4 w-4 shrink-0" />}
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="space-y-3 rounded-xl bg-primary/10 p-5">
          <div className="flex items-center gap-2 text-sm font-medium text-primary">
            <Gift className="h-4 w-4" /> Cashback Meu Bichu
          </div>
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-sm text-muted-foreground">Saldo disponível</p>
              <p className="text-3xl font-semibold tracking-tight">
                {money(tutor.cashbackBalanceCents)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-sm text-muted-foreground">Taxa da próxima compra</p>
              <p className="text-3xl font-semibold tracking-tight text-primary">
                {tutor.cashbackPercent}%
              </p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            O saldo é aplicado obrigatoriamente na próxima compra registrada, até o valor elegível.
            O excedente fica disponível. A taxa é calculada no servidor conforme histórico e
            inatividade.
          </p>
        </section>
        <section className="space-y-3 rounded-xl bg-muted/35 p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-sm font-medium">
              <HeartHandshake className="h-4 w-4 text-primary" /> Marketing
            </p>
            <Badge
              variant="secondary"
              className={tutor.consent ? voucherColors.active : voucherColors.cancelled}
            >
              {tutor.consent ? 'Autorizado' : 'Não autorizado'}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Campanhas e vouchers requerem autorização expressa do tutor. O cashback independe dessa
            autorização.
          </p>
          <Button
            size="sm"
            variant="outline"
            disabled={blocked}
            onClick={() => open({ kind: 'consent', tutor, granted: !tutor.consent })}
          >
            {tutor.consent ? 'Revogar autorização' : 'Registrar autorização'}
          </Button>
        </section>
      </div>
      {tutor.pets.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Pets do tutor">
          {tutor.pets.map((pet) => (
            <span
              key={pet.id}
              className="flex items-center gap-1.5 rounded-lg bg-muted/50 px-3 py-2 text-sm"
            >
              <PawPrint className="h-4 w-4 text-primary" />
              {pet.name}
            </span>
          ))}
        </div>
      )}
      <section className="space-y-3">
        <Heading
          title="Produtos e serviços mais utilizados"
          subtitle="Apurado a partir dos consumos comprovados registrados no CRM."
        />
        {!tutor.favoriteItems.length ? (
          <Empty>Não há histórico de itens para este cliente.</Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead>Registros</TableHead>
                <TableHead>Valor acumulado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tutor.favoriteItems.map((item, i) => (
                <TableRow key={`${item.name}-${i}`}>
                  <TableCell className="font-medium break-words">{item.name}</TableCell>
                  <TableCell>{number(item.count)}</TableCell>
                  <TableCell>{money(item.totalCents)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
      <section className="space-y-3">
        <Heading
          title="Histórico de consumo"
          subtitle="Registros recentes. Não substitui o caixa, comprovante fiscal ou conciliação financeira."
        />
        {!purchases.length ? (
          <Empty>Nenhum consumo recente registrado para este tutor.</Empty>
        ) : (
          <div className="space-y-2">
            {purchases.map((purchase) => (
              <details key={purchase.id} className="rounded-xl bg-muted/30 p-3">
                <summary className="cursor-pointer">
                  <span className="font-medium">
                    {formatDate(purchase.createdAt, timezone)} · {money(purchase.paidCents)}{' '}
                    comprovados
                  </span>
                  <span className="ml-2 text-xs text-muted-foreground break-all">
                    Ref. {purchase.externalRef}
                  </span>
                </summary>
                <div className="mt-3 space-y-2 text-sm">
                  <div className="grid grid-cols-2 gap-1 text-muted-foreground">
                    <span>Valor bruto</span>
                    <strong className="text-right text-foreground">
                      {money(purchase.grossCents)}
                    </strong>
                    <span>Voucher</span>
                    <strong className="text-right text-foreground">
                      −{money(purchase.voucherDiscountCents)}
                    </strong>
                    <span>Cashback utilizado</span>
                    <strong className="text-right text-foreground">
                      −{money(purchase.cashbackAppliedCents)}
                    </strong>
                    <span>Cashback gerado ({purchase.cashbackPercent}%)</span>
                    <strong className="text-right text-foreground">
                      {money(purchase.cashbackEarnedCents)}
                    </strong>
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Item</TableHead>
                        <TableHead>Valor bruto</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {purchase.items.map((item, i) => (
                        <TableRow key={`${item.name}-${i}`}>
                          <TableCell>{item.name}</TableCell>
                          <TableCell>{money(item.amountCents)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </details>
            ))}
          </div>
        )}
      </section>
      <section className="space-y-3">
        <Heading
          title="Ofertas personalizadas"
          subtitle="Vouchers e conteúdo de campanha. Nenhum disparo automático."
          action={
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={blocked || !tutor.consent || Boolean(activeVoucher)}
                onClick={() => open({ kind: 'voucher', tutor })}
              >
                <BadgePercent className="mr-1.5 h-4 w-4" />
                Gerar voucher
              </Button>
              <Button
                disabled={blocked || !tutor.consent}
                onClick={() => open({ kind: 'campaign', tutor })}
              >
                <Megaphone className="mr-1.5 h-4 w-4" />
                Nova campanha
              </Button>
            </div>
          }
        />
        {!vouchers.length && !campaigns.length ? (
          <Empty>Nenhum voucher ou campanha registrado.</Empty>
        ) : (
          <div className="grid gap-3 xl:grid-cols-2">
            {vouchers.map((voucher) => (
              <VoucherCard
                key={voucher.id}
                voucher={voucher}
                unitId={unitId}
                timezone={timezone}
                consent={data.tutors.some(
                  (customer) => customer.id === voucher.tutorId && customer.consent,
                )}
                blocked={blocked}
                onCancel={() => open({ kind: 'cancelVoucher', voucher })}
              />
            ))}
            {campaigns.map((campaign) => (
              <CampaignCard
                key={campaign.id}
                campaign={campaign}
                unitId={unitId}
                blocked={blocked}
                voucher={vouchers.find((v) => v.id === campaign.voucherId)}
                timezone={timezone}
                consent={tutor.consent}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
function PurchaseRecordForm({
  tutor,
  data,
  unitId,
  blocked,
  onSubmit,
}: {
  tutor: CrmTutor
  data: CrmWorkspaceData
  unitId: string
  blocked: boolean
  onSubmit: (intent: CrmIntent) => void
}) {
  const nextLine = useRef(1)
  const [lines, setLines] = useState([{ key: 0, name: '', amount: '' }])
  const [externalRef, setExternalRef] = useState('')
  const [voucherId, setVoucherId] = useState('')
  const [paid, setPaid] = useState('')
  const [checked, setChecked] = useState(false)
  const [preview, setPreview] = useState<{
    input: CrmPurchaseInput
    values: CrmPurchasePreview
  } | null>(null)
  const [previewBusy, setPreviewBusy] = useState(false)
  const [error, setError] = useState('')
  const availableVouchers = data.vouchers.filter(
    (v) => v.tutorId === tutor.id && v.status === 'active',
  )
  const selectedVoucher = availableVouchers.find((v) => v.id === voucherId)
  const updateLine = (key: number, patch: { name?: string; amount?: string }) => {
    setLines((old) => old.map((line) => (line.key === key ? { ...line, ...patch } : line)))
    setPreview(null)
    setChecked(false)
    setError('')
  }
  const calculate = async () => {
    if (blocked || previewBusy) return
    const items = lines.map((line) => ({
      name: line.name.trim(),
      amountCents: fromBrl(line.amount),
    }))
    if (
      items.some((item) => !item.name || item.amountCents === null || item.amountCents <= 0) ||
      items.reduce((sum, item) => sum + (item.amountCents ?? 0), 0) > 1_000_000_000
    ) {
      setError(
        'Informe de 1 a 100 itens, com nome e valor bruto positivo. Limite por compra: R$ 10 milhões.',
      )
      return
    }
    const input = {
      tutorId: tutor.id,
      items: items.map((item) => ({ name: item.name, amountCents: item.amountCents! })),
      ...(voucherId ? { voucherId } : {}),
    }
    setPreviewBusy(true)
    setPreview(null)
    setChecked(false)
    setError('')
    try {
      setPreview({ input, values: await previewCrmPurchase(unitId, input) })
    } catch (e) {
      setError(errorText(e))
    } finally {
      setPreviewBusy(false)
    }
  }
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const paidCents = fromBrl(paid)
    if (
      blocked ||
      !preview ||
      paidCents === null ||
      !checked ||
      !externalRef.trim() ||
      paidCents !== preview.values.paidCents
    )
      return
    onSubmit({
      action: 'purchase.record',
      payload: {
        ...preview.input,
        externalRef: externalRef.trim(),
        paidCents,
        previewToken: preview.values.previewToken,
      },
    })
  }
  const canSubmit = Boolean(
    preview && checked && externalRef.trim() && fromBrl(paid) === preview.values.paidCents,
  )
  return (
    <form id="crm-purchase-form" className="space-y-4" onSubmit={submit}>
      <fieldset disabled={blocked || previewBusy} className="space-y-4 disabled:opacity-75">
        <div className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          Registre somente consumo efetivamente comprovado externamente. Esta operação não cobra,
          não emite nota fiscal, não registra pagamento no PDV e não baixa estoque.
        </div>
        <Field name="Referência única do comprovante externo">
          <Input
            required
            value={externalRef}
            onChange={(e) => {
              setExternalRef(e.target.value)
              setChecked(false)
            }}
            maxLength={120}
            placeholder="Ex.: número da venda externa"
          />
        </Field>
        <div className="space-y-2">
          {lines.map((line, i) => (
            <div key={line.key} className="space-y-2 rounded-lg bg-muted/35 p-3">
              <div className="flex items-center justify-between">
                <p className="font-medium text-sm">Item {i + 1}</p>
                {lines.length > 1 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    aria-label={`Remover item ${i + 1}`}
                    onClick={() => {
                      setLines((old) => old.filter((x) => x.key !== line.key))
                      setPreview(null)
                      setChecked(false)
                      setError('')
                    }}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
                <Field name={`Produto ou serviço ${i + 1}`}>
                  <Input
                    required
                    value={line.name}
                    maxLength={200}
                    onChange={(e) => updateLine(line.key, { name: e.target.value })}
                  />
                </Field>
                <Field name={`Valor bruto item ${i + 1} (R$)`}>
                  <Input
                    required
                    type="number"
                    min="0.01"
                    max="10000000"
                    step="0.01"
                    value={line.amount}
                    onChange={(e) => updateLine(line.key, { amount: e.target.value })}
                  />
                </Field>
              </div>
            </div>
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={lines.length >= 100}
          onClick={() => {
            const key = nextLine.current++
            setLines((old) => [...old, { key, name: '', amount: '' }])
            setPreview(null)
            setChecked(false)
            setError('')
          }}
        >
          <Plus className="mr-1.5 h-4 w-4" />
          Adicionar item
        </Button>
        {availableVouchers.length > 0 && (
          <Field name="Voucher autorizado (opcional)">
            <select
              className={selectClass}
              value={voucherId}
              onChange={(e) => {
                setVoucherId(e.target.value)
                setPreview(null)
                setChecked(false)
                setError('')
              }}
            >
              <option value="">Não utilizar voucher</option>
              {availableVouchers.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.discountPercent}% · {v.targetItem ?? 'Compra inteira'}
                </option>
              ))}
            </select>
          </Field>
        )}
        {selectedVoucher?.targetItem && (
          <p className="text-xs text-muted-foreground">
            Voucher exclusivo para o item "{selectedVoucher.targetItem}". Inclua esse item no
            comprovante com o mesmo nome para aplicar o desconto.
          </p>
        )}
        <Button
          type="button"
          variant="outline"
          disabled={previewBusy}
          onClick={() => void calculate()}
        >
          <RefreshCw className="mr-1.5 h-4 w-4" />
          {previewBusy ? 'Calculando…' : 'Calcular valores no servidor'}
        </Button>
        {preview && (
          <section className="space-y-4 rounded-xl bg-primary/10 p-4">
            <p className="font-semibold">Prévia confirmada pelo servidor</p>
            <div className="grid grid-cols-[1fr_auto] gap-2 text-sm">
              <span>Valor bruto</span>
              <strong>{money(preview.values.grossCents)}</strong>
              <span>Desconto de voucher</span>
              <strong>− {money(preview.values.voucherDiscountCents)}</strong>
              <span>Cashback obrigatório</span>
              <strong>− {money(preview.values.cashbackAppliedCents)}</strong>
              <span className="font-semibold">Valor líquido esperado</span>
              <strong className="text-lg">{money(preview.values.paidCents)}</strong>
              <span>Cashback a gerar ({preview.values.cashbackPercent}%)</span>
              <strong>{money(preview.values.cashbackEarnedCents)}</strong>
            </div>
            <Field name="Valor efetivamente pago no comprovante (R$)">
              <Input
                type="number"
                required
                min="0"
                max="10000000"
                step="0.01"
                value={paid}
                onChange={(e) => {
                  setPaid(e.target.value)
                  setChecked(false)
                }}
              />
            </Field>
            {paid && fromBrl(paid) !== preview.values.paidCents && (
              <p role="alert" className="text-sm text-destructive">
                O valor comprovado não coincide com o valor líquido após os descontos obrigatórios.
                Não será registrado.
              </p>
            )}
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
                className="mt-1 h-4 w-4 shrink-0 accent-primary"
              />
              Confirmo que a referência, itens e valor pago foram verificados no comprovante externo
              e que os descontos já foram aplicados.
            </label>
            <Button type="submit" className="w-full" disabled={!canSubmit || blocked}>
              Confirmar registro do consumo
            </Button>
          </section>
        )}
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  )
}
const titles: Record<Draft['kind'], string> = {
  purchase: 'Registrar consumo comprovado',
  voucher: 'Gerar voucher personalizado',
  campaign: 'Criar campanha personalizada',
  consent: 'Autorização de marketing',
  credit: 'Configuração da linha de crédito',
  cancelVoucher: 'Cancelar voucher',
}
function CrmDialog({
  draft,
  data,
  unitId,
  busy,
  pending,
  error,
  onClose,
  onSubmit,
  onRetry,
}: {
  draft: Draft
  data: CrmWorkspaceData
  unitId: string
  busy: boolean
  pending: boolean
  error: string
  onClose: () => void
  onSubmit: (intent: CrmIntent) => void
  onRetry: () => void
}) {
  const [confirmed, setConfirmed] = useState(false)
  const [title, setTitle] = useState('')
  const blocked = busy || pending
  const tutor = 'tutor' in draft ? draft.tutor : null
  const activeVoucher = tutor
    ? data.vouchers.find((v) => v.tutorId === tutor.id && v.status === 'active')
    : undefined
  const submit = () => {
    if (blocked || !confirmed) return
    switch (draft.kind) {
      case 'consent':
        onSubmit({
          action: 'consent.set',
          payload: { tutorId: draft.tutor.id, granted: draft.granted },
        })
        break
      case 'credit':
        onSubmit({ action: 'credit.set', payload: { enabled: draft.enabled } })
        break
      case 'voucher':
        onSubmit({ action: 'voucher.create', payload: { tutorId: draft.tutor.id } })
        break
      case 'campaign':
        onSubmit({
          action: 'campaign.create',
          payload: {
            tutorId: draft.tutor.id,
            ...(activeVoucher ? { voucherId: activeVoucher.id } : {}),
            ...(title.trim() ? { title: title.trim() } : {}),
          },
        })
        break
      case 'cancelVoucher':
        onSubmit({ action: 'voucher.cancel', payload: { voucherId: draft.voucher.id } })
        break
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !blocked) onClose()
      }}
    >
      <DialogContent
        className="max-h-[92vh] max-w-[calc(100vw-1.25rem)] overflow-y-auto rounded-xl sm:max-w-2xl"
        onEscapeKeyDown={(e) => {
          if (blocked) e.preventDefault()
        }}
        onPointerDownOutside={(e) => {
          if (blocked) e.preventDefault()
        }}
      >
        <DialogHeader>
          <DialogTitle>{titles[draft.kind]}</DialogTitle>
          <DialogDescription>
            {tutor?.name ??
              (draft.kind === 'cancelVoucher' ? draft.voucher.tutorName : 'Unidade selecionada')}
          </DialogDescription>
        </DialogHeader>
        {draft.kind === 'purchase' ? (
          <PurchaseRecordForm
            tutor={draft.tutor}
            data={data}
            unitId={unitId}
            blocked={blocked}
            onSubmit={onSubmit}
          />
        ) : (
          <fieldset disabled={blocked} className="space-y-4 disabled:opacity-75">
            {draft.kind === 'consent' && (
              <p className="text-sm">
                {draft.granted
                  ? 'Registre somente com autorização expressa do tutor para receber ofertas personalizadas. Esta declaração será auditada.'
                  : 'Revogar impedirá novas campanhas e vouchers e cancelará o voucher ativo eventualmente existente. O cashback permanece disponível.'}
              </p>
            )}
            {draft.kind === 'voucher' && (
              <p className="text-sm">
                O servidor calcula o desconto de 3% a 10% pelo histórico e pelo tempo sem consumir,
                com validade de 30 dias. Quando há um item favorito, a oferta é específica para ele.
                O voucher não realiza disparo de mensagem nem pagamento.
              </p>
            )}
            {draft.kind === 'campaign' && (
              <>
                <p className="text-sm">
                  Gere um flyer e texto personalizados com nome do tutor e dos pets para revisão.{' '}
                  {activeVoucher
                    ? `O voucher ativo de ${activeVoucher.discountPercent}% será vinculado.`
                    : 'Um voucher será gerado pelo servidor.'}{' '}
                  Nenhum conteúdo será enviado automaticamente.
                </p>
                <Field name="Título (opcional)">
                  <Input
                    value={title}
                    maxLength={120}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="O servidor sugere o título se vazio"
                  />
                </Field>
              </>
            )}
            {draft.kind === 'credit' && (
              <p className="text-sm">
                {draft.enabled
                  ? 'Habilitar a configuração da linha de crédito'
                  : 'Desabilitar a configuração da linha de crédito'}{' '}
                nesta unidade. Não concede limite, não aprova crédito, não cobra e não modifica
                contas já registradas. Os vouchers continuam disponíveis mediante consentimento.
              </p>
            )}
            {draft.kind === 'cancelVoucher' && (
              <p className="text-sm">
                O voucher de {draft.voucher.discountPercent}% será cancelado e não poderá ser
                utilizado.
              </p>
            )}
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-1 h-4 w-4 shrink-0 accent-primary"
              />
              {draft.kind === 'consent' && draft.granted
                ? 'Confirmo que o tutor autorizou expressamente o marketing.'
                : 'Confirmo a operação acima.'}
            </label>
          </fieldset>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </p>
        )}
        {pending && (
          <p className="text-sm text-muted-foreground">
            A confirmação não chegou. Reenvie a mesma operação usando a chave original, sem gerar
            novo registro.
          </p>
        )}
        <DialogFooter>
          {!pending && (
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              Voltar
            </Button>
          )}
          {pending ? (
            <Button type="button" disabled={busy} onClick={onRetry}>
              {busy ? 'Confirmando…' : 'Reenviar mesma operação'}
            </Button>
          ) : (
            draft.kind !== 'purchase' && (
              <Button
                type="button"
                disabled={busy || !confirmed}
                onClick={submit}
                variant={draft.kind === 'cancelVoucher' ? 'destructive' : 'default'}
              >
                {busy
                  ? 'Registrando…'
                  : draft.kind === 'consent'
                    ? draft.granted
                      ? 'Confirmar autorização'
                      : 'Confirmar revogação'
                    : draft.kind === 'campaign'
                      ? 'Criar rascunho'
                      : draft.kind === 'voucher'
                        ? 'Confirmar geração'
                        : draft.kind === 'cancelVoucher'
                          ? 'Confirmar cancelamento'
                          : 'Salvar configuração'}
              </Button>
            )
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
export function CrmWorkspace({
  unitId,
  actorId,
  roles,
  timezone,
  onBusyChange,
}: {
  unitId: string
  actorId: string
  roles: readonly string[]
  timezone: string
  onBusyChange?: (busy: boolean) => void
}) {
  const [data, setData] = useState<CrmWorkspaceData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [selectedId, setSelectedId] = useState('')
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState('clients')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<Pending | null>(null)
  const [previousIntents, setPreviousIntents] = useState(() => unresolvedIntents(actorId, unitId))
  const lock = useRef(false)
  const canRead = roles.some((role) => adminRoles.includes(role))
  useEffect(() => {
    if (!canRead) return
    let active = true
    setLoading(true)
    setData(null)
    setError('')
    const load = async () => {
      try {
        const confirmed = await reconcileStoredIntents(actorId, unitId, () => active)
        const result = await loadCrm(unitId)
        if (active) {
          setData(result)
          setPreviousIntents(unresolvedIntents(actorId, unitId))
          if (confirmed) setNotice('Operação anterior localizada e confirmada pelo servidor.')
        }
      } catch (e) {
        if (active) setError(errorText(e))
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [actorId, unitId, refresh, canRead])
  useEffect(() => {
    if (!busy && !pending) return
    const preventUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', preventUnload)
    return () => window.removeEventListener('beforeunload', preventUnload)
  }, [busy, pending])
  const run = async (intent: CrmIntent, existing?: Pending) => {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    onBusyChange?.(true)
    setFormError('')
    setNotice('')
    let attempt = existing
    let uncertain = false
    try {
      attempt ??= await reserveIntent(actorId, unitId, intent)
      await executeCrm(unitId, attempt.intent, attempt.key)
      clearIntent(attempt)
      setPending(null)
      setDraft(null)
      setNotice('Operação confirmada pelo servidor.')
      setRefresh((n) => n + 1)
    } catch (e) {
      if (!attempt)
        setFormError(
          e instanceof CrmApiError
            ? e.message
            : 'Não foi possível preservar a chave de confirmação neste navegador. Permita armazenamento de sessão e tente novamente.',
        )
      else {
        setFormError(errorText(e))
        uncertain = Boolean(
          existing || attempt.resumed || !(e instanceof CrmApiError) || e.uncertain,
        )
        if (uncertain) setPending(attempt)
        else {
          clearIntent(attempt)
          setPending(null)
        }
      }
    } finally {
      lock.current = false
      setBusy(false)
      setPreviousIntents(unresolvedIntents(actorId, unitId))
      onBusyChange?.(uncertain)
    }
  }
  const open = (next: Draft) => {
    setFormError('')
    setNotice('')
    setDraft(next)
  }
  const refreshData = () => {
    setNotice('')
    setRefresh((n) => n + 1)
  }
  if (!canRead)
    return (
      <Empty>
        CRM restrito aos perfis administrativos autorizados com autenticação em duas etapas.
      </Empty>
    )
  if (!data)
    return (
      <section className="space-y-4 rounded-xl bg-background p-4">
        <Heading
          title="CRM"
          action={
            <Button variant="outline" disabled={loading} onClick={refreshData}>
              <RefreshCw className="mr-1.5 h-4 w-4" />
              Recarregar
            </Button>
          }
        />
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            Carregando dados do CRM...
          </p>
        )}
      </section>
    )
  const selected = data.tutors.find((tutor) => tutor.id === selectedId)
  const blocked = busy || Boolean(pending) || loading
  const normalized = search.trim().toLocaleLowerCase('pt-BR')
  const filtered = data.tutors.filter((tutor) =>
    [tutor.name, ...tutor.pets.map((pet) => pet.name)].some((name) =>
      name.toLocaleLowerCase('pt-BR').includes(normalized),
    ),
  )
  const consentCount = data.tutors.filter((tutor) => tutor.consent).length
  return (
    <section
      className="min-w-0 space-y-6 rounded-xl bg-background p-3 sm:p-5 lg:p-7"
      aria-label="CRM da unidade"
    >
      <Heading
        title="CRM e fidelidade"
        subtitle="Trajetória dos clientes, cashback, ofertas personalizadas e consentimentos."
        action={
          <Button size="sm" variant="outline" disabled={blocked} onClick={refreshData}>
            <RefreshCw className="mr-1.5 h-4 w-4" />
            Atualizar
          </Button>
        }
      />
      <p className="text-sm text-muted-foreground">
        Os indicadores vêm dos consumos registrados no CRM mediante comprovante externo. A
        integração com PDV, estoque por lote e financeiro geral ainda não está disponível. O
        histórico recente exibe até 200 registros por tutor; as métricas abrangem todo o histórico.
      </p>
      {data.historyTruncated && (
        <p role="status" className="text-sm text-muted-foreground">
          Há registros anteriores ao limite recente de 200 por tutor. A paginação do histórico
          detalhado permanece pendente.
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-lg bg-emerald-100 p-3 text-sm text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
        >
          {notice}
        </p>
      )}
      {previousIntents && !pending && (
        <p
          role="status"
          className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200"
        >
          Há registro anterior sem confirmação. Atualize para reconciliar com o servidor ou reenvie
          exatamente a mesma solicitação; não tente registrar outra compra antes de confirmar.
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          title="Tutores cadastrados"
          value={number(data.tutors.length)}
          icon={<Users className="h-4 w-4 shrink-0" />}
        />
        <Stat
          title="Marketing autorizado"
          value={number(consentCount)}
          icon={<HeartHandshake className="h-4 w-4 shrink-0" />}
        />
        <Stat
          title="Saldo de cashback"
          value={money(data.tutors.reduce((sum, tutor) => sum + tutor.cashbackBalanceCents, 0))}
          icon={<Gift className="h-4 w-4 shrink-0" />}
        />
        <Stat
          title="Campanhas recentes"
          value={number(data.campaigns.length)}
          detail="Rascunhos, sem envio"
          icon={<Megaphone className="h-4 w-4 shrink-0" />}
        />
      </div>
      <Tabs value={tab} onValueChange={setTab} className="space-y-5">
        <div className="overflow-x-auto pb-1">
          <TabsList className="h-auto min-w-max justify-start gap-1 bg-muted/45 p-1.5">
            <TabsTrigger value="clients" className="px-3 py-2">
              <Users className="mr-1.5 h-4 w-4" />
              Clientes
            </TabsTrigger>
            <TabsTrigger value="campaigns" className="px-3 py-2">
              <Megaphone className="mr-1.5 h-4 w-4" />
              Campanhas e vouchers
            </TabsTrigger>
            <TabsTrigger value="preferences" className="px-3 py-2">
              <Settings className="mr-1.5 h-4 w-4" />
              Preferências
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="clients" className="space-y-5">
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(12rem,18rem)_minmax(0,1fr)]">
            <aside className={`${selected ? 'hidden lg:block' : ''} space-y-3`}>
              <Field name="Buscar tutor ou pet">
                <div className="relative">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    type="search"
                    className="pl-9"
                    placeholder="Nome do tutor ou pet"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </Field>
              {!filtered.length ? (
                <Empty>Nenhum tutor encontrado. Cadastre-o em Tutores e animais.</Empty>
              ) : (
                <div className="max-h-[60vh] space-y-1 overflow-y-auto pr-1">
                  {filtered.map((tutor) => (
                    <button
                      key={tutor.id}
                      type="button"
                      aria-pressed={selected?.id === tutor.id}
                      onClick={() => setSelectedId(tutor.id)}
                      className={`w-full rounded-lg px-3 py-3 text-left transition-colors hover:bg-muted ${selected?.id === tutor.id ? 'bg-primary/10 text-primary' : 'bg-muted/25'}`}
                    >
                      <p className="font-medium break-words">{tutor.name}</p>
                      <p className="text-xs text-muted-foreground break-words">
                        {tutor.pets.map((pet) => pet.name).join(', ') || 'Sem pet cadastrado'}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </aside>
            {selected ? (
              <div className="min-w-0 space-y-3">
                <Button
                  size="sm"
                  variant="ghost"
                  className="lg:hidden"
                  onClick={() => setSelectedId('')}
                >
                  <ArrowLeft className="mr-1.5 h-4 w-4" />
                  Voltar aos clientes
                </Button>
                <TutorDetails
                  tutor={selected}
                  unitId={unitId}
                  data={data}
                  timezone={timezone}
                  blocked={blocked}
                  open={open}
                />
              </div>
            ) : (
              <Empty>
                {data.tutors.length
                  ? 'Selecione um cliente para consultar seu histórico e benefícios.'
                  : 'Cadastre os tutores e seus animais para começar a acompanhar a trajetória de consumo.'}
              </Empty>
            )}
          </div>
        </TabsContent>
        <TabsContent value="campaigns" className="space-y-6">
          <Heading
            title="Campanhas e vouchers"
            subtitle="Rascunhos personalizados com descontos calculados pelo servidor. Exibe registros recentes."
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setSelectedId('')
                  setTab('clients')
                }}
              >
                Escolher cliente
              </Button>
            }
          />
          <section className="space-y-3">
            <h4 className="font-semibold">Vouchers recentes</h4>
            {!data.vouchers.length ? (
              <Empty>Nenhum voucher registrado.</Empty>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {data.vouchers.map((voucher) => (
                  <VoucherCard
                    key={voucher.id}
                    voucher={voucher}
                    unitId={unitId}
                    timezone={timezone}
                    consent={data.tutors.some(
                      (customer) => customer.id === voucher.tutorId && customer.consent,
                    )}
                    blocked={blocked}
                    onCancel={() => open({ kind: 'cancelVoucher', voucher })}
                  />
                ))}
              </div>
            )}
          </section>
          <section className="space-y-3">
            <h4 className="font-semibold">Flyers e conteúdo de campanhas</h4>
            {!data.campaigns.length ? (
              <Empty>Nenhum rascunho registrado.</Empty>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {data.campaigns.map((campaign) => (
                  <CampaignCard
                    key={campaign.id}
                    campaign={campaign}
                    unitId={unitId}
                    blocked={blocked}
                    voucher={data.vouchers.find((voucher) => voucher.id === campaign.voucherId)}
                    timezone={timezone}
                    consent={data.tutors.some(
                      (customer) => customer.id === campaign.tutorId && customer.consent,
                    )}
                  />
                ))}
              </div>
            )}
          </section>
          <section className="space-y-2 rounded-xl bg-muted/40 p-4">
            <h4 className="flex items-center gap-2 font-semibold">
              <ArrowDownRight className="h-4 w-4" />
              Campanhas de validade em estoque
            </h4>
            <p className="text-sm text-muted-foreground">
              Ainda indisponíveis: não existe fonte validada de lotes e vencimentos nesta etapa.
              Quando integrada, a regra solicitada será desconto de 10% faltando 90 dias, 20%
              faltando 60 dias e 30% faltando 30 dias, para consumidores do produto.
            </p>
          </section>
        </TabsContent>
        <TabsContent value="preferences" className="space-y-4">
          <Heading title="Preferências comerciais" />
          <section className="flex flex-wrap items-start justify-between gap-3 rounded-xl bg-muted/35 p-4">
            <div className="max-w-xl space-y-2">
              <p className="font-semibold">Linha de crédito opcional</p>
              <Badge variant="secondary">
                {data.creditEnabled ? 'Ativada na configuração' : 'Desativada'}
              </Badge>
              <p className="text-sm text-muted-foreground">
                Configuração da unidade apenas. Não concede limite, oferta financeira real ou
                aprovação automática de crédito. Vouchers podem ser gerados com autorização de
                marketing; sua integração ao financeiro geral permanece pendente.
              </p>
            </div>
            <Button
              variant="outline"
              disabled={blocked}
              onClick={() => open({ kind: 'credit', enabled: !data.creditEnabled })}
            >
              {data.creditEnabled ? 'Desativar linha de crédito' : 'Ativar linha de crédito'}
            </Button>
          </section>
          <section className="space-y-2 rounded-xl bg-muted/35 p-4">
            <h4 className="font-semibold">Cashback</h4>
            <p className="text-sm text-muted-foreground">
              A taxa começa em 3%, pode evoluir conforme compras e ticket médio qualificado, e é
              recalculada por inatividade. O saldo é aplicado obrigatoriamente na próxima compra
              registrada. Os valores são calculados pelo servidor, sem ajuste manual nesta tela.
            </p>
          </section>
        </TabsContent>
      </Tabs>
      {draft && (
        <CrmDialog
          draft={draft}
          data={data}
          unitId={unitId}
          busy={busy}
          pending={Boolean(pending)}
          error={formError}
          onClose={() => setDraft(null)}
          onSubmit={(intent) => {
            if (!pending) void run(intent)
          }}
          onRetry={() => {
            if (pending) void run(pending.intent, pending)
          }}
        />
      )}
    </section>
  )
}
