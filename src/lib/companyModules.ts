import type { BusinessSegment } from '@/types/petErp'

/**
 * Módulos LIGÁVEIS/DESLIGÁVEIS por empresa (peça 2 da segmentação de acessos).
 *
 * Diferença para a matriz de segmentos (src/lib/segmentServices.ts):
 *  - SEGMENTO = o que a empresa OPERA (define serviços da grade, seções do cadastro);
 *  - MÓDULO = área do sistema que fica DISPONÍVEL no menu de todos (inclusive do dono).
 *
 * O estado é memória no AppStateContext (moduleToggles), com valores iniciais
 * derivados do segmento da empresa via defaultModulesForCompany.
 */

export interface CompanyModuleDef {
  id: string
  label: string
  description: string
  /** Segmentos que, quando ativos, ligam o módulo por padrão */
  defaultFor: BusinessSegment[]
}

export const COMPANY_MODULES: CompanyModuleDef[] = [
  {
    id: 'internacao',
    label: 'Internação',
    description: 'Enfermaria 24h, leitos, evolução por turno e alta hospitalar.',
    defaultFor: ['clinica'],
  },
  {
    id: 'estetica',
    label: 'Estética & Banho',
    description: 'Banho, tosa higiênica e da raça, hidratação e ozonioterapia.',
    defaultFor: ['banho_tosa', 'petshop'],
  },
  {
    id: 'creche',
    label: 'Creche / Daycare',
    description: 'Recreação monitorada, socialização e atividades diárias.',
    defaultFor: ['creche', 'hotel'],
  },
  {
    id: 'hotel',
    label: 'Hotel / Hospedagem',
    description: 'Suítes, pernoite e hospedagem de longa permanência.',
    defaultFor: ['hotel'],
  },
  {
    id: 'varejo-pet',
    label: 'Varejo Pet (PDV)',
    description: 'PDV, catálogo, encomendas, promoções e transferências entre lojas.',
    defaultFor: ['petshop'],
  },
  {
    id: 'clinica',
    label: 'Clínica Veterinária',
    description:
      'Atendimento clínico, prontuário, vacinas e exames. Desligar esconde as áreas clínicas do menu.',
    defaultFor: ['clinica'],
  },
  {
    id: 'compras',
    label: 'Compras & Fornecedores',
    description: 'Pedidos de compra, sugestão de recompra, fornecedores e curva ABC.',
    defaultFor: ['clinica', 'petshop'],
  },
  {
    id: 'fidelidade',
    label: 'Fidelidade de Clientes',
    description: 'Pontos por venda/serviço, níveis Bronze/Prata/Ouro e resgate de benefícios.',
    defaultFor: ['clinica', 'petshop'],
  },
  {
    id: 'lembretes-vacinacao',
    label: 'Lembretes de Vacinação',
    description:
      'Fila de lembretes derivada do prontuário (janela de 45 dias) com despacho simulado.',
    defaultFor: ['clinica'],
  },
  {
    id: 'agendamento-online',
    label: 'Agendamento Online',
    description:
      'Fila de solicitações de agendamento feitas pelo tutor (dados demo) com aceitar/recusar no Balcão.',
    defaultFor: ['clinica', 'banho_tosa', 'petshop', 'creche', 'hotel'],
  },
]

/** Ids dos módulos, para tipos e validação */
export const COMPANY_MODULE_IDS = COMPANY_MODULES.map((m) => m.id)

/**
 * Módulos inicialmente LIGADOS numa empresa: união dos defaultFor dos segmentos
 * ativos dela. Chamado no primeiro acesso à empresa (estado em memória).
 */
export const defaultModulesForCompany = (
  activeSegments: BusinessSegment[],
): Record<string, boolean> => {
  const state: Record<string, boolean> = {}
  for (const mod of COMPANY_MODULES) {
    state[mod.id] = mod.defaultFor.some((seg) => activeSegments.includes(seg))
  }
  return state
}

/** Verifica se TODOS os módulos exigidos por um item de menu estão ligados */
export const modulesEnabled = (
  required: string[] | undefined,
  toggles: Record<string, boolean>,
): boolean => (required ?? []).every((m) => toggles[m] !== false)
