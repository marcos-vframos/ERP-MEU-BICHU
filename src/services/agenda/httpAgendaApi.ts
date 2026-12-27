import { AGENDA_CONFLICT_MESSAGE } from './agendaApi'
import {
  AGENDA_API_CONTENT_MESSAGE,
  isValidIdempotencyKeyShape,
  validateContentForMethod,
} from './validators'
import type {
  AgendaApiMethodV1,
  AgendaApiV1,
  AgendaRequestOptionsV1,
  ApiResultV1,
  AgendamentoV1,
  ConflitoV1,
  ConsultarDisponibilidadePayloadV1,
  DisponibilidadeV1,
} from './types'

/**
 * Adapter HTTP da API v1 de agenda (CICLOS 007, 009, 010 e 011).
 *
 * Regras da auditoria do PR #5 implementadas aqui (CICLO 009 + reauditorias
 * CICLO 010 — comentário 7916232247 — e CICLO 011 — comentário 7918885549):
 * 1. SEM header `Idempotency-Key`: a chave viaja APENAS no JSON do payload.
 * 2. UMA chave por intenção: `withIdempotencyKey(payload)` gera a chave uma
 *    vez; o chamador conserva o objeto retornado e o reenvia em TODOS os
 *    retries da mesma operação (o adapter nunca regenera a chave de um
 *    payload que já a traz — e só respeita chave VÁLIDA).
 * 3. Toda criação de reserva EXIGE `idempotencyKey` válida (string com
 *    trim() não vazio, até 200 caracteres) ANTES de qualquer requisição —
 *    nem token é lido, nem fetch disparado. O contrato `AGENDA_BACKEND_V1`
 *    exige chave sempre.
 * 4. `request` está ENCAPSULADA (CICLO 011): agora EXPOSTA no contrato
 *    `AgendaApiV1` — é o único caminho de fetch, e TODO chamador (inclusive
 *    direto) passa pela validação de idempotência e pela whitelist de rotas.
 * 5. O método lógico da API (validação de conteúdo por método) é DEDUZIDO
 *    exclusivamente da whitelist método+rota — não é mais parâmetro opcional
 *    do chamador.
 * 6. baseUrl exige HTTPS absoluto; HTTP é aceito SOMENTE em laboratório
 *    loopback (localhost/127.0.0.0/8, ::1, portas válidas 1–65535). Sem
 *    credenciais, query ou hash na baseUrl.
 * 7. URL final obrigatoriamente na origem da baseUrl e rota oficial fixa —
 *    com `redirect: 'error'` para bloquear redirecionamentos. Em qualquer
 *    bloqueio, o JWT NUNCA é enviado (a validação acontece antes de obter o
 *    token).
 * 8. Status HTTP de erro (4xx/5xx) NUNCA vira sucesso, mesmo com envelope
 *    de sucesso no corpo.
 * 9. Conteúdo retornado validado POR MÉTODO (validators.ts): envelope de
 *    sucesso com `data` divergente do esperado → falha fechada.
 * 10. Exceções de `getSessionToken` e de `response.text()` são convertidas
 *     em falha fechada do `ApiResultV1` (nunca propagam).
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

/** Opções do request: apenas o corpo (o método lógico vem da rota). */
type RequestOptions = AgendaRequestOptionsV1

/**
 * Rotas oficiais da API v1 da agenda: whitelist fixa método + caminho + método
 * lógico correspondente. Qualquer outro destino — mesmo na mesma origem — é
 * bloqueado, e o método lógico NUNCA é informado pelo chamador (CICLO 011:
 * derivado exclusivamente daqui).
 */
type OfficialRoute = { method: 'GET' | 'POST'; path: string; apiMethod: AgendaApiMethodV1 }

export const OFFICIAL_ROUTES: readonly OfficialRoute[] = [
  { method: 'GET', path: '/v1/agenda/appointments', apiMethod: 'listAgendamentos' },
  { method: 'POST', path: '/v1/agenda/appointments', apiMethod: 'createAgendamento' },
  { method: 'POST', path: '/v1/agenda/appointments/status', apiMethod: 'updateStatus' },
  { method: 'POST', path: '/v1/agenda/availability', apiMethod: 'getDisponibilidade' },
  { method: 'POST', path: '/v1/agenda/conflicts', apiMethod: 'checkConflito' },
]

export type HttpAgendaApiDeps = {
  /** URL base do ambiente de homologação (obrigatória, absoluta https ou loopback). */
  baseUrl: string
  /** Token da sessão (Supabase Auth); null = sem sessão. */
  getSessionToken: () => Promise<string | null>
  /** Implementação de fetch injetável (testes usam fetch simulado). */
  fetchImpl?: typeof fetch
}

/**
 * Contrato público do adapter HTTP: exatamente a `AgendaApiV1` (os CINCO
 * métodos oficiais + a `request` encapsulada, CICLO 011). Não há caminho de
 * fetch por fora da validação de idempotência e da whitelist de rotas.
 */
export type HttpAgendaApiV1 = AgendaApiV1

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function generateIdempotencyKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `idem-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

/**
 * Chave de idempotência no JSON do payload (NUNCA em header). UMA chave por
 * intenção: se o payload JÁ traz uma chave VÁLIDA, ela é conservada EXATA
 * (retries da mesma operação reenviam a mesma chave); se não traz — ou traz
 * uma chave INVÁLIDA (ausente, não-string, vazia, só espaços, acima de 200) —
 * uma nova é gerada (CICLO 011: o helper só respeita chave válida).
 */
export function withIdempotencyKey<T extends object>(payload: T): T & { idempotencyKey: string } {
  const withKey = payload as T & { idempotencyKey?: unknown }
  if (isValidIdempotencyKey(withKey.idempotencyKey)) {
    return withKey as T & { idempotencyKey: string }
  }
  return { ...payload, idempotencyKey: generateIdempotencyKey() }
}

/**
 * Chave de idempotência válida (CICLO 011): string com trim() NÃO vazio —
 * chaves compostas só por espaços são rejeitadas (o backend responde 400) —
 * de até 200 caracteres (limite do contrato AGENDA_BACKEND_V1). A chave é
 * enviada EXATA (sem trim), apenas validada pelo valor aparado.
 */
export function isValidIdempotencyKey(value: unknown): value is string {
  return isValidIdempotencyKeyShape(value)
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
 * hash, sem caminho extra). `request` só aceita as cinco rotas oficiais —
 * qualquer outro caminho é bloqueado — e o método lógico da API vem EXCLU-
 * SIVAMENTE daqui (nunca do chamador).
 */
function resolveOfficialRoute(method: 'GET' | 'POST', path: string): OfficialRoute | undefined {
  // Only a literal contract path is accepted, not an absolute URL or a path
  // normalized by URL() after a traversal/encoded separator.
  if (!path.startsWith('/v1/agenda/') || path.includes('#') || path.includes('\\')) return undefined
  const [pathname, ...query] = path.split('?')
  const route = OFFICIAL_ROUTES.find((r) => r.method === method && r.path === pathname)
  if (!route || (query.length && method !== 'GET') || query.length > 1) return undefined
  if (query.length) {
    const keys = new Set<string>()
    for (const [key] of new URLSearchParams(query[0])) {
      if (!['companyId', 'unitId', 'date', 'staffId'].includes(key) || keys.has(key))
        return undefined
      keys.add(key)
    }
  }
  return route
}

function safeParse(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

function isRecordBody(body: unknown): body is ConsultarDisponibilidadePayloadV1 {
  return (
    typeof body === 'object' &&
    body !== null &&
    'staffId' in body &&
    'unitId' in body &&
    'date' in body &&
    'durationMinutes' in body &&
    'opensAt' in body &&
    'closesAt' in body
  )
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

  /**
   * Requisição ENCAPSULADA (CICLO 011 — exposta no contrato `AgendaApiV1`):
   * o único caminho de fetch da agenda, alcançável também diretamente — mas
   * SEM contorno das garantias. Valida, nesta ordem, ANTES de qualquer efeito:
   * baseUrl → origem → rota oficial (whitelist método+caminho, método lógico
   * derivado dela) → (criação) chave de idempotência. O token só é obtido
   * DEPOIS dessas validações.
   */
  const request = async <T>(
    method: 'GET' | 'POST',
    path: string,
    options: RequestOptions = {},
  ): Promise<ApiResultV1<T>> => {
    // baseUrl validada ANTES de qualquer requisição ou leitura de sessão.
    if (!isValidBaseUrl(baseUrl)) {
      return fail<T>(AGENDA_API_INVALID_BASE_URL_MESSAGE)
    }

    // Resolve o destino final ANTES de obter o token: se não for rota oficial
    // na MESMA origem da baseUrl, falha fechada SEM enviar o JWT.
    const route = resolveOfficialRoute(method, path)
    if (!route) return fail<T>(AGENDA_API_FOREIGN_ORIGIN_MESSAGE)
    let finalUrl: URL
    try {
      const base = new URL(baseUrl)
      const prefix = base.pathname.replace(/\/+$/, '')
      // Joining raw whitelist path preserves the Edge Function prefix.
      finalUrl = new URL(base.origin + prefix + path)
      if (
        !sameOrigin(finalUrl.toString(), baseUrl) ||
        finalUrl.pathname !== prefix + route.path ||
        finalUrl.hash
      ) {
        return fail<T>(AGENDA_API_FOREIGN_ORIGIN_MESSAGE)
      }
    } catch {
      return fail<T>(AGENDA_API_FOREIGN_ORIGIN_MESSAGE)
    }

    // (3) Criação de reserva: a chave de idempotência é OBRIGATÓRIA e validada
    // AQUI — dentro do único caminho que faz fetch — ANTES de obter o token e
    // de disparar a requisição (nem token é lido, nem fetch chamado).
    if (route.apiMethod === 'createAgendamento') {
      const body = options.body as { idempotencyKey?: unknown } | undefined
      if (!body || !isValidIdempotencyKey(body.idempotencyKey)) {
        return fail<AgendamentoV1>(AGENDA_API_MISSING_IDEMPOTENCY_MESSAGE) as ApiResultV1<T>
      }
    }

    // Exceção de getSessionToken → falha fechada (nunca propaga).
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
        // redirect: 'error' — redirecionamentos são BLOQUEADOS (a URL final
        // deixaria de ser a origem/rota validada).
        redirect: 'error',
        body:
          options.body !== undefined && method === 'POST'
            ? JSON.stringify(options.body)
            : undefined,
      })

      // Exceção de response.text() → falha fechada (nunca propaga).
      let raw: string
      try {
        raw = await response.text()
      } catch {
        return fail<T>(AGENDA_API_UNAVAILABLE_MESSAGE)
      }

      // Status HTTP de erro NUNCA é sucesso, mesmo com envelope true.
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

      // Validação de conteúdo POR MÉTODO (validators.ts) — o método lógico é
      // o DEDUZIDO da rota oficial (nunca informado pelo chamador). A consulta
      // de disponibilidade valida TAMBÉM a coerência com o payload ENVIADO
      // (staffId/unitId/date, janela, quantidade/sequência/alinhamento e
      // duração EXATA dos slots — CICLO 011).
      const solicitacao =
        route.apiMethod === 'getDisponibilidade' && isRecordBody(options.body)
          ? options.body
          : undefined
      const validated = validateContentForMethod<T>(
        route.apiMethod,
        {
          success: true,
          message: envelope.message,
          data: envelope.data,
        },
        solicitacao,
      )
      if (!validated.success && validated.message === AGENDA_API_CONTENT_MESSAGE) {
        return fail<T>(AGENDA_API_CONTENT_MESSAGE)
      }

      return ok(validated.data as T, envelope.message)
    } catch {
      return fail<T>(AGENDA_API_UNAVAILABLE_MESSAGE)
    }
  }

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
    // CICLO 011: a request ENCAPSULADA fica na superfície do contrato — os
    // cinco métodos oficiais a usam internamente e TODAS as garantias
    // (whitelist, método derivado, idempotência antes de token/fetch) valem
    // para qualquer chamador, inclusive direto.
    request,
    listAgendamentos: (filters) =>
      request<AgendamentoV1[]>('GET', `/v1/agenda/appointments${buildQuery(filters)}`),
    createAgendamento: (payload) => {
      // Falha rápida na superfície pública (mesma regra aplicada dentro do
      // request): chave ausente/inválida nunca chega a token ou fetch.
      if (!payload || !isValidIdempotencyKey(payload.idempotencyKey)) {
        return Promise.resolve(fail<AgendamentoV1>(AGENDA_API_MISSING_IDEMPOTENCY_MESSAGE))
      }
      return request<AgendamentoV1>('POST', '/v1/agenda/appointments', { body: payload })
    },
    updateStatus: (payload) =>
      request<undefined>('POST', '/v1/agenda/appointments/status', { body: payload }),
    getDisponibilidade: (payload) =>
      request<DisponibilidadeV1>('POST', '/v1/agenda/availability', { body: payload }),
    checkConflito: (payload) =>
      request<ConflitoV1[]>('POST', '/v1/agenda/conflicts', { body: payload }),
  }

  return api
}
