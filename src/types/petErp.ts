export type BusinessKind = 'clinic' | 'petshop' | 'grooming' | 'daycare' | 'boarding' | 'walking'

/**
 * Matriz de módulos por segmento: cada empresa declara quais segmentos opera.
 * Uma empresa pode ter vários (ou todos) ativos ao mesmo tempo — a navegação e
 * os indicadores da Área de Trabalho reagem a esta lista.
 */
export type BusinessSegment = 'clinica' | 'petshop' | 'banho_tosa' | 'creche' | 'hotel' | 'passeios'

export interface SegmentDefinition {
  id: BusinessSegment
  label: string
  description: string
}

export type ServiceType =
  | 'banho'
  | 'tosa'
  | 'banho_e_tosa'
  | 'consulta'
  | 'retorno'
  | 'cirurgia'
  | 'daycare'
  | 'hospedagem'
  | 'passeio'
  | 'adestramento'

export type AppointmentStatus =
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'no_show'
  | 'rescheduled'

export type ProfessionalRole =
  | 'owner'
  | 'manager'
  | 'reception'
  | 'vet'
  | 'bather'
  | 'groomer'
  | 'trainer'
  | 'monitor'
  | 'walker'

export interface BusinessUnit {
  id: string
  name: string
  address: string
  active: boolean
}

export interface BusinessCompany {
  id: string
  name: string
  kind: BusinessKind
  segmentLabel: string
  services: ServiceType[]
  units: BusinessUnit[]
  /** Segmentos ativos na matriz de módulos — controla navegação e indicadores */
  activeSegments: BusinessSegment[]
  active: boolean
  description: string
  /** Varejo pet multi-loja (Shopping Pet) — habilita transferências e painel consolidado */
  retailMultiStore?: boolean
}

export interface DemoProfile {
  id: string
  username: string
  name: string
  role: ProfessionalRole
  roleLabel: string
  profession: string
  licenseNumber?: string
  avatar: string
  companyId: string
  unitId: string
}

export interface TutorContact {
  id: string
  name: string
  phone: string
  email: string
  document: string
  address: string
  consentGranted: boolean
  consentScopes: string[]
  /** Momento do aceite EXPLÍCITO do tutor (registro LGPD); ausente = pendente */
  consentGrantedAt?: string
  /** Origem do aceite explícito (ex.: checkbox do cadastro) */
  consentOrigin?: string
  notes?: string
}

export interface PetRecord {
  id: string
  tutorId: string
  name: string
  species: 'canino' | 'felino' | 'outro'
  breed: string
  gender: 'macho' | 'femea'
  birthDate: string
  weightKg: number
  bcs: number // Body Condition Score 1-9
  microchip?: string
  coatDescription: string
  allergies?: string
  behaviorNotes?: string
  authorizedCompanies: string[]
  avatar: string
  /** Dados de recompra (segmento varejo/pet shop) */
  usualFoodBrand?: string
  usualFoodWeightKg?: number
  feedingNotes?: string
  lastPurchaseDate?: string
  /** Dados de saúde informados no cadastro (edição de vacinas exige CRMV) */
  isSterilized?: boolean
}

/** Escopo de origem de registro clínico na demo. */
export interface ClinicalRecordScope {
  companyId?: string
  unitId?: string
}

export interface ClinicalVaccine extends ClinicalRecordScope {
  id: string
  petId: string
  name: string
  appliedAt: string
  nextDueDate: string
  batch: string
  veterinarian: string
  crmv: string
}

export interface ClinicalExam extends ClinicalRecordScope {
  id: string
  petId: string
  title: string
  date: string
  laboratory: string
  resultsSummary: string
  status: 'normal' | 'alterado' | 'pendente'
  /** Resultados estruturados "parâmetro: valor" para a análise regrada */
  measuredParams?: ExamParameterResult[]
}

/** Um parâmetro medido em um exame */
export interface ExamParameterResult {
  parameter: string
  value: number
}

export interface ClinicalNote extends ClinicalRecordScope {
  id: string
  petId: string
  /** Vínculo opcional com a consulta que gerou o registro (trilha operacional) */
  appointmentId?: string
  authorName: string
  authorRole: string
  authorLicense?: string
  date: string
  title: string
  body: string
  /** Procedimentos realizados registrados junto à nota (painel do profissional) */
  procedures?: string[]
  category: 'anamnese' | 'exame_fisico' | 'prescricao' | 'evolucao' | 'rotina'
}

/** Amostragem estruturada de anamnese clínica */
export interface AnamnesisRecord extends ClinicalRecordScope {
  id: string
  petId: string
  appointmentId?: string
  authorName: string
  date: string
  chiefComplaint: string
  appetite: 'normal' | 'reduzido' | 'ausente' | 'aumentado'
  waterIntake: 'normal' | 'aumentado' | 'reduzido'
  vomiting: boolean
  diarrhea: boolean
  lethargy: boolean
  medicationsInUse: string
  environmentNotes: string
}

/** Evolução de peso e BCS no tempo */
export interface WeightEntry extends ClinicalRecordScope {
  id: string
  petId: string
  date: string
  weightKg: number
  bcs: number
  authorName: string
}

/** Tipo da prescrição: medicamentosa ou plano de tratamento */
export type PrescriptionKind = 'medicamento' | 'tratamento'

/** Prescrição assinada por médico veterinário (medicamento ou tratamento) */
export interface PrescriptionRecord extends ClinicalRecordScope {
  id: string
  petId: string
  appointmentId?: string
  authorName: string
  authorLicense: string
  date: string
  kind: PrescriptionKind
  medication: string
  dose: string
  frequency: string
  durationDays: number
  instructions: string
  /** Exclusivo do tipo "tratamento": sessões e periodicidade */
  treatmentSessions?: number
  treatmentPeriodicity?: string
  /** Item do estoque consumido (baixa automática) */
  stockItemId?: string
  stockQuantity?: number
}

/** Devolutiva ao tutor (comunicação de alta/consulta) */
export interface TutorFeedback extends ClinicalRecordScope {
  id: string
  petId: string
  appointmentId?: string
  date: string
  authorName: string
  summary: string
  homeCareInstructions: string
  returnWarning: string
  acknowledged: boolean
}

/** Triagem clínica: sinais vitais + queixa principal, antes da consulta */
export interface TriageRecord {
  id: string
  appointmentId: string
  petId: string
  triageAt: string
  temperatureC: number
  heartRateBpm: number
  respiratoryRateBpm: number
  capillaryRefillTime: string
  mucousMembranes: 'rosadas' | 'pálidas' | 'cianóticas' | 'ictéricas'
  painScore: number // 0-10
  chiefComplaint: string
  priority: 'emergencia' | 'urgente' | 'eletivo'
  performedBy: string
}

/** Etapas do fluxo de atendimento clínico */
export type ClinicalCareStage = 'fila' | 'triagem' | 'consulta' | 'alta' | 'reinternacao'

/** Alta ou reinternação de um atendimento clínico */
export interface ClinicalDischarge {
  id: string
  appointmentId: string
  petId: string
  stage: 'alta' | 'reinternacao'
  decidedAt: string
  decidedBy: string
  reason: string
}

/** Leito de internação veterinária */
export interface HospitalizationBed {
  id: string
  companyId: string
  unitId: string
  code: string
  kind: 'canino' | 'felino' | 'isolamento' | 'uti'
}

export type ShiftPeriod = 'manha' | 'tarde' | 'noite'

/** Registro de internação de um paciente em um leito */
export interface HospitalizationStay {
  id: string
  bedId: string
  petId: string
  petName: string
  tutorName: string
  admittedAt: string
  reason: string
  therapeuticPlan: string
  status: 'internado' | 'alta_concedida'
}

/** Administração efetivamente registrada; não é uma prescrição nem uma dose sugerida. */
export interface HospitalizationAdministration {
  id: string
  medication: string
  dose: string
  route: string
  administeredAt: string // YYYY-MM-DD HH:mm (hora civil da unidade, na demo)
  recordedBy: string
}

export type HospitalizationAdministrationInput = Omit<
  HospitalizationAdministration,
  'id' | 'recordedBy'
>

/** Evolução por turno (manhã/tarde/noite) dentro da internação */
export interface HospitalizationEvolution {
  id: string
  stayId: string
  shift: ShiftPeriod
  recordedAt: string
  authorName: string
  observation: string
  appetite: boolean
  hydration: boolean
  medicationsGiven: boolean
  /** Data de início civil do turno; no turno da noite, pode anteceder a madrugada. */
  shiftDate?: string
  /** Registros legados podem ter medicationsGiven=true sem detalhamento. */
  medicationAdministrations?: HospitalizationAdministration[]
}

export interface AppointmentRecord {
  id: string
  companyId: string
  unitId: string
  tutorId: string
  tutorName: string
  tutorPhone: string
  petId: string
  petName: string
  service: ServiceType
  serviceLabel: string
  staffId: string
  staffName: string
  date: string // YYYY-MM-DD
  timeSlot: string // HH:mm
  durationMinutes: number
  status: AppointmentStatus
  notes: string
  price: number
  historyLog?: string[]
}

export interface CatalogProduct {
  id: string
  sku: string
  name: string
  category: string
  brand: string
  price: number
  costPrice: number
  stock: number
  minStock: number
  unit: string
  companyId: string
}

/** Preço padrão (fallback) quando o serviço não tem preço cadastrado no catálogo.
 *  Documentado: é um PISO de demonstração, não um resultado real — a fonte
 *  preferencial é sempre o preço do serviço cadastrado na empresa. */
export const SERVICE_FALLBACK_PRICE = 0

export interface ServiceDefinition {
  id: ServiceType
  label: string
  defaultDurationMin: number
  prepIntervalMin: number
  /** Preço base do serviço no catálogo (R$). A empresa pode sobrepor via
   *  DEMO_SERVICE_PRICES; ausente → fallback SERVICE_FALLBACK_PRICE. */
  price?: number
  colorClass: {
    bg: string
    border: string
    text: string
    badge: string
  }
}

/* ------------------------------------------------------------------ */
/* Controle de estoque (módulo clínica)                                */
/* ------------------------------------------------------------------ */

export type StockItemKind = 'medicamento' | 'vacina' | 'insumo' | 'racao'

/** Item de estoque com lote e validade — saldo consumido por aplicação/prescrição */
export interface StockItem {
  id: string
  companyId: string
  unitId?: string
  kind: StockItemKind
  sku: string
  name: string
  batch: string
  expiryDate: string // YYYY-MM-DD
  quantity: number
  minQuantity: number
  unit: string
}

/* ------------------------------------------------------------------ */
/* Gerenciamento de equipe (módulo clínica)                            */
/* ------------------------------------------------------------------ */

/** Extensão de equipe: situação local (leitura + toggle, sem edição complexa) */
export interface TeamMemberStatus {
  profileId: string
  active: boolean
}

/* ------------------------------------------------------------------ */
/* Canal Meu Bichu: vínculos e despacho de eventos (camada simulada)   */
/* ------------------------------------------------------------------ */

/** Áreas de destino organizadas como no app Meu Bichu (Saúde Assistida + Prontuário) */
export type MeuBichuArea =
  | 'consultas'
  | 'vacinas'
  | 'medicacoes'
  | 'tratamentos'
  | 'peso'
  | 'exames'

export type MeuBichuEventKind =
  | 'vacina_aplicada'
  | 'prescricao_medicamento'
  | 'prescricao_tratamento'
  | 'consulta_concluida'
  | 'peso_registrado'
  | 'exame_lancado'
  | 'lembrete_retorno'
  | 'procedimento_registrado'
  | 'documento_compartilhado'
  | 'encaminhamento_emitido'

export type MeuBichuLinkStatus = 'vinculado' | 'pendente'

/** Vínculo entre a empresa (estabelecimento) e o tutor no app Meu Bichu */
export interface MeuBichuLink {
  id: string
  companyId: string
  tutorId: string
  status: MeuBichuLinkStatus
  linkedAt: string
}

/** Conector de despacho do Meu Bichu: o app do tutor ou o app de um profissional de saúde */
export type MeuBichuConnectorType = 'erp_app' | 'health_professional'

/** Rótulos dos conectores (usados na fila e no painel de vínculos) */
export const MEU_BICHU_CONNECTOR_LABELS: Record<MeuBichuConnectorType, string> = {
  erp_app: 'App do tutor (ERP)',
  health_professional: 'Profissional de saúde',
}

/**
 * Escopo de conteúdo que um conector recebe. O app do tutor (ERP) só recebe
 * visitas/procedimentos; o profissional de saúde recebe exames, documentos,
 * encaminhamentos e prontuário estendido.
 */
export type MeuBichuScope =
  | 'visitas'
  | 'procedimentos'
  | 'exames'
  | 'documentos'
  | 'encaminhamentos'
  | 'prontuario'

/** Áreas de destino por escopo (o evento declara a área e o escopo classificador) */
export const MEU_BICHU_SCOPES_BY_CONNECTOR: Record<MeuBichuConnectorType, MeuBichuScope[]> = {
  erp_app: ['visitas', 'procedimentos'],
  health_professional: [
    'visitas',
    'procedimentos',
    'exames',
    'documentos',
    'encaminhamentos',
    'prontuario',
  ],
}

/** Evento despachado para uma área de destino do app do tutor */
export interface MeuBichuEvent {
  id: string
  companyId: string
  petId: string
  tutorId: string
  date: string // YYYY-MM-DD HH:mm
  kind: MeuBichuEventKind
  kindLabel: string
  area: MeuBichuArea
  /** Escopo classificador do evento (filtra o que cada conector recebe) */
  scope: MeuBichuScope
  /** Conector(es) de destino: a fila mostra o conteúdo conforme o conector */
  targetConnectors: MeuBichuConnectorType[]
  summary: string
  status: 'pending' | 'delivered'
}

/** Situação da equipe por membro (toggle local de sessão demo) */
export type TeamMemberStatusMap = Record<string, boolean>

/** Contexto opcional de despacho, por tipo de evento (resumo legível) */
export interface MeuBichuEventContext {
  companyName?: string
  petName?: string
  vaccineName?: string
  batch?: string
  nextDueDate?: string
  medication?: string
  dose?: string
  frequency?: string
  durationDays?: number
  treatmentName?: string
  sessions?: number
  periodicity?: string
  nextSessionDate?: string | null
  reason?: string
  newDate?: string
  newTime?: string
  weightKg?: number
  bcs?: number
  examTitle?: string
  outOfRangeCount?: number
  outOfRangeLines?: string
  procedures?: string[]
  proceduresText?: string
  evolution?: string
  professionalName?: string
  documentTitle?: string
  documentKind?: string
  documentSummary?: string
}

/**
 * Documento clínico anexado por um profissional (raio-x, laudo, encaminhamento).
 * Registro de metadados + texto — sem upload de arquivo binário na demo.
 * Cada `kind` tem seus próprios campos de preenchimento (DocumentFields).
 */
export type ClinicalDocumentKind =
  | 'raio-x'
  | 'laudo'
  | 'encaminhamento'
  | 'receita'
  | 'exame'
  | 'outro'

/** Campos específicos por tipo de documento (formulário e impressão) */
export interface DocumentFields {
  // raio-x
  bodyRegion?: string
  projection?: string
  findings?: string
  conclusion?: string
  // laudo
  labExamRef?: string
  methodology?: string
  results?: string
  interpretation?: string
  // encaminhamento
  targetProfessional?: string
  reason?: string
  caseSummary?: string
  urgency?: 'eletiva' | 'urgente' | 'emergencia'
  // receita (itens)
  medicationItems?: PrescriptionItem[]
  // exame (parâmetros "nome: valor" para o motor de análise)
  examParameters?: string
}

/** Item prescrito dentro de um documento do tipo receita */
export interface PrescriptionItem {
  medication: string
  dosage: string
  frequency: string
  duration: string
  instructions: string
}

/** Assinatura digital do documento (carimbo de data/hora no momento) */
export interface DocumentSignature {
  professionalName: string
  credential: string
  signedAt: string // ISO date-time
}

export interface ClinicalDocument extends ClinicalRecordScope {
  id: string
  petId: string
  appointmentId?: string
  /** Quem criou/anexou o documento */
  authorName: string
  authorRole: string
  authorLicense?: string
  date: string // YYYY-MM-DD
  kind: ClinicalDocumentKind
  title: string
  /** Conteúdo textual do documento (observações, conclusão do laudo etc.) */
  content: string
  /** Campos específicos do tipo (formulário por tipo) */
  fields?: DocumentFields
  /** Assinatura digital — quando presente, o documento não é mais editável */
  signature?: DocumentSignature
  /** Profissionais de saúde com quem o documento foi compartilhado */
  sharedWith: string[]
}

/** Modelo de documento da empresa: cabeçalho, rodapé, margens e logo */
export interface CompanyDocumentTemplate {
  /** URL do logo (caminho local em public/ ou src/assets) */
  logoUrl?: string
  headerText: string
  footerText: string
  /** Margens da folha em mm */
  marginMm: number
}

/** Tratamento receitado (sessões, periodicidade) — cai na área Tratamentos */
export interface TreatmentRecord extends ClinicalRecordScope {
  id: string
  petId: string
  appointmentId?: string
  authorName: string
  authorLicense: string
  date: string
  name: string
  sessions: number
  periodicity: string
  notes: string
}

/* ------------------------------------------------------------------ */
/* Leitura de exames: faixas de referência por parâmetro               */
/* ------------------------------------------------------------------ */

/** Faixa típica de um parâmetro laboratorial por espécie */
export interface ReferenceRange {
  parameter: string // nome canônico (comparação sem acento/caixa)
  species: 'canino' | 'felino'
  unit: string
  min: number
  max: number
}

/* ------------------------------------------------------------------ */
/* Varejo pet shop: catálogo, lojas, PDV, encomendas e promoções       */
/* ------------------------------------------------------------------ */

/** Empresa do varejo opera multi-loja (Shopping Pet) ou loja única (bairro) */
export type RetailOperatingMode = 'multi_loja' | 'loja_unica'

/**
 * Loja física do varejo. Na variante multi-loja cada loja é um "unit" da
 * empresa; na loja única há exatamente uma (mapeada ao unit da empresa).
 */
export interface RetailStore {
  id: string
  companyId: string
  name: string
  address: string
}

/** Produto do catálogo central de varejo (SKU único na rede) */
export interface RetailProduct {
  id: string
  companyId: string
  sku: string
  barcode: string
  name: string
  category: string
  brand: string
  price: number
  costPrice: number
  unit: string
  /** Ração sob medida: vendida por peso (kg informado no balcão) */
  soldByWeight: boolean
  pricePerKg?: number
}

/** Saldo de um produto em uma loja (na loja única, também há uma entrada só) */
export interface RetailStockEntry {
  id: string
  productId: string
  storeId: string
  quantity: number
  minQuantity: number
}

export type RetailSaleStatus = 'concluida' | 'cancelada'

/** Forma de pagamento do PDV (PIX é cobrança simulada — gateway planejado) */
export type RetailSalePaymentMethod = 'dinheiro' | 'cartao' | 'pix'

/** Item de cupom de venda (produto unitário ou ração sob medida por kg) */
export interface RetailSaleItem {
  productId: string
  sku: string
  name: string
  unit: string
  /** Quantidade em unidades ou kg (venda sob medida) */
  quantity: number
  unitPrice: number
  soldByWeight: boolean
  promotionId?: string
  promotionLabel?: string
  lineTotal: number
}

/** Venda fechada no PDV de uma loja */
export interface RetailSale {
  id: string
  companyId: string
  storeId: string
  date: string // YYYY-MM-DD HH:mm
  operatorName: string
  tutorName?: string
  petName?: string
  items: RetailSaleItem[]
  grossTotal: number
  discountTotal: number
  total: number
  paymentMethod?: RetailSalePaymentMethod
  status: RetailSaleStatus
}

export type RetailTransferStatus = 'solicitada' | 'enviada' | 'recebida' | 'cancelada'

/** Transferência de estoque entre lojas (apenas variante multi-loja) */
export interface RetailTransfer {
  id: string
  companyId: string
  fromStoreId: string
  toStoreId: string
  productId: string
  quantity: number
  requestedAt: string
  requestedBy: string
  sentAt?: string
  receivedAt?: string
  status: RetailTransferStatus
}

export type RetailOrderStatus = 'solicitada' | 'chegou' | 'retirada' | 'cancelada'

/** Encomenda: pedido do tutor por item, com aviso quando chegar */
export interface RetailOrder {
  id: string
  companyId: string
  storeId: string
  tutorName: string
  tutorPhone: string
  petName?: string
  productName: string
  quantity: number
  notes?: string
  createdAt: string
  arrivedAt?: string
  status: RetailOrderStatus
}

/** Escopo da promoção: uma loja ou toda a rede */
export type RetailPromotionScope = 'loja' | 'rede'

/** Promoção por período aplicável no PDV */
export interface RetailPromotion {
  id: string
  companyId: string
  label: string
  scope: RetailPromotionScope
  storeId?: string // exigido quando scope = 'loja'
  discountPercent: number
  productIds: string[] // vazio = catálogo inteiro
  startsAt: string // YYYY-MM-DD
  endsAt: string // YYYY-MM-DD
  active: boolean
}

/** Cabeçalho de resposta da API de varejo */
export interface RetailApiResult {
  success: boolean
  message: string
}

/** Resultado de um parâmetro após a análise regrada */
export interface ExamLineAnalysis {
  parameter: string
  value: number
  unit: string
  status: 'dentro' | 'acima' | 'abaixo' | 'critico' | 'desconhecido'
  reference?: ReferenceRange
  /** Discrepância vs exame anterior do mesmo pet/parâmetro */
  deltaFromPrevious?: {
    previousValue: number
    previousDate: string
    changePercent: number
  }
}
