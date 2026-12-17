import React, { useMemo, useState } from 'react'
import {
  Cake,
  CheckCircle2,
  HeartHandshake,
  Package,
  Star,
  Syringe,
  UserRound,
  Users,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { EmptyState } from '@/components/EmptyState'
import { useAppState } from '@/contexts/AppStateContext'
import { CRM_CAMPAIGNS, type CrmCampaignId } from '@/types/contract'
import { useCrmState } from '@/contexts/CrmStateContext'

const fmtDate = (iso?: string) => {
  if (!iso) return '—'
  const [y, m, d] = iso.split('-')
  return d ? `${d}/${m}/${y}` : iso
}

const CAMPAIGN_ICONS: Record<CrmCampaignId, React.ComponentType<{ className?: string }>> = {
  vacina_vencendo: Syringe,
  recompra_racao: Package,
  cliente_inativo: UserRound,
  aniversario: Cake,
}

/* ------------------------------------------------------------------ */
/* Painel de uma campanha (alvos sugeridos + registrar contato)        */
/* ------------------------------------------------------------------ */

const CampaignPanel: React.FC<{ campaignId: CrmCampaignId }> = ({ campaignId }) => {
  const { campaignTargets, doneKeys, toggleContactDone } = useCrmState()
  const targets = useMemo(() => campaignTargets(campaignId), [campaignTargets, campaignId])
  const [contacted, setContacted] = useState<Record<string, string>>({})

  const pending = targets.filter((t) => !doneKeys.has(t.key))

  return (
    <Card>
      <CardHeader className="pb-3 border-b border-border/50">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          Alvos sugeridos ({targets.length})
        </CardTitle>
        <CardDescription className="text-xs">
          {pending.length > 0
            ? `${pending.length} contato(s) pendente(s) — registrar o contato marca o alvo como feito.`
            : 'Nenhum contato pendente nesta campanha.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {targets.length === 0 ? (
          <EmptyState
            title="Nenhum alvo nesta campanha"
            description="Nenhum pet ou tutor se encaixa nesta campanha hoje. A lista é atualizada a cada dia."
          />
        ) : (
          <div className="divide-y divide-border/40">
            {targets.map((t) => {
              const isDone = doneKeys.has(t.key)
              const note = contacted[t.key]
              return (
                <div key={t.key} className={cn('p-3.5', isDone && 'opacity-60')}>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium">
                      {t.petName ? `${t.petName} — ` : ''}
                      {t.tutorName}
                    </p>
                    {isDone && (
                      <Badge className="bg-emerald-100 text-[10px] text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                        <CheckCircle2 className="mr-1 h-3 w-3" /> Contato feito
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t.reason} • contato: {t.contact}
                  </p>
                  {!isDone && (
                    <div className="mt-2 flex flex-wrap items-end gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <Textarea
                          aria-label={`Observação do contato com ${t.tutorName}`}
                          value={note ?? ''}
                          onChange={(e) =>
                            setContacted((prev) => ({ ...prev, [t.key]: e.target.value }))
                          }
                          rows={2}
                          placeholder="Resumo do contato (opcional)…"
                          className="min-h-[36px] text-xs"
                        />
                      </div>
                      <Button
                        size="sm"
                        className="h-8 gap-1.5 text-xs"
                        onClick={() => toggleContactDone(t.key)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Registrar contato
                      </Button>
                    </div>
                  )}
                  {isDone && note && (
                    <p className="mt-1 text-[11px] italic text-muted-foreground">{note}</p>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/* Painel de satisfação                                                */
/* ------------------------------------------------------------------ */

const SatisfactionPanel: React.FC = () => {
  const { satisfaction, satisfactionAverage, satisfactionDistribution } = useCrmState()

  const comments = satisfaction
    .filter((s) => s.comment)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 6)

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-3 border-b border-border/50">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Star className="h-4 w-4 text-muted-foreground" /> Média geral
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-center gap-4 p-4">
            <span className="text-4xl font-bold tabular-nums">
              {satisfactionAverage.toFixed(1)}
            </span>
            <div className="text-xs text-muted-foreground">
              <div className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    className={cn(
                      'h-4 w-4',
                      n <= Math.round(satisfactionAverage)
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-muted-foreground/40',
                    )}
                  />
                ))}
              </div>
              <p className="mt-1">{satisfaction.length} resposta(s)</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3 border-b border-border/50">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <HeartHandshake className="h-4 w-4 text-muted-foreground" /> Distribuição por nota
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 p-4">
            {([5, 4, 3, 2, 1] as const).map((n) => {
              const count = satisfactionDistribution[n]
              const pct = satisfaction.length > 0 ? (count / satisfaction.length) * 100 : 0
              return (
                <div key={n} className="flex items-center gap-2 text-xs">
                  <span className="w-8 tabular-nums text-muted-foreground">{n} ★</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary/70"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-8 text-right tabular-nums text-muted-foreground">{count}</span>
                </div>
              )
            })}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold">Últimos comentários</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {comments.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              Nenhum comentário recebido ainda.
            </p>
          ) : (
            <div className="divide-y divide-border/40">
              {comments.map((s) => (
                <div key={s.id} className="p-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium">
                      {s.petName} — {s.tutorName}
                    </p>
                    <div className="flex gap-0.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={cn(
                            'h-3 w-3',
                            n <= s.rating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-muted-foreground/40',
                          )}
                        />
                      ))}
                    </div>
                    <span className="ml-auto text-[10px] text-muted-foreground">
                      {fmtDate(s.date)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">“{s.comment}”</p>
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
/* Tela CRM                                                            */
/* ------------------------------------------------------------------ */

export const CrmView: React.FC = () => {
  const { currentCompany, currentProfile } = useAppState()
  const { campaignTargets, doneKeys } = useCrmState()
  const [tab, setTab] = useState<CrmCampaignId | 'satisfacao'>('vacina_vencendo')

  const lastUpdateLabel = new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })

  const totalPending = useMemo(
    () =>
      CRM_CAMPAIGNS.reduce((acc, c) => {
        const targets = campaignTargets(c.id)
        return acc + targets.filter((t) => !doneKeys.has(t.key)).length
      }, 0),
    [campaignTargets, doneKeys],
  )

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
            <Users className="h-5 w-5 text-muted-foreground" /> CRM e Retenção
          </h1>
          <p className="text-xs text-muted-foreground">
            {currentCompany.name} • campanhas de retorno e pesquisa de satisfação •{' '}
            {currentProfile.name}
          </p>
          <p className="text-[10px] text-muted-foreground tabular-nums">
            Última atualização {lastUpdateLabel}
          </p>
        </div>
        <div className="flex gap-3 text-xs">
          <span className="rounded-lg border px-3 py-1.5">
            Contatos pendentes:{' '}
            <strong className={totalPending > 0 ? 'text-amber-600' : 'text-emerald-600'}>
              {totalPending}
            </strong>
          </span>
        </div>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as CrmCampaignId | 'satisfacao')}>
        <TabsList className="flex w-full flex-wrap sm:w-auto">
          {CRM_CAMPAIGNS.map((c) => {
            const Icon = CAMPAIGN_ICONS[c.id]
            return (
              <TabsTrigger key={c.id} value={c.id} className="gap-1.5 text-xs sm:text-sm">
                <Icon className="h-3.5 w-3.5" /> {c.label}
              </TabsTrigger>
            )
          })}
          <TabsTrigger value="satisfacao" className="gap-1.5 text-xs sm:text-sm">
            <Star className="h-3.5 w-3.5" /> Satisfação
          </TabsTrigger>
        </TabsList>

        {CRM_CAMPAIGNS.map((c) => (
          <TabsContent key={c.id} value={c.id} className="mt-4 space-y-4">
            <p className="text-xs text-muted-foreground">
              <strong className="text-foreground">{c.description}</strong> • gatilho: {c.trigger}
            </p>
            <CampaignPanel campaignId={c.id} />
          </TabsContent>
        ))}
        <TabsContent value="satisfacao" className="mt-4">
          <SatisfactionPanel />
        </TabsContent>
      </Tabs>
    </div>
  )
}
