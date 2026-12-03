import React, { useState } from 'react'
import { useAppState } from '@/contexts/AppStateContext'
import { useAppTheme } from '@/contexts/ThemeContext'
import { DashboardView } from './DashboardView'
import { AgendaView } from './AgendaView'
import { AtendimentoView } from './AtendimentoView'
import { TutoresPetsView } from './TutoresPetsView'
import { ProntuarioView } from './ProntuarioView'
import { ComercialView } from './ComercialView'
import { ConfiguracoesView } from './ConfiguracoesView'
import { LoginModal } from '@/components/LoginModal'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  LayoutDashboard,
  Calendar,
  Activity,
  Users,
  FileText,
  ShoppingBag,
  Settings,
  Building2,
  MapPin,
  LogIn,
  Sun,
  Moon,
  PawPrint,
  ChevronRight,
  Menu,
  X,
  ShieldCheck,
} from 'lucide-react'

export default function IndexPage() {
  const { currentCompany, setCompany, currentUnit, setUnit, companies, currentProfile } =
    useAppState()

  const { theme, toggleTheme } = useAppTheme()

  const [activeTab, setActiveTab] = useState<string>('dashboard')
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false)

  // Estados compartilhados de navegação cruzada
  const [selectedPetIdForProntuario, setSelectedPetIdForProntuario] = useState<string>('')
  const [selectedAppointmentIdForCare, setSelectedAppointmentIdForCare] = useState<string>('')

  const handleNavigateToPet = (petId: string) => {
    setSelectedPetIdForProntuario(petId)
    setActiveTab('prontuario')
  }

  const handleNavigateToCare = (appointmentId: string) => {
    setSelectedAppointmentIdForCare(appointmentId)
    setActiveTab('atendimento')
  }

  const navItems = [
    { id: 'dashboard', label: 'Área de Trabalho', icon: LayoutDashboard },
    { id: 'agenda', label: 'Agenda de Atendimentos', icon: Calendar },
    { id: 'atendimento', label: 'Painel de Atendimento', icon: Activity },
    { id: 'tutores', label: 'Tutores e Pets 360°', icon: Users },
    { id: 'prontuario', label: 'Prontuário Clínico', icon: FileText },
    { id: 'comercial', label: 'Comercial & PDV', icon: ShoppingBag },
    { id: 'configuracoes', label: 'Configurações & Temas', icon: Settings },
  ]

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background text-foreground font-sans">
      {/* Barra Lateral / Sidebar (Desktop e Gaveta Mobile) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 border-r border-sidebar-border bg-sidebar-background flex flex-col justify-between transition-transform duration-200 md:static md:translate-x-0 ${
          isMobileMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col h-full">
          {/* Logo e Título do Painel Integrado */}
          <div className="p-4 border-b border-sidebar-border flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-primary-foreground shadow-sm">
                <PawPrint className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-extrabold text-sm tracking-tight leading-none text-sidebar-foreground">
                  MEU BICHU PRO
                </h2>
                <span className="text-[10px] text-muted-foreground font-semibold tracking-wider uppercase">
                  ERP WORK FUSÃO v1
                </span>
              </div>
            </div>

            <button
              type="button"
              className="md:hidden p-1 rounded hover:bg-sidebar-accent text-sidebar-foreground"
              onClick={() => setIsMobileMenuOpen(false)}
              aria-label="Fechar menu lateral"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Seletor Fixo de Empresa e Unidade (Critério de Aceite 2) */}
          <div className="p-3 border-b border-sidebar-border space-y-2 bg-sidebar-accent/30">
            <div className="space-y-1">
              <label
                htmlFor="company-selector"
                className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1"
              >
                <Building2 className="w-3 h-3 text-primary" /> Empresa (6 Segmentos)
              </label>
              <Select value={currentCompany.id} onValueChange={setCompany}>
                <SelectTrigger
                  id="company-selector"
                  className="h-8 text-xs font-medium bg-sidebar-background border-sidebar-border text-sidebar-foreground"
                >
                  <SelectValue placeholder="Selecione a empresa" />
                </SelectTrigger>
                <SelectContent>
                  {companies.map((comp) => (
                    <SelectItem key={comp.id} value={comp.id} className="text-xs">
                      {comp.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="unit-selector"
                className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1"
              >
                <MapPin className="w-3 h-3 text-primary" /> Unidade Operacional
              </label>
              <Select value={currentUnit.id} onValueChange={setUnit}>
                <SelectTrigger
                  id="unit-selector"
                  className="h-8 text-xs font-medium bg-sidebar-background border-sidebar-border text-sidebar-foreground"
                >
                  <SelectValue placeholder="Unidade" />
                </SelectTrigger>
                <SelectContent>
                  {currentCompany.units.map((unit) => (
                    <SelectItem key={unit.id} value={unit.id} className="text-xs">
                      {unit.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Navegação entre Telas */}
          <nav className="flex-1 overflow-y-auto p-2 space-y-1" aria-label="Navegação do sistema">
            {navItems.map((item) => {
              const Icon = item.icon
              const isActive = activeTab === item.id

              return (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id)
                    setIsMobileMenuOpen(false)
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium transition-all ${
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-sm font-semibold'
                      : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              )
            })}
          </nav>

          {/* Card do Usuário / Perfil Logado no Rodapé da Sidebar */}
          <div className="p-3 border-t border-sidebar-border bg-sidebar-accent/20">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2 overflow-hidden">
                <img
                  src={currentProfile.avatar}
                  alt={currentProfile.name}
                  className="w-8 h-8 rounded-full border border-sidebar-border shrink-0 object-cover"
                  width={32}
                  height={32}
                />
                <div className="overflow-hidden">
                  <p className="text-xs font-bold text-sidebar-foreground truncate">
                    {currentProfile.name}
                  </p>
                  <p className="text-[10px] text-muted-foreground truncate">
                    {currentProfile.roleLabel}
                  </p>
                </div>
              </div>
            </div>

            <Button
              size="sm"
              variant="outline"
              className="w-full text-xs h-7 gap-1.5 border-sidebar-border text-sidebar-foreground hover:bg-sidebar-accent"
              onClick={() => setIsLoginModalOpen(true)}
            >
              <LogIn className="w-3.5 h-3.5 text-primary" />
              Trocar Perfil Demo
            </Button>
          </div>
        </div>
      </aside>

      {/* Conteúdo Principal */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Barra Superior / Header */}
        <header className="h-14 border-b border-border bg-card/60 backdrop-blur-sm px-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              className="md:hidden p-1.5 rounded-md hover:bg-muted text-foreground"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Abrir menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-xs">
              <Badge
                variant="outline"
                className="font-semibold border-primary/40 text-primary hidden sm:inline-flex"
              >
                {currentCompany.segmentLabel}
              </Badge>
              <ChevronRight className="w-3.5 h-3.5 text-muted-foreground hidden sm:inline-block" />
              <span className="font-bold text-foreground truncate max-w-[180px] sm:max-w-xs">
                {currentCompany.name}
              </span>
              <span className="text-muted-foreground hidden lg:inline">({currentUnit.name})</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Alternador Rápido de Tema (Carbon Grid vs Editorial Ice) */}
            <Button
              size="sm"
              variant="ghost"
              className="h-8 text-xs gap-1.5 px-2.5 text-foreground hover:bg-muted"
              onClick={toggleTheme}
              title={`Tema atual: ${theme === 'carbon-grid' ? 'Carbon Grid (Escuro)' : 'Editorial Ice (Claro)'}`}
              aria-label={`Alternar para ${theme === 'carbon-grid' ? 'Editorial Ice' : 'Carbon Grid'}`}
            >
              {theme === 'carbon-grid' ? (
                <>
                  <Moon className="w-3.5 h-3.5 text-primary" />
                  <span className="hidden sm:inline font-mono">Carbon Grid</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-500" />
                  <span className="hidden sm:inline font-mono">Editorial Ice</span>
                </>
              )}
            </Button>

            {/* Botão de Perfil / Acesso Profissional */}
            <Button
              size="sm"
              variant="default"
              className="h-8 text-xs gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground font-medium"
              onClick={() => setIsLoginModalOpen(true)}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Perfil:</span>
              <span className="font-semibold">{currentProfile.username}</span>
            </Button>
          </div>
        </header>

        {/* Área Rolável da Tela Selecionada */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 bg-background">
          <div className="max-w-7xl mx-auto">
            {activeTab === 'dashboard' && <DashboardView onNavigate={setActiveTab} />}
            {activeTab === 'agenda' && (
              <AgendaView onSelectAppointmentForCare={handleNavigateToCare} />
            )}
            {activeTab === 'atendimento' && (
              <AtendimentoView
                initialAppointmentId={selectedAppointmentIdForCare}
                onNavigateToPetRecord={handleNavigateToPet}
              />
            )}
            {activeTab === 'tutores' && (
              <TutoresPetsView
                onNavigateToPetRecord={handleNavigateToPet}
                onNavigateToAgenda={() => setActiveTab('agenda')}
              />
            )}
            {activeTab === 'prontuario' && (
              <ProntuarioView
                initialPetId={selectedPetIdForProntuario}
                onSelectPet={setSelectedPetIdForProntuario}
              />
            )}
            {activeTab === 'comercial' && <ComercialView />}
            {activeTab === 'configuracoes' && <ConfiguracoesView />}
          </div>
        </main>
      </div>

      {/* Modal de Acesso Profissional / Login por Perfil */}
      <LoginModal isOpen={isLoginModalOpen} onClose={() => setIsLoginModalOpen(false)} />
    </div>
  )
}
