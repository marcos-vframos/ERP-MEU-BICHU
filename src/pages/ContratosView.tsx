import React, { useMemo, useState } from 'react'
import {
  BadgeCheck,
  Cake,
  CalendarClock,
  Dog,
  LogIn,
  MailCheck,
  Package,
  PenLine,
  Plus,
  ScrollText,
  Wallet,
} from 'lucide-react'
import {
  CONTRACT_KIND_LABELS,
  CONTRACT_STATUS_LABELS,
  type ContractCharge,
  type ContractKind,
  type ContractStatus,
  type PetContract,
} from '@/types/contract'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { EmptyState } from '@/components/EmptyState'
import { useAppState } from '@/contexts/AppStateContext'
import { useContractState } from '@/contexts/ContractStateContext'
import { useCrmState } from '@/contexts/CrmStateContext'

const brl = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

const fmtDate = (iso?: string) => {
  if (!iso) return '—'
  const [y, m, d] = iso.split('-')
  return d ? `${d}/${m}/${y}` : iso
}

const STATUS_STYLES: Record<ContractStatus, string> = {
  ativo: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  suspenso: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
  cancelado: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200',
  encerrado: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
}

const CHARGE_STATUS_STYLES: Record<'pago' | 'aberto', string> = {
  pago: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  aberto: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
}

/** Status da cobrança resolvido pelo lançamento vinculado no financeiro */
const chargeStatus = (entryStatus?: string): 'pago' | 'aberto' =>
  entryStatus === 'pago' ? 'pago' : 'aberto'

/* ------------------------------------------------------------------ */
/* Diálogo: assinar novo contrato                                      */
/* ------------------------------------------------------------------ */

interface NewContractDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const NewContractDialog: React.FC<NewContractDialogProps> = ({ open, onOpenChange }) => {
  const { tutors, pets } = useAppState()
  const { createContract } = useContractState()

  const [tutorId, setTutorId] = useState('')
  const [petId, setPetId] = useState('')
  const [kind, setKind] = useState<ContractKind>('plano_saude')
  const [planLabel, setPlanLabel] = useState('')
  const [monthlyAmount, setMonthlyAmount] = useState('')
  const [billingDay, setBillingDay] = useState('5')
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [notes, setNotes] = useState('')
  const [responsibleName, setResponsibleName] = useState('')
  const [responsibleDocument, setResponsibleDocument] = useState('')

  const tutorPets = useMemo(() => pets.filter((p) => p.tutorId === tutorId), [pets, tutorId])

  const reset = () => {
    setTutorId('')
    setPetId('')
    setKind('plano_saude')
    setPlanLabel('')
    setMonthlyAmount('')
    setBillingDay('5')
    setStartDate(new Date().toISOString().slice(0, 10))
    setNotes('')
    setResponsibleName('')
    setResponsibleDocument('')
  }

  const submit = () => {
    const result = createContract({
      kind,
      planLabel,
      tutorId,
      petId,
      monthlyAmount: Number(monthlyAmount.replace(',', '.')) || 0,
      billingDay: Number(billingDay) || 1,
      startDate,
      notes: notes.trim() || undefined,
      responsibleName,
      responsibleDocument,
    })
    if (result.success) {
      reset()
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <PenLine className="h-4 w-4 text-muted-foreground" /> Assinar novo contrato
          </DialogTitle>
          <DialogDescription className="text-xs">
            A assinatura digital registra nome e documento do responsável no ato da criação; a
            cobrança da competência corrente é lançada em Contas a Receber.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ctr-tutor">Tutor</Label>
            <Select
              value={tutorId}
              onValueChange={(v) => {
                setTutorId(v)
                setPetId('')
              }}
            >
              <SelectTrigger id="ctr-tutor">
                <SelectValue placeholder="Selecione o tutor" />
              </SelectTrigger>
              <SelectContent>
                {tutors.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ctr-pet">Pet</Label>
            <Select value={petId} onValueChange={setPetId} disabled={!tutorId}>
              <SelectTrigger id="ctr-pet">
                <SelectValue
                  placeholder={tutorId ? 'Selecione o pet' : 'Escolha o tutor primeiro'}
                />
              </SelectTrigger>
              <SelectContent>
                {tutorPets.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ctr-kind">Tipo de contrato</Label>
            <Select value={kind} onValueChange={(v) => setKind(v as ContractKind)}>
              <SelectTrigger id="ctr-kind">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(CONTRACT_KIND_LABELS) as ContractKind[]).map((k) => (
                  <SelectItem key={k} value={k}>
                    {CONTRACT_KIND_LABELS[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ctr-plan">Plano / serviço contratado</Label>
            <Input
              id="ctr-plan"
              value={planLabel}
              onChange={(e) => setPlanLabel(e.target.value)}
              placeholder="Ex.: Plano Saúde Pet — Clínica Geral"
              autoComplete="off"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ctr-amount">Valor mensal (R$)</Label>
            <Input
              id="ctr-amount"
              value={monthlyAmount}
              onChange={(e) => setMonthlyAmount(e.target.value)}
              inputMode="decimal"
              placeholder="189,90"
              autoComplete="off"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ctr-day">Dia de vencimento (1–28)</Label>
            <Input
              id="ctr-day"
              value={billingDay}
              onChange={(e) => setBillingDay(e.target.value)}
              inputMode="numeric"
              autoComplete="off"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ctr-start">Início</Label>
            <Input
              id="ctr-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="ctr-notes">Observações (opcional)</Label>
            <Textarea
              id="ctr-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2 rounded-lg border bg-muted/30 p-3">
            <p className="flex items-center gap-1.5 text-xs font-medium">
              <PenLine className="h-3.5 w-3.5 text-muted-foreground" /> Assinatura digital do
              responsável
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ctr-sign-name">Nome do responsável</Label>
                <Input
                  id="ctr-sign-name"
                  value={responsibleName}
                  onChange={(e) => setResponsibleName(e.target.value)}
                  autoComplete="off"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ctr-sign-doc">CPF/CNPJ do responsável</Label>
                <Input
                  id="ctr-sign-doc"
                  value={responsibleDocument}
                  onChange={(e) => setResponsibleDocument(e.target.value)}
                  inputMode="numeric"
                  placeholder="000.000.000-00"
                  autoComplete="off"
                />
              </div>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={submit} className="gap-1.5">
            <BadgeCheck className="h-4 w-4" /> Assinar contrato
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ */
/* Aba Contratos                                                       */
/* ------------------------------------------------------------------ */

const ContractRow: React.FC<{ contract: PetContract }> = ({ contract }) => {
  const { tutors, pets, financeEntries } = useAppState()
  const { setContractStatus, chargesForContract } = useContractState()

  const tutor = tutors.find((t) => t.id === contract.tutorId)
  const pet = pets.find((p) => p.id === contract.petId)
  const contractCharges = chargesForContract(contract.id)
  const entryById = useMemo(() => new Map(financeEntries.map((e) => [e.id, e])), [financeEntries])

  return (
    <div className="p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-semibold">{contract.planLabel}</p>
        <Badge className={cn('text-[10px]', STATUS_STYLES[contract.status])}>
          {CONTRACT_STATUS_LABELS[contract.status]}
        </Badge>
        <Badge variant="outline" className="text-[10px]">
          {CONTRACT_KIND_LABELS[contract.kind]}
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground">
        {pet?.name ?? 'Pet'} • {tutor?.name ?? 'Tutor'} • vence dia {contract.billingDay} • início{' '}
        {fmtDate(contract.startDate)}
        {contract.endDate ? ` • fim ${fmtDate(contract.endDate)}` : ''}
      </p>
      {contract.signature && (
        <p className="mt-1 text-[11px] text-muted-foreground">
          Assinado digitalmente por {contract.signature.professionalName} (
          {contract.signature.credential})
        </p>
      )}

      {contractCharges.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs">
          {contractCharges.map((ch) => {
            const entry = ch.financeEntryId ? entryById.get(ch.financeEntryId) : undefined
            const status = chargeStatus(entry?.status)
            return (
              <li key={ch.id} className="flex items-center gap-2">
                <CalendarClock className="h-3 w-3 text-muted-foreground" />
                <span className="text-muted-foreground">
                  {fmtDate(ch.periodDate)} — {ch.description}
                </span>
                <Badge className={cn('text-[10px]', CHARGE_STATUS_STYLES[status])}>
                  {status === 'pago' ? 'Pago' : 'Pendente'}
                </Badge>
                <span className="ml-auto font-medium tabular-nums">{brl(ch.amount)}</span>
              </li>
            )
          })}
        </ul>
      )}

      <div className="mt-2 flex flex-wrap gap-1.5">
        {contract.status !== 'ativo' && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            onClick={() => setContractStatus(contract.id, 'ativo')}
          >
            Reativar
          </Button>
        )}
        {contract.status === 'ativo' && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            onClick={() => setContractStatus(contract.id, 'suspenso')}
          >
            Suspender
          </Button>
        )}
        {contract.status !== 'cancelado' && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs text-red-600 hover:text-red-600"
            onClick={() => setContractStatus(contract.id, 'cancelado')}
          >
            Cancelar contrato
          </Button>
        )}
      </div>
    </div>
  )
}

const ContractsPanel: React.FC = () => {
  const { contracts, ensureMonthlyCharges } = useContractState()
  const [dialogOpen, setDialogOpen] = useState(false)

  // Gera as cobranças do mês corrente para contratos ativos sem cobrança (idempotente)
  React.useEffect(() => {
    ensureMonthlyCharges()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3 border-b border-border/50">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <ScrollText className="h-4 w-4 text-muted-foreground" /> Contratos e Assinaturas
            </CardTitle>
            <CardDescription className="text-xs">
              Planos, mensalidades, hotel/creche e contratos personalizados com cobrança recorrente.
            </CardDescription>
          </div>
          <Button size="sm" className="gap-1.5" onClick={() => setDialogOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Assinar novo contrato
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {contracts.length === 0 ? (
            <EmptyState
              title="Nenhum contrato assinado"
              description="Assine o primeiro contrato desta empresa para iniciar a cobrança recorrente."
            />
          ) : (
            <div className="divide-y divide-border/40">
              {contracts.map((c) => (
                <ContractRow key={c.id} contract={c} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      <NewContractDialog open={dialogOpen} onOpenChange={setDialogOpen} />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Aba Check-ins                                                       */
/* ------------------------------------------------------------------ */

const CheckInsPanel: React.FC = () => {
  const { contracts, checkIns, registerCheckIn } = useContractState()

  const hotelContracts = contracts.filter((c) => c.kind === 'hotel_creche' && c.status === 'ativo')

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <LogIn className="h-4 w-4 text-muted-foreground" /> Check-ins de Hotel/Creche
          </CardTitle>
          <CardDescription className="text-xs">
            Cada check-in registrado gera uma cobrança (diária) em Contas a Receber, vinculada ao
            contrato.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {checkIns.length === 0 ? (
            <EmptyState
              title="Nenhum check-in neste mês"
              description="Check-ins de hotel e creche registrados no painel abaixo aparecem nesta lista."
            />
          ) : (
            <div className="divide-y divide-border/40">
              {checkIns.map((ci) => (
                <div key={ci.id} className="flex items-center gap-3 p-3.5">
                  <Dog className="h-4 w-4 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{ci.petName || 'Pet'}</p>
                    <p className="text-xs text-muted-foreground">
                      {fmtDate(ci.checkInDate)} • contrato{' '}
                      {contracts.find((c) => c.id === ci.contractId)?.planLabel ?? ci.contractId}
                      {ci.notes ? ` • ${ci.notes}` : ''}
                    </p>
                  </div>
                  <Badge className={cn('text-[10px]', CHARGE_STATUS_STYLES.aberto)}>
                    {ci.financeEntryId ? 'Cobrado' : 'Sem cobrança'}
                  </Badge>
                  <span className="text-sm font-semibold tabular-nums">{brl(ci.amount)}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Dog className="h-4 w-4 text-muted-foreground" /> Registrar check-in
          </CardTitle>
          <CardDescription className="text-xs">
            Contratos de hotel/creche ativos disponíveis para check-in de hoje.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {hotelContracts.length === 0 ? (
            <EmptyState
              title="Nenhum contrato ativo"
              description="Ative um contrato de hotel ou creche na aba Contratos para liberar o check-in."
            />
          ) : (
            <div className="divide-y divide-border/40">
              {hotelContracts.map((c) => (
                <div key={c.id} className="flex items-center gap-3 p-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{c.planLabel}</p>
                    <p className="text-xs text-muted-foreground">
                      Diária referência {brl(c.monthlyAmount)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    className="h-8 gap-1.5 text-xs"
                    onClick={() => registerCheckIn(c.id)}
                  >
                    <LogIn className="h-3.5 w-3.5" /> Registrar check-in
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Tela Contratos                                                      */
/* ------------------------------------------------------------------ */

export const ContratosView: React.FC = () => {
  const { currentCompany, currentProfile } = useAppState()
  const { contracts, charges, checkIns } = useContractState()

  const lastUpdateLabel = new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 text-lg font-semibold">
            <Wallet className="h-5 w-5 text-muted-foreground" /> Contratos e Assinaturas
          </h1>
          <p className="text-xs text-muted-foreground">
            {currentCompany.name} • assinatura digital, cobrança recorrente e check-ins •{' '}
            {currentProfile.name}
          </p>
          <p className="text-[10px] text-muted-foreground tabular-nums">
            Última atualização {lastUpdateLabel}
          </p>
        </div>
        <div className="flex gap-3 text-xs">
          <span className="rounded-lg border px-3 py-1.5">
            Contratos: <strong className="tabular-nums">{contracts.length}</strong>
          </span>
          <span className="rounded-lg border px-3 py-1.5">
            Cobranças: <strong className="tabular-nums">{charges.length}</strong>
          </span>
          <span className="rounded-lg border px-3 py-1.5">
            Check-ins: <strong className="tabular-nums">{checkIns.length}</strong>
          </span>
        </div>
      </div>

      <Tabs defaultValue="contratos">
        <TabsList className="flex w-full flex-wrap sm:w-auto">
          <TabsTrigger value="contratos" className="text-xs sm:text-sm">
            Contratos
          </TabsTrigger>
          <TabsTrigger value="checkins" className="text-xs sm:text-sm">
            Check-ins
          </TabsTrigger>
        </TabsList>
        <TabsContent value="contratos" className="mt-4">
          <ContractsPanel />
        </TabsContent>
        <TabsContent value="checkins" className="mt-4">
          <CheckInsPanel />
        </TabsContent>
      </Tabs>
    </div>
  )
}
