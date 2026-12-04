import {
  MeuBichuArea,
  MeuBichuEventKind,
  MeuBichuEvent,
  ExamLineAnalysis,
  ExamParameterResult,
  ReferenceRange,
  ClinicalExam,
  PetRecord,
  TutorContact,
} from '@/types/petErp'

/* ------------------------------------------------------------------ */
/* Áreas de destino no app Meu Bichu (organização dos prints)          */
/* ------------------------------------------------------------------ */

export const MEU_BICHU_AREAS: Record<MeuBichuArea, { label: string; group: string }> = {
  consultas: { label: 'Consultas', group: 'Saúde Assistida (Clínica)' },
  vacinas: { label: 'Vacinas', group: 'Saúde Assistida (Clínica)' },
  medicacoes: { label: 'Medicações', group: 'Saúde Assistida (Clínica)' },
  tratamentos: { label: 'Tratamentos', group: 'Saúde Assistida (Clínica)' },
  peso: { label: 'Peso e evolução', group: 'Prontuário & Vida Pet' },
  exames: { label: 'Exames e laudos', group: 'Prontuário & Vida Pet' },
}

/** Resumo legível do evento, por tipo (texto que o tutor lê no Meu Bichu) */
export const buildMeuBichuSummary = (
  kind: MeuBichuEventKind,
  petName: string,
  tutorName: string,
  ctx: MeuBichuEventContext = {},
): string => {
  switch (kind) {
    case 'vacina_aplicada':
      return `${petName} recebeu a vacina ${ctx.vaccineName ?? ''} (lote ${ctx.batch ?? '-'}). Próxima dose: ${ctx.nextDueDate ?? 'a definir'}.`
    case 'prescricao_medicamento':
      return `${ctx.medication ?? 'Medicação'} prescrita para ${petName}: ${ctx.dose ?? ''} ${ctx.frequency ?? ''}, por ${ctx.durationDays ?? 0} dia(s).`
    case 'prescricao_tratamento': {
      const next = ctx.nextSessionDate ? ` Próxima sessão prevista: ${ctx.nextSessionDate}.` : ''
      return `Tratamento ${ctx.treatmentName ?? ''} iniciado para ${petName}: ${ctx.sessions ?? 0} sessão(ões), ${ctx.periodicity ?? 'periodicidade a definir'}.${next}`
    }
    case 'consulta_concluida':
      return `Consulta de ${petName} concluída (${ctx.reason ?? 'atendimento'}).`
    case 'peso_registrado':
      return `Novo peso de ${petName}: ${ctx.weightKg ?? 0} kg (BCS ${ctx.bcs ?? '-'}/9).`
    case 'exame_lancado': {
      const lines = ctx.outOfRangeLines ? ` ${ctx.outOfRangeLines}` : ''
      return `Exame ${ctx.examTitle ?? ''} de ${petName}: ${ctx.outOfRangeCount ?? 0} parâmetro(s) fora do padrão.${lines}`
    }
    case 'lembrete_retorno':
      return `Lembrete: retorno de ${petName} agendado para ${ctx.newDate ?? ''} ${ctx.newTime ?? ''} (${ctx.reason ?? 'consulta'}).`
    default:
      return `Atualização de ${petName}.`
  }
}

export const MEU_BICHU_KIND_LABELS: Record<MeuBichuEventKind, string> = {
  vacina_aplicada: 'Vacina aplicada',
  prescricao_medicamento: 'Medicação prescrita',
  prescricao_tratamento: 'Tratamento prescrito',
  consulta_concluida: 'Consulta concluída',
  peso_registrado: 'Peso registrado',
  exame_lancado: 'Exame lançado',
  lembrete_retorno: 'Lembrete de retorno',
}

/* ------------------------------------------------------------------ */
/* Faixas de referência por espécie (análise regrada, sem IA)          */
/* ------------------------------------------------------------------ */

export const REFERENCE_RANGES: ReferenceRange[] = [
  // Hemograma — cão
  { parameter: 'hemoglobina', species: 'canino', unit: 'g/dL', min: 12, max: 18 },
  { parameter: 'hematocrito', species: 'canino', unit: '%', min: 37, max: 55 },
  { parameter: 'leucocitos', species: 'canino', unit: '/uL', min: 6000, max: 17000 },
  { parameter: 'plaquetas', species: 'canino', unit: '/uL', min: 200000, max: 500000 },
  // Hemograma — gato
  { parameter: 'hemoglobina', species: 'felino', unit: 'g/dL', min: 9, max: 15 },
  { parameter: 'hematocrito', species: 'felino', unit: '%', min: 30, max: 45 },
  { parameter: 'leucocitos', species: 'felino', unit: '/uL', min: 5500, max: 19500 },
  { parameter: 'plaquetas', species: 'felino', unit: '/uL', min: 180000, max: 550000 },
  // Bioquímica — cão
  { parameter: 'glicose', species: 'canino', unit: 'mg/dL', min: 70, max: 110 },
  { parameter: 'ureia', species: 'canino', unit: 'mg/dL', min: 21, max: 60 },
  { parameter: 'creatinina', species: 'canino', unit: 'mg/dL', min: 0.5, max: 1.8 },
  { parameter: 'alt', species: 'canino', unit: 'U/L', min: 10, max: 100 },
  { parameter: 'tgp', species: 'canino', unit: 'U/L', min: 10, max: 100 },
  { parameter: 'proteinas totais', species: 'canino', unit: 'g/dL', min: 5.4, max: 7.8 },
  // Bioquímica — gato
  { parameter: 'glicose', species: 'felino', unit: 'mg/dL', min: 70, max: 150 },
  { parameter: 'ureia', species: 'felino', unit: 'mg/dL', min: 26, max: 70 },
  { parameter: 'creatinina', species: 'felino', unit: 'mg/dL', min: 0.8, max: 2.4 },
  { parameter: 'alt', species: 'felino', unit: 'U/L', min: 12, max: 130 },
  { parameter: 'tgp', species: 'felino', unit: 'U/L', min: 12, max: 130 },
  { parameter: 'proteinas totais', species: 'felino', unit: 'g/dL', min: 5.7, max: 8.9 },
  // Eletrólitos e outros — cão
  { parameter: 'calcio', species: 'canino', unit: 'mg/dL', min: 7.5, max: 11.5 },
  { parameter: 'ferro', species: 'canino', unit: 'ug/dL', min: 80, max: 180 },
  // Eletrólitos e outros — gato
  { parameter: 'calcio', species: 'felino', unit: 'mg/dL', min: 8, max: 11.8 },
  { parameter: 'ferro', species: 'felino', unit: 'ug/dL', min: 70, max: 170 },
]

/** Normaliza texto para comparação (sem acento, minúsculas) */
export const normalizeParam = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()

/** Analisa uma lista de parâmetros contra as faixas de referência */
export const analyzeExamValues = (
  params: ExamParameterResult[],
  species: PetRecord['species'],
): ExamLineAnalysis[] => {
  const sp = species === 'felino' ? 'felino' : 'canino'
  return params.map((p) => {
    const range = REFERENCE_RANGES.find(
      (r) => normalizeParam(r.parameter) === normalizeParam(p.parameter) && r.species === sp,
    )
    if (!range) {
      return { parameter: p.parameter, value: p.value, unit: '', status: 'desconhecido' }
    }
    // Crítico: fora da faixa por margem grande (> 50% da amplitude acima/abaixo)
    const span = range.max - range.min
    let status: ExamLineAnalysis['status']
    if (p.value < range.min - span * 0.5 || p.value > range.max + span * 0.5) {
      status = 'critico'
    } else if (p.value > range.max) {
      status = 'acima'
    } else if (p.value < range.min) {
      status = 'abaixo'
    } else {
      status = 'dentro'
    }
    return { parameter: p.parameter, value: p.value, unit: range.unit, status, reference: range }
  })
}

/** Faz o parse do texto livre em pares "parâmetro: valor" (aceita pt-BR: 12,5 / 18.000) */
export const parseExamValues = (raw: string): ExamParameterResult[] => {
  const out: ExamParameterResult[] = []
  for (const line of raw.split(/[;\n]/)) {
    const m = line.match(/^\s*([^:]+)\s*:\s*([\d.,]+)\s*$/)
    if (!m) continue
    const rawNum = m[2].trim()
    // pt-BR: "." pode ser separador de milhar, "," é decimal
    const cleaned =
      rawNum.includes(',') && rawNum.lastIndexOf(',') > rawNum.lastIndexOf('.')
        ? rawNum.replace(/\./g, '').replace(',', '.')
        : rawNum.replace(/,/g, '')
    const value = Number(cleaned)
    if (!Number.isNaN(value) && rawNum !== '') {
      out.push({ parameter: m[1].trim(), value })
    }
  }
  return out
}

/** Marca discrepâncias: compara com o exame anterior do mesmo pet e parâmetro (> 25% de variação) */
export const flagDiscrepancies = (
  analysis: ExamLineAnalysis[],
  previousExams: ClinicalExam[],
): ExamLineAnalysis[] => {
  return analysis.map((line) => {
    // Procura, entre os exames ANTERIORES (data < atual ou id diferente), o valor mais recente do parâmetro
    let best: { value: number; date: string } | null = null
    for (const exam of previousExams) {
      const prev = exam.measuredParams?.find(
        (mp) => normalizeParam(mp.parameter) === normalizeParam(line.parameter),
      )
      if (prev && (!best || exam.date > best.date)) {
        best = { value: prev.value, date: exam.date }
      }
    }
    if (best) {
      const changePercent = best.value === 0 ? 100 : ((line.value - best.value) / best.value) * 100
      if (Math.abs(changePercent) >= 25) {
        return {
          ...line,
          deltaFromPrevious: {
            previousValue: best.value,
            previousDate: best.date,
            changePercent,
          },
        }
      }
    }
    return line
  })
}

export const outOfRangeCount = (analysis: ExamLineAnalysis[]) =>
  analysis.filter((a) => a.status === 'acima' || a.status === 'abaixo' || a.status === 'critico')
    .length

/** Faz parse + análise + discrepâncias de uma vez, a partir do texto bruto */
export const buildExamAnalysis = (
  resultsText: string,
  previousExams: ClinicalExam[],
  species: PetRecord['species'],
): ExamLineAnalysis[] => {
  const params = parseExamValues(resultsText)
  const base = analyzeExamValues(params, species)
  return flagDiscrepancies(base, previousExams)
}

export const summarizeExamAnalysis = (analysis: ExamLineAnalysis[]): string => {
  const total = analysis.length
  if (total === 0) return ''
  const out = outOfRangeCount(analysis)
  const unknown = analysis.filter((a) => a.status === 'desconhecido').length
  if (out === 0) {
    return unknown > 0
      ? `${total} parâmetro(s) lido(s): nenhum fora do padrão (${unknown} sem faixa conhecida).`
      : `${total} parâmetro(s): todos dentro do padrão.`
  }
  return `${out} de ${total} parâmetro(s) fora do padrão.`
}

export const formatExamAnalysis = (analysis: ExamLineAnalysis[]): string =>
  analysis
    .filter((a) => a.status === 'acima' || a.status === 'abaixo' || a.status === 'critico')
    .map((a) => {
      const dir = a.status === 'acima' ? 'acima' : a.status === 'abaixo' ? 'abaixo' : 'crítico'
      const ref = a.reference ? ` (ref. ${a.reference.min}–${a.reference.max} ${a.unit})` : ''
      const delta = a.deltaFromPrevious
        ? ` — variação de ${a.deltaFromPrevious.changePercent.toFixed(0)}% vs ${a.deltaFromPrevious.previousDate}`
        : ''
      return `${a.parameter}: ${a.value} ${dir}${ref}${delta}`
    })
    .join('; ')

export const computeNextSessionDate = (periodicity?: string): string | null => {
  const base = new Date()
  switch ((periodicity || '').toLowerCase()) {
    case 'diária':
    case 'diaria':
      base.setDate(base.getDate() + 1)
      break
    case 'semanal':
      base.setDate(base.getDate() + 7)
      break
    case 'quinzenal':
      base.setDate(base.getDate() + 15)
      break
    case 'mensal':
      base.setMonth(base.getMonth() + 1)
      break
    default:
      return null
  }
  return base.toISOString().slice(0, 10)
}

/* ------------------------------------------------------------------ */
/* Fábrica de eventos do canal Meu Bichu                               */
/* ------------------------------------------------------------------ */

export interface MeuBichuEventInput {
  companyId: string
  pet: PetRecord
  tutor: TutorContact | undefined
  kind: MeuBichuEventKind
  summary: string
  status?: 'pending' | 'delivered'
}

const areaForKind: Record<MeuBichuEventKind, MeuBichuArea> = {
  vacina_aplicada: 'vacinas',
  prescricao_medicamento: 'medicacoes',
  prescricao_tratamento: 'tratamentos',
  consulta_concluida: 'consultas',
  peso_registrado: 'peso',
  exame_lancado: 'exames',
  lembrete_retorno: 'consultas',
}

/** Cria o evento endereçado à área correta do Meu Bichu */
export const makeMeuBichuEvent = (input: MeuBichuEventInput): MeuBichuEvent => ({
  id: `mb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  companyId: input.companyId,
  petId: input.pet.id,
  tutorId: input.tutor?.id ?? 'sem_tutor',
  date: new Date().toISOString().slice(0, 16).replace('T', ' '),
  kind: input.kind,
  kindLabel: MEU_BICHU_KIND_LABELS[input.kind],
  area: areaForKind[input.kind],
  summary: input.summary,
  status: input.status ?? 'pending',
})

export const formatEventKind = (kind: MeuBichuEventKind) => MEU_BICHU_KIND_LABELS[kind]

export const areaLabel = (area: MeuBichuArea) => MEU_BICHU_AREAS[area].label
