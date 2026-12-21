import {
  AGENDA_CONFLICT_MESSAGE,
  publicKey,
  forbidden,
  listParams,
  createParams,
  statusParams,
  availabilityParams,
  conflictParams,
  validEnvelope,
  unavailable,
} from '../_shared/agenda-core.mjs'

// No elevated key: PostgREST verifies the original bearer and enforces session/RLS.
const PROJECT = 'https://eddsdxfoassauccpzbie.supabase.co'
const PREFIXES = ['/functions/v1/erp-agenda', '/erp-agenda']
const BASE = '/v1/agenda/'
const routes = new Map([
  ['GET ' + BASE + 'appointments', ['erp_agenda_list_v1', listParams]],
  ['POST ' + BASE + 'appointments', ['erp_agenda_create_v1', createParams]],
  ['POST ' + BASE + 'appointments/status', ['erp_agenda_update_status_v1', statusParams]],
  ['POST ' + BASE + 'availability', ['erp_agenda_availability_v1', availabilityParams]],
  ['POST ' + BASE + 'conflicts', ['erp_agenda_conflicts_v1', conflictParams]],
])
async function readJson(req) {
  if (
    (req.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase() !==
    'application/json'
  )
    throw Object.assign(Error('Use application/json.'), { status: 415 })
  const reader = req.body?.getReader()
  if (!reader) throw forbidden()
  let n = 0
  const decoder = new TextDecoder()
  let body = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      n += value.byteLength
      if (n > 16384) {
        await reader.cancel()
        throw Object.assign(Error('Corpo muito grande.'), { status: 413 })
      }
      body += decoder.decode(value, { stream: true })
    }
    body += decoder.decode()
  } finally {
    reader.releaseLock()
  }
  try {
    return JSON.parse(body)
  } catch {
    throw forbidden()
  }
}
export function createEdgeHandler({
  supabaseUrl,
  publishableKey,
  allowedOrigins = [],
  fetchImpl = fetch,
}) {
  if (supabaseUrl !== PROJECT || !publicKey(publishableKey))
    throw Error('Gateway exclusivo de homologação; somente chave pública.')
  for (const origin of allowedOrigins) {
    const u = new URL(origin)
    if (u.origin !== origin || !(u.protocol === 'https:' || origin === 'http://localhost:5173'))
      throw Error('Origem inválida.')
  }
  return async (req) => {
    const headers = new Headers({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    })
    const send = (status, data) => new Response(JSON.stringify(data), { status, headers })
    const fail = (status, message) => send(status, { success: false, message })
    try {
      const origin = req.headers.get('origin')
      if (origin) {
        if (!allowedOrigins.includes(origin)) return fail(403, 'Origem não autorizada.')
        headers.set('Access-Control-Allow-Origin', origin)
        headers.set('Vary', 'Origin')
      }
      const url = new URL(req.url)
      const prefix = PREFIXES.find((p) => url.pathname.startsWith(p + '/'))
      if (!prefix) return fail(404, 'Rota não encontrada.')
      const path = url.pathname.slice(prefix.length)
      if (req.method === 'GET' && path === '/health' && !url.search)
        return send(200, {
          status: 'ok',
          scope: 'process',
          environment: 'homologation',
          databaseVerified: false,
        })
      if (req.method === 'OPTIONS' && origin) {
        const method = req.headers.get('access-control-request-method')
        if (!routes.has(method + ' ' + path)) return fail(404, 'Rota não encontrada.')
        headers.set('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
        headers.set('Access-Control-Allow-Headers', 'Authorization,Content-Type,apikey')
        return new Response(null, { status: 204, headers })
      }
      const route = routes.get(req.method + ' ' + path)
      if (!route) return fail(404, 'Rota não encontrada.')
      const auth = req.headers.get('authorization')
      if (!auth || auth.length > 8192 || !/^Bearer [^\s]+$/i.test(auth))
        return fail(401, 'Autenticação necessária.')
      if (req.method === 'POST' && url.search) throw forbidden()
      const [rpc, parse] = route
      const params = parse(req.method === 'POST' ? await readJson(req) : url.searchParams)
      // The RPC requires a verified JWT, live auth.sessions row and explicit tenant/unit permission.
      const upstream = await fetchImpl(supabaseUrl + '/rest/v1/rpc/' + rpc, {
        method: 'POST',
        headers: {
          apikey: publishableKey,
          Authorization: auth,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(params),
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
      })
      const data = await upstream.json().catch(() => null)
      if (!upstream.ok) {
        const code = data?.code
        if (code === '23P01') return fail(409, AGENDA_CONFLICT_MESSAGE)
        if (code === '23505')
          return fail(409, 'Chave de idempotência já utilizada com outra operação.')
        if (upstream.status === 401) return fail(401, 'Sessão inválida.')
        if (code === '42501' || upstream.status === 403) return fail(403, 'Acesso negado.')
        if (['22023', '22007', '22008', '22P02'].includes(code))
          return fail(400, 'Parâmetros, horário ou status inválidos.')
        return fail(503, unavailable)
      }
      let payload
      try {
        payload = validEnvelope(data, rpc, params)
      } catch {
        return fail(503, unavailable)
      }
      return send(
        payload.success ? 200 : payload.message === AGENDA_CONFLICT_MESSAGE ? 409 : 400,
        payload,
      )
    } catch (e) {
      return fail(e.status ?? 503, e.status ? e.message : unavailable)
    }
  }
}
