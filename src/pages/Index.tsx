import { useIsMobile } from '@/hooks/use-mobile'
import React, { useEffect, useMemo, useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { LoginModal } from '@/components/LoginModal'
import Layout from '@/components/Layout'
import { CompanySwitcher } from '@/components/CompanySwitcher'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { AtendimentoClinicoView } from '@/pages/AtendimentoClinicoView'
import { ProntuarioClinicoView } from '@/pages/ProntuarioClinicoView'
import { InternacaoView } from '@/pages/InternacaoView'
import { AtendimentoView } from '@/pages/AtendimentoView'
import { AgendaView } from '@/pages/AgendaView'
import { DashboardView } from '@/pages/DashboardView'
import { TutoresPetsView } from '@/pages/TutoresPetsView'
import { ComercialView } from '@/pages/ComercialView'
import { ConfiguracoesView } from '@/pages/ConfiguracoesView'
import { EstoqueView } from '@/pages/EstoqueView'
import { EquipeView } from '@/pages/EquipeView'
import { MeuBichuView } from '@/pages/MeuBichuView'
import { ProfessionalAreaView } from '@/pages/professional/ProfessionalAreaView'
import { FinanceiroView } from '@/pages/FinanceiroView'
import { GestaoAcessosView } from '@/pages/GestaoAcessosView'
import { PetShopPdvView } from '@/pages/PetShopPdvView'
import { PetShopCatalogView } from '@/pages/PetShopCatalogView'
import { PetShopTransfersView } from '@/pages/PetShopTransfersView'
import { PetShopOrdersView } from '@/pages/PetShopOrdersView'
import { PetShopPromotionsView } from '@/pages/PetShopPromotionsView'
import { PetShopDashboardView } from '@/pages/PetShopDashboardView'
import { AgendamentoOnlineView } from '@/pages/AgendamentoOnlineView'
import { ComprasView } from '@/pages/ComprasView'
import { ContratosView } from '@/pages/ContratosView'
import { CrmView } from '@/pages/CrmView'
import BiView from '@/pages/BiView'
import RhView from '@/pages/RhView'
import {
  ACCESS_HOME_VIEW,
  FINANCE_ACCOUNT,
  accessAccountLabel,
  credentialMenuViews,
} from '@/lib/accessControl'
import { navItemById, type NavItemDef } from '@/lib/navCatalog'
import { modulesEnabled } from '@/lib/companyModules'
import {
  BedDouble,
  Boxes,
  Calendar,
  ClipboardList,
  HeartPulse,
  LayoutDashboard,
  LayoutGrid,
  Lock,
  LogOut,
  Package,
  Percent,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Stethoscope,
  Truck,
  Users,
  UsersRound,
  NotebookPen,
  ArrowLeftRight,
  Wallet,
  UserCog,
  ScrollText,
  Megaphone,
  BarChart3,
  UserRoundCog,
} from 'lucide-react'

// --- Catálogos ESTÁTICOS de navegação (escopo de módulo: não dependem do estado) ---

// Módulos do núcleo comum (todos os segmentos)
const coreNavItems = [
  { id: 'dashboard', label: 'Área de Trabalho', icon: LayoutDashboard },
  { id: 'agenda', label: 'Agenda', icon: Calendar },
  { id: 'atendimento', label: 'Atendimento', icon: ClipboardList },
  { id: 'tutores-pets', label: 'Tutores e Pets', icon: Users },
  { id: 'comercial', label: 'Comercial', icon: ShoppingBag },
  { id: 'configuracoes', label: 'Configurações', icon: Settings },
]

// Módulos do segmento Clínica Veterinária (aparecem só com o segmento ativo)
const clinicalNavItems = [
  { id: 'atendimento-clinico', label: 'Atendimento Clínico', icon: HeartPulse },
  { id: 'painel-profissional', label: 'Painel do Profissional', icon: NotebookPen },
  { id: 'prontuario-clinico', label: 'Prontuário Clínico', icon: Stethoscope },
  { id: 'internacao', label: 'Internação', icon: BedDouble },
  { id: 'estoque', label: 'Estoque', icon: Boxes },
  { id: 'equipe', label: 'Equipe', icon: UsersRound },
  { id: 'meu-bichu', label: 'Integração Meu Bichu', icon: Smartphone },
]

// Módulos do segmento Pet Shop (loja única e shopping multi-loja)
const petShopNavItems = [
  { id: 'petshop-painel', label: 'Painel Varejo', icon: LayoutGrid },
  { id: 'petshop-pdv', label: 'PDV', icon: ShoppingCart },
  { id: 'petshop-catalogo', label: 'Catálogo & Estoque', icon: Package },
  { id: 'petshop-encomendas', label: 'Encomendas', icon: ClipboardList },
  { id: 'petshop-promocoes', label: 'Promoções', icon: Percent },
]

// Transferências só existem na variante multi-loja (shopping pet)
const petShopMultiStoreNavItems = [
  { id: 'petshop-transferencias', label: 'Transferências', icon: ArrowLeftRight },
]

// Compras (Fase 3): gerente/proprietário da clínica e do varejo — Balcão não vê
const comprasNavItem = { id: 'compras', label: 'Compras', icon: Truck }

// Contratos + CRM (Fase 4): gerente/proprietário com segmento clínica ou petshop
const contratosNavItem = { id: 'contratos', label: 'Contratos', icon: ScrollText }
const crmNavItem = { id: 'crm', label: 'CRM', icon: Megaphone }

// BI + RH (Fase 5): áreas de NÚCLEO, exclusivas de proprietário/gerente
const biNavItem = { id: 'bi', label: 'BI', icon: BarChart3 }
const rhNavItem = { id: 'rh', label: 'RH', icon: UserRoundCog }
const fase5OwnerItems = [biNavItem, rhNavItem]

// Acesso Financeiro (login dedicado): UMA view no menu
const financeiroNavItems = [
  { id: 'financeiro', label: 'Financeiro', icon: Wallet },
  { id: 'gestao-acessos', label: 'Gestão de Acessos', icon: UserCog },
]

// Acesso do Gerente: gestão de acessos + dashboard da operação
const managerNavItems = [
  { id: 'gestao-acessos', label: 'Gestão de Acessos', icon: UserCog },
  { id: 'dashboard', label: 'Área de Trabalho', icon: LayoutDashboard },
]

// Acesso enxuto do Balcão (perfil reception): itens de menu EXCLUSIVOS.
// Marcação de consulta, confirmação de retorno, histórico de visitas e de
// procedimentos solicitados, agenda, controle de estoque e comercial.
const balcaoNavItems = [
  { id: 'atendimento', label: 'Marcação de Consulta', icon: ClipboardList },
  { id: 'balcao-retornos', label: 'Confirmação de Retorno', icon: NotebookPen },
  { id: 'balcao-historico', label: 'Histórico de Visitas', icon: ClipboardList },
  { id: 'agenda', label: 'Agenda', icon: Calendar },
  { id: 'tutores-pets', label: 'Tutores e Pets', icon: Users },
  { id: 'estoque', label: 'Controle de Estoque', icon: Boxes },
  { id: 'comercial', label: 'Comercial', icon: ShoppingBag },
  { id: 'agendamento-online', label: 'Agendamento Online', icon: Smartphone },
]

const IndexPage: React.FC = () => {
  const isMobile = useIsMobile()
  const {
    currentCompany,
    currentProfile,
    hasSegment,
    activeSegments,
    setProfile,
    individualSession,
    companyModuleToggles,
  } = useAppState()

  const [view, setView] = useState<string>(() => ACCESS_HOME_VIEW[currentProfile.id] ?? 'dashboard')
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [loginOpen, setLoginOpen] = useState(false)
  // Conta de acesso dedicada logada (Financeiro). null = sessão de perfil demo.
  const [specialAccount, setSpecialAccount] = useState<string | null>(
    currentProfile.id === FINANCE_ACCOUNT.profileId ? FINANCE_ACCOUNT.profileId : null,
  )

  const isMultiStoreRetail = currentCompany.retailMultiStore === true && hasSegment('petshop')

  /**
   * Menu da sessão INDIVIDUAL (Tarefa 2): união LITERAL das áreas de todos os
   * perfis acumulados da credencial — não o menu do perfil mais amplo.
   * Ex.: Neusa (Recepção+Financeiro+Gerente) vê as três áreas somadas.
   * Preserva os perfis demo antigos (sem credencial individual) como estão.
   */
  const individualMenuViews = useMemo(
    () => (individualSession ? credentialMenuViews(individualSession.profileIds) : []),
    [individualSession],
  )

  const navItems = useMemo(() => {
    // Financeiro logado: menu exclusivo da área de valores
    if (specialAccount === FINANCE_ACCOUNT.profileId) return financeiroNavItems
    // Sessão de credencial INDIVIDUAL: menu = união das áreas dos perfis acumulados
    if (individualSession) {
      const byId = (id: string) => navItemById(id)
      const allowed = individualMenuViews
      // Gerente/financeiro acumulados também gerenciam acessos (área exclusiva)
      const withAccessManagement =
        (individualSession.profileIds.includes('prof_manager') ||
          individualSession.profileIds.includes('fin_marcos')) &&
        !allowed.includes('gestao-acessos')
          ? [...allowed, 'gestao-acessos']
          : allowed
      const menu = withAccessManagement
        .map((id) => byId(id))
        .filter((def): def is NavItemDef => Boolean(def))
      // "Configurações" fica no fim, como nos menus demo (área de gestão)
      return [
        ...menu,
        ...['configuracoes' as const]
          .filter(() => individualSession.profileIds.includes('prof_manager'))
          .map(byId)
          .filter((def): def is NavItemDef => Boolean(def)),
      ]
    }
    // Gerente: área própria (gestão de acessos) + operação + Compras (com segmento)
    if (currentProfile.role === 'manager') {
      const compras = hasSegment('clinica') || hasSegment('petshop') ? [comprasNavItem] : []
      const fase4 =
        hasSegment('clinica') || hasSegment('petshop') ? [contratosNavItem, crmNavItem] : []
      return [...managerNavItems, ...compras, ...fase4, ...fase5OwnerItems]
    }
    // Balcão: menu enxuto, exatamente os itens pedidos
    if (currentProfile.role === 'reception') return balcaoNavItems
    // Profissional de saúde: área enxuta própria (v0.0.17)
    if (
      currentProfile.role === 'vet' &&
      (currentProfile.profession === 'vet' || currentProfile.licenseNumber)
    )
      return clinicalNavItems.filter((i) =>
        [
          'painel-profissional',
          'atendimento-clinico',
          'prontuario-clinico',
          'internacao',
          'meu-bichu',
          'agenda',
        ].includes(i.id),
      )
    const items = [...coreNavItems]
    if (currentProfile.role === 'owner') items.splice(3, 0, financeiroNavItems[0])
    const clinical = hasSegment('clinica')
      ? clinicalNavItems
      : currentProfile.role === 'owner'
        ? clinicalNavItems.filter((i) => i.id === 'estoque')
        : []
    const petshop = hasSegment('petshop')
      ? [...petShopNavItems, ...(isMultiStoreRetail ? petShopMultiStoreNavItems : [])]
      : []
    // Compras: visível para o proprietário quando a empresa atende clínica ou varejo
    // (o gerente já caiu no retorno dedicado acima — comparar de novo era TS2367)
    const compras =
      currentProfile.role === 'owner' && (hasSegment('clinica') || hasSegment('petshop'))
        ? [comprasNavItem]
        : []
    const fase4 =
      currentProfile.role === 'owner' && (hasSegment('clinica') || hasSegment('petshop'))
        ? [contratosNavItem, crmNavItem]
        : []
    const fase5 = currentProfile.role === 'owner' ? fase5OwnerItems : []
    // Insere os módulos de segmento depois de "Atendimento" (ordem: clínica, pet shop, resto do núcleo)
    return [
      ...items.slice(0, 3),
      ...clinical,
      ...petshop,
      ...compras,
      ...fase4,
      ...fase5,
      ...items.slice(3),
    ]
  }, [
    specialAccount,
    currentProfile.role,
    currentProfile.profession,
    currentProfile.licenseNumber,
    hasSegment,
    isMultiStoreRetail,
    individualSession,
    individualMenuViews,
  ])

  // Módulos desligados saem do menu de TODOS (peça 2) — inclusive do proprietário
  const moduleGatedNavItems = useMemo(
    () =>
      navItems.filter((item) =>
        modulesEnabled(navItemById(item.id)?.modules, companyModuleToggles),
      ),
    [navItems, companyModuleToggles],
  )
  const gatedNavItems = moduleGatedNavItems

  // Ao trocar de perfil/conta/empresa, cai na view inicial do acesso (ou na primeira permitida)
  useEffect(() => {
    const home = ACCESS_HOME_VIEW[currentProfile.id]
    if (specialAccount) {
      if (!gatedNavItems.some((i) => i.id === view))
        setView(ACCESS_HOME_VIEW[specialAccount] ?? 'financeiro')
      return
    }
    if (
      home &&
      !gatedNavItems.some((i) => i.id === view) &&
      gatedNavItems.some((i) => i.id === home)
    ) {
      setView(home)
      return
    }
    // View atual caiu fora do menu (módulo desligado, troca de acesso) → Área de Trabalho
    if (!gatedNavItems.some((i) => i.id === view)) {
      setView('dashboard')
    }
  }, [currentProfile.id, currentCompany.id, specialAccount, gatedNavItems, view])

  const renderView = () => {
    switch (
      gatedNavItems.some((i) => i.id === view) ? view : (gatedNavItems[0]?.id ?? 'dashboard')
    ) {
      case 'dashboard':
        return <DashboardView onNavigate={setView} />
      case 'agenda':
        return (
          <AgendaView
            onConfigure={
              gatedNavItems.some((i) => i.id === 'configuracoes')
                ? () => setView('configuracoes')
                : undefined
            }
          />
        )
      case 'atendimento':
        return <AtendimentoView />
      case 'atendimento-clinico':
        return <AtendimentoClinicoView />
      case 'painel-profissional':
        return <ProfessionalAreaView />
      case 'prontuario-clinico':
        return <ProntuarioClinicoView />
      case 'internacao':
        return <InternacaoView />
      case 'estoque':
        return <EstoqueView />
      case 'equipe':
        return <EquipeView />
      case 'meu-bichu':
        return <MeuBichuView />
      case 'tutores-pets':
        return (
          <TutoresPetsView
            onNavigateToAgenda={
              gatedNavItems.some((i) => i.id === 'agenda') ? () => setView('agenda') : undefined
            }
            onNavigateToPetRecord={(petId) => {
              if (gatedNavItems.some((i) => i.id === 'prontuario-clinico'))
                setView('prontuario-clinico')
              return petId
            }}
          />
        )
      case 'comercial':
        return <ComercialView />
      case 'configuracoes':
        return <ConfiguracoesView />
      case 'financeiro':
        return <FinanceiroView />
      case 'gestao-acessos':
        return <GestaoAcessosView />
      case 'balcao-retornos':
        return <BalcaoRetornosView />
      case 'balcao-historico':
        return <BalcaoHistoricoView />
      case 'agendamento-online':
        return <AgendamentoOnlineView />
      case 'petshop-painel':
        return <PetShopDashboardView onNavigate={setView} />
      case 'petshop-pdv':
        return <PetShopPdvView />
      case 'petshop-catalogo':
        return <PetShopCatalogView />
      case 'petshop-transferencias':
        return <PetShopTransfersView />
      case 'petshop-encomendas':
        return <PetShopOrdersView />
      case 'petshop-promocoes':
        return <PetShopPromotionsView />
      case 'compras':
        return <ComprasView />
      case 'contratos':
        return <ContratosView />
      case 'crm':
        return <CrmView />
      case 'bi':
        return <BiView />
      case 'rh':
        return <RhView />
      default:
        // Gate de módulos (peça 2): rota desconhecida ou de módulo desligado
        // cai na Área de Trabalho
        return <DashboardView onNavigate={setView} />
    }
  }

  const handleLoginSuccess = (profileId: string) => {
    const isSpecial = [FINANCE_ACCOUNT.profileId].includes(profileId)
    if (isSpecial) {
      setSpecialAccount(profileId)
      setView(ACCESS_HOME_VIEW[profileId] ?? 'dashboard')
    }
    setProfile(profileId)
  }

  const handleLogout = () => {
    setSpecialAccount(null)
    setProfile('prof_owner')
    setView(ACCESS_HOME_VIEW['prof_owner'] ?? 'dashboard')
  }

  // Financeiro logado: tela cheia sem Layout (foco na área de valores)
  if (specialAccount === FINANCE_ACCOUNT.profileId) {
    return (
      <div className="min-h-dvh bg-background">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background px-4">
          <Wallet className="w-5 h-5 text-primary" />
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">Área do Financeiro</p>
            <p className="text-[10px] text-muted-foreground truncate">
              {accessAccountLabel(FINANCE_ACCOUNT.profileId)} • {FINANCE_ACCOUNT.username}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <CompanySwitcher variant="mobile" />
            <nav aria-label="Navegação do financeiro" className="hidden sm:flex items-center gap-1">
              {financeiroNavItems.map((item) => {
                const Icon = item.icon
                return (
                  <Button
                    key={item.id}
                    size="sm"
                    variant={view === item.id ? 'secondary' : 'ghost'}
                    className="gap-1.5 text-xs"
                    onClick={() => setView(item.id)}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {item.label}
                  </Button>
                )
              })}
            </nav>
            <Button size="sm" variant="outline" className="gap-1.5 text-xs" onClick={handleLogout}>
              <LogOut className="w-3.5 h-3.5" /> Sair
            </Button>
          </div>
        </header>
        <main className="p-4 md:p-6">{renderView()}</main>
      </div>
    )
  }

  return (
    <Layout
      toolbar={isMobile ? <CompanySwitcher variant="mobile" /> : null}
      view={view}
      setView={setView}
      navItems={gatedNavItems}
      mobileDrawerOpen={mobileDrawerOpen}
      setMobileDrawerOpen={setMobileDrawerOpen}
      navHeader={
        <div className="px-3 py-3 space-y-2">
          <CompanySwitcher variant="sidebar" />
          <div className="flex flex-wrap gap-1">
            {activeSegments.map((seg) => (
              <Badge
                key={seg}
                variant="outline"
                className="text-[10px] capitalize border-primary/50 text-primary"
              >
                {seg}
              </Badge>
            ))}
          </div>
        </div>
      }
      navFooter={
        <div className="px-3 py-3 space-y-2">
          <div className="text-[10px] text-muted-foreground">
            {currentProfile.name} • {currentProfile.roleLabel}
          </div>
          <Button
            size="sm"
            variant="outline"
            className="w-full gap-1.5 text-[11px]"
            onClick={() => setLoginOpen(true)}
          >
            <Lock className="w-3 h-3" /> Trocar acesso
          </Button>
        </div>
      }
    >
      {renderView()}
      <LoginModal
        isOpen={loginOpen}
        onClose={() => setLoginOpen(false)}
        onLoginSuccess={handleLoginSuccess}
      />
    </Layout>
  )
}

// ------------------------------------------------------------------
// Sub-telas ENXUTAS do Balcão (Fase 1)
// ------------------------------------------------------------------

/** Confirmação de retorno: atendente confirma/reconfirma os retornos do dia */
const BalcaoRetornosView: React.FC = () => {
  const { appointments, currentCompany, updateAppointmentStatus } = useAppState()

  const returns = appointments.filter(
    (a) => a.companyId === currentCompany.id && a.service === 'retorno',
  )

  return (
    <div className="space-y-6">
      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold">Confirmação de Retorno</CardTitle>
        </CardHeader>
        <CardContent className="p-0 divide-y divide-border/40 text-xs">
          {returns.length === 0 && (
            <p className="p-6 text-center text-muted-foreground">Nenhum retorno agendado.</p>
          )}
          {returns.map((a) => (
            <div key={a.id} className="flex items-center justify-between gap-3 p-3.5">
              <div>
                <div className="font-medium text-foreground">
                  {a.petName} — {a.serviceLabel}
                </div>
                <div className="text-[10px] text-muted-foreground">
                  {a.date} às {a.timeSlot} • {a.staffName}
                </div>
              </div>
              {a.status === 'confirmed' ? (
                <Badge
                  variant="outline"
                  className="text-[10px] border-emerald-500/50 text-emerald-400"
                >
                  Confirmado
                </Badge>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-[10px]"
                  onClick={() => updateAppointmentStatus(a.id, 'reschedule', {})}
                >
                  Confirmar
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}

/** Histórico de visitas e de procedimentos solicitados (Balcão) */
const BalcaoHistoricoView: React.FC = () => {
  const { appointments, currentCompany } = useAppState()

  const rows = appointments
    .filter((a) => a.companyId === currentCompany.id)
    .sort((a, b) => (a.date < b.date ? 1 : -1))

  return (
    <div className="space-y-6">
      <Card className="border shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-sm font-semibold">Histórico de Visitas</CardTitle>
        </CardHeader>
        <CardContent className="p-0 divide-y divide-border/40 text-xs">
          {rows.length === 0 && (
            <p className="p-6 text-center text-muted-foreground">Nenhuma visita registrada.</p>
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
              <Badge variant="outline" className="text-[10px] border-border text-muted-foreground">
                {a.status.replace('_', ' ')}
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}

export default IndexPage
