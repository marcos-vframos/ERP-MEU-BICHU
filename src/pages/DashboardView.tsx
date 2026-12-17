import React from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { useRetailState } from '@/contexts/RetailStateContext'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { getServicesForSegments } from '@/lib/segmentServices'
import { DEMO_SERVICES } from '@/data/demoData'
import {
  BedDouble,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileText,
  Syringe,
  TrendingUp,
  PawPrint,
  Building2,
  MapPin,
  ArrowRight,
  UserCheck,
  Scissors,
  Stethoscope,
  ShoppingBag,
  ShoppingCart,
  ClipboardList,
} from 'lucide-react'

interface DashboardViewProps {
  onNavigate: (tab: string) => void
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const {
    currentCompany,
    currentUnit,
    activeSegments,
    appointments,
    currentProfile,
    hasSegment,
    pets,
    vaccines,
    exams,
    stays,
  } = useAppState()

  // Serviços habilitados pelo segmento ativo (matriz de segmentos)
  const allowedServices = React.useMemo(
    () => getServicesForSegments(activeSegments, currentCompany.services),
    [activeSegments, currentCompany.services],
  )

  // Filtra agendamentos da empresa e unidade ativas, dentro do escopo de serviços do segmento
  const companyAppointments = appointments.filter(
    (a) =>
      a.companyId === currentCompany.id &&
      a.unitId === currentUnit.id &&
      allowedServices.includes(a.service),
  )

  // Indicadores clínicos (módulo clínica veterinária)
  const clinicalActive = hasSegment('clinica')
  const todayStr = new Date().toISOString().slice(0, 10)
  const in30Days = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  const lastUpdateLabel = new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })

  const clinicalServices = ['consulta', 'retorno', 'cirurgia']
  const clinicalToday = companyAppointments.filter(
    (a) =>
      allowedServices.includes(a.service) &&
      clinicalServices.includes(a.service) &&
      a.date === todayStr &&
      a.status !== 'cancelled',
  )
  const hospitalized = stays.filter((s) => s.status === 'internado')
  const companyPetIds = pets.map((p) => p.id)
  const dueVaccines = vaccines.filter(
    (v) =>
      companyPetIds.includes(v.petId) && v.nextDueDate >= todayStr && v.nextDueDate <= in30Days,
  )
  const pendingExams = exams.filter(
    (e) => companyPetIds.includes(e.petId) && e.status === 'pendente',
  )

  const inProgressApts = companyAppointments.filter((a) => a.status === 'in_progress')
  const confirmedApts = companyAppointments.filter((a) => a.status === 'confirmed')
  const completedApts = companyAppointments.filter((a) => a.status === 'completed')

  const totalEstimatedRevenue = companyAppointments
    .filter((a) => a.status !== 'cancelled' && a.status !== 'no_show')
    .reduce((acc, curr) => acc + curr.price, 0)

  // Indicadores de varejo (segmento pet shop): vendas da rede/loja ativa
  const retailActive = hasSegment('petshop')
  const { retailSales, retailStores, retailStockEntries, retailOrders, retailTransfers } =
    useRetailState()
  const retailRevenue = retailSales
    .filter((s) => s.status === 'concluida')
    .reduce((acc, s) => acc + s.total, 0)
  const lowStockCount = retailStockEntries.filter((e) => e.quantity <= e.minQuantity).length
  const pendingOrdersCount = retailOrders.filter((o) => o.status === 'solicitada').length
  const openTransfersCount = retailTransfers.filter((t) => t.status !== 'recebida').length
  const brl = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Cabeçalho da Área de Trabalho */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-lg border bg-card/60 backdrop-blur-sm shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-medium">
              {currentCompany.segmentLabel}
            </Badge>
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" />
              {currentUnit.name}
            </span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {currentCompany.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            Panorama operacional de hoje — {currentProfile.name} ({currentProfile.roleLabel}).
          </p>
          <p className="text-[10px] text-muted-foreground tabular-nums">
            Última atualização {lastUpdateLabel}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {retailActive ? (
            <Button
              variant="default"
              className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground font-medium"
              onClick={() => onNavigate('petshop-pdv')}
            >
              <ShoppingCart className="w-4 h-4" />
              Abrir PDV
            </Button>
          ) : (
            <Button
              variant="default"
              className="gap-2 font-medium"
              onClick={() => onNavigate('agenda')}
            >
              <Calendar className="w-4 h-4" />
              Ver Grade de Horários
            </Button>
          )}
          <Button variant="outline" className="gap-2" onClick={() => onNavigate('tutores-pets')}>
            <PawPrint className="w-4 h-4" />
            Novo tutor e pet
          </Button>
        </div>
      </div>

      {/* Indicadores de Varejo (só com o segmento Pet Shop ativo) */}
      {retailActive && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-muted-foreground" />
            <h2 className="text-sm font-bold uppercase tracking-wide text-foreground">
              Indicadores de Varejo — {retailStores.length > 1 ? 'Rede' : 'Loja'}
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card
              className="cursor-pointer transition-all hover:shadow-md bg-card"
              onClick={() => onNavigate('petshop-painel')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onNavigate('petshop-painel')}
            >
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Faturamento Varejo
                </CardTitle>
                <TrendingUp className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold tabular-nums">{brl(retailRevenue)}</div>
                <p className="text-xs text-muted-foreground mt-1">Cupons concluídos</p>
              </CardContent>
            </Card>
            <Card
              className="cursor-pointer transition-all hover:shadow-md bg-card"
              onClick={() => onNavigate('petshop-catalogo')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onNavigate('petshop-catalogo')}
            >
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Alertas de Recompra
                </CardTitle>
                <AlertCircle className="w-4 h-4 text-amber-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold tabular-nums text-amber-500">
                  {lowStockCount}
                </div>
                <p className="text-xs text-muted-foreground mt-1">SKUs no mínimo ou abaixo</p>
              </CardContent>
            </Card>
            <Card
              className="cursor-pointer transition-all hover:shadow-md bg-card"
              onClick={() => onNavigate('petshop-encomendas')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onNavigate('petshop-encomendas')}
            >
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Encomendas Pendentes
                </CardTitle>
                <ClipboardList className="w-4 h-4 text-amber-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold tabular-nums text-amber-500">
                  {pendingOrdersCount}
                </div>
                <p className="text-xs text-muted-foreground mt-1">Aguardando chegada/retirada</p>
              </CardContent>
            </Card>
            <Card
              className="cursor-pointer transition-all hover:shadow-md bg-card"
              onClick={() => onNavigate('petshop-transferencias')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onNavigate('petshop-transferencias')}
            >
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {retailStores.length > 1 ? 'Transferências Abertas' : 'Lojas na Rede'}
                </CardTitle>
                <Building2 className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold tabular-nums text-foreground">
                  {retailStores.length > 1 ? openTransfersCount : retailStores.length}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {retailStores.length > 1 ? 'Entre lojas da rede' : 'Operação loja única'}
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Indicadores Principais do Dia (Cards Clicáveis) — ocultos quando o segmento não tem serviços */}
      {allowedServices.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card
            className="cursor-pointer transition-all hover:shadow-md bg-card"
            onClick={() => onNavigate('agenda')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && onNavigate('agenda')}
          >
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Agendamentos Hoje
              </CardTitle>
              <Calendar className="w-4 h-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold tabular-nums">
                {companyAppointments.length}
              </div>
              <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                <Clock className="w-3 h-3 text-emerald-500" aria-hidden="true" />
                {confirmedApts.length} confirmados aguardando
              </p>
            </CardContent>
          </Card>

          <Card
            className="cursor-pointer transition-all hover:shadow-md bg-card"
            onClick={() => onNavigate('atendimento')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && onNavigate('atendimento')}
          >
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Fila de Atendimentos
              </CardTitle>
              <Clock className="w-4 h-4 text-amber-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold tabular-nums text-amber-500">
                {inProgressApts.length}
              </div>
              <p className="text-xs text-muted-foreground mt-1">Pets em execução agora</p>
            </CardContent>
          </Card>

          <Card
            className="cursor-pointer transition-all hover:shadow-md bg-card"
            onClick={() => onNavigate('atendimento')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && onNavigate('atendimento')}
          >
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Concluídos no Dia
              </CardTitle>
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold tabular-nums text-emerald-500">
                {completedApts.length}
              </div>
              <p className="text-xs text-muted-foreground mt-1">Concluídos no dia</p>
            </CardContent>
          </Card>

          <Card
            className="cursor-pointer transition-all hover:shadow-md bg-card"
            onClick={() => onNavigate('comercial')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && onNavigate('comercial')}
          >
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Receita Estimada
              </CardTitle>
              <TrendingUp className="w-4 h-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold tabular-nums">
                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
                  totalEstimatedRevenue,
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-1">Previsão de serviços de hoje</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Indicadores Clínicos (só com o segmento Clínica Veterinária ativo) */}
      {clinicalActive && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Stethoscope className="w-4 h-4 text-muted-foreground" />
            <h2 className="text-sm font-bold uppercase tracking-wide text-foreground">
              Indicadores Clínicos — Clínica Veterinária
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card
              className="cursor-pointer transition-all hover:shadow-md bg-card"
              onClick={() => onNavigate('atendimento-clinico')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onNavigate('atendimento-clinico')}
            >
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Consultas do Dia
                </CardTitle>
                <Stethoscope className="w-4 h-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold tabular-nums">{clinicalToday.length}</div>
                <p className="text-xs text-muted-foreground mt-1">Consulta, retorno e cirurgia</p>
              </CardContent>
            </Card>

            <Card
              className="cursor-pointer transition-all hover:shadow-md bg-card"
              onClick={() => onNavigate('internacao')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onNavigate('internacao')}
            >
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Pacientes Internados
                </CardTitle>
                <BedDouble className="w-4 h-4 text-red-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold tabular-nums text-red-500">
                  {hospitalized.length}
                </div>
                <p className="text-xs text-muted-foreground mt-1">Acompanhamento contínuo</p>
              </CardContent>
            </Card>

            <Card
              className="cursor-pointer transition-all hover:shadow-md bg-card"
              onClick={() => onNavigate('prontuario-clinico')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onNavigate('prontuario-clinico')}
            >
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Vacinas Vencendo (30d)
                </CardTitle>
                <Syringe className="w-4 h-4 text-amber-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold tabular-nums text-amber-500">
                  {dueVaccines.length}
                </div>
                <p className="text-xs text-muted-foreground mt-1">Doses a vencer ou já vencidas</p>
              </CardContent>
            </Card>

            <Card
              className="cursor-pointer transition-all hover:shadow-md bg-card"
              onClick={() => onNavigate('prontuario-clinico')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onNavigate('prontuario-clinico')}
            >
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Exames Pendentes
                </CardTitle>
                <FileText className="w-4 h-4 text-amber-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold tabular-nums text-amber-500">
                  {pendingExams.length}
                </div>
                <p className="text-xs text-muted-foreground mt-1">Aguardando resultado</p>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Grade com Fila em Tempo Real e Resumo de Capacidade */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Fila em Andamento */}
        <Card className="lg:col-span-2 border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Clock className="w-5 h-5 text-muted-foreground" />
                Fila de Atendimento em Tempo Real
              </CardTitle>
              <CardDescription>
                Procedimentos iniciados e aguardando na unidade {currentUnit.name}
              </CardDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="gap-1 text-xs"
              onClick={() => onNavigate('atendimento')}
            >
              Abrir fila <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </CardHeader>
          <CardContent>
            {companyAppointments.length === 0 ? (
              <div className="text-center py-10 text-muted-foreground space-y-2 border border-dashed rounded-lg p-6">
                <PawPrint className="w-10 h-10 mx-auto opacity-30" />
                <p className="font-medium text-sm">
                  Nenhum atendimento registrado para esta unidade hoje.
                </p>
                <Button size="sm" variant="outline" onClick={() => onNavigate('agenda')}>
                  Agendar primeiro horário
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-border/60">
                {companyAppointments.map((apt) => (
                  <div
                    key={apt.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-muted/40 px-2 rounded-md transition-colors"
                  >
                    <div className="flex items-start gap-3">
                      <div className="p-2 rounded-full bg-muted text-muted-foreground mt-0.5">
                        {apt.service.includes('banho') || apt.service.includes('tosa') ? (
                          <Scissors className="w-4 h-4" />
                        ) : apt.service === 'consulta' ? (
                          <Stethoscope className="w-4 h-4" />
                        ) : (
                          <PawPrint className="w-4 h-4" />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-foreground text-sm">
                            {apt.petName}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            • Tutor: {apt.tutorName}
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-2">
                          <span className="font-medium">{apt.serviceLabel}</span>
                          <span>•</span>
                          <span>Profissional: {apt.staffName}</span>
                          <span>•</span>
                          <span>
                            {apt.timeSlot} ({apt.durationMinutes} min)
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <Badge
                        variant={
                          apt.status === 'in_progress'
                            ? 'default'
                            : apt.status === 'completed'
                              ? 'secondary'
                              : apt.status === 'confirmed'
                                ? 'outline'
                                : 'destructive'
                        }
                        className={
                          apt.status === 'in_progress'
                            ? 'bg-amber-500/20 text-amber-400 border-amber-500/40'
                            : apt.status === 'completed'
                              ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                              : ''
                        }
                      >
                        {apt.status === 'in_progress'
                          ? 'Em Execução'
                          : apt.status === 'completed'
                            ? 'Concluído'
                            : apt.status === 'confirmed'
                              ? 'Aguardando'
                              : apt.status === 'cancelled'
                                ? 'Cancelado'
                                : apt.status === 'no_show'
                                  ? 'Falta'
                                  : 'Reagendado'}
                      </Badge>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-xs h-8"
                        onClick={() => onNavigate('atendimento')}
                      >
                        Abrir
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Informações da Empresa & Pendências de Gestão */}
        <div className="space-y-6">
          <Card className="border shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Building2 className="w-4 h-4 text-muted-foreground" />
                Dados da Unidade Ativa
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between items-center text-xs pb-2 border-b border-border/50">
                <span className="text-muted-foreground">Segmento:</span>
                <span className="font-medium text-foreground">{currentCompany.segmentLabel}</span>
              </div>
              <div className="flex justify-between items-center text-xs pb-2 border-b border-border/50">
                <span className="text-muted-foreground">Unidades da rede:</span>
                <span className="font-medium text-foreground">
                  {currentCompany.units.length} unidades
                </span>
              </div>
              <div className="flex justify-between items-center text-xs pb-2 border-b border-border/50">
                <span className="text-muted-foreground">Endereço:</span>
                <span className="font-medium text-foreground text-right">
                  {currentUnit.address}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-muted-foreground">Serviços habilitados:</span>
                <span className="font-medium text-foreground">
                  {allowedServices.length > 0
                    ? allowedServices
                        .map((id) => DEMO_SERVICES.find((s) => s.id === id)?.label ?? id)
                        .join(', ')
                    : 'Nenhum serviço habilitado para o segmento ativo'}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Integrações Planejadas & Governança */}
          <Card className="border shadow-sm bg-muted/20">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2 text-muted-foreground">
                <AlertCircle className="w-4 h-4 text-amber-500" />
                Pendências de Gestão
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-muted-foreground">
              <div className="flex items-center justify-between p-2 rounded bg-background/50 border border-border/40">
                <span>Notificações WhatsApp Tutor</span>
                <Badge variant="outline" className="text-[10px] text-amber-500 border-amber-500/40">
                  Planejada v2
                </Badge>
              </div>
              <div className="flex items-center justify-between p-2 rounded bg-background/50 border border-border/40">
                <span>Emissão Fiscal Automática (NFS-e)</span>
                <Badge variant="outline" className="text-[10px] text-amber-500 border-amber-500/40">
                  Planejada v2
                </Badge>
              </div>
              <div className="flex items-center justify-between p-2 rounded bg-background/50 border border-border/40">
                <span>Cobrança Integrada PIX/Cartão</span>
                <Badge variant="outline" className="text-[10px] text-amber-500 border-amber-500/40">
                  Planejada v2
                </Badge>
              </div>
              <p className="text-[11px] pt-2 text-muted-foreground italic">
                * Conforme especificação técnica, integrações externas não realizam cobrança ou
                disparo simulado.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
