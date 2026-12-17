import React from 'react'
import { useVaccineReminderState } from '@/contexts/VaccineReminderContext'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Syringe, Send, CheckCircle2, Info } from 'lucide-react'
import type { VaccineReminderChannel } from '@/types/vaccineReminders'
import { EmptyState } from '@/components/EmptyState'

const CHANNEL_LABELS: Record<VaccineReminderChannel, string> = {
  whatsapp: 'WhatsApp',
  sms: 'SMS',
  email: 'E-mail',
}

/** Aba "Lembretes de vacina" do CRM — fila por pet, envio simulado */
export const VaccineReminderView: React.FC = () => {
  const { queue, records, markAsSent, isSent, windowDays } = useVaccineReminderState()

  const pending = queue.filter((e) => !isSent(e.petId, e.vaccineId))
  const sent = queue.filter((e) => isSent(e.petId, e.vaccineId))

  const urgencyBadge = (urgency: string, days: number) => {
    if (urgency === 'vencida')
      return (
        <Badge className="bg-red-500/20 text-red-300 border-red-500/40 text-[10px]">
          Vencida há {Math.abs(days)} d
        </Badge>
      )
    if (urgency === 'hoje')
      return (
        <Badge className="bg-amber-500/20 text-amber-300 border-amber-500/40 text-[10px]">
          Vence hoje
        </Badge>
      )
    return (
      <Badge className="bg-sky-500/20 text-sky-300 border-sky-500/40 text-[10px]">
        Vence em {days} d
      </Badge>
    )
  }

  return (
    <div className="space-y-6" aria-label="Lembretes de vacinação">
      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50 bg-muted/20">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Syringe className="w-4 h-4 text-muted-foreground" />
            Lembretes de vacina — fila por pet (janela de {windowDays} dias)
          </CardTitle>
          <CardDescription className="text-xs">
            Gerada a partir do prontuário (vacinas com reforço vencendo ou vencido). O envio é um{' '}
            <strong>despacho SIMULADO</strong>: a integração real (WhatsApp) é planejada e ainda não
            existe — nenhum envio de verdade é feito.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-4 text-xs">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Info className="w-3.5 h-3.5 shrink-0" />
            {pending.length} pendente(s) • {sent.length} já enviado(s)
          </div>
        </CardContent>
      </Card>

      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold">Fila de lembretes</CardTitle>
        </CardHeader>
        <CardContent className="pt-3">
          {queue.length === 0 ? (
            <EmptyState
              title="Nenhum lembrete pendente"
              description={`Nenhuma vacina vence ou venceu nos próximos ${windowDays} dias nesta empresa.`}
            />
          ) : (
            <div className="divide-y divide-border/40 text-xs">
              {queue.map((e) => {
                const already = isSent(e.petId, e.vaccineId)
                return (
                  <div key={e.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-foreground flex items-center gap-2 flex-wrap">
                        {e.petName}
                        <span className="text-muted-foreground font-normal">({e.vaccineName})</span>
                      </div>
                      <div className="text-muted-foreground text-[11px]">
                        Tutor: {e.tutorName} • {e.tutorPhone} • vence em {e.dueDate}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {urgencyBadge(e.urgency, e.daysToDue)}
                      {already ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Enviado
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs gap-1"
                          onClick={() => markAsSent(e.petId, e.vaccineId, 'whatsapp')}
                        >
                          <Send className="w-3 h-3" /> Registrar envio
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold">
            Histórico de envios (despacho simulado)
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-3">
          {records.length === 0 ? (
            <EmptyState
              title="Nenhum envio registrado"
              description="Os envios feitos pela fila acima aparecem aqui com canal e responsável."
            />
          ) : (
            <div className="divide-y divide-border/40 text-xs">
              {records.map((r) => {
                const entry = queue.find((e) => e.vaccineId === r.vaccineId && e.petId === r.petId)
                return (
                  <div key={r.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-semibold">
                        {entry ? `${entry.petName} — ${entry.vaccineName}` : r.petId}
                      </div>
                      <div className="text-muted-foreground text-[10px]">
                        {r.sentAt} • {CHANNEL_LABELS[r.channel]} • {r.sentBy}
                      </div>
                    </div>
                    <Badge variant="secondary" className="text-[10px]">
                      registrado
                    </Badge>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

export default VaccineReminderView
