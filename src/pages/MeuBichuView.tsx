import { useMemo, useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { MEU_BICHU_AREAS } from '@/lib/clinicalRules'
import { MEU_BICHU_CONNECTOR_LABELS, MEU_BICHU_SCOPES_BY_CONNECTOR } from '@/types/petErp'
import type { MeuBichuArea, MeuBichuConnectorType } from '@/types/petErp'
import { Info, Link2, Send, Smartphone, Stethoscope } from 'lucide-react'

const AREA_LABEL: Record<MeuBichuArea, string> = Object.fromEntries(
  MEU_BICHU_AREAS.map((a) => [a.id, a.label]),
) as Record<MeuBichuArea, string>

const SCOPE_LABEL: Record<MeuBichuConnectorType, string> = {
  erp_app: 'Escopo: histórico de visitas e procedimentos',
  health_professional: 'Escopo: exames, documentos, encaminhamentos e prontuário estendido',
}

const SCOPE_BADGE_LABEL: Record<string, string> = {
  visitas: 'Visitas',
  procedimentos: 'Procedimentos',
  exames: 'Exames',
  documentos: 'Documentos',
  encaminhamentos: 'Encaminhamentos',
  prontuario: 'Prontuário',
}

const CONNECTOR_ICON: Record<MeuBichuConnectorType, React.ReactNode> = {
  erp_app: <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />,
  health_professional: <Stethoscope className="w-3.5 h-3.5" aria-hidden="true" />,
}

const CONNECTORS: MeuBichuConnectorType[] = ['erp_app', 'health_professional']

export const MeuBichuView: React.FC = () => {
  const {
    meuBichuEvents,
    meuBichuLinks,
    markMeuBichuDelivered,
    setMeuBichuLinkStatus,
    tutors,
    pets,
    currentCompany,
  } = useAppState()
  const [areaFilter, setAreaFilter] = useState<'todas' | MeuBichuArea>('todas')
  const [statusFilter, setStatusFilter] = useState<'todos' | 'pending' | 'delivered'>('todos')
  const [connectorFilter, setConnectorFilter] = useState<MeuBichuConnectorType>('erp_app')

  const companyEvents = useMemo(
    () => meuBichuEvents.filter((e) => e.companyId === currentCompany.id),
    [meuBichuEvents, currentCompany.id],
  )

  // Eventos visíveis ao conector selecionado: o escopo define o conteúdo de cada um
  const events = useMemo(
    () =>
      companyEvents.filter(
        (e) =>
          e.targetConnectors.includes(connectorFilter) &&
          (areaFilter === 'todas' || e.area === areaFilter) &&
          (statusFilter === 'todos' || e.status === statusFilter),
      ),
    [companyEvents, connectorFilter, areaFilter, statusFilter],
  )

  // Pendentes do conector ativo (o que aquele app ainda não viu)
  const pendingCount = companyEvents.filter(
    (e) => e.status === 'pending' && e.targetConnectors.includes(connectorFilter),
  ).length

  const petName = (petId: string) => pets.find((p) => p.id === petId)?.name ?? 'Pet removido'
  const tutorName = (tutorId: string) => tutors.find((t) => t.id === tutorId)?.name ?? '—'

  // A busca do tutor acontece DENTRO do memo (dependência estável: o array `tutors`
  // do estado). O helper tutorName fica fora do memo porque também é usado no JSX.
  const links = useMemo(
    () =>
      meuBichuLinks
        .filter((l) => l.companyId === currentCompany.id)
        .map((l) => ({
          ...l,
          tutorName: tutors.find((t) => t.id === l.tutorId)?.name ?? '—',
        })),
    [meuBichuLinks, currentCompany.id, tutors],
  )

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-lg border bg-card/60 backdrop-blur-sm shadow-sm">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-muted-foreground" />
            Integração Meu Bichu
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Fila de eventos despachados aos apps conectados — {currentCompany.name}.
          </p>
        </div>
        <Badge
          variant="outline"
          className="text-[11px] w-fit border-amber-500/50 text-amber-400 gap-1.5"
        >
          <Info className="w-3.5 h-3.5" />
          {pendingCount} na fila
        </Badge>
      </div>

      <Card className="border border-amber-500/30 bg-amber-500/5 shadow-sm">
        <CardContent className="p-4 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-xs text-amber-200/90">
            <strong className="text-amber-300">Ambiente de demonstração:</strong> o despacho é
            simulado nesta sessão (dados em memória). O envio real ao app Meu Bichu fica pronto
            quando o backend for conectado ao projeto.
          </p>
        </CardContent>
      </Card>

      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Link2 className="w-4 h-4 text-muted-foreground" /> Vínculos de tutores ({links.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Só há despacho para tutores com vínculo ativo no app.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 divide-y divide-border/40 text-xs">
          {links.map((l) => (
            <div key={l.id} className="flex items-center justify-between gap-3 p-3.5">
              <div>
                <div className="font-medium text-foreground">{l.tutorName}</div>
                <div className="text-[10px] text-muted-foreground">Vinculado em {l.linkedAt}</div>
              </div>
              <div className="flex items-center gap-2">
                <Badge
                  variant="outline"
                  className={cn(
                    'text-[10px]',
                    l.status === 'vinculado'
                      ? 'border-emerald-500/50 text-emerald-400'
                      : 'border-amber-500/50 text-amber-400',
                  )}
                >
                  {l.status === 'vinculado' ? 'Vinculado' : 'Pendente'}
                </Badge>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px]"
                  onClick={() =>
                    setMeuBichuLinkStatus(l.id, l.status === 'vinculado' ? 'pendente' : 'vinculado')
                  }
                >
                  {l.status === 'vinculado' ? 'Suspender vínculo' : 'Ativar vínculo'}
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="flex flex-col sm:flex-row gap-3">
        <Select
          value={connectorFilter}
          onValueChange={(v) => setConnectorFilter(v as MeuBichuConnectorType)}
        >
          <SelectTrigger className="text-xs h-9 sm:w-72" aria-label="Selecionar conector">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CONNECTORS.map((c) => (
              <SelectItem key={c} value={c} className="text-xs">
                <span className="flex items-center gap-2">
                  {CONNECTOR_ICON[c]}
                  {MEU_BICHU_CONNECTOR_LABELS[c]}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={areaFilter} onValueChange={(v) => setAreaFilter(v as typeof areaFilter)}>
          <SelectTrigger className="text-xs h-9 sm:w-56" aria-label="Filtrar por área do app">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas as áreas</SelectItem>
            {MEU_BICHU_AREAS.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={statusFilter}
          onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}
        >
          <SelectTrigger className="text-xs h-9 sm:w-56" aria-label="Filtrar por status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os status</SelectItem>
            <SelectItem value="pending">Na fila (pendente)</SelectItem>
            <SelectItem value="delivered">Visto pelo tutor</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Badge
          variant="outline"
          className="text-[10px] gap-1.5 border-border text-muted-foreground"
        >
          {CONNECTOR_ICON[connectorFilter]}
          {MEU_BICHU_CONNECTOR_LABELS[connectorFilter]}
        </Badge>
        <Badge variant="outline" className="text-[10px] border-border text-muted-foreground">
          {SCOPE_LABEL[connectorFilter]}
        </Badge>
        <span className="text-[10px] text-muted-foreground">
          Recebe:{' '}
          {MEU_BICHU_SCOPES_BY_CONNECTOR[connectorFilter]
            .map((s) => SCOPE_BADGE_LABEL[s])
            .join(' · ')}
        </span>
      </div>

      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold">
            Eventos despachados ({events.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Fila de {MEU_BICHU_CONNECTOR_LABELS[connectorFilter]} — os escopos fora da lista deste
            conector não aparecem.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 divide-y divide-border/40 text-xs">
          {events.length === 0 && (
            <p className="p-8 text-center text-muted-foreground">
              Nenhum evento com os filtros atuais.
            </p>
          )}
          {events.map((e) => (
            <div
              key={e.id}
              className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 p-3.5"
            >
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge
                    variant="outline"
                    className="text-[10px] border-border text-muted-foreground"
                  >
                    {AREA_LABEL[e.area]}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="text-[10px] border-border text-muted-foreground"
                  >
                    {SCOPE_BADGE_LABEL[e.scope] ?? e.scope}
                  </Badge>
                  <span className="font-medium text-foreground">{e.kindLabel}</span>
                  <span className="text-[10px] text-muted-foreground">{e.date}</span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {e.summary} — tutor: {tutorName(e.tutorId)}
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] text-muted-foreground">Enviado a:</span>
                  {e.targetConnectors.map((c) => (
                    <Badge
                      key={c}
                      variant="outline"
                      className="text-[10px] gap-1 border-border text-muted-foreground"
                    >
                      {CONNECTOR_ICON[c]}
                      {MEU_BICHU_CONNECTOR_LABELS[c]}
                    </Badge>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge
                  variant="outline"
                  className={cn(
                    'text-[10px]',
                    e.status === 'delivered'
                      ? 'border-emerald-500/50 text-emerald-400'
                      : 'border-amber-500/50 text-amber-400',
                  )}
                >
                  {e.status === 'delivered' ? 'Visto pelo tutor' : 'Na fila'}
                </Badge>
                {e.status === 'pending' && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px] gap-1.5"
                    onClick={() => markMeuBichuDelivered(e.id)}
                    aria-label={`Simular entrega do evento ${e.kindLabel} de ${petName(e.petId)}`}
                  >
                    <Send className="w-3 h-3" /> Simular entrega
                  </Button>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <p className="text-[10px] text-muted-foreground">
        Eventos gerados automaticamente por vacinas, prescrições (medicamento e tratamento),
        consultas, peso, exames, procedimentos e documentos — chegam na área correspondente do app
        Meu Bichu, conforme o escopo de cada conector.
      </p>
    </div>
  )
}
