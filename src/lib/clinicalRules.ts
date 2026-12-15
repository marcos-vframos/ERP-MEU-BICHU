/**
 * Regras clínicas (módulo clínica veterinária):
 * - Faixas de referência laboratorial por espécie (canino/felino)
 * - Análise regrada de exames ("parâmetro: valor", valores pt-BR)
 * - Discrepâncias ≥25% vs exame anterior do mesmo pet/parâmetro
 * - Resumo e formatação para o canal Meu Bichu
 * - Montagem de eventos de despacho simulado (makeMeuBichuEvent)
 */
import {
  ClinicalExam,
  ExamLineAnalysis,
  MeuBichuArea,
  MeuBichuConnectorType,
  MeuBichuEvent,
  MeuBichuEventContext,
  MeuBichuEventKind,
  MeuBichuScope,
  MEU_BICHU_SCOPES_BY_CONNECTOR,
  ReferenceRange,
} from '@/types/petErp'

/** Áreas de destino no app Meu Bichu (mesma ordem dos cards do painel) */
export const MEU_BICHU_AREAS: { id: MeuBichuArea; label: string }[] = [
  { id: 'consultas', label: 'Consultas' },
  { id: 'vacinas', label: 'Vacinas' },
  { id: 'medicacoes', label: 'Medicações' },
  { id: 'tratamentos', label: 'Tratamentos' },
  { id: 'peso', label: 'Peso e evolução' },
  { id: 'exames', label: 'Exames e laudos' },
]

export const REFERENCE_RANGES: ReferenceRange[] = [
  // Canino
  { parameter: 'hemoglobina', species: 'canino', unit: 'g/dL', min: 12, max: 18 },
  { parameter: 'hematocrito', species: 'canino', unit: '%', min: 37, max: 55 },
  { parameter: 'eritrocitos', species: 'canino', unit: 'mi/mm³', min: 5.5, max: 8.5 },
  { parameter: 'leucocitos', species: 'canino', unit: 'mi/mm³', min: 6, max: 17 },
  { parameter: 'neutrofilos', species: 'canino', unit: 'mi/mm³', min: 3, max: 11.5 },
  { parameter: 'linfocitos', species: 'canino', unit: 'mi/mm³', min: 1, max: 4.8 },
  { parameter: 'plaquetas', species: 'canino', unit: 'mi/mm³', min: 200, max: 500 },
  { parameter: 'creatinina', species: 'canino', unit: 'mg/dL', min: 0.5, max: 1.8 },
  { parameter: 'ureia', species: 'canino', unit: 'mg/dL', min: 21, max: 60 },
  { parameter: 'alt', species: 'canino', unit: 'U/L', min: 10, max: 100 },
  { parameter: 'alk', species: 'canino', unit: 'U/L', min: 20, max: 150 },
  { parameter: 'glicose', species: 'canino', unit: 'mg/dL', min: 70, max: 110 },
  { parameter: 'proteinas totais', species: 'canino', unit: 'g/dL', min: 5.5, max: 7.5 },
  { parameter: 't4', species: 'canino', unit: 'µg/dL', min: 1, max: 4 },
  { parameter: 'tsh', species: 'canino', unit: 'ng/mL', min: 0, max: 0.5 },
  // Felino
  { parameter: 'hemoglobina', species: 'felino', unit: 'g/dL', min: 9, max: 15 },
  { parameter: 'hematocrito', species: 'felino', unit: '%', min: 30, max: 45 },
  { parameter: 'eritrocitos', species: 'felino', unit: 'mi/mm³', min: 5, max: 10 },
  { parameter: 'leucocitos', species: 'felino', unit: 'mi/mm³', min: 5.5, max: 19.5 },
  { parameter: 'neutrofilos', species: 'felino', unit: 'mi/mm³', min: 2.5, max: 12.5 },
  { parameter: 'linfocitos', species: 'felino', unit: 'mi/mm³', min: 1.5, max: 7 },
  { parameter: 'plaquetas', species: 'felino', unit: 'mi/mm³', min: 300, max: 600 },
  { parameter: 'creatinina', species: 'felino', unit: 'mg/dL', min: 0.8, max: 2.4 },
  { parameter: 'ureia', species: 'felino', unit: 'mg/dL', min: 26, max: 75 },
  { parameter: 'alt', species: 'felino', unit: 'U/L', min: 12, max: 130 },
  { parameter: 'alk', species: 'felino', unit: 'U/L', min: 20, max: 120 },
  { parameter: 'glicose', species: 'felino', unit: 'mg/dL', min: 70, max: 150 },
  { parameter: 'proteinas totais', species: 'felino', unit: 'g/dL', min: 6, max: 8.5 },
  { parameter: 't4', species: 'felino', unit: 'µg/dL', min: 0.8, max: 4 },
  { parameter: 'tsh', species: 'felino', unit: 'ng/mL', min: 0, max: 0.4 },
]

const SPECIES_RANGES: Record<'canino' | 'felino', ReferenceRange[]> = {
  canino: REFERENCE_RANGES.filter((r) => r.species === 'canino'),
  felino: REFERENCE_RANGES.filter((r) => r.species === 'felino'),
}

/** Normaliza texto: minúsculas, sem acentos, espaços colapsados */
export const normalizeParam = (raw: string): string =>
  raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

/** Rótulos amigáveis por parâmetro canônico */
const PARAM_LABELS: Record<string, string> = {
  hemoglobina: 'Hemoglobina',
  hematocrito: 'Hematócrito',
  eritrocitos: 'Eritrócitos',
  leucocitos: 'Leucócitos',
  neutrofilos: 'Neutrófilos',
  linfocitos: 'Linfócitos',
  plaquetas: 'Plaquetas',
  creatinina: 'Creatinina',
  ureia: 'Ureia',
  alt: 'ALT (TGP)',
  alk: 'FA (ALK)',
  glicose: 'Glicose',
  'proteinas totais': 'Proteínas totais',
  t4: 'T4 total',
  tsh: 'TSH',
}

const paramLabel = (canonical: string): string => PARAM_LABELS[canonical] ?? canonical

/* ------------------------------------------------------------------ */
/* Parse do texto de resultados (pt-BR)                                */
/* ------------------------------------------------------------------ */

/**
 * Extrai pares "parâmetro: valor" de texto livre em pt-BR.
 * Aceita vírgula decimal ("1,8"), unidades anexadas ("12,5 g/dL")
 * e separadores ";" ou quebras de linha.
 */
export const parseExamValues = (text: string): { parameter: string; value: number }[] => {
  const lines = text
    .split(/[;\n]/)
    .map((l) => l.trim())
    .filter(Boolean)
  const results: { parameter: string; value: number }[] = []

  for (const line of lines) {
    const match = line.match(/^([^:]+):\s*(-?\d+(?:[.,]\d+)?)/)
    if (!match) continue
    const parameter = normalizeParam(match[1])
    const value = Number(match[2].replace(',', '.'))
    if (!parameter || Number.isNaN(value)) continue
    results.push({ parameter, value })
  }
  return results
}

/* ------------------------------------------------------------------ */
/* Análise regrada de um exame                                         */
/* ------------------------------------------------------------------ */

/** Peso relativo: desvio do valor frente à amplitude da faixa */
const deviationRatio = (value: number, range: ReferenceRange): number => {
  const amplitude = range.max - range.min
  if (amplitude <= 0) return value > range.max ? 1 : 1
  if (value > range.max) return (value - range.max) / amplitude
  if (value < range.min) return (range.min - value) / amplitude
  return 0
}

/**
 * Analisa os valores de um exame contra as faixas da espécie e sinaliza
 * discrepâncias ≥25% vs exames anteriores do mesmo pet/parâmetro.
 */
export const analyzeExamValues = (
  values: { parameter: string; value: number }[],
  species: 'canino' | 'felino',
  previousExams: ClinicalExam[] = [],
): ExamLineAnalysis[] => {
  const ranges = SPECIES_RANGES[species]
  const previousValues = new Map<string, { value: number; date: string }>()

  for (const exam of previousExams) {
    for (const pv of parseExamValues(exam.resultsSummary)) {
      if (!previousValues.has(pv.parameter)) {
        previousValues.set(pv.parameter, { value: pv.value, date: exam.date })
      }
    }
  }

  return values.map(({ parameter, value }) => {
    const range = ranges.find((r) => r.parameter === parameter)
    let status: ExamLineAnalysis['status'] = 'desconhecido'
    if (range) {
      const deviation = deviationRatio(value, range)
      if (deviation > 0.5) status = 'critico'
      else if (value > range.max) status = 'acima'
      else if (value < range.min) status = 'abaixo'
      else status = 'dentro'
    }

    const prev = previousValues.get(parameter)
    let deltaFromPrevious: ExamLineAnalysis['deltaFromPrevious']
    if (prev && prev.value !== 0) {
      const changePercent = Math.abs(((value - prev.value) / prev.value) * 100)
      if (changePercent >= 25) {
        deltaFromPrevious = {
          previousValue: prev.value,
          previousDate: prev.date,
          changePercent,
        }
      }
    }

    return {
      parameter,
      value,
      unit: range?.unit ?? '',
      status,
      reference: range,
      deltaFromPrevious,
    }
  })
}

/** Lê o texto do exame, analisa e devolve a linha a linha */
export const buildExamAnalysis = (
  resultsText: string,
  previousExams: ClinicalExam[],
  species: 'canino' | 'felino',
): ExamLineAnalysis[] => analyzeExamValues(parseExamValues(resultsText), species, previousExams)

/** "N de M parâmetros fora do padrão" */
export const summarizeExamAnalysis = (analysis: ExamLineAnalysis[]): string => {
  if (analysis.length === 0) return ''
  const out = analysis.filter((a) => a.status !== 'dentro' && a.status !== 'desconhecido').length
  return out === 0
    ? `Todos os ${analysis.length} parâmetros dentro do padrão da espécie.`
    : `${out} de ${analysis.length} parâmetros fora do padrão da espécie.`
}

/** Lista textual dos parâmetros fora do padrão (para o evento Meu Bichu) */
export const formatExamAnalysis = (analysis: ExamLineAnalysis[]): string =>
  analysis
    .filter((a) => a.status !== 'dentro' && a.status !== 'desconhecido')
    .map((a) => {
      const ref = a.reference
      const refTxt = ref ? ` (ref. ${ref.min}–${ref.max} ${a.unit})` : ''
      return `${paramLabel(a.parameter)}: ${a.value}${refTxt}`
    })
    .join('; ')

/* ------------------------------------------------------------------ */
/* Canal Meu Bichu: evento de despacho simulado                        */
/* ------------------------------------------------------------------ */

export const MEU_BICHU_KIND_LABELS: Record<MeuBichuEventKind, string> = {
  vacina_aplicada: 'Vacina aplicada',
  prescricao_medicamento: 'Medicação prescrita',
  prescricao_tratamento: 'Tratamento prescrito',
  consulta_concluida: 'Consulta concluída',
  peso_registrado: 'Peso registrado',
  exame_lancado: 'Exame lançado',
  lembrete_retorno: 'Lembrete de retorno',
  procedimento_registrado: 'Procedimento registrado',
  documento_compartilhado: 'Documento compartilhado',
  encaminhamento_emitido: 'Encaminhamento emitido',
}

/** Escopo classificador de cada tipo de evento (define os conectores de destino) */
export const MEU_BICHU_KIND_SCOPES: Record<MeuBichuEventKind, MeuBichuScope> = {
  vacina_aplicada: 'procedimentos',
  prescricao_medicamento: 'prontuario',
  prescricao_tratamento: 'prontuario',
  consulta_concluida: 'visitas',
  peso_registrado: 'prontuario',
  exame_lancado: 'exames',
  lembrete_retorno: 'visitas',
  procedimento_registrado: 'procedimentos',
  documento_compartilhado: 'documentos',
  encaminhamento_emitido: 'encaminhamentos',
}

/** Conectores que recebem um evento do escopo informado */
export const connectorsForScope = (scope: MeuBichuScope): MeuBichuConnectorType[] =>
  (Object.keys(MEU_BICHU_SCOPES_BY_CONNECTOR) as MeuBichuConnectorType[]).filter((c) =>
    MEU_BICHU_SCOPES_BY_CONNECTOR[c].includes(scope),
  )

const kindArea = (kind: MeuBichuEventKind): MeuBichuArea => {
  switch (kind) {
    case 'vacina_aplicada':
      return 'vacinas'
    case 'prescricao_medicamento':
      return 'medicacoes'
    case 'prescricao_tratamento':
      return 'tratamentos'
    case 'consulta_concluida':
    case 'lembrete_retorno':
    case 'procedimento_registrado':
      return 'consultas'
    case 'peso_registrado':
      return 'peso'
    case 'exame_lancado':
    case 'documento_compartilhado':
    case 'encaminhamento_emitido':
      return 'exames'
  }
}

/** Próxima sessão estimada a partir da periodicidade informada no tratamento */
export const computeNextSessionDate = (periodicity?: string): string | null => {
  if (!periodicity) return null
  const p = normalizeParam(periodicity)
  const now = new Date()
  let days: number | null = null
  if (p.includes('dia') && !p.includes('semana') && !p.includes('mes')) {
    const m = p.match(/(\d+)/)
    days = m ? Number(m[1]) : 1
  } else if (p.includes('semana')) {
    const m = p.match(/(\d+)/)
    days = m ? Number(m[1]) * 7 : 7
  } else if (p.includes('mes') || p.includes('mensal')) {
    const m = p.match(/(\d+)/)
    const months = m ? Number(m[1]) : 1
    now.setMonth(now.getMonth() + months)
    return now.toISOString().slice(0, 10)
  } else if (p.includes('quinzenal')) {
    days = 15
  }
  if (days === null) return null
  now.setDate(now.getDate() + days)
  return now.toISOString().slice(0, 10)
}

export interface MakeMeuBichuEventInput {
  companyId: string
  petId: string
  tutorId: string
  kind: MeuBichuEventKind
  summary: string
  scope?: MeuBichuScope
  targetConnectors?: MeuBichuConnectorType[]
}

/** Monta o evento de despacho (camada simulada — sem envio real) */
export const makeMeuBichuEvent = (input: MakeMeuBichuEventInput): MeuBichuEvent => {
  const now = new Date()
  const date = `${now.toISOString().slice(0, 10)} ${now.toTimeString().slice(0, 5)}`
  return {
    id: `mb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    companyId: input.companyId,
    petId: input.petId,
    tutorId: input.tutorId,
    date,
    kind: input.kind,
    kindLabel: MEU_BICHU_KIND_LABELS[input.kind],
    area: kindArea(input.kind),
    scope: input.scope ?? MEU_BICHU_KIND_SCOPES[input.kind],
    targetConnectors:
      input.targetConnectors ?? connectorsForScope(MEU_BICHU_KIND_SCOPES[input.kind]),
    summary: input.summary,
    status: 'pending',
  }
}

/* ------------------------------------------------------------------ */
/* Resumo legível do evento por tipo                                   */
/* ------------------------------------------------------------------ */

export const buildMeuBichuSummary = (
  kind: MeuBichuEventKind,
  petName: string,
  tutorName: string,
  ctx: MeuBichuEventContext,
): string => {
  const pet = ctx.petName ?? petName
  switch (kind) {
    case 'vacina_aplicada':
      return `${pet} tomou a dose de ${ctx.vaccineName ?? 'vacina'} (lote ${ctx.batch ?? '-'})${
        ctx.nextDueDate ? `. Próximo reforço em ${ctx.nextDueDate}` : ''
      }.`
    case 'prescricao_medicamento':
      return `${pet}: ${ctx.medication ?? 'medicação'} — ${ctx.dose ?? ''}, ${
        ctx.frequency ?? ''
      }, por ${ctx.durationDays ?? '-'} dia(s).`
    case 'prescricao_tratamento':
      return `${pet}: tratamento ${ctx.treatmentName ?? ''} — ${ctx.sessions ?? 0} sessão(ões), ${
        ctx.periodicity ?? ''
      }${ctx.nextSessionDate ? `. Próxima sessão prevista: ${ctx.nextSessionDate}` : ''}.`
    case 'consulta_concluida':
      return `Consulta de ${pet} concluída em ${ctx.companyName ?? 'a clínica'}${
        ctx.reason ? ` (${ctx.reason})` : ''
      }.`
    case 'peso_registrado':
      return `${pet}: novo peso ${ctx.weightKg ?? '-'} kg (BCS ${ctx.bcs ?? '-'}/9) registrado.`
    case 'exame_lancado':
      return `${pet}: ${ctx.examTitle ?? 'exame'} — ${ctx.outOfRangeCount ?? 0} parâmetro(s) fora do padrão. ${ctx.outOfRangeLines ?? ''}`
    case 'lembrete_retorno':
      return `${pet}: retorno agendado para ${ctx.newDate ?? ''} ${ctx.newTime ?? ''}${
        ctx.reason ? ` (${ctx.reason})` : ''
      }.`
    case 'procedimento_registrado':
      return `${pet}: procedimentos registrados por ${ctx.professionalName ?? 'equipe'} — ${
        ctx.procedures?.length ? ctx.procedures.join(', ') : (ctx.proceduresText ?? 'sem detalhes')
      }${ctx.evolution ? `. Evolução: ${ctx.evolution}` : ''}.`
    case 'documento_compartilhado':
      return `${pet}: documento "${ctx.documentTitle ?? ''}" compartilhado com profissional de saúde.`
    case 'encaminhamento_emitido':
      return `${pet}: encaminhamento "${ctx.documentTitle ?? ''}" emitido por ${
        ctx.professionalName ?? 'equipe'
      } — ${ctx.documentSummary ?? 'sem detalhes'}.`
  }
}
