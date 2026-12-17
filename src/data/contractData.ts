import type {
  ContractCharge,
  ContractCheckIn,
  ContractStatus,
  PetContract,
  SatisfactionResponse,
} from '@/types/contract'

/* ------------------------------------------------------------------ */
/* Fase 4 — dados demo de Contratos e CRM                              */
/* ------------------------------------------------------------------ */

/** Mês corrente (para gerar cobranças com data relativa a "hoje") */
const now = new Date()
const iso = (d: Date) => d.toISOString().slice(0, 10)
const dayInCurrentMonth = (day: number, monthOffset = 0) => {
  const d = new Date(now.getFullYear(), now.getMonth() + monthOffset, Math.min(day, 28))
  return iso(d)
}

export const DEMO_CONTRACTS: PetContract[] = [
  {
    id: 'ctr_1',
    companyId: 'comp_clinica',
    kind: 'plano_saude',
    planLabel: 'Plano Saúde Pet — Clínica Geral',
    tutorId: 'tut_1',
    petId: 'pet_1',
    monthlyAmount: 189.9,
    billingDay: 5,
    startDate: dayInCurrentMonth(5, -8),
    status: 'ativo',
    notes: 'Inclui 2 consultas/mês e 20% em vacinas.',
    responsibleName: 'Patrícia Alvarenga Silva',
    responsibleDocument: '284.912.788-02',
    signature: {
      professionalName: 'Patrícia Alvarenga Silva',
      credential: 'CPF 284.912.788-02',
      signedAt: new Date(
        new Date(now.getFullYear(), now.getMonth(), 5, 10, 30).getTime() - 8 * 30 * 86400000,
      ).toISOString(),
    },
    createdAt: dayInCurrentMonth(5, -8),
  },
  {
    id: 'ctr_2',
    companyId: 'comp_clinica',
    kind: 'hotel_creche',
    planLabel: 'Creche 3x semana — Mel',
    tutorId: 'tut_3',
    petId: 'pet_3',
    monthlyAmount: 637.5,
    billingDay: 10,
    startDate: dayInCurrentMonth(10, -3),
    status: 'ativo',
    notes: 'Creche seg/qua/sex com busca ativa no bairro.',
    responsibleName: 'Juliana Beatriz Fontes',
    responsibleDocument: '312.445.678-90',
    signature: {
      professionalName: 'Juliana Beatriz Fontes',
      credential: 'CPF 312.445.678-90',
      signedAt: new Date(
        new Date(now.getFullYear(), now.getMonth(), 10, 14, 0).getTime() - 3 * 30 * 86400000,
      ).toISOString(),
    },
    createdAt: dayInCurrentMonth(10, -3),
  },
  {
    id: 'ctr_3',
    companyId: 'comp_petshop',
    kind: 'mensalidade',
    planLabel: 'Mensalidade Banho Quinzenal — Simba',
    tutorId: 'tut_4',
    petId: 'pet_4',
    monthlyAmount: 218.7,
    billingDay: 15,
    startDate: dayInCurrentMonth(15, -5),
    status: 'ativo',
    notes: 'Dois banhos/mês, shampoo para pelo longo.',
    responsibleName: 'Fernando Rocha Peixoto',
    responsibleDocument: '089.771.233-45',
    signature: {
      professionalName: 'Fernando Rocha Peixoto',
      credential: 'CPF 089.771.233-45',
      signedAt: new Date(
        new Date(now.getFullYear(), now.getMonth(), 15, 9, 45).getTime() - 5 * 30 * 86400000,
      ).toISOString(),
    },
    createdAt: dayInCurrentMonth(15, -5),
  },
  {
    id: 'ctr_4',
    companyId: 'comp_clinica',
    kind: 'personalizado',
    planLabel: 'Pacote fisioterapia pós-cirúrgica',
    tutorId: 'tut_2',
    petId: 'pet_2',
    monthlyAmount: 347.2,
    billingDay: 20,
    startDate: dayInCurrentMonth(20, -2),
    endDate: dayInCurrentMonth(20, 4),
    status: 'suspenso',
    notes: 'Suspenso por recomendação veterinária até reavaliação.',
    responsibleName: 'Guilherme Toledo Nogueira',
    responsibleDocument: '194.821.348-11',
    signature: {
      professionalName: 'Guilherme Toledo Nogueira',
      credential: 'CPF 194.821.348-11',
      signedAt: new Date(
        new Date(now.getFullYear(), now.getMonth(), 20, 16, 10).getTime() - 2 * 30 * 86400000,
      ).toISOString(),
    },
    createdAt: dayInCurrentMonth(20, -2),
  },
]

/** Cobranças geradas para o mês corrente e mês anterior dos contratos demo */
export const DEMO_CONTRACT_CHARGES: ContractCharge[] = DEMO_CONTRACTS.filter(
  (c) => c.status === 'ativo',
).flatMap((contract) => [
  {
    id: `chg_${contract.id}_prev`,
    contractId: contract.id,
    companyId: contract.companyId,
    periodDate: dayInCurrentMonth(contract.billingDay, -1),
    amount: contract.monthlyAmount,
    description: `${contract.planLabel} — competência ${dayInCurrentMonth(contract.billingDay, -1).slice(0, 7)}`,
    origin: 'mensalidade' as const,
    createdAt: dayInCurrentMonth(contract.billingDay, -1),
  },
  {
    id: `chg_${contract.id}_curr`,
    contractId: contract.id,
    companyId: contract.companyId,
    periodDate: dayInCurrentMonth(contract.billingDay, 0),
    amount: contract.monthlyAmount,
    description: `${contract.planLabel} — competência ${dayInCurrentMonth(contract.billingDay, 0).slice(0, 7)}`,
    origin: 'mensalidade' as const,
    createdAt: dayInCurrentMonth(contract.billingDay, 0),
  },
])

/** Status demo para filtros da lista */
export const CONTRACT_STATUS_ORDER: ContractStatus[] = [
  'ativo',
  'suspenso',
  'cancelado',
  'encerrado',
]

/** Check-ins demo de hotel/creche (contrato ctr_2, creche da Mel) */
export const DEMO_CONTRACT_CHECKINS: ContractCheckIn[] = [
  {
    id: 'chk_1',
    contractId: 'ctr_2',
    companyId: 'comp_clinica',
    petId: 'pet_3',
    petName: 'Mel',
    checkInDate: dayInCurrentMonth(3, 0),
    amount: 94.7,
    notes: 'Creche dia extra (feriado).',
  },
  {
    id: 'chk_2',
    contractId: 'ctr_2',
    companyId: 'comp_clinica',
    petId: 'pet_3',
    petName: 'Mel',
    checkInDate: dayInCurrentMonth(7, 0),
    amount: 94.7,
  },
  {
    id: 'chk_3',
    contractId: 'ctr_2',
    companyId: 'comp_clinica',
    petId: 'pet_3',
    petName: 'Mel',
    checkInDate: dayInCurrentMonth(12, 0),
    amount: 96.3,
  },
]

/** Respostas demo da pesquisa de satisfação pós-atendimento */
export const DEMO_SATISFACTION_RESPONSES: SatisfactionResponse[] = [
  {
    id: 'sat_1',
    companyId: 'comp_clinica',
    appointmentId: 'apt_101',
    petName: 'Pipoca',
    tutorName: 'Patrícia Alvarenga Silva',
    rating: 5,
    comment: 'Atendimento impecável, a Pipoca adorei a consulta e o pessoal é muito atencioso.',
    date: dayInCurrentMonth(11, 0),
  },
  {
    id: 'sat_2',
    companyId: 'comp_clinica',
    appointmentId: 'apt_102',
    petName: 'Thor',
    tutorName: 'Guilherme Toledo Nogueira',
    rating: 4,
    comment: 'Muito bom, só demorou um pouco para ser chamado.',
    date: dayInCurrentMonth(12, 0),
  },
  {
    id: 'sat_3',
    companyId: 'comp_clinica',
    petName: 'Simba',
    tutorName: 'Fernando Rocha Peixoto',
    rating: 5,
    comment: 'Simba é medrosa e mesmo assim saiu tranquila. Equipe nota dez.',
    date: dayInCurrentMonth(9, 0),
  },
  {
    id: 'sat_4',
    companyId: 'comp_clinica',
    petName: 'Mel',
    tutorName: 'Juliana Beatriz Fontes',
    rating: 3,
    comment: 'Achei o valor da tosa elevado, mas o resultado foi bom.',
    date: dayInCurrentMonth(8, 0),
  },
  {
    id: 'sat_5',
    companyId: 'comp_petshop',
    petName: 'Mel',
    tutorName: 'Juliana Beatriz Fontes',
    rating: 2,
    comment: 'Faltou ração do tamanho que pedi no balcão.',
    date: dayInCurrentMonth(6, 0),
  },
  {
    id: 'sat_6',
    companyId: 'comp_petshop',
    petName: 'Pipoca',
    tutorName: 'Patrícia Alvarenga Silva',
    rating: 5,
    comment: 'Loja organizada e com as marcas que uso.',
    date: dayInCurrentMonth(5, 0),
  },
]
