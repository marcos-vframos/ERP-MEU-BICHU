/**
 * Harness de testes do adapter HTTP da agenda (CICLO 009 — correções da
 * auditoria do PR #5).
 *
 * ⚠️ ESTE ARQUIVO NÃO FAZ INTEGRAÇÃO REAL. Valida o comportamento do
 * `HttpAgendaApiV1` com RESPOSTAS CONTROLADAS (fetch simulado), cobrindo os
 * oito defeitos reproduzidos pela auditoria + os casos base do CICLO 007.
 *
 * ▶ COMO EXECUTAR (comando exato, a partir da raiz do projeto):
 *
 *     npx tsx src/services/agenda/__tests__/run-agenda-tests.ts
 *
 *   (tsx roda o TS direto; o harness é TypeScript puro, sem vitest/jest —
 *   o projeto não tem suíte de testes ativa. O package.json é protegido:
 *   o comando vive aqui e em src/docs/PAINEL_EVOLUCAO.md, não como script npm.)
 *
 * ⚠️ NADA neste projeto pode afirmar "8/8 aprovados" SEM execução real: fora
 * deste comando, o resultado honesto é "NÃO EXECUTADO NESTE AMBIENTE".
 */

import {
  AGENDA_API_SESSION_MESSAGE,
  buildHttpAgendaApi,
  withIdempotencyKey,
} from '../httpAgendaApi'
import { AGENDA_CONFLICT_MESSAGE } from '../agendaApi'
import type { HttpAgendaApiDeps } from '../httpAgendaApi'
import type { AgendamentoV1, ApiResultV1, ConflitoV1, CriarAgendamentoPayloadV1 } from '../types'

// ---------------------------------------------------------------------------
// Utilidades do harness (sem framework de testes — asserção manual)
// ---------------------------------------------------------------------------

let passed = 0
const failures: string[] = []

function assertEqual(actual: unknown, expected: unknown, label: string): void {
  if (JSON.stringify(actual) === JSON.stringify(expected)) {
    passed += 1
  } else {
    failures.push(
      `${label}: esperado ${JSON.stringify(expected)}, obtido ${JSON.stringify(actual)}`,
    )
  }
}

function assertTruthy(value: unknown, label: string): void {
  if (value) {
    passed += 1
  } else {
    failures.push(`${label}: valor esperado truthy, obtido ${JSON.stringify(value)}`)
  }
}

// ---------------------------------------------------------------------------
// Fixtures (valores inventados para o teste — não são dados reais do app)
// ---------------------------------------------------------------------------

const FAKE_APPOINTMENT: AgendamentoV1 = {
  id: 'appt-1',
  companyId: 'comp-1',
  unitId: 'unit-1',
  tutorId: 'tutor-1',
  tutorName: 'Tutor Fixture',
  tutorPhone: '11999990000',
  petId: 'pet-1',
  petName: 'Pet Fixture',
  service: 'consulta',
  serviceLabel: 'Consulta',
  staffId: 'staff-1',
  staffName: 'Profissional Fixture',
  date: '2026-12-21',
  timeSlot: '09:00',
  durationMinutes: 30,
  status: 'confirmed',
  notes: 'fixture',
  price: 0,
  historyLog: [],
}

const FAKE_CONFLICT: ConflitoV1 = {
  agendamento: FAKE_APPOINTMENT,
  janela: { inicioMin: 540, fimMin: 570 },
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const BASE_URL = 'https://homolog.example.invalid'

function makeDeps(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
  overrides: Partial<HttpAgendaApiDeps> = {},
): HttpAgendaApiDeps {
  return {
    baseUrl: BASE_URL,
    getSessionToken: async () => 'fake-jwt-token',
    fetchImpl: (async (url: string | URL | Request, init?: RequestInit) =>
      handler(String(url), init)) as unknown as typeof fetch,
    ...overrides,
  }
}

/**
 * Headers da requisição como dicionário — SEMPRE em minúsculas (item 8 da
 * auditoria: headers HTTP são case-insensitive; `new Headers(...)` normaliza
 * para minúsculas e a asserção nunca depende da capitalização do adapter).
 */
function headersOf(init?: RequestInit): Record<string, string> {
  const h = new Headers(init?.headers)
  const out: Record<string, string> = {}
  for (const [k, v] of h.entries()) out[k.toLowerCase()] = v
  return out
}

/**
 * Corpo da requisição como objeto — comparado pelas CHAVES REAIS do JSON
 * (item 8 da auditoria): as asserções olham `Object.keys(parsed)` e os valores
 * por chave, nunca uma string crua.
 */
function jsonBodyOf(init?: RequestInit): Record<string, unknown> {
  let parsed: unknown = undefined
  try {
    parsed = JSON.parse(String(init?.body ?? '{}'))
  } catch {
    parsed = undefined
  }
  if (typeof parsed !== 'object' || parsed === null) return {}
  return parsed as Record<string, unknown>
}

const CREATE_PAYLOAD: CriarAgendamentoPayloadV1 = {
  tutorId: 'tutor-1',
  petId: 'pet-1',
  service: 'consulta',
  staffId: 'staff-1',
  unitId: 'unit-1',
  date: '2026-12-21',
  timeSlot: '09:00',
  durationMinutes: 30,
  notes: '',
}

const CONFLICT_PAYLOAD = {
  companyId: 'comp-1',
  unitId: 'unit-1',
  staffId: 'staff-1',
  date: '2026-12-21',
  timeSlot: '09:00',
  durationMinutes: 30,
}

const AVAILABILITY_PAYLOAD = {
  staffId: 'staff-1',
  unitId: 'unit-1',
  date: '2026-12-21',
  durationMinutes: 30,
  opensAt: '08:00',
  closesAt: '18:00',
}

// ---------------------------------------------------------------------------
// Casos base (CICLO 007)
// ---------------------------------------------------------------------------

async function testEnvelopeSucesso(): Promise<void> {
  let seenUrl = ''
  const deps = makeDeps((url) => {
    seenUrl = url
    return jsonResponse(200, { success: true, message: 'ok', data: [FAKE_APPOINTMENT] })
  })
  const api = buildHttpAgendaApi(deps)
  const res = await api.listAgendamentos()
  assertEqual(res.success, true, 'envelope-sucesso: success')
  assertEqual(res.message, 'ok', 'envelope-sucesso: message')
  assertEqual(res.data?.length, 1, 'envelope-sucesso: 1 item')
  assertTruthy(seenUrl.endsWith('/v1/agenda/appointments'), `envelope-sucesso: URL (${seenUrl})`)
}

async function testConflito409(): Promise<void> {
  const deps = makeDeps(async (_url, init) => {
    assertEqual(init?.method, 'POST', 'conflito-409: método POST')
    const headers = headersOf(init)
    assertEqual(headers['content-type'], 'application/json', 'conflito-409: content-type')
    assertTruthy(
      String(headers['authorization']).startsWith('Bearer '),
      'conflito-409: Authorization Bearer',
    )
    const body = jsonBodyOf(init)
    assertEqual(body['staffId'], 'staff-1', 'conflito-409: payload tipado preservado')
    return jsonResponse(409, {
      success: false,
      message: AGENDA_CONFLICT_MESSAGE,
      data: [FAKE_CONFLICT],
    })
  })
  const api = buildHttpAgendaApi(deps)
  const res = await api.checkConflito(CONFLICT_PAYLOAD)
  assertEqual(res.success, false, 'conflito-409: success=false')
  assertEqual(res.message, AGENDA_CONFLICT_MESSAGE, 'conflito-409: mensagem exata de conflito')
  assertEqual((res.data as ConflitoV1[]).length, 1, 'conflito-409: 1 ConflitoV1')
  assertEqual(
    (res.data as ConflitoV1[])[0].janela.inicioMin,
    540,
    'conflito-409: janela em minutos do servidor preservada',
  )
}

async function testRespostaNaoJson(): Promise<void> {
  const deps = makeDeps(
    () =>
      new Response('<html>Internal Server Error</html>', {
        status: 502,
        headers: { 'Content-Type': 'text/html' },
      }),
  )
  const api = buildHttpAgendaApi(deps)
  const res = await api.updateStatus({ appointmentId: 'appt-1', action: 'cancel' })
  assertEqual(res.success, false, 'nao-json: success=false')
  assertTruthy(res.message.length > 0, 'nao-json: mensagem de falha fechada presente')
}

async function testRedeCaida(): Promise<void> {
  const deps = makeDeps(() => {
    throw new TypeError('fetch failed')
  })
  const api = buildHttpAgendaApi(deps)
  const res = await api.getDisponibilidade(AVAILABILITY_PAYLOAD)
  assertEqual(res.success, false, 'rede-caida: success=false')
  assertTruthy(res.message.length > 0, 'rede-caida: mensagem de falha fechada')
}

async function testSessaoAusente(): Promise<void> {
  let fetchCalls = 0
  const deps = makeDeps(
    () => {
      fetchCalls += 1
      return jsonResponse(200, { success: true, message: 'ok', data: [] })
    },
    { getSessionToken: async () => null },
  )
  const api = buildHttpAgendaApi(deps)
  const res = await api.listAgendamentos()
  assertEqual(res.success, false, 'sessao-ausente: success=false')
  assertEqual(res.message, AGENDA_API_SESSION_MESSAGE, 'sessao-ausente: mensagem de sessão')
  assertEqual(fetchCalls, 0, 'sessao-ausente: fetch nunca chamado')
}

async function testGetOmitindoFiltrosVazios(): Promise<void> {
  let seenUrl = ''
  const deps = makeDeps((url) => {
    seenUrl = url
    return jsonResponse(200, { success: true, message: 'ok', data: [] })
  })
  const api = buildHttpAgendaApi(deps)
  await api.listAgendamentos({
    companyId: undefined,
    unitId: 'unit-1',
    date: undefined,
    staffId: '',
  })
  assertTruthy(
    !seenUrl.includes('companyId=') && !seenUrl.includes('date=') && !seenUrl.includes('staffId='),
    `get-filtros: vazios omitidos na URL (${seenUrl})`,
  )
  assertTruthy(seenUrl.includes('unitId=unit-1'), `get-filtros: filtro presente (${seenUrl})`)
}

async function testEnvelopeInvalido(): Promise<void> {
  const deps = makeDeps(() => jsonResponse(200, { foo: 'bar' }))
  const api = buildHttpAgendaApi(deps)
  const res = await api.listAgendamentos()
  assertEqual(res.success, false, 'envelope-invalido: falha fechada (sem success/message)')
}

// ---------------------------------------------------------------------------
// Casos novos — um por defeito reproduzido pela auditoria (CICLO 009)
// ---------------------------------------------------------------------------

/** Defeito 1: header `Idempotency-Key` a mais (a chave deve ir SÓ no JSON). */
async function testSemHeaderIdempotencyKey(): Promise<void> {
  let seenHeaderKeys: string[] = []
  let jsonKeys: string[] = []
  const deps = makeDeps((_url, init) => {
    seenHeaderKeys = Object.keys(headersOf(init))
    jsonKeys = Object.keys(jsonBodyOf(init))
    return jsonResponse(200, { success: true, message: 'ok', data: FAKE_APPOINTMENT })
  })
  const api = buildHttpAgendaApi(deps)
  const res = await api.createAgendamento(CREATE_PAYLOAD)
  assertEqual(res.success, true, 'header-idem: criação OK')
  assertTruthy(seenHeaderKeys.length > 0, 'header-idem: requisição capturada')
  assertTruthy(
    !seenHeaderKeys.some((k) => k === 'idempotency-key'),
    `header-idem: NENHUM header idempotency-key (recebido: ${seenHeaderKeys.join(', ')})`,
  )
  assertTruthy(
    jsonKeys.includes('idempotencyKey'),
    'header-idem: chave presente no JSON do payload',
  )
}

/** Defeito 2: chave de idempotência REGENERADA em retry (deve ser conservada). */
async function testRetryConservaMesmaChave(): Promise<void> {
  const seenKeys: (string | undefined)[] = []
  let call = 0
  const deps = makeDeps(async (_url, init) => {
    call += 1
    seenKeys.push(jsonBodyOf(init)['idempotencyKey'] as string | undefined)
    if (call === 1) throw new TypeError('network timeout')
    return jsonResponse(200, { success: true, message: 'ok', data: FAKE_APPOINTMENT })
  })
  const api = buildHttpAgendaApi(deps)
  // Intenção ÚNICA: o chamador fixa a chave uma vez e reenvia o MESMO objeto
  // em todos os retries da mesma operação.
  const intent = withIdempotencyKey(CREATE_PAYLOAD)
  const first = await api.createAgendamento(intent)
  assertEqual(first.success, false, 'retry-chave: primeira tentativa falhou fechada')
  const second = await api.createAgendamento(intent)
  assertEqual(second.success, true, 'retry-chave: segunda tentativa OK')
  assertEqual(seenKeys.length, 2, 'retry-chave: duas chamadas capturadas')
  assertTruthy(
    typeof seenKeys[0] === 'string' && seenKeys[0].length > 0,
    'retry-chave: chave gerada na 1ª tentativa',
  )
  assertEqual(seenKeys[1], seenKeys[0], 'retry-chave: MESMA chave no JSON dos dois envios')
}

/** Defeito 3: baseUrl inválida deve falhar ANTES de qualquer requisição. */
async function testBaseUrlInvalida(): Promise<void> {
  let fetchCalls = 0
  const deps = makeDeps(() => {
    fetchCalls += 1
    return jsonResponse(200, { success: true, message: 'ok', data: [] })
  })
  const api = buildHttpAgendaApi({ ...deps, baseUrl: 'não-é-uma-url' })
  const res = await api.listAgendamentos()
  assertEqual(res.success, false, 'base-url-invalida: success=false')
  assertEqual(fetchCalls, 0, 'base-url-invalida: nenhuma requisição disparada')
  const api2 = buildHttpAgendaApi({ ...deps, baseUrl: '' })
  const res2 = await api2.listAgendamentos()
  assertEqual(res2.success, false, 'base-url-invalida: vazia também falha fechada')
  assertEqual(fetchCalls, 0, 'base-url-invalida: ainda nenhuma requisição')
}

/** Defeito 4: JWT nunca enviado a origem externa à baseUrl configurada. */
async function testJwtNuncaAOrigemExterna(): Promise<void> {
  let fetchCalls = 0
  const deps = makeDeps((_url, init) => {
    fetchCalls += 1
    const h = headersOf(init)
    if (h['authorization']) {
      failures.push('jwt-origem-externa: Authorization enviado a origem externa')
    }
    return jsonResponse(200, { success: true, message: 'ok', data: [] })
  })
  const api = buildHttpAgendaApi(deps)
  const res = await api.request('POST', 'https://externo.evil.invalid/v1/agenda/conflicts', {
    body: { companyId: 'comp-1' },
    apiMethod: 'checkConflito',
  })
  assertEqual(res.success, false, 'jwt-origem-externa: success=false')
  assertEqual(fetchCalls, 0, 'jwt-origem-externa: nenhuma requisição disparada')
  const res2 = await api.listAgendamentos()
  assertEqual(res2.success, true, 'jwt-origem-externa: rota interna segue OK')
  assertEqual(fetchCalls, 1, 'jwt-origem-externa: apenas a rota interna chamou fetch')
}

/** Defeito 5: sucesso em resposta HTTP de erro (4xx/5xx com envelope falso). */
async function testErroHttpNuncaSucesso(): Promise<void> {
  for (const status of [400, 403, 409, 500, 502]) {
    let seen = false
    const deps = makeDeps(() => {
      seen = true
      return jsonResponse(status, {
        success: true,
        message: 'tudo certo (falso)',
        data: [FAKE_APPOINTMENT],
      })
    })
    const api = buildHttpAgendaApi(deps)
    const res = await api.listAgendamentos()
    assertEqual(res.success, false, `erro-http-${status}: success=false mesmo com envelope true`)
    assertEqual(seen, true, `erro-http-${status}: requisição capturada`)
  }
}

/** Defeito 6: conteúdo divergente do esperado POR MÉTODO (falha fechada). */
async function testConteudoDivergentePorMetodo(): Promise<void> {
  const deps = makeDeps(() =>
    // data=42 diverge do esperado por TODOS os métodos abaixo.
    jsonResponse(200, { success: true, message: 'ok', data: 42 }),
  )
  const api = buildHttpAgendaApi(deps)
  const resList = await api.listAgendamentos()
  assertEqual(resList.success, false, 'conteudo-divergente (listAgendamentos): data não é array')
  const resCreate = await api.createAgendamento(CREATE_PAYLOAD)
  assertEqual(
    resCreate.success,
    false,
    'conteudo-divergente (createAgendamento): data não é AgendamentoV1',
  )
  const resStatus = await api.updateStatus({ appointmentId: 'appt-1', action: 'complete' })
  assertEqual(resStatus.success, false, 'conteudo-divergente (updateStatus): data não é undefined')
  const resAvail = await api.getDisponibilidade(AVAILABILITY_PAYLOAD)
  assertEqual(
    resAvail.success,
    false,
    'conteudo-divergente (getDisponibilidade): data não é DisponibilidadeV1',
  )
  const resConflict = await api.checkConflito(CONFLICT_PAYLOAD)
  assertEqual(
    resConflict.success,
    false,
    'conteudo-divergente (checkConflito): data não é ConflitoV1[]',
  )
}

/** Defeito 7: exceção de getSessionToken → falha fechada (nunca propaga). */
async function testExcecaoGetSessionToken(): Promise<void> {
  let fetchCalls = 0
  const deps = makeDeps(() => {
    fetchCalls += 1
    return jsonResponse(200, { success: true, message: 'ok', data: [] })
  })
  const api = buildHttpAgendaApi({
    ...deps,
    getSessionToken: async () => {
      throw new Error('falha ao ler sessão')
    },
  })
  const res = await api.listAgendamentos()
  assertEqual(res.success, false, 'getsession-throw: success=false')
  assertEqual(fetchCalls, 0, 'getsession-throw: nenhuma requisição disparada')
  assertTruthy(res.message.length > 0, 'getsession-throw: mensagem de falha fechada')
}

/** Defeito 8: exceção de response.text() → falha fechada (nunca propaga). */
async function testExcecaoResponseText(): Promise<void> {
  const deps = makeDeps(
    () =>
      ({
        ok: true,
        status: 200,
        text: () => Promise.reject(new Error('stream interrompido')),
      }) as unknown as Response,
  )
  const api = buildHttpAgendaApi(deps)
  const res = await api.listAgendamentos()
  assertEqual(res.success, false, 'responsetext-throw: success=false')
  assertTruthy(res.message.length > 0, 'responsetext-throw: mensagem de falha fechada')
}

// ---------------------------------------------------------------------------
// Execução
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const cases: [string, () => Promise<void>][] = [
    ['envelope de sucesso', testEnvelopeSucesso],
    ['409 com conflito', testConflito409],
    ['resposta não-JSON', testRespostaNaoJson],
    ['rede caída', testRedeCaida],
    ['sessão ausente (fetch nunca chamado)', testSessaoAusente],
    ['GET omitindo filtros vazios', testGetOmitindoFiltrosVazios],
    ['envelope inválido', testEnvelopeInvalido],
    // Um caso por defeito da auditoria:
    ['sem header Idempotency-Key (chave só no JSON)', testSemHeaderIdempotencyKey],
    ['retry conservando a MESMA chave de idempotência', testRetryConservaMesmaChave],
    ['baseUrl inválida falha antes de qualquer requisição', testBaseUrlInvalida],
    ['JWT nunca enviado a origem externa', testJwtNuncaAOrigemExterna],
    ['erro HTTP nunca é sucesso (400/403/409/500/502)', testErroHttpNuncaSucesso],
    ['conteúdo divergente por método', testConteudoDivergentePorMetodo],
    ['exceção de getSessionToken → falha fechada', testExcecaoGetSessionToken],
    ['exceção de response.text() → falha fechada', testExcecaoResponseText],
  ]
  for (const [label, run] of cases) {
    try {
      await run()
    } catch (err) {
      failures.push(`caso "${label}": exceção — ${String(err)}`)
    }
  }
  console.log('\nHarness da agenda (respostas controladas, NÃO é integração real)')
  console.log(`Casos: ${cases.length} · asserts OK: ${passed} · falhas: ${failures.length}`)
  if (failures.length > 0) {
    for (const f of failures) console.error(`  ✗ ${f}`)
    throw new Error(`Harness da agenda: ${failures.length} falha(s) — ver logs acima`)
  }
  console.log('  ✓ Todos os casos passaram.')
}

declare const process: { exit?: (code?: number) => never } | undefined

main().catch((err: unknown) => {
  console.error(err)
  // Em execução por comando (npx tsx), termina com código de ERRO quando o
  // harness falha — para CI/scripts detectarem.
  if (typeof process !== 'undefined' && typeof process.exit === 'function') process.exit(1)
})
