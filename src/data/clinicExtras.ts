import {
  StockItem,
  MeuBichuLink,
  MeuBichuEvent,
  TreatmentRecord,
  ClinicalDocument,
} from '@/types/petErp'

/* ------------------------------------------------------------------ */
/* Estoque do hospital (módulo clínica)                                */
/* ------------------------------------------------------------------ */

export const DEMO_STOCK_ITEMS: StockItem[] = [
  {
    id: 'stk_1',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
    kind: 'vacina',
    sku: 'VAC-V10-DOSE',
    name: 'Vacina V10 Múltipla (Vanguard HTLP 5/CV-L)',
    batch: 'BR-88210-A',
    expiryDate: '2026-03-15',
    quantity: 4,
    minQuantity: 6,
    unit: 'dose',
  },
  {
    id: 'stk_2',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
    kind: 'vacina',
    sku: 'VAC-ANTIRRA-DOSE',
    name: 'Vacina Antirrábica Canina (Defensor)',
    batch: 'AR-33901-Z',
    expiryDate: '2026-06-30',
    quantity: 12,
    minQuantity: 6,
    unit: 'dose',
  },
  {
    id: 'stk_3',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
    kind: 'medicamento',
    sku: 'MED-OTOMAX-14G',
    name: 'Gentamicina + Betametasona + Clotrimazol (Otomax)',
    batch: 'OM-77120',
    expiryDate: '2026-01-20',
    quantity: 9,
    minQuantity: 5,
    unit: 'bisnaga',
  },
  {
    id: 'stk_4',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
    kind: 'medicamento',
    sku: 'MED-ENRO-50ML',
    name: 'Enrofloxacina 50mg/mL injetável',
    batch: 'EN-45011',
    expiryDate: '2025-11-30',
    quantity: 15,
    minQuantity: 8,
    unit: 'frasco',
  },
  {
    id: 'stk_5',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
    kind: 'insumo',
    sku: 'INS-SORO-500',
    name: 'Soro Ringer Lactato 500mL',
    batch: 'RL-2025-118',
    expiryDate: '2027-02-01',
    quantity: 30,
    minQuantity: 12,
    unit: 'bolsa',
  },
  {
    id: 'stk_6',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
    kind: 'insumo',
    sku: 'INS-SERNG-10ML',
    name: 'Seringa descartável 10mL com agulha',
    batch: 'SG-88001',
    expiryDate: '2027-08-10',
    quantity: 180,
    minQuantity: 60,
    unit: 'un',
  },
  {
    id: 'stk_7',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_matriz',
    kind: 'racao',
    sku: 'RAC-RENAL-2KG',
    name: 'Ração Renal Terapêutica Felina 2kg',
    batch: 'RR-33120',
    expiryDate: '2026-05-01',
    quantity: 3,
    minQuantity: 6,
    unit: 'pacote',
  },
  {
    id: 'stk_8',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_sul',
    kind: 'medicamento',
    sku: 'MED-TRA-50MG',
    name: 'Tramadol 50mg/mL analgésico',
    batch: 'TR-90023',
    expiryDate: '2026-04-15',
    quantity: 10,
    minQuantity: 5,
    unit: 'frasco',
  },
  {
    id: 'stk_9',
    companyId: 'comp_clinica',
    unitId: 'unit_clinica_sul',
    kind: 'insumo',
    sku: 'INS-CATETER-22G',
    name: 'Cateter intravenoso 22G',
    batch: 'CT-11877',
    expiryDate: '2025-10-01',
    quantity: 25,
    minQuantity: 20,
    unit: 'un',
  },
]

/* ------------------------------------------------------------------ */
/* Equipe: situação ativo/inativo por membro (extensão local)          */
/* ------------------------------------------------------------------ */

export const DEMO_TEAM_STATUS: Record<string, boolean> = {
  prof_owner: true,
  prof_manager: true,
  prof_reception: true,
  prof_vet: true,
  prof_bather: true,
  prof_groomer: false,
}

/** Membros da equipe da clínica (ids dos perfis demo pertencentes à comp_clinica) */
export const CLINICA_TEAM_IDS = ['prof_owner', 'prof_reception', 'prof_vet']

/* ------------------------------------------------------------------ */
/* Vínculos Meu Bichu (empresa ↔ tutor)                                */
/* ------------------------------------------------------------------ */

export const DEMO_MEU_BICHU_LINKS: MeuBichuLink[] = [
  {
    id: 'link_1',
    companyId: 'comp_clinica',
    tutorId: 'tut_1',
    status: 'vinculado',
    linkedAt: '2025-03-02',
  },
  {
    id: 'link_2',
    companyId: 'comp_clinica',
    tutorId: 'tut_2',
    status: 'vinculado',
    linkedAt: '2025-04-18',
  },
  {
    id: 'link_3',
    companyId: 'comp_clinica',
    tutorId: 'tut_3',
    status: 'pendente',
    linkedAt: '2025-05-01',
  },
]

/* ------------------------------------------------------------------ */
/* Eventos despachados (histórico inicial da camada simulada)          */
/* ------------------------------------------------------------------ */

export const DEMO_MEU_BICHU_EVENTS: MeuBichuEvent[] = [
  {
    id: 'mb_seed_1',
    companyId: 'comp_clinica',
    petId: 'pet_1',
    tutorId: 'tut_1',
    date: '2025-05-10 09:40',
    kind: 'vacina_aplicada',
    kindLabel: 'Vacina aplicada',
    area: 'vacinas',
    scope: 'procedimentos',
    targetConnectors: ['erp_app', 'health_professional'],
    summary: 'Pipoca tomou a dose anual da Antirrábica Canina (Defensor). Próxima em 2026-05-10.',
    // pet_1/tut_1 existem no núcleo demo
    status: 'delivered',
  },
  {
    id: 'mb_seed_2',
    companyId: 'comp_clinica',
    petId: 'pet_2',
    tutorId: 'tut_2',
    date: '2025-05-10 10:35',
    kind: 'prescricao_medicamento',
    kindLabel: 'Medicação prescrita',
    area: 'medicacoes',
    scope: 'prontuario',
    targetConnectors: ['health_professional'],
    summary: 'Thor: Otomax 4 gotas 12/12h por 14 dias para a otite bilateral.',
    status: 'delivered',
  },
  {
    id: 'mb_seed_3',
    companyId: 'comp_clinica',
    petId: 'pet_1',
    tutorId: 'tut_1',
    date: '2025-05-10 09:50',
    kind: 'peso_registrado',
    kindLabel: 'Peso registrado',
    area: 'peso',
    scope: 'prontuario',
    targetConnectors: ['health_professional'],
    summary: 'Pipoca (pet_1, tutora Patrícia): 28,4 kg (BCS 5/9) na consulta de rotina.',
    status: 'pending',
  },
  {
    id: 'mb_seed_4',
    companyId: 'comp_clinica',
    petId: 'pet_2',
    tutorId: 'tut_2',
    date: '2025-05-10 10:45',
    kind: 'exame_lancado',
    kindLabel: 'Exame lançado',
    area: 'exames',
    scope: 'exames',
    targetConnectors: ['health_professional'],
    summary: 'Citologia ceruminal de Thor: Malassezia 3+ nos canais — 2 parâmetros fora do padrão.',
    status: 'pending',
  },
]

/* ------------------------------------------------------------------ */
/* Tratamentos receitados (prontuário → área Tratamentos)              */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Documentos clínicos (painel do profissional — repositório por pet)  */
/* ------------------------------------------------------------------ */

export const DEMO_CLINICAL_DOCUMENTS: ClinicalDocument[] = [
  {
    id: 'doc_1',
    petId: 'pet_2',
    appointmentId: 'apt_102',
    authorName: 'Dr. Lucas Sampaio',
    authorRole: 'Médico Veterinário Clínico',
    date: '2025-05-10',
    kind: 'raio-x',
    title: 'Radiografia torácica — Thor',
    content:
      'Projeção latero-lateral do tórax: campos pulmonares transparentes, silhouette cardíaca dentro dos limites de normalidade. Sem evidência de corpos estranhos.',
    sharedWith: [],
  },
  {
    id: 'doc_2',
    petId: 'pet_1',
    appointmentId: 'apt_101',
    authorName: 'Dra. Helena Cavalcanti',
    authorRole: 'Proprietária Geral',
    date: '2025-05-10',
    kind: 'laudo',
    title: 'Laudo citológico — Pipoca',
    content:
      'Citologia de massa cutânea em região lombar: proliferação benigna de células adiposas (lipoma). Reavaliação em 6 meses.',
    sharedWith: ['Dr. Lucas Sampaio'],
  },
  {
    id: 'doc_3',
    petId: 'pet_2',
    authorName: 'Dr. Lucas Sampaio',
    authorRole: 'Médico Veterinário Clínico',
    date: '2025-05-10',
    kind: 'encaminhamento',
    title: 'Encaminhamento a dermatologista — Thor',
    content:
      'Encaminhamento à Dra. Camila Ferraz (dermatologista veterinária, CRMV-SP 27.114) para avaliação de dermatite recurrente no pavilhão auricular.',
    sharedWith: [],
  },
]

export const DEMO_TREATMENTS: TreatmentRecord[] = [
  {
    id: 'trm_1',
    petId: 'pet_2',
    appointmentId: 'apt_102',
    authorName: 'Dr. Lucas Sampaio',
    authorLicense: 'CRMV-SP 32.890',
    date: '2025-05-10',
    name: 'Sessões de limpeza e ozônio no conduto auditivo',
    sessions: 4,
    periodicity: 'Semanal',
    notes: 'Iniciar 7 dias após o fim do Otomax. Reavaliar citologia na última sessão.',
  },
]
