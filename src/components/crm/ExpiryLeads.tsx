import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { loadCrmExpiryLeads, type CrmExpiryLeads } from '@/services/crm/crmApi'

const dateLabel = (date: string) => date.slice(0, 10).split('-').reverse().join('/')
export function ExpiryLeads({ unitId }: { unitId: string }) {
  const [result, setResult] = useState<CrmExpiryLeads | null>(null)
  const [error, setError] = useState('')
  const [request, setRequest] = useState(1)
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    let active = true
    setLoading(true)
    setResult(null)
    setError('')
    void loadCrmExpiryLeads(unitId)
      .then((data) => {
        if (active) setResult(data)
      })
      .catch((e: unknown) => {
        if (active)
          setError(e instanceof Error ? e.message : 'Não foi possível consultar as oportunidades.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [unitId, request])
  useEffect(() => {
    if (loading) return
    const refresh = () => {
      if (document.visibilityState === 'visible') setRequest((n) => n + 1)
    }
    const timer = window.setTimeout(refresh, 30000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [loading, request])
  return (
    <section className="space-y-4 rounded-xl bg-muted/30 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-xl space-y-1">
          <h4 className="font-semibold">Campanhas por validade do estoque</h4>
          <p className="text-sm text-muted-foreground">
            Sugestões para tutores com consentimento e histórico de consumo compatível: 10% até 90
            dias, 20% até 60 dias, 30% até 30 dias.
          </p>
        </div>
        <Button variant="outline" disabled={loading} onClick={() => setRequest((n) => n + 1)}>
          <RefreshCw className={loading ? 'mr-2 h-4 w-4 animate-spin' : 'mr-2 h-4 w-4'} />
          {loading ? 'Consultando' : 'Consultar estoque e clientes'}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Histórico por nome, sem SKU: confirme a identidade do item e o saldo antes de oferecer.
        Sugestões não reservam estoque, não emitem voucher nem enviam mensagens. Atualizadas a cada
        30 segundos enquanto a aba está aberta.
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {result && (
        <div className="space-y-3" aria-live="polite">
          <p className="text-sm text-muted-foreground">
            Consulta de {dateLabel(result.asOf)} · {result.leads.length} sugestões
            {result.truncated && ' (primeiras 100; há outras oportunidades)'}
          </p>
          {!result.leads.length && (
            <p className="text-sm">Nenhum lote e cliente elegíveis nesta consulta.</p>
          )}
          {result.leads.map((lead) => (
            <article
              key={lead.lotId + lead.tutorId}
              className="rounded-lg bg-background p-4 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h5 className="font-medium break-words">{lead.productName}</h5>
                  <p className="text-xs text-muted-foreground">
                    SKU {lead.sku} · Lote {lead.lotCode}
                  </p>
                </div>
                <Badge variant="secondary">{lead.discountPercent}%</Badge>
              </div>
              <p className="text-sm">
                Validade {dateLabel(lead.expiresOn)} · Saldo consultado{' '}
                {lead.quantity.toLocaleString('pt-BR')}
              </p>
              <p className="text-sm font-medium">Cliente: {lead.tutorName}</p>
              <p className="text-sm text-muted-foreground">
                Sugestão de texto: Olá, {lead.tutorName}!{' '}
                {lead.petNames.length ? `Pensando em ${lead.petNames.join(', ')}, ` : ''}
                temos uma oferta de {lead.discountPercent}% para {lead.productName} deste lote,
                sujeita à confirmação de disponibilidade.
              </p>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
