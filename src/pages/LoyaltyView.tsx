import React, { useMemo, useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { useLoyaltyState } from '@/contexts/LoyaltyStateContext'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Gift, Trophy, Star, Sparkles, Award } from 'lucide-react'
import { LOYALTY_TIERS, factorLabel, fmtBrl } from '@/lib/loyaltyRules'
import type { LoyaltyTierId } from '@/types/loyalty'
import { EmptyState } from '@/components/EmptyState'

interface LoyaltyViewProps {
  /** Editar regra exige gerência (gerente/proprietário) */
  canEditRule: boolean
}

export const LoyaltyView: React.FC<LoyaltyViewProps> = ({ canEditRule }) => {
  const { tutors, pets } = useAppState()
  const {
    pointsPerBrl,
    tierThresholds,
    updateLoyaltyRule,
    benefits,
    accountForTutor,
    ranking,
    redemptions,
    redeemBenefit,
    scoreHistoryOnce,
  } = useLoyaltyState()

  // Pontua o histórico existente uma única vez (idempotente)
  React.useEffect(() => {
    scoreHistoryOnce()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [selectedTutorId, setSelectedTutorId] = useState<string>(ranking[0]?.account.tutorId ?? '')
  const [redeemForTutor, setRedeemForTutor] = useState<string | null>(null)

  // Regra editável (formulário)
  const [ruleFactor, setRuleFactor] = useState(String(pointsPerBrl))
  const [ruleBronze, setRuleBronze] = useState(String(tierThresholds.bronze))
  const [rulePrata, setRulePrata] = useState(String(tierThresholds.prata))
  const [ruleOuro, setRuleOuro] = useState(String(tierThresholds.ouro))

  const selected = useMemo(
    () => (selectedTutorId ? accountForTutor(selectedTutorId) : null),
    [selectedTutorId, accountForTutor],
  )

  const tierBadgeClass = (tierId: LoyaltyTierId) =>
    tierId === 'ouro'
      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
      : tierId === 'prata'
        ? 'bg-slate-400/20 text-slate-200 border-slate-400/40'
        : 'bg-orange-800/30 text-orange-300 border-orange-700/50'

  const petsOf = (tutorId: string) => pets.filter((p) => p.tutorId === tutorId)

  const handleSaveRule = () => {
    const factor = parseInt(ruleFactor, 10)
    const bronze = parseInt(ruleBronze, 10)
    const prata = parseInt(rulePrata, 10)
    const ouro = parseInt(ruleOuro, 10)
    if (!Number.isFinite(factor) || factor < 1) {
      return
    }
    if (
      [bronze, prata, ouro].some((v) => !Number.isFinite(v)) ||
      !(bronze <= prata && prata <= ouro)
    ) {
      return
    }
    updateLoyaltyRule({ pointsPerBrl: factor, tierThresholds: { bronze, prata, ouro } })
  }

  const totalPoints = ranking.reduce((acc, r) => acc + r.points, 0)

  return (
    <div className="space-y-6" aria-label="Área de fidelidade de clientes">
      {/* Regra atual + resumo */}
      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50 bg-muted/20">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Star className="w-4 h-4 text-muted-foreground" />
            Fidelidade de Clientes
          </CardTitle>
          <CardDescription className="text-xs">
            Regra: {factorLabel(pointsPerBrl)} • níveis Bronze ≥ {tierThresholds.bronze} pt, Prata ≥{' '}
            {tierThresholds.prata} pt, Ouro ≥ {tierThresholds.ouro} pt. Pontos retroativos do
            histórico de vendas e serviços já foram considerados.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <span className="text-muted-foreground block">Clientes no programa</span>
            <span className="text-lg font-semibold tabular-nums">{ranking.length}</span>
          </div>
          <div>
            <span className="text-muted-foreground block">Pontos emitidos (acumulado)</span>
            <span className="text-lg font-semibold tabular-nums">{totalPoints} pt</span>
          </div>
          <div>
            <span className="text-muted-foreground block">Resgates registrados</span>
            <span className="text-lg font-semibold tabular-nums">{redemptions.length}</span>
          </div>
        </CardContent>
      </Card>

      {/* Ranking */}
      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Trophy className="w-4 h-4 text-muted-foreground" />
            Ranking de clientes por pontos
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-3">
          {ranking.length === 0 ? (
            <EmptyState
              title="Nenhum cliente no programa"
              description="Os clientes entram no ranking assim que acumulam a primeira compra ou atendimento."
            />
          ) : (
            <div className="divide-y divide-border/40 text-xs">
              {ranking.map((entry, index) => {
                const tutor = tutors.find((t) => t.id === entry.account.tutorId)
                if (!tutor) return null
                return (
                  <div
                    key={entry.account.tutorId}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-[11px] text-muted-foreground w-6">
                        #{index + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-foreground truncate">{tutor.name}</div>
                        <div className="text-muted-foreground text-[11px] truncate">
                          {petsOf(tutor.id)
                            .map((p) => p.name)
                            .join(', ') || 'Sem pets vinculados'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${tierBadgeClass(entry.tier.id)}`}
                      >
                        {LOYALTY_TIERS[entry.tier.id].icon} {entry.tier.label}
                      </Badge>
                      <span className="font-mono font-semibold tabular-nums text-foreground">
                        {entry.points} pt
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-xs gap-1"
                        onClick={() => {
                          setSelectedTutorId(tutor.id)
                          setRedeemForTutor(tutor.id)
                        }}
                      >
                        <Gift className="w-3 h-3" /> Resgatar pontos
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Detalhe do cliente selecionado */}
        <Card className="border shadow-sm">
          <CardHeader className="pb-3 border-b border-border/50">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Award className="w-4 h-4 text-muted-foreground" />
              Conta do cliente
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-3 space-y-3 text-xs">
            <div>
              <Label htmlFor="loy-tutor-select" className="text-[11px] text-muted-foreground">
                Cliente
              </Label>
              <select
                id="loy-tutor-select"
                value={selectedTutorId}
                onChange={(e) => setSelectedTutorId(e.target.value)}
                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                {tutors.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            {selected ? (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-2xl font-semibold tabular-nums">{selected.points} pt</div>
                    <div className="text-muted-foreground">
                      {selected.spentTotalBrl > 0 && (
                        <>Total gasto: {fmtBrl(selected.spentTotalBrl)}</>
                      )}
                    </div>
                  </div>
                  <Badge
                    variant="outline"
                    className={`text-xs ${tierBadgeClass(selected.tier.id)}`}
                  >
                    {LOYALTY_TIERS[selected.tier.id].icon} {selected.tier.label}
                  </Badge>
                </div>
                {selected.next && (
                  <div className="p-2.5 rounded bg-muted/30 border border-border/50">
                    <Sparkles className="w-3.5 h-3.5 inline mr-1 text-muted-foreground" />
                    Faltam <strong>{selected.next.pointsToNext} pt</strong> para{' '}
                    <strong>{selected.next.tier.label}</strong>
                  </div>
                )}

                {/* Histórico de ganhos */}
                <div>
                  <div className="font-semibold text-foreground mb-1">Histórico de ganhos</div>
                  {selected.earns.length === 0 ? (
                    <p className="text-muted-foreground">Nenhum ganho registrado.</p>
                  ) : (
                    <div className="divide-y divide-border/40">
                      {selected.earns.slice(0, 6).map((e) => (
                        <div key={e.id} className="py-1.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate">
                              {e.kind === 'venda_pdv' ? '🛒' : '🐾'} {e.description}
                            </div>
                            <div className="text-muted-foreground text-[10px]">{e.date}</div>
                          </div>
                          <span className="font-mono text-emerald-400 shrink-0">
                            +{e.points} pt
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Histórico de resgates do tutor */}
                <div>
                  <div className="font-semibold text-foreground mb-1">Histórico de resgates</div>
                  {selected.redemptions.length === 0 ? (
                    <p className="text-muted-foreground">Nenhum resgate registrado.</p>
                  ) : (
                    <div className="divide-y divide-border/40">
                      {selected.redemptions.map((r) => (
                        <div key={r.id} className="py-1.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate">{r.benefitLabel}</div>
                            <div className="text-muted-foreground text-[10px]">{r.date}</div>
                          </div>
                          <span className="font-mono text-rose-400 shrink-0">
                            -{r.costPoints} pt
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <Button
                  size="sm"
                  className="w-full gap-1.5"
                  onClick={() => setRedeemForTutor(selected.account.tutorId)}
                >
                  <Gift className="w-3.5 h-3.5" /> Resgatar benefício
                </Button>
              </>
            ) : (
              <p className="text-muted-foreground">Selecione um cliente.</p>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          {/* Configuração da regra (gerente/proprietário) */}
          <Card className="border shadow-sm">
            <CardHeader className="pb-3 border-b border-border/50">
              <CardTitle className="text-sm font-semibold">Configuração da regra</CardTitle>
              <CardDescription className="text-xs">
                {canEditRule
                  ? 'Editável pelo gerente/proprietário (estado em memória).'
                  : 'Somente leitura — requer perfil de gerência.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-3 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="loy-factor">Fator (R$ por ponto)</Label>
                  <Input
                    id="loy-factor"
                    type="number"
                    min={1}
                    value={ruleFactor}
                    onChange={(e) => setRuleFactor(e.target.value)}
                    disabled={!canEditRule}
                    inputMode="numeric"
                  />
                </div>
                <div className="flex items-end text-muted-foreground">
                  {factorLabel(parseInt(ruleFactor, 10) || pointsPerBrl)}
                </div>
                <div>
                  <Label htmlFor="loy-bronze">Bronze a partir de (pt)</Label>
                  <Input
                    id="loy-bronze"
                    type="number"
                    min={0}
                    value={ruleBronze}
                    onChange={(e) => setRuleBronze(e.target.value)}
                    disabled={!canEditRule}
                    inputMode="numeric"
                  />
                </div>
                <div>
                  <Label htmlFor="loy-prata">Prata a partir de (pt)</Label>
                  <Input
                    id="loy-prata"
                    type="number"
                    min={0}
                    value={rulePrata}
                    onChange={(e) => setRulePrata(e.target.value)}
                    disabled={!canEditRule}
                    inputMode="numeric"
                  />
                </div>
                <div>
                  <Label htmlFor="loy-ouro">Ouro a partir de (pt)</Label>
                  <Input
                    id="loy-ouro"
                    type="number"
                    min={0}
                    value={ruleOuro}
                    onChange={(e) => setRuleOuro(e.target.value)}
                    disabled={!canEditRule}
                    inputMode="numeric"
                  />
                </div>
              </div>
              <Button size="sm" onClick={handleSaveRule} disabled={!canEditRule}>
                Salvar regra
              </Button>
            </CardContent>
          </Card>

          {/* Histórico geral de resgates */}
          <Card className="border shadow-sm">
            <CardHeader className="pb-3 border-b border-border/50">
              <CardTitle className="text-sm font-semibold">Histórico de resgates</CardTitle>
            </CardHeader>
            <CardContent className="pt-3">
              {redemptions.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4 text-center">
                  Nenhum resgate registrado nesta empresa.
                </p>
              ) : (
                <div className="divide-y divide-border/40 text-xs">
                  {redemptions.map((r) => {
                    const tutor = tutors.find((t) => t.id === r.tutorId)
                    return (
                      <div key={r.id} className="py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate font-semibold">{r.benefitLabel}</div>
                          <div className="text-muted-foreground text-[10px]">
                            {tutor?.name ?? r.tutorId} • {r.date}
                          </div>
                        </div>
                        <span className="font-mono text-rose-400">-{r.costPoints} pt</span>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Dialog de resgate */}
      <Dialog
        open={redeemForTutor !== null}
        onOpenChange={(open) => !open && setRedeemForTutor(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Resgatar benefício</DialogTitle>
            <DialogDescription className="text-xs">
              Os pontos são debitados na hora e o resgate fica no histórico do tutor.
            </DialogDescription>
          </DialogHeader>
          {redeemForTutor &&
            (() => {
              const acc = accountForTutor(redeemForTutor)
              const tutor = tutors.find((t) => t.id === redeemForTutor)
              if (!acc || !tutor) return null
              return (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Cliente</span>
                    <span className="font-semibold">{tutor.name}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Saldo</span>
                    <span className="font-mono font-semibold tabular-nums">{acc.points} pt</span>
                  </div>
                  <div className="space-y-2">
                    {benefits.map((b) => {
                      const enough = acc.points >= b.costPoints
                      return (
                        <Button
                          key={b.id}
                          variant="outline"
                          size="sm"
                          className="w-full justify-between text-xs"
                          disabled={!enough}
                          onClick={() => {
                            const res = redeemBenefit(tutor.id, b.id)
                            if (res.success) setRedeemForTutor(null)
                          }}
                        >
                          <span className="truncate">{b.label}</span>
                          <span className="font-mono shrink-0">{b.costPoints} pt</span>
                        </Button>
                      )
                    })}
                  </div>
                </div>
              )
            })()}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setRedeemForTutor(null)}>
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default LoyaltyView
