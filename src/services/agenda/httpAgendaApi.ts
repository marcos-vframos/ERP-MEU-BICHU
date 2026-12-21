import { AGENDA_CONFLICT_MESSAGE } from './agendaApi'
import { AGENDA_API_CONTENT_MESSAGE, validateContentForMethod } from './validators'
import type {
  AgendamentoV1,
  AgendaApiV1,
  ApiResultV1,
  ConflitoV1,
  DisponibilidadeV1,
} from './types'

/**
 * Adapter HTTP da API v1 de agenda (CICLOS 007, 009 e 010).
 *
 * Regras da auditoria do PR #5 implementadas aqui (CICLO 009 + reauditoria
 * CICLO 010 — comentário 7916232247):
 * 1. SEM header `Idempotency-Key`: a chave viaja APENAS no JSON do payload.
 * 2. UMA chave por intenção: `withIdempotencyKey(payload)` gera a chave uma
 *    vez; o chamador conserva o objeto retornado e o reenvia em TODOS os
 *    retries da mesma operação (o adapter nunca regenera a chave de um
 *    payload que já a traz).
 * 3. `createAgendamento` REJEITA payload sem `idempotencyKey` válida
 *    (ausente, vazia, não-string ou maior que 200 caracteres) ANTES de
 *    qualquer requisição — nem token é lido, nem fetch disparado. O contrato
 *    `AGENDA_BACKEND_V1` exige chave sempre.
 * 4. baseUrl exige HTTPS absoluto; HTTP é aceito SOMENTE em laboratório
 *    loopback (localhost/127.0.0.0/8, ::1, portas válidas 1–65535). Sem
 *    credenciais, query ou hash na baseUrl.
 * 5. `request` restrito às CINCO ROTAS OFICIAIS (método + caminho fixos) e
 *    URL final obrigatoriamente na origem da baseUrl — com `redirect: 'error'`
 *    para bloquear redirecionamentos. Em qualquer bloqueio, o JWT NUNCA é
 *    enviado (a validação acontece antes de obter o token).
 * 6. Status HTTP de erro (4xx/5xx) NUNCA vira sucesso, mesmo com envelope
 *    de sucesso no corpo.
 * 7. Conteúdo retornado validado POR MÉTODO (validators.ts): envelope de
 *    sucesso com `data` divergente do esperado → falha fechada.
 * 8. Exceções de `getSessionToken` e de `response.text()` são convertidas
 *    em falha fechada do `ApiResultV1` (nunca propagam).
 *
 * Sem homologação configurada, o adapter NÃO é usado automaticamente: o
 * modo demonstração (`buildLocalAgendaAdapter`) segue ativo e nenhuma tela
 * o instancia. Coexistência: documentos do ChatGPT (branch `dev/chatgpt`)
 * não são tocados.
 */

export const AGENDA_API_UNCONFIGURED_MESSAGE =
  'API da agenda v1 não configurada: defina a URL base do ambiente de homologação (VITE_AGENDA_API_BASE_URL).'

export const AGENDA_API_SESSION_MESSAGE = 'Sessão expirada — faça login novamente.'

export const AGENDA_API_UNAVAILABLE_MESSAGE =
  'API da agenda v1 indisponível no momento. Tente novamente.'

export const AGENDA_API_INVALID_BASE_URL_MESSAGE =
  'URL base da API da agenda inválida: exige HTTPS absoluto (HTTP somente em laboratório loopback), sem credenciais, query ou hash.'

export const AGENDA_API_FOREIGN_ORIGIN_MESSAGE =
  'Requisição bloqueada: destino fora da origem da API da agenda configurada ou rota não oficial.'

export const AGENDA_API_MISSING_IDEMPOTENCY_MESSAGE =
  'Criação de reserva exige idempotencyKey: prepare a intenção com withIdempotencyKey(payload) antes de chamar createAgendamento.'

// ---------------------------------------------------------------------------
// Tipos internos
// ---------------------------------------------------------------------------

/** Métodos da API que exigem validação de conteúdo (union de validators.ts). */
type AgendaApiMethod = Parameters<typeof validateContentForMethod>[0]

/** Opções internas do request: método lógico da API (para validação por método). */
type RequestOptions = { body?: unknown; apiMethod?: AgendaApiMethod }

/**
 * Rotas oficiais da API v1 da agenda: whitelist fixa método + caminho. Qualquer
 * outro destino — mesmo na mesma origem — é bloqueado (item 3 da reauditoria).
 */
const OFFICIAL_ROUTES: readonly { method: 'GET' | 'POST'; path: string }[] = [
  { method: 'GET', path: '/v1/agenda/appointments' },
  { method: 'POST', path: '/v1/agenda/appointments' },
  { method: 'POST', path: '/v1/agenda/appointments/status' },
  { method: 'POST', path: '/v1/agenda/availability' },
  { method: 'POST', path: '/v1/agenda/conflicts' },
]

export type HttpAgendaApiDeps = {
  /** URL base do ambiente de homologação (obrigatória, absoluta https ou loopback). */
  baseUrl: string
  /** Token da sessão (Supabase Auth); null = sem sessão. */
  getSessionToken: () => Promise<string | null>
  /** Implementação de fetch injetável (testes usam fetch simulado). */
  fetchImpl?: typeof fetch
}

export type HttpAgendaApiV1 = AgendaApiV1 & {
  /**
   * Executa uma requisição interna — SOMENTE nas cinco rotas oficiais
   * (método + caminho fixos) e na MESMA origem da baseUrl configurada. Qualquer
   * outro destino → falha fechada, SEM enviar o JWT. Exposto para uso
   * interno/testes.
   */
  request: <T>(
    method: 'GET' | 'POST',
    path: string,
    options?: RequestOptions,
  ) => Promise<ApiResultV1<T>>
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Chave de idempotência no JSON do payload (NUNCA em header). */
export function withIdempotencyKey<T extends object>(payload: T): T & { idempotencyKey: string } {
  const withKey = payload as T & { idempotencyKey?: string }
  if (typeof withKey.idempotencyKey === 'string' && withKey.idempotencyKey.length > 0) {
    return withKey as T & { idempotencyKey: string }
  }
  return {
    ...payload,
    idempotencyKey:
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `idem-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  }
}

/**
 * Chave de idempotência válida: string não-vazia de até 200 caracteres
 * (limite do contrato AGENDA_BACKEND_V1).
 */
export function isValidIdempotencyKey(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 200
}

/**
 * true quando o host é loopback de laboratório (localhost, 127.0.0.0/8 ou ::1).
 * HTTP é aceito SOMENTE nestes hosts; produção exige HTTPS.
 */
function isLoopbackHost(host: string): boolean {
  const hostname = host
    .replace(/:\d+$/, '')
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
  return hostname === 'localhost' || hostname === '::1' || /^127\.\d+\.\d+\.\d+$/.test(hostname)
}

/**
 * baseUrl válida = absoluta, com host, SEM credenciais/query/hash; HTTPS em
 * produção e HTTP APENAS em laboratório loopback (item 2 da reauditoria).
 */
function isValidBaseUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
    if (parsed.username !== '' || parsed.password !== '') return false
    if (parsed.search !== '' || parsed.hash !== '') return false
    if (parsed.host === '') return false
    if (parsed.protocol === 'http:' && !isLoopbackHost(parsed.host)) return false
    const port = parsed.port === '' ? 0 : Number(parsed.port)
    return Number.isInteger(port) && port >= 0 && port <= 65535
  } catch {
    return false
  }
}

/** true quando a URL final está na MESMA origem da baseUrl configurada. */
function sameOrigin(finalUrl: string, baseUrl: string): boolean {
  try {
    return new URL(finalUrl).origin === new URL(baseUrl).origin
  } catch {
    return false
  }
}

/**
 * Whitelist fixa das rotas oficiais: método + caminho EXATOS (sem query, sem
 * hash, sem caminho extra). O item 3 da reauditoria exige que `request` só
 * aceite as cinco rotas oficiais — qualquer outro caminho é bloqueado.
 */
function isOfficialRoute(method: 'GET' | 'POST', finalUrl: URL): boolean {
  return OFFICIAL_ROUTES.some((route) => {
    if (route.method !== method) return false
    try {
      const routeUrl = new URL(route.path, finalUrl.origin)
      if (routeUrl.pathname !== finalUrl.pathname) return false
      // Apenas a listagem (GET) aceita query string (filtros); os demais
      // métodos carregam o payload no corpo — sem query, sem hash.
      const allowsQuery = method === 'GET' && route.path === '/v1/agenda/appointments'
      return allowsQuery || (finalUrl.search === '' && finalUrl.hash === '')
    } catch {
      return false
    }
  })
}

function safeParse(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

function ok<T>(data: T, message: string): ApiResultV1<T> {
  return { success: true, message, data }
}

function fail<T>(message: string): ApiResultV1<T> {
  return { success: false, message }
}

// ---------------------------------------------------------------------------
// Adapter
// ---------------------------------------------------------------------------

export function buildHttpAgendaApi(deps: HttpAgendaApiDeps): HttpAgendaApiV1 {
  const { baseUrl, getSessionToken, fetchImpl = fetch } = deps

  const request = async <T>(
    method: 'GET' | 'POST',
    path: string,
    options: RequestOptions = {},
  ): Promise<ApiResultV1<T>> => {
    // (4) baseUrl validada ANTES de qualquer requisição ou leitura de sessão.
    if (!isValidBaseUrl(baseUrl)) {
      return fail<T>(AGENDA_API_INVALID_BASE_URL_MESSAGE)
    }

    // (5) Resolve o destino final ANTES de obter o token: se não for rota
    // oficial na MESMA origem da baseUrl, falha fechada SEM enviar o JWT.
    let finalUrl: URL
    try {
      finalUrl = new URL(path, baseUrl)
    } catch {
      return fail<T>(AGENDA_API_FOREIGN_ORIGIN_MESSAGE)
    }
    if (!sameOrigin(finalUrl.toString(), baseUrl)) {
      return fail<T>(AGENDA_API_FOREIGN_ORIGIN_MESSAGE)
    }
    if (!isOfficialRoute(method, finalUrl)) {
      return fail<T>(AGENDA_API_FOREIGN_ORIGIN_MESSAGE)
    }

    // (8) Exceção de getSessionToken → falha fechada (nunca propaga).
    let token: string | null = null
    try {
      token = await getSessionToken()
    } catch {
      return fail<T>(AGENDA_API_UNAVAILABLE_MESSAGE)
    }
    if (!token) return fail<T>(AGENDA_API_SESSION_MESSAGE)

    const headers: Record<string, string> = { Authorization: `Bearer ${token}` }
    if (options.body !== undefined && method === 'POST') {
      headers['Content-Type'] = 'application/json'
    }

    try {
      const response = await fetchImpl(finalUrl.toString(), {
        method,
        headers,
        // (5) redirect: 'error' — redirecionamentos são BLOQUEADOS (a URL
        // final deixaria de ser a origem/rota validada).
        redirect: 'error',
        body:
          options.body !== undefined && method === 'POST'
            ? JSON.stringify(options.body)
            : undefined,
      })

      // (8) Exceção de response.text() → falha fechada (nunca propaga).
      let raw: string
      try {
        raw = await response.text()
      } catch {
        return fail<T>(AGENDA_API_UNAVAILABLE_MESSAGE)
      }

      // (6) Status HTTP de erro NUNCA é sucesso, mesmo com envelope true.
      if (!response.ok) {
        const bodyOnHttpError = safeParse(raw)
        const msgFromBody =
          typeof bodyOnHttpError === 'object' &&
          bodyOnHttpError !== null &&
          typeof (bodyOnHttpError as Record<string, unknown>)['message'] === 'string'
            ? ((bodyOnHttpError as Record<string, unknown>)['message'] as string)
            : ''
        const msg =
          response.status === 409 && msgFromBody === ''
            ? AGENDA_CONFLICT_MESSAGE
            : msgFromBody || `Erro HTTP ${response.status}`
        return fail<T>(msg)
      }

      const parsed = safeParse(raw)
      if (
        typeof parsed !== 'object' ||
        parsed === null ||
        typeof (parsed as Record<string, unknown>)['success'] !== 'boolean' ||
        typeof (parsed as Record<string, unknown>)['message'] !== 'string'
      ) {
        return fail<T>(AGENDA_API_UNAVAILABLE_MESSAGE)
      }
      const envelope = parsed as { success: boolean; message: string; data?: unknown }

      if (!envelope.success) {
        // 409 sem mensagem específica usa a mensagem canônica de conflito.
        if (response.status === 409 && envelope.message === '') {
          return fail<T>(AGENDA_CONFLICT_MESSAGE)
        }
        return fail<T>(envelope.message || AGENDA_API_UNAVAILABLE_MESSAGE)
      }

      // (7) Validação de conteúdo POR MÉTODO (validators.ts). A consulta de
      // disponibilidade valida TAMBÉM a coerência com o payload ENVIADO
      // (item 5 da reauditoria: staffId/unitId/date e janela de slots).
      const validated = validateContentForMethod<T>(
        options.apiMethod,
        {
          success: true,
          message: envelope.message,
          data: envelope.data,
        },
        method === 'POST' && isRecordBody(options.body) ? (options.body as never) : undefined,
      )
      if (!validated.success && validated.message === AGENDA_API_CONTENT_MESSAGE) {
        return fail<T>(AGENDA_API_CONTENT_MESSAGE)
      }

      return ok(validated.data as T, envelope.message)
    } catch {
      return fail<T>(AGENDA_API_UNAVAILABLE_MESSAGE)
    }
  }

  const isRecordBody = (body: unknown): boolean =>
    typeof body === 'object' &&
    body !== null &&
    'staffId' in body &&
    'unitId' in body &&
    'date' in body &&
    'durationMinutes' in body &&
    'opensAt' in body &&
    'closesAt' in body

  const buildQuery = (filters?: Record<string, string | undefined>): string => {
    if (!filters) return ''
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(filters)) {
      if (typeof value === 'string' && value.trim() !== '') params.set(key, value)
    }
    const qs = params.toString()
    return qs === '' ? '' : `?${qs}`
  }

  const api: HttpAgendaApiV1 = {
    request,
    listAgendamentos: (filters) =>
      request<AgendamentoV1[]>('GET', `/v1/agenda/appointments${buildQuery(filters)}`, {
        apiMethod: 'listAgendamentos',
      }),
    createAgendamento: (payload) => {
      // (3) A chave de idempotência é OBRIGATÓRIA: ausente/vazia/inválida é
      // rejeitada ANTES de qualquer requisição (nem token é lido, nem fetch
      // disparado). O contrato AGENDA_BACKEND_V1 exige chave sempre.
      if (!isValidIdempotencyKey(payload?.idempotencyKey)) {
        return Promise.resolve(fail<AgendamentoV1>(AGENDA_API_MISSING_IDEMPOTENCY_MESSAGE))
      }
      return request<AgendamentoV1>('POST', '/v1/agenda/appointments', {
        apiMethod: 'createAgendamento',
        body: payload,
      })
    },
    updateStatus: (payload) =>
      request<undefined>('POST', '/v1/agenda/appointments/status', {
        apiMethod: 'updateStatus',
        body: payload,
      }),
    getDisponibilidade: (payload) =>
      request<DisponibilidadeV1>('POST', '/v1/agenda/availability', {
        apiMethod: 'getDisponibilidade',
        body: payload,
      }),
    checkConflito: (payload) =>
      request<ConflitoV1[]>('POST', '/v1/agenda/conflicts', {
        apiMethod: 'checkConflito',
        body: payload,
      }),
  }

  return api
}
