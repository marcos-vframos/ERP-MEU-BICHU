/**
 * Catálogo de navegação do ERP pet — fonte única dos itens de menu.
 *
 * Cada item declara em qual "família" de acesso ele aparece:
 *  - profiles: perfis (fixos ou acumulados numa credencial individual) que veem o item
 *  - roles:    cargos demo (owner/manager) que veem o item — usado quando não há sessão individual
 *  - modules:  módulos da empresa que precisam estar LIGADOS (ver src/lib/companyModules.ts);
 *              item sem `modules` pertence ao núcleo comum e sempre aparece
 *
 * A ordem aqui é a ordem canônica do menu lateral.
 */
import {
  ArrowLeftRight,
  BellRing,
  BarChart3,
  BedDouble,
  Boxes,
  Gift,
  Calendar,
  ClipboardList,
  HeartPulse,
  LayoutDashboard,
  LayoutGrid,
  Megaphone,
  NotebookPen,
  Package,
  Percent,
  ScrollText,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Stethoscope,
  Truck,
  UserCog,
  UserRoundCog,
  Users,
  UsersRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

export interface NavItemDef {
  id: string
  label: string
  icon: LucideIcon
  /** Perfis acumuláveis (credencial individual) que veem o item */
  profiles?: string[]
  /** Cargos demo que veem o item (owner/manager); ausente = todos com acesso à área */
  roles?: Array<'owner' | 'manager'>
  /** Módulos da empresa exigidos (todos precisam estar ligados) */
  modules?: string[]
}

export const NAV_CATALOG: NavItemDef[] = [
  { id: 'dashboard', label: 'Área de Trabalho', icon: LayoutDashboard },
  { id: 'agenda', label: 'Agenda', icon: Calendar },
  { id: 'atendimento', label: 'Marcação de Consulta', icon: ClipboardList },
  {
    id: 'agendamento-online',
    label: 'Agendamento Online',
    icon: Smartphone,
    modules: ['agendamento-online'],
  },
  { id: 'balcao-retornos', label: 'Confirmação de Retorno', icon: NotebookPen },
  { id: 'balcao-historico', label: 'Histórico de Visitas', icon: ClipboardList },
  { id: 'atendimento-clinico', label: 'Atendimento Clínico', icon: HeartPulse },
  { id: 'painel-profissional', label: 'Painel do Profissional', icon: NotebookPen },
  { id: 'prontuario-clinico', label: 'Prontuário Clínico', icon: Stethoscope },
  { id: 'internacao', label: 'Internação', icon: BedDouble, modules: ['internacao'] },
  { id: 'estoque', label: 'Controle de Estoque', icon: Boxes },
  { id: 'equipe', label: 'Equipe', icon: UsersRound },
  { id: 'servicos', label: 'Serviços', icon: ClipboardList, roles: ['owner', 'manager'] },
  { id: 'meu-bichu', label: 'Integração Meu Bichu', icon: Smartphone },
  { id: 'tutores-pets', label: 'Tutores e Pets', icon: Users },
  { id: 'comercial', label: 'Comercial', icon: ShoppingBag },
  { id: 'petshop-painel', label: 'Painel Varejo', icon: LayoutGrid },
  { id: 'petshop-pdv', label: 'PDV', icon: ShoppingCart },
  { id: 'petshop-catalogo', label: 'Catálogo & Estoque', icon: Package },
  { id: 'petshop-encomendas', label: 'Encomendas', icon: ClipboardList },
  { id: 'petshop-promocoes', label: 'Promoções', icon: Percent },
  { id: 'petshop-transferencias', label: 'Transferências', icon: ArrowLeftRight },
  { id: 'compras', label: 'Compras', icon: Truck, roles: ['owner', 'manager'] },
  { id: 'contratos', label: 'Contratos', icon: ScrollText, roles: ['owner', 'manager'] },
  { id: 'crm', label: 'CRM', icon: Megaphone, roles: ['owner', 'manager'] },
  { id: 'fidelidade', label: 'Fidelidade', icon: Gift, modules: ['fidelidade'] },
  {
    id: 'lembretes-vacinacao',
    label: 'Lembretes de Vacinação',
    icon: BellRing,
    modules: ['lembretes-vacinacao'],
  },
  { id: 'bi', label: 'BI', icon: BarChart3, roles: ['owner', 'manager'] },
  { id: 'rh', label: 'RH', icon: UserRoundCog, roles: ['owner', 'manager'] },
  { id: 'financeiro', label: 'Financeiro', icon: Wallet },
  { id: 'gestao-acessos', label: 'Gestão de Acessos', icon: UserCog },
  { id: 'configuracoes', label: 'Configurações', icon: Settings },
]

/** Definição de um item de menu pelo id (para renderView etc.) */
export const navItemById = (id: string): NavItemDef | undefined =>
  NAV_CATALOG.find((i) => i.id === id)

// URLs legíveis do ERP autenticado apontam para os itens do catálogo comum.
export const workAreas = {
  inicio: { item: 'dashboard', label: 'Área de Trabalho' },
  agenda: { item: 'agenda', label: 'Agenda' },
  atendimento: { item: 'atendimento', label: 'Atendimento' },
  cadastro: { item: 'tutores-pets', label: 'Tutores e animais' },
  clinica: { item: 'prontuario-clinico', label: 'Prontuário e internação' },
  estoque: { item: 'estoque', label: 'Estoque' },
  bi: { item: 'bi', label: 'Indicadores' },
  pdv: { item: 'petshop-pdv', label: 'Ponto de venda' },
  financeiro: { item: 'financeiro', label: 'Financeiro' },
  compras: { item: 'compras', label: 'Compras' },
  crm: { item: 'crm', label: 'CRM e fidelidade' },
  equipe: { item: 'equipe', label: 'Equipe' },
  servicos: { item: 'servicos', label: 'Serviços' },
  configuracoes: { item: 'configuracoes', label: 'Configurações' },
} as const
export type WorkArea = keyof typeof workAreas
