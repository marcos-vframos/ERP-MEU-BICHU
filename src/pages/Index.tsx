import React, { useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { LoginModal } from '@/components/LoginModal'
import Layout from '@/components/Layout'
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
import {
  BedDouble,
  Boxes,
  Calendar,
  ClipboardList,
  HeartPulse,
  LayoutDashboard,
  Settings,
  ShoppingBag,
  Smartphone,
  Stethoscope,
  Users,
  UsersRound,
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
    { id: 'prontuario-clinico', label: 'Prontuário Clínico', icon: Stethoscope },
    { id: 'internacao', label: 'Internação', icon: BedDouble },
    { id: 'estoque', label: 'Estoque', icon: Boxes },
    { id: 'equipe', label: 'Equipe', icon: UsersRound },
    { id: 'meu-bichu', label: 'Integração Meu Bichu', icon: Smartphone },
  ]

  const navItems = hasSegment('clinica')
    ? [...coreNavItems.slice(0, 3), ...clinicalNavItems, ...coreNavItems.slice(3)]
    : coreNavItems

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
        <div className="px-3 py-3">
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Empresa</div>
          <div className="text-sm font-semibold text-foreground">{currentCompany.name}</div>
          <div className="flex flex-wrap gap-1 mt-2">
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
