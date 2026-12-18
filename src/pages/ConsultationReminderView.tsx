import React, { useMemo, useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { useConsultationReminderState } from '@/contexts/ConsultationReminderContext'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/EmptyState'
import { CalendarClock, MessageCircle, Send, CheckCircle2, Info } from 'lucide-react'

/**
 * LEMBRETES DE CONSULTA (Balcão) — fila de despacho via WhatsApp SIMULADO,
 * no padrão da tela de Lembretes de vacinação. A idempotência vive na chave
 * do agendamento: reenviar a mesma consulta retorna o mesmo resultado.
 */

const URGENCY_LABEL: Record<string, string> = {
  hoje: 'Hoje',
  amanha: 'Amanhã',
  futura: 'Futuro',
}

const formatDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('pt-BR')
}

export const ConsultationReminderView: React.FC = () => {
  const { currentCompany } = useAppState()
  const { queue, pending, records, isSent, markAsSent } = useConsultationReminderState()
  const [tab, setTab] = useState<'fila' | 'historico'>('fila')

  const handleMark = (appointmentId: string) => {
    markAsSent(appointmentId)
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-semibold">
            <CalendarClock className="h-5 w-5 text-muted-foreground" /> Lembretes de Consulta
          </h1>
          <p className="text-xs text-muted-foreground">
            {currentCompany.name} • fila de confirmação dos agendamentos via WhatsApp
          </p>
        </div>
        <Badge variant="outline" className="gap-1 text-[10px] border-amber-500/50 text-amber-500">
          <Info className="h-3 w-3" /> Envio real planejado — despacho simulado
        </Badge>
      </div>

      <div className="flex gap-2" role="tablist" aria-label="Seções de lembretes de consulta">
        <Button
          size="sm"
          variant={tab === 'fila' ? 'default' : 'outline'}
          onClick={() => setTab('fila')}
          aria-pressed={tab === 'fila'}
        >
          Fila de envio ({pending.length})
        </Button>
        <Button
          size="sm"
          variant={tab === 'historico' ? 'default' : 'outline'}
          onClick={() => setTab('historico')}
          aria-pressed={tab === 'historico'}
        >
          Histórico ({records.length})
        </Button>
      </div>

      {tab === 'fila' && (
        <Card className="border shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <MessageCircle className="h-4 w-4 text-emerald-500" /> Fila de Lembretes
            </CardTitle>
            <CardDescription className="text-xs">
              Consultas de hoje em diante que ainda não receberam lembrete. Marcar como enviado é um
              registro interno — nenhuma mensagem real sai agora.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {pending.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="Nenhum lembrete pendente"
                description="Todos os agendamentos previstos já tiveram o lembrete marcado como enviado."
              />
            ) : (
              pending.map((e) => (
                <div
                  key={e.id}
                  className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      {e.petName}
                      <span className="text-xs text-muted-foreground">• {e.tutorName}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                      {formatDate(e.date)} às {e.timeSlot} • {e.serviceLabel}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant="outline"
                      className={
                        e.urgency === 'hoje'
                          ? 'text-[10px] border-red-500/50 text-red-500'
                          : e.urgency === 'amanha'
                            ? 'text-[10px] border-amber-500/50 text-amber-500'
                            : 'text-[10px] border-border text-muted-foreground'
                      }
                    >
                      {URGENCY_LABEL[e.urgency] ?? e.urgency}
                    </Badge>
                    <Button
                      size="sm"
                      className="gap-1.5"
                      onClick={() => handleMark(e.appointmentId)}
                    >
                      <Send className="h-3.5 w-3.5" /> Marcar como enviado
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'historico' && (
        <Card className="border shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Histórico de Despachos</CardTitle>
            <CardDescription className="text-xs">
              Registros de lembretes marcados como enviados (simulado). Cada consulta aparece no
              máximo uma vez — reenvio mantém o registro original.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {records.length === 0 ? (
              <EmptyState
                icon={MessageCircle}
                title="Nenhum envio registrado"
                description="Os lembretes marcados como enviados aparecem aqui."
              />
            ) : (
              [...records]
                .sort((a, b) => b.sentAt.localeCompare(a.sentAt))
                .map((r) => {
                  const entry = queue.find((e) => e.appointmentId === r.appointmentId)
                  return (
                    <div
                      key={r.id}
                      className="flex flex-col gap-1 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <div className="text-sm font-medium">
                          {entry?.petName ?? 'Consulta'} • {entry?.tutorName ?? '—'}
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {entry
                            ? `${formatDate(entry.date)} às ${entry.timeSlot}`
                            : r.appointmentId}{' '}
                          • enviado por {r.sentBy} em {new Date(r.sentAt).toLocaleString('pt-BR')}
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className="w-fit gap-1 text-[10px] border-emerald-500/50 text-emerald-500"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Enviado (simulado)
                      </Badge>
                    </div>
                  )
                })
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
