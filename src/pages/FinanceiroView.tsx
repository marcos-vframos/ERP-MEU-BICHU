import React, { useMemo } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Wallet, TrendingUp, TrendingDown, Receipt } from 'lucide-react'

/**
 * Área FINANCEIRA da empresa (Fase 1): só abre com o login dedicado
 * (ver accessControl.ts). Consolida valores dos atendimentos da empresa.
 */
export const FinanceiroView: React.FC = () => {
  const { appointments, currentCompany, currentUnit } = useAppState()

  const rows = useMemo(
    () =>
      appointments.filter((a) => a.companyId === currentCompany.id && a.unitId === currentUnit.id),
    [appointments, currentCompany.id, currentUnit.id],
  )

  const faturado = rows
    .filter((a) => a.status === 'completed')
    .reduce((sum, a) => sum + (a.price || 0), 0)
  const previsto = rows
    .filter((a) => a.status === 'confirmed' || a.status === 'in_progress')
    .reduce((sum, a) => sum + (a.price || 0), 0)
  const perdido = rows
    .filter((a) => a.status === 'cancelled' || a.status === 'no_show')
    .reduce((sum, a) => sum + (a.price || 0), 0)

  const currency = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-lg border bg-card/60 shadow-sm">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Wallet className="w-5 h-5 text-primary" />
            Financeiro
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Valores da empresa: {currentCompany.name} — {currentUnit.name}.
          </p>
        </div>
        <Badge
          variant="outline"
          className="text-[11px] w-fit border-emerald-500/50 text-emerald-400"
        >
          Acesso exclusivo do Financeiro
        </Badge>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" /> Faturado (concluídos)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-foreground">{currency(faturado)}</p>
          </CardContent>
        </Card>
        <Card className="border shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <Receipt className="w-3.5 h-3.5 text-primary" /> Previsto (agendados)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-foreground">{currency(previsto)}</p>
          </CardContent>
        </Card>
        <Card className="border shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <TrendingDown className="w-3.5 h-3.5 text-red-400" /> Perdido (cancelados/faltas)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-foreground">{currency(perdido)}</p>
          </CardContent>
        </Card>
      </div>

      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold">Lançamentos por atendimento</CardTitle>
          <CardDescription className="text-xs">
            Valores dos atendimentos da unidade ativa.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 divide-y divide-border/40 text-xs">
          {rows.length === 0 && (
            <p className="p-6 text-center text-muted-foreground">
              Nenhum atendimento nesta unidade.
            </p>
          )}
          {rows.map((a) => (
            <div key={a.id} className="flex items-center justify-between gap-3 p-3.5">
              <div>
                <div className="font-medium text-foreground">
                  {a.petName} — {a.serviceLabel}
                </div>
                <div className="text-[10px] text-muted-foreground">
                  {a.date} às {a.timeSlot} • {a.staffName}
                </div>
              </div>
              <div className="text-right">
                <div className="font-semibold text-foreground">{currency(a.price || 0)}</div>
                <div className="text-[10px] text-muted-foreground capitalize">
                  {a.status.replace('_', ' ')}
                </div>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
