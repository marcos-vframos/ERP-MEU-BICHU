import React, { useEffect, useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { LoginModal } from '@/components/LoginModal'
import Layout from '@/components/Layout'
import { CompanySwitcher } from '@/components/CompanySwitcher'
import { Badge } from '@/components/ui/badge'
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
import { ProfessionalPanelView } from '@/pages/ProfessionalPanelView'
import { PetShopPdvView } from '@/pages/PetShopPdvView'
import { PetShopCatalogView } from '@/pages/PetShopCatalogView'
import { PetShopTransfersView } from '@/pages/PetShopTransfersView'
import { PetShopOrdersView } from '@/pages/PetShopOrdersView'
import { PetShopPromotionsView } from '@/pages/PetShopPromotionsView'
import { PetShopDashboardView } from '@/pages/PetShopDashboardView'
import {
  BedDouble,
  Boxes,
  Calendar,
  ClipboardList,
  HeartPulse,
  LayoutDashboard,
  LayoutGrid,
  Package,
  Percent,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Stethoscope,
  Users,
  UsersRound,
  NotebookPen,
  ArrowLeftRight,
  ClipboardList as ClipboardListIcon,
} from 'lucide-react'

const IndexPage: React.FC = () => {
  const { currentCompany, currentProfile, hasSegment, activeSegments } = useAppState()

  const [view, setView] = useState('dashboard')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)

  // --- Módulos do núcleo comum (todos os segmentos) ---
  const coreNavItems = [
    { id: 'dashboard', label: 'Área de Trabalho', icon: LayoutDashboard },
    { id: 'agenda', label: 'Agenda', icon: Calendar },
    { id: 'atendimento', label: 'Atendimento', icon: ClipboardList },
    { id: 'tutores-pets', label: 'Tutores e Pets', icon: Users },
    { id: 'comercial', label: 'Comercial', icon: ShoppingBag },
    { id: 'configuracoes', label: 'Configurações', icon: Settings },
  ]

  // --- Módulos do segmento Clínica Veterinária (aparecem só com o segmento ativo) ---
  const clinicalNavItems = [
    { id: 'atendimento-clinico', label: 'Atendimento Clínico', icon: HeartPulse },
    { id: 'painel-profissional', label: 'Painel do Profissional', icon: NotebookPen },
    { id: 'prontuario-clinico', label: 'Prontuário Clínico', icon: Stethoscope },
    { id: 'internacao', label: 'Internação', icon: BedDouble },
    { id: 'estoque', label: 'Estoque', icon: Boxes },
    { id: 'equipe', label: 'Equipe', icon: UsersRound },
    { id: 'meu-bichu', label: 'Integração Meu Bichu', icon: Smartphone },
  ]

  // --- Módulos do segmento Pet Shop (loja única e shopping multi-loja) ---
  const petShopNavItems = [
    { id: 'petshop-painel', label: 'Painel Varejo', icon: LayoutGrid },
    { id: 'petshop-pdv', label: 'PDV', icon: ShoppingCart },
    { id: 'petshop-catalogo', label: 'Catálogo & Estoque', icon: Package },
    { id: 'petshop-encomendas', label: 'Encomendas', icon: ClipboardListIcon },
    { id: 'petshop-promocoes', label: 'Promoções', icon: Percent },
  ]

  // Transferências só existem na variante multi-loja (shopping pet)
  const petShopMultiStoreNavItems = [
    { id: 'petshop-transferencias', label: 'Transferências', icon: ArrowLeftRight },
  ]

  const isMultiStoreRetail = currentCompany.retailMultiStore === true && hasSegment('petshop')

  const navItems = (() => {
    const items = [...coreNavItems]
    const clinical = hasSegment('clinica') ? clinicalNavItems : []
    const petshop = hasSegment('petshop')
      ? [...petShopNavItems, ...(isMultiStoreRetail ? petShopMultiStoreNavItems : [])]
      : []
    // Insere os módulos de segmento depois de "Atendimento" (ordem: clínica, pet shop, resto do núcleo)
    return [...items.slice(0, 3), ...clinical, ...petshop, ...items.slice(3)]
  })()

  // Ao trocar de empresa, volta para a Área de Trabalho se a view atual não pertencer ao novo segmento
  useEffect(() => {
    const segmentViewIds = [
      ...clinicalNavItems.map((i) => i.id),
      ...petShopNavItems.map((i) => i.id),
      ...petShopMultiStoreNavItems.map((i) => i.id),
    ]
    if (segmentViewIds.includes(view) && !navItems.some((i) => i.id === view)) {
      setView('dashboard')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentCompany.id])

  const renderView = () => {
    switch (view) {
      case 'dashboard':
        return <DashboardView onNavigate={setView} />
      case 'agenda':
        return <AgendaView />
      case 'atendimento':
        return <AtendimentoView />
      case 'atendimento-clinico':
        return <AtendimentoClinicoView />
      case 'painel-profissional':
        return <ProfessionalPanelView />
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
            onNavigateToPetRecord={(petId) => {
              setView('prontuario-clinico')
              return petId
            }}
          />
        )
      case 'comercial':
        return <ComercialView />
      case 'configuracoes':
        return <ConfiguracoesView />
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
      default:
        return <DashboardView onNavigate={setView} />
    }
  }

  return (
    <Layout
      view={view}
      setView={setView}
      navItems={navItems}
      mobileMenuOpen={mobileMenuOpen}
      setMobileMenuOpen={setMobileMenuOpen}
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
        <div className="px-3 py-3 text-[10px] text-muted-foreground">
          {currentProfile.name} • {currentProfile.role}
        </div>
      }
    >
      {renderView()}
    </Layout>
  )
}

export default IndexPage
