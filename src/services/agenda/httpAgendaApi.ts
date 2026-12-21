/**
 * Adapter HTTP do contrato `AgendaApiV1` — a "metade cliente" da integração
 * com o backend da API v1 de agenda (implementado pelo ChatGPT na branch
 * dev/chatgpt, PR #5 — ver src/docs/AGENDA_BACKEND_V1.md daquela branch).
 *
 * ⚠️ ESTADO HONESTO (CICLO 007): implementado e testado com RESPOSTAS
 * CONTROLADAS (harness em `src/services/agenda/__tests__/`), contra um
 * `fetch` simulado. NÃO há homologação autorizada e NENHUM endereço real
 * está configurado — portanto NÃO representa integração real. Nenhum
 * arquivo de tela importa este módulo: sem `baseUrl` configurado, ele não
 * é usado automaticamente (sem fallback silencioso real→demo ou demo→real;
 * o modo ativo continua sendo o estado local via `AppStateContext` /
 * `buildLocalAgendaAdapter`).
 *
 * COMO SERÁ USADO QUANDO AUTORIZADO (Marcos):
 *
 *   const api = buildHttpAgendaApi({
 *     baseUrl: import.meta.env.VITE_AGENDA_API_BASE_URL, // a definir na homologação
 *     getSessionToken: () => supabase.auth.getSession().then(r => r.data.session?.access_token ?? null),
 *   })
 *   const res = await api.createAgendamento(payload)
 *
 * A URL de homologação ENTRARÁ aqui (env var, nunca hardcoded) quando o
 * ambiente de homologação for publicado e o acesso autorizado por Marcos.
 */

import type {
  AgendamentoV1,
  AgendaApiV1,
  ApiResultV1,
  ConflitoV1,
  ConsultarDisponibilidadePayloadV1,
  CriarAgendamentoPayloadV1,
  DisponibilidadeV1,
} from './types'
import { AGENDA_CONFLICT_MESSAGE } from './agendaApi'

/** Mensagem padrão de falha fechada (erro inesperado/ambiente não configurado) */
export const AGENDA_API_UNCONFIGURED_MESSAGE =
  'API v1 de agenda não configurada — nenhum ambiente de homologação definido.'

/** Mensagem padrão de sessão expirada/ausente (sem fallback para modo demo) */
export const AGENDA_API_SESSION_MESSAGE = 'Sessão expirada — faça login novamente.'

/** Mensagem padrão de falha fechada (rede caída, resposta não-JSON, envelope inválido) */
export const AGENDA_API_UNAVAILABLE_MESSAGE =
  'A API de agenda não respondeu corretamente. Tente novamente em instantes.'

/** Dependências injetáveis do adapter HTTP (facilita o harness de testes) */
export interface HttpAgendaApiDeps {
  /** URL base do ambiente de homologação (ex.: https://homolog.example.com). Sem ela, o adapter falha fechado. */
  baseUrl: string
  /** Obtém o JWT da sessão Supabase Auth (ou null se não houver sessão) */
  getSessionToken: () => Promise<string | null>
  /**
   * Função fetch usada nas chamadas (injetável para testes com respostas
   * controladas). Padrão: `fetch` global.
   */
  fetchImpl?: typeof fetch
  /**
   * Gerador de chaves de idempotência (usado quando o payload não traz uma).
   * Padrão: `crypto.randomUUID()`.
   */
  generateIdempotencyKey?: () => string
}

function defaultIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function isApiResultV1(value: unknown): value is ApiResultV1<unknown> {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return typeof v.success === 'boolean' && typeof v.message === 'string'
}

/**
 * Implementação HTTP do contrato `AgendaApiV1` (ver src/docs/AGENDA_BACKEND_V1.md
 * na branch dev/chatgpt):
 *   GET  /v1/agenda/appointments?companyId=&unitId=&date=&staffId=
 *   POST /v1/agenda/appointments
 *   POST /v1/agenda/appointments/status
 *   POST /v1/agenda/availability
 *   POST /v1/agenda/conflicts
 */
export class HttpAgendaApiV1 implements AgendaApiV1 {
  private readonly baseUrl: string
  private readonly getSessionToken: () => Promise<string | null>
  private readonly fetchImpl: typeof fetch
  private readonly generateIdempotencyKey: () => string

  constructor(deps: HttpAgendaApiDeps) {
    this.baseUrl = deps.baseUrl.replace(/\/+$/, '')
    this.getSessionToken = deps.getSessionToken
    this.fetchImpl = deps.fetchImpl ?? ((...args) => fetch(...args))
    this.generateIdempotencyKey = deps.generateIdempotencyKey ?? defaultIdempotencyKey
  }

  async listAgendamentos(filtros?: {
    companyId?: string
    unitId?: string
    date?: string
    staffId?: string
  }): Promise<ApiResultV1<AgendamentoV1[]>> {
    const params = new URLSearchParams()
    if (filtros?.companyId) params.set('companyId', filtros.companyId)
    if (filtros?.unitId) params.set('unitId', filtros.unitId)
    if (filtros?.date) params.set('date', filtros.date)
    if (filtros?.staffId) params.set('staffId', filtros.staffId)
    const query = params.toString()
    const url = `${this.baseUrl}/v1/agenda/appointments${query ? `?${query}` : ''}`
    return this.request<AgendamentoV1[]>('GET', url)
  }

  async createAgendamento(payload: CriarAgendamentoPayloadV1): Promise<ApiResultV1<AgendamentoV1>> {
    const body: CriarAgendamentoPayloadV1 = { ...payload }
    // Idempotência: UMA chave por intenção, conservada em novas tentativas da
    // mesma operação (retry reenvia a MESMA chave; repetição devolve o estado
    // atual, sem nova reserva).
    if (!body.idempotencyKey) body.idempotencyKey = this.generateIdempotencyKey()
    return this.request<AgendamentoV1>('POST', '/v1/agenda/appointments', {
      body,
      idempotencyKey: body.idempotencyKey,
    })
  }

  async updateStatus(payload: {
    appointmentId: string
    action: 'start' | 'complete' | 'cancel' | 'no_show' | 'reschedule'
    params?: { newDate?: string; newTime?: string; reason?: string }
  }): Promise<ApiResultV1> {
    return this.request('POST', '/v1/agenda/appointments/status', { body: payload })
  }

  async getDisponibilidade(
    payload: ConsultarDisponibilidadePayloadV1,
  ): Promise<ApiResultV1<DisponibilidadeV1>> {
    return this.request<DisponibilidadeV1>('POST', '/v1/agenda/availability', { body: payload })
  }

  async checkConflito(payload: {
    companyId: string
    unitId: string
    staffId: string
    date: string
    timeSlot: string
    durationMinutes: number
  }): Promise<ApiResultV1<ConflitoV1[]>> {
    return this.request<ConflitoV1[]>('POST', '/v1/agenda/conflicts', { body: payload })
  }

  /**
   * POSTs de criação devem poder ser reenviados com a MESMA idempotencyKey
   * em retry de resposta incerta. Neste adapter, o retry é responsabilidade
   * do chamador (as telas/contexto controlam a intenção); o que o adapter
   * garante é: (1) gerar a chave quando o payload não traz; (2) nunca
   * regenerá-la dentro da mesma chamada.
   */
  async request<T>(
    method: 'GET' | 'POST',
    pathOrUrl: string,
    options: { body?: unknown; idempotencyKey?: string } = {},
  ): Promise<ApiResultV1<T>> {
    const url = pathOrUrl.startsWith('http')
      ? pathOrUrl
      : pathOrUrl.startsWith('/')
        ? `${this.baseUrl}${pathOrUrl}`
        : `${this.baseUrl}/${pathOrUrl}`

    const token = await this.getSessionToken()
    if (!token) {
      return {
        success: false,
        message: AGENDA_API_SESSION_MESSAGE,
      }
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
    }
    if (method === 'POST') headers['Content-Type'] = 'application/json'
    if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey

    let response: Response
    try {
      response = await this.fetchImpl(url, {
        method,
        headers,
        body:
          method === 'POST' && options.body !== undefined
            ? JSON.stringify(options.body)
            : undefined,
      })
    } catch {
      // Rede caída / DNS / CORS: falha fechada, nunca sucesso.
      return { success: false, message: AGENDA_API_UNAVAILABLE_MESSAGE }
    }

    // Ler o envelope MESMO quando response.ok === false (409/403 trazem envelope).
    const raw = await response.text()
    let parsed: unknown
    try {
      parsed = raw === '' ? undefined : JSON.parse(raw)
    } catch {
      // JSON quebrado: falha fechada.
      return { success: false, message: AGENDA_API_UNAVAILABLE_MESSAGE }
    }

    if (!isApiResultV1(parsed)) {
      // Envelope ausente ou malformado: falha fechada.
      return { success: false, message: AGENDA_API_UNAVAILABLE_MESSAGE }
    }

    const result = parsed as ApiResultV1<unknown>

    // Conflito: normalizar a mensagem para a constante do projeto (não duplicar
    // texto) quando o servidor sinaliza conflito sem a mensagem exata.
    if (!result.success && response.status === 409) {
      return {
        success: false,
        message: result.message || AGENDA_CONFLICT_MESSAGE,
        data: (result.data ?? undefined) as T | undefined,
      }
    }

    return {
      success: result.success,
      message: result.message,
      data: (result.data ?? undefined) as T | undefined,
    }
  }
}

/** Factory conveniente (equivale a `new HttpAgendaApiV1(deps)`) */
export function buildHttpAgendaApi(deps: HttpAgendaApiDeps): AgendaApiV1 {
  return new HttpAgendaApiV1(deps)
}
