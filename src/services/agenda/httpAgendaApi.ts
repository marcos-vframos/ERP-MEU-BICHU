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
 * Adapter HTTP da API v1 de agenda (CICLOS 007 e 009).
 *
 * Regras da auditoria do PR #5 implementadas aqui:
 * 1. SEM header `Idempotency-Key`: a chave viaja APENAS no JSON do payload.
 * 2. UMA chave por intenção: `withIdempotencyKey(payload)` gera a chave uma
 *    vez; o chamador conserva o objeto retornado e o reenvia em TODOS os
 *    retries da mesma operação (o adapter nunca regenera a chave de um
 *    payload que já a traz).
 * 3. baseUrl validada ANTES de qualquer requisição (inclusive antes de
 *    obter o token da sessão).
 * 4. `request` restrito a rotas internas: URL final em origem diferente da
 *    baseUrl configurada → requisição bloqueada e o JWT NUNCA é enviado.
 * 5. Status HTTP de erro (4xx/5xx) NUNCA vira sucesso, mesmo com envelope
 *    de sucesso no corpo.
 * 6. Conteúdo retornado validado POR MÉTODO (validators.ts): envelope de
 *    sucesso com `data` divergente do esperado → falha fechada.
 * 7. Exceções de `getSessionToken` e de `response.text()` são convertidas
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
  'URL base da API da agenda inválida ou ausente (esperado http/https absoluto).'

export const AGENDA_API_FOREIGN_ORIGIN_MESSAGE =
  'Requisição bloqueada: destino fora da origem da API da agenda configurada.'

// ---------------------------------------------------------------------------
// Tipos internos
// ---------------------------------------------------------------------------

/** Métodos da API que exigem validação de conteúdo (union de validators.ts). */
type AgendaApiMethod = Parameters<typeof validateContentForMethod>[0]

/** Opções internas do request: método lógico da API (para validação por método). */
type RequestOptions = { body?: unknown; apiMethod?: AgendaApiMethod }

export type HttpAgendaApiDeps = {
  /** URL base do ambiente de homologação (obrigatória, absoluta http/https). */
  baseUrl: string
  /** Token da sessão (Supabase Auth); null = sem sessão. */
  getSessionToken: () => Promise<string | null>
  /** Implementação de fetch injetável (testes usam fetch simulado). */
  fetchImpl?: typeof fetch
}

export type HttpAgendaApiV1 = AgendaApiV1 & {
  /**
   * Executa uma requisição interna (caminho relativo à baseUrl ou URL
   * absoluta da MESMA origem). URL em outra origem → falha fechada, sem
   * enviar o JWT. Exposto para uso interno/testes.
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

/** baseUrl válida = absoluta http/https (parseável, com host). */
function isValidBaseUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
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
    // (3) baseUrl validada ANTES de qualquer requisição ou leitura de sessão.
    if (!isValidBaseUrl(baseUrl)) {
      return fail<T>(AGENDA_API_INVALID_BASE_URL_MESSAGE)
    }

    // (4) Resolve o destino final ANTES de obter o token: se não for rota
    // interna (mesma origem da baseUrl), falha fechada SEM enviar o JWT.
    let finalUrl: URL
    try {
      finalUrl = new URL(path, baseUrl)
    } catch {
      return fail<T>(AGENDA_API_FOREIGN_ORIGIN_MESSAGE)
    }
    if (!sameOrigin(finalUrl.toString(), baseUrl)) {
      return fail<T>(AGENDA_API_FOREIGN_ORIGIN_MESSAGE)
    }

    // (7) Exceção de getSessionToken → falha fechada (nunca propaga).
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
        body:
          options.body !== undefined && method === 'POST'
            ? JSON.stringify(options.body)
            : undefined,
      })

      // (7) Exceção de response.text() → falha fechada (nunca propaga).
      let raw: string
      try {
        raw = await response.text()
      } catch {
        return fail<T>(AGENDA_API_UNAVAILABLE_MESSAGE)
      }

      // (5) Status HTTP de erro NUNCA é sucesso, mesmo com envelope true.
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

      // (6) Validação de conteúdo POR MÉTODO (validators.ts).
      const validated = validateContentForMethod<T>(options.apiMethod, {
        success: true,
        message: envelope.message,
        data: envelope.data,
      })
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
    request,
    listAgendamentos: (filters) =>
      request<AgendamentoV1[]>('GET', `/v1/agenda/appointments${buildQuery(filters)}`, {
        apiMethod: 'listAgendamentos',
      }),
    createAgendamento: (payload) =>
      request<AgendamentoV1>('POST', '/v1/agenda/appointments', {
        apiMethod: 'createAgendamento',
        body: payload,
      }),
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
