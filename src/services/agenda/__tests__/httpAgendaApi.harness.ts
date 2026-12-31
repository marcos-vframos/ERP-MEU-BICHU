import { prepareBookingIntent } from '../bookingIntent'
/**
 * Harness de testes do adapter HTTP da agenda (CICLO 011 — reauditoria do
 * PR #5, comentário 7918885549).
 *
 * ⚠️ ESTE ARQUIVO NÃO FAZ INTEGRAÇÃO REAL. Valida o comportamento do
 * `HttpAgendaApiV1` com RESPOSTAS CONTROLADAS (fetch simulado), cobrindo os
 * casos base do CICLO 007, os oito defeitos do CICLO 009, as cinco
 * divergências da reauditoria do CICLO 010 e as SEIS divergências do
 * CICLO 011 (agrupadas em 4 correções pela reauditoria):
 * 1. `request` encapsulada no contrato — sem contorno da idempotência;
 * 2. método lógico derivado EXCLUSIVAMENTE da rota oficial (nunca parâmetro);
 * 3. chave de idempotência validada em toda criação antes de token/fetch;
 * 4. chave composta só por espaços rejeitada;
 * 5. UUID alinhado ao backend (incluindo UUID v7), comparação case-insensitive;
 * 6. disponibilidade com duração EXATA dos slots + quantidade, sequência e
 *    alinhamento a partir de opensAt.
 *
 * ▶ COMO EXECUTAR (comando exato, a partir da raiz do projeto):
 *
 *     npx tsx src/services/agenda/__tests__/run-agenda-tests.ts
 *
 *   (tsx roda o TS direto; o harness é TypeScript puro, sem vitest/jest —
 *   o projeto não tem suíte de testes ativa. O package.json é protegido:
 *   o comando vive aqui e em src/docs/PAINEL_EVOLUCAO.md, não como script npm.)
 *
 * ⚠️ NADA neste projeto pode afirmar "N/N aprovados" SEM execução real: fora
 * deste comando, o resultado honesto é "NÃO EXECUTADO NESTE AMBIENTE".
 */

import {
  AGENDA_API_INVALID_BASE_URL_MESSAGE,
  AGENDA_API_MISSING_IDEMPOTENCY_MESSAGE,
  AGENDA_API_SESSION_MESSAGE,
  buildHttpAgendaApi,
  withIdempotencyKey,
} from '../httpAgendaApi'
import { AGENDA_CONFLICT_MESSAGE } from '../agendaApi'
import type { HttpAgendaApiDeps } from '../httpAgendaApi'
import type { AgendamentoV1, ConflitoV1, CriarAgendamentoPayloadV1 } from '../types'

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

const UUID = {
  company: 'a1b2c3d4-0000-4a1b-8c2d-000000000001',
  unit: 'a1b2c3d4-0000-4a1b-8c2d-000000000002',
  tutor: 'a1b2c3d4-0000-4a1b-8c2d-000000000003',
  pet: 'a1b2c3d4-0000-4a1b-8c2d-000000000004',
  staff: 'a1b2c3d4-0000-4a1b-8c2d-000000000005',
  appt: 'a1b2c3d4-0000-4a1b-8c2d-000000000006',
}

/** Agendamento fixture com UUIDs e enums válidos (exigência da reauditoria). */
const FAKE_APPOINTMENT: AgendamentoV1 = {
  id: UUID.appt,
  companyId: UUID.company,
  unitId: UUID.unit,
  tutorId: UUID.tutor,
  tutorName: 'Tutor Fixture',
  tutorPhone: '11999990000',
  petId: UUID.pet,
  petName: 'Pet Fixture',
  service: 'consulta',
  serviceLabel: 'Consulta',
  staffId: UUID.staff,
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

/** Base HTTPS pública (produção) — a exigência padrão do adapter. */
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
  tutorId: UUID.tutor,
  petId: UUID.pet,
  service: 'consulta',
  staffId: UUID.staff,
  unitId: UUID.unit,
  date: '2026-12-21',
  timeSlot: '09:00',
  durationMinutes: 30,
  notes: '',
}

const CONFLICT_PAYLOAD = {
  companyId: UUID.company,
  unitId: UUID.unit,
  staffId: UUID.staff,
  date: '2026-12-21',
  timeSlot: '09:00',
  durationMinutes: 30,
}

const AVAILABILITY_PAYLOAD = {
  staffId: UUID.staff,
  unitId: UUID.unit,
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

/**
 * Item 8 da reauditoria: o 409 tem DOIS comportamentos distintos.
 * - Conflito VISÍVEL (ex.: checkConflito): 200 + success:true + ConflitoV1[].
 * - Conflito BLOQUEADO (ex.: create sobreposto): 409 SEM data.
 * E a colisão da chave idempotente é outra mensagem, sem confundir com
 * conflito de horário.
 */
async function testConflito409(): Promise<void> {
  // (a) checkConflito com conflito VISÍVEL → 200 com dados.
  let seenUrl = ''
  let seenMethod = ''
  const depsVisivel = makeDeps((url, init) => {
    seenUrl = url
    seenMethod = init?.method ?? ''
    const headers = headersOf(init)
    assertEqual(headers['content-type'], 'application/json', 'conflito-visivel: content-type')
    assertTruthy(
      String(headers['authorization']).startsWith('Bearer '),
      'conflito-visivel: Authorization Bearer',
    )
    const body = jsonBodyOf(init)
    assertEqual(body['staffId'], UUID.staff, 'conflito-visivel: payload tipado preservado')
    return jsonResponse(200, { success: true, message: 'conflito', data: [FAKE_CONFLICT] })
  })
  const apiVisivel = buildHttpAgendaApi(depsVisivel)
  const resVisivel = await apiVisivel.checkConflito(CONFLICT_PAYLOAD)
  assertEqual(seenMethod, 'POST', 'conflito-visivel: método POST')
  assertTruthy(seenUrl.endsWith('/v1/agenda/conflicts'), `conflito-visivel: URL (${seenUrl})`)
  assertEqual(resVisivel.success, true, 'conflito-visivel: success=TRUE (200 com dados)')
  assertEqual((resVisivel.data as ConflitoV1[]).length, 1, 'conflito-visivel: 1 ConflitoV1')
  assertEqual(
    (resVisivel.data as ConflitoV1[])[0].janela.inicioMin,
    540,
    'conflito-visivel: janela em minutos do servidor preservada',
  )

  // (b) createAgendamento com conflito BLOQUEADO → 409 SEM data.
  let seenCreateBody: Record<string, unknown> = {}
  const depsBloqueado = makeDeps((_url, init) => {
    seenCreateBody = jsonBodyOf(init)
    return jsonResponse(409, { success: false, message: AGENDA_CONFLICT_MESSAGE })
  })
  const apiBloqueado = buildHttpAgendaApi(depsBloqueado)
  const intent = withIdempotencyKey(CREATE_PAYLOAD)
  const resBloqueado = await apiBloqueado.createAgendamento(intent)
  assertTruthy(
    typeof seenCreateBody['idempotencyKey'] === 'string',
    'conflito-bloqueado: chave de idempotência no JSON',
  )
  assertEqual(resBloqueado.success, false, 'conflito-bloqueado: success=false (409)')
  assertEqual(resBloqueado.message, AGENDA_CONFLICT_MESSAGE, 'conflito-bloqueado: mensagem')
  assertEqual(resBloqueado.data, undefined, 'conflito-bloqueado: 409 SEM dados')

  // (c) 409 com mensagem de COLISÃO de chave idempotente — mensagem do
  // servidor preservada, sem virar "conflito de horário".
  const depsColisao = makeDeps(() =>
    jsonResponse(409, {
      success: false,
      message: 'Chave de idempotência já utilizada em outra reserva.',
    }),
  )
  const apiColisao = buildHttpAgendaApi(depsColisao)
  const resColisao = await apiColisao.createAgendamento({ ...intent, idempotencyKey: 'colisao-1' })
  assertEqual(resColisao.success, false, 'conflito-colisao: success=false')
  assertEqual(
    resColisao.message,
    'Chave de idempotência já utilizada em outra reserva.',
    'conflito-colisao: mensagem do servidor preservada (não é conflito de horário)',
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
  const res = await api.updateStatus({ appointmentId: UUID.appt, action: 'cancel' })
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
    companyId: UUID.company,
    unitId: UUID.unit,
    date: undefined,
    staffId: '',
  })
  assertTruthy(
    !seenUrl.includes('date=') && !seenUrl.includes('staffId='),
    `get-filtros: vazios omitidos na URL (${seenUrl})`,
  )
  assertTruthy(
    seenUrl.includes('unitId=unit-1') || seenUrl.includes(`unitId=${UUID.unit}`),
    `get-filtros: filtro presente (${seenUrl})`,
  )
}

async function testEnvelopeInvalido(): Promise<void> {
  const deps = makeDeps(() => jsonResponse(200, { foo: 'bar' }))
  const api = buildHttpAgendaApi(deps)
  const res = await api.listAgendamentos()
  assertEqual(res.success, false, 'envelope-invalido: falha fechada (sem success/message)')
}

// ---------------------------------------------------------------------------
// Casos CICLO 009 — um por defeito reproduzido pela auditoria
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
  // Intenção PREPARADA: a chave existe no JSON antes do adapter ser chamado.
  const intent = withIdempotencyKey(CREATE_PAYLOAD)
  const res = await api.createAgendamento(intent)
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
    body: { companyId: UUID.company },
  })
  assertEqual(res.success, false, 'jwt-origem-externa: success=false')
  assertEqual(fetchCalls, 0, 'jwt-origem-externa: nenhuma requisição disparada')
  // Falso positivo corrigido (item 9 da reauditoria): a chamada INTERNA
  // legítima usa JWT e o teste verifica que Authorization FOI enviado nela —
  // antes o testador acusava JWT em chamada legítima por contagem incorreta.
  let internJwt = ''
  const deps2 = makeDeps((_url, init) => {
    internJwt = headersOf(init)['authorization'] ?? ''
    fetchCalls += 1
    return jsonResponse(200, { success: true, message: 'ok', data: [] })
  })
  const api2 = buildHttpAgendaApi(deps2)
  const res2 = await api2.listAgendamentos()
  assertEqual(res2.success, true, 'jwt-origem-externa: rota interna segue OK')
  assertEqual(fetchCalls, 1, 'jwt-origem-externa: apenas a rota interna chamou fetch')
  assertTruthy(
    internJwt.startsWith('Bearer fake-jwt-token'),
    'jwt-origem-externa: chamada interna legítima USA o JWT (sem falso positivo)',
  )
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
  const intent = withIdempotencyKey(CREATE_PAYLOAD)
  const resCreate = await api.createAgendamento(intent)
  assertEqual(
    resCreate.success,
    false,
    'conteudo-divergente (createAgendamento): data não é AgendamentoV1',
  )
  const resStatus = await api.updateStatus({ appointmentId: UUID.appt, action: 'complete' })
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
// Casos NOVOS — CICLO 010 (reauditoria, comentário 7916232247)
// ---------------------------------------------------------------------------

/**
 * Divergência 1: criar reserva SEM idempotencyKey é rejeitado ANTES de
 * qualquer requisição (nenhum token lido, nenhum fetch disparado).
 */
async function testRejeitaReservaSemChave(): Promise<void> {
  let fetchCalls = 0
  let tokenReads = 0
  const deps = makeDeps(() => {
    fetchCalls += 1
    return jsonResponse(200, { success: true, message: 'ok', data: FAKE_APPOINTMENT })
  })
  const api = buildHttpAgendaApi({
    ...deps,
    getSessionToken: async () => {
      tokenReads += 1
      return 'fake-jwt-token'
    },
  })
  // (a) chave ausente
  const { idempotencyKey: _omitted, ...semChave } = CREATE_PAYLOAD
  const resSem = await api.createAgendamento(semChave)
  assertEqual(resSem.success, false, 'sem-chave (ausente): success=false')
  assertEqual(
    resSem.message,
    AGENDA_API_MISSING_IDEMPOTENCY_MESSAGE,
    'sem-chave (ausente): mensagem específica',
  )
  // (b) chave vazia
  const resVazia = await api.createAgendamento({ ...CREATE_PAYLOAD, idempotencyKey: '' })
  assertEqual(resVazia.success, false, 'sem-chave (vazia): success=false')
  // (c) chave não-string
  const resNaoString = await api.createAgendamento({
    ...CREATE_PAYLOAD,
    idempotencyKey: 12345 as unknown as string,
  })
  assertEqual(resNaoString.success, false, 'sem-chave (não-string): success=false')
  // (d) chave maior que 200 caracteres
  const resLonga = await api.createAgendamento({
    ...CREATE_PAYLOAD,
    idempotencyKey: 'k'.repeat(201),
  })
  assertEqual(resLonga.success, false, 'sem-chave (>200): success=false')
  // Nenhuma requisição e nenhuma leitura de token em nenhum dos casos.
  assertEqual(fetchCalls, 0, 'sem-chave: fetch NUNCA chamado')
  assertEqual(tokenReads, 0, 'sem-chave: token NUNCA lido')
}

/**
 * Divergência 1 (continuação): DUAS intenções distintas geram chaves
 * DISTINTAS (cada reserva tem a sua própria chave).
 */
async function testDuasIntentoesChavesDistintas(): Promise<void> {
  const seenKeys: (string | undefined)[] = []
  const deps = makeDeps((_url, init) => {
    seenKeys.push(jsonBodyOf(init)['idempotencyKey'] as string | undefined)
    return jsonResponse(200, { success: true, message: 'ok', data: FAKE_APPOINTMENT })
  })
  const api = buildHttpAgendaApi(deps)
  const intentA = withIdempotencyKey(CREATE_PAYLOAD)
  const intentB = withIdempotencyKey(CREATE_PAYLOAD)
  await api.createAgendamento(intentA)
  await api.createAgendamento(intentB)
  assertEqual(seenKeys.length, 2, 'duas-intencoes: duas chamadas capturadas')
  assertTruthy(
    typeof seenKeys[0] === 'string' && seenKeys[0].length > 0,
    'duas-intencoes: chave da intenção A presente',
  )
  assertTruthy(
    typeof seenKeys[1] === 'string' && seenKeys[1].length > 0,
    'duas-intencoes: chave da intenção B presente',
  )
  assertTruthy(
    seenKeys[0] !== seenKeys[1],
    'duas-intencoes: chaves DISTINTAS para intenções distintas',
  )
}

/**
 * Divergência 2: HTTPS obrigatório; HTTP aceito SOMENTE em laboratório
 * loopback (localhost / 127.0.0.0/8 / ::1). Credenciais, query e hash na
 * baseUrl também são rejeitados, ANTES de qualquer requisição.
 */
async function testHttpsObrigatorioLoopback(): Promise<void> {
  let fetchCalls = 0
  const base = makeDeps(() => {
    fetchCalls += 1
    return jsonResponse(200, { success: true, message: 'ok', data: [] })
  })
  const casos: [string, string][] = [
    ['http público rejeitado', 'http://homolog.example.invalid'],
    ['ftp rejeitado', 'ftp://homolog.example.invalid'],
    ['com credenciais rejeitado', 'https://user:senha@homolog.example.invalid'],
    ['com query rejeitado', 'https://homolog.example.invalid?x=1'],
    ['com hash rejeitado', 'https://homolog.example.invalid#frag'],
    ['sem host rejeitado', 'https://'],
  ]
  for (const [label, baseUrl] of casos) {
    const api = buildHttpAgendaApi({ ...base, baseUrl })
    const res = await api.listAgendamentos()
    assertEqual(res.success, false, `https-obrigatorio (${label}): success=false`)
    assertEqual(
      res.message,
      AGENDA_API_INVALID_BASE_URL_MESSAGE,
      `https-obrigatorio (${label}): mensagem`,
    )
  }
  // HTTP SÓ em loopback: localhost, 127.0.0.1 e ::1 são aceitos (laboratório).
  for (const okUrl of ['http://localhost:3000', 'http://127.0.0.1:8080', 'http://[::1]:3000']) {
    const api = buildHttpAgendaApi({ ...base, baseUrl: okUrl })
    const res = await api.listAgendamentos()
    assertEqual(res.success, true, `https-obrigatorio (loopback aceito ${okUrl}): success=true`)
  }
  assertEqual(fetchCalls, 3, 'https-obrigatorio: fetch só nas 3 urls de loopback aceitas')
}

/**
 * Divergência 3: `request` SÓ aceita as CINCO rotas oficiais (método +
 * caminho exatos) na origem da baseUrl; caminho arbitrário — mesmo na mesma
 * origem — é bloqueado sem fetch e sem JWT. Redirecionamento é bloqueado
 * (redirect: 'error' enviado ao fetch).
 */
async function testRotasOficiaisEredirect(): Promise<void> {
  let fetchCalls = 0
  let seenRedirect = ''
  // O mock responde POR ROTA com o conteúdo do método lógico dela — a
  // validação de conteúdo é POR MÉTODO (CICLO 011): um único `data: []`
  // uniforme falharia em create (exige AgendamentoV1), status (exige data
  // ausente) e availability (exige DisponibilidadeV1 coerente com a janela).
  const api = buildHttpAgendaApi({
    baseUrl: BASE_URL,
    getSessionToken: async () => 'fake-jwt-token',
    fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
      seenRedirect = String(init?.redirect ?? 'default')
      fetchCalls += 1
      const u = String(url)
      if (u.endsWith('/v1/agenda/appointments/status')) {
        return jsonResponse(200, { success: true, message: 'ok' })
      }
      if (u.endsWith('/v1/agenda/appointments')) {
        return jsonResponse(200, {
          success: true,
          message: 'ok',
          data: init?.method === 'POST' ? FAKE_APPOINTMENT : [FAKE_APPOINTMENT],
        })
      }
      if (u.endsWith('/v1/agenda/availability')) {
        // Grade COMPLETA da janela curta enviada pelo teste (09:00–09:30,
        // duração 30 → exatamente 1 slot alinhado a opensAt).
        return jsonResponse(200, {
          success: true,
          message: 'ok',
          data: {
            staffId: UUID.staff,
            unitId: UUID.unit,
            date: '2026-12-21',
            slots: [
              {
                date: '2026-12-21',
                startTime: '09:00',
                durationMinutes: 30,
                staffId: UUID.staff,
                unitId: UUID.unit,
                status: 'livre',
              },
            ],
          },
        })
      }
      // conflicts: ConflitoV1[] (lista vazia é válida para a rota).
      return jsonResponse(200, { success: true, message: 'ok', data: [FAKE_CONFLICT] })
    }) as unknown as typeof fetch,
  })
  // Rotas NÃO oficiais (mesma origem, caminhos arbitrários) → bloqueadas.
  const rotasBloqueadas: ['GET' | 'POST', string][] = [
    ['GET', '/v1/agenda/other'],
    ['POST', '/v1/agenda/appointments/extra'],
    ['POST', '/v1/agenda/appointments/../users'],
    ['GET', '/v1/agenda/appointments/status'],
    ['POST', '/v1/other/endpoint'],
  ]
  for (const [method, path] of rotasBloqueadas) {
    const res = await api.request(method, path, { body: { x: 1 } })
    assertEqual(res.success, false, `rotas-oficiais (${method} ${path}): success=false`)
  }
  // GET na rota status (método errado para o caminho) também é bloqueado.
  assertEqual(fetchCalls, 0, 'rotas-oficiais: nenhuma requisição às rotas não oficiais')
  // As CINCO rotas oficiais passam.
  const resList = await api.request('GET', '/v1/agenda/appointments')
  assertEqual(resList.success, true, 'rotas-oficiais (GET appointments): OK')
  const resCreate = await api.request('POST', '/v1/agenda/appointments', {
    body: withIdempotencyKey(CREATE_PAYLOAD),
  })
  assertEqual(resCreate.success, true, 'rotas-oficiais (POST appointments): OK')
  const resStatus = await api.request('POST', '/v1/agenda/appointments/status', {
    body: { appointmentId: UUID.appt, action: 'cancel' },
  })
  assertEqual(resStatus.success, true, 'rotas-oficiais (POST status): OK')
  const resAvail = await api.request('POST', '/v1/agenda/availability', {
    // Janela curta (09:00–09:30, duração 30): o mock responde exatamente 1 slot
    // — a grade COMPLETA esperada para essa janela (coerência por solicitação).
    body: { ...AVAILABILITY_PAYLOAD, opensAt: '09:00', closesAt: '09:30' },
  })
  assertEqual(resAvail.success, true, 'rotas-oficiais (POST availability): OK')
  const resConf = await api.request('POST', '/v1/agenda/conflicts', { body: CONFLICT_PAYLOAD })
  assertEqual(resConf.success, true, 'rotas-oficiais (POST conflicts): OK')
  assertEqual(fetchCalls, 5, 'rotas-oficiais: exatamente 5 requisições às rotas oficiais')
  assertEqual(seenRedirect, 'error', 'rotas-oficiais: fetch chamado com redirect: "error"')
}

/**
 * Divergência 4: validadores profundos — data inexistente, hora inválida,
 * status/service inventados, duração não inteira/negativa, preço negativo e
 * ID fora do formato UUID são rejeitados (falha fechada por método).
 */
async function testValidadoresProfundos(): Promise<void> {
  // Cada caso recebe a SUA variação inválida do agendamento fixture: uma vez
  // por caso, o fetch simulado devolve { ...FAKE_APPOINTMENT, ...patch } e o
  // adapter deve fechar em falha (validação profunda de AgendamentoV1).
  const invalidos: [string, Partial<AgendamentoV1>][] = [
    ['data inexistente (30/02)', { date: '2026-02-30' }],
    ['data fora do formato', { date: '21/12/2026' }],
    ['hora inválida (24:00)', { timeSlot: '24:00' }],
    ['hora inválida (09:60)', { timeSlot: '09:60' }],
    ['status inventado', { status: 'pending' as unknown as AgendamentoV1['status'] }],
    ['service inventado', { service: 'vacina' as unknown as AgendamentoV1['service'] }],
    ['duração negativa', { durationMinutes: -30 }],
    ['duração fracionada', { durationMinutes: 30.5 }],
    ['preço negativo', { price: -10 }],
    ['id fora do formato UUID', { id: 'appt-1' }],
    ['companyId não UUID', { companyId: 'comp-1' }],
    ['staffId não UUID', { staffId: 'staff-1' }],
  ]
  for (const [label, patch] of invalidos) {
    // A resposta mockada é a variação INVÁLIDA daquele caso — o adapter deve
    // rejeitar exatamente o campo divergente (validação profunda por campo).
    const deps = makeDeps(() =>
      jsonResponse(200, {
        success: true,
        message: 'ok',
        data: { ...FAKE_APPOINTMENT, ...patch },
      }),
    )
    const api = buildHttpAgendaApi(deps)
    const res = await api.createAgendamento(withIdempotencyKey(CREATE_PAYLOAD))
    assertEqual(res.success, false, `validador-profundo (${label}): falha fechada`)
  }
  // E o fixture VÁLIDO passa na createAgendamento.
  const okDeps = makeDeps(() =>
    jsonResponse(200, { success: true, message: 'ok', data: FAKE_APPOINTMENT }),
  )
  const okApi = buildHttpAgendaApi(okDeps)
  const resOk = await okApi.createAgendamento(withIdempotencyKey(CREATE_PAYLOAD))
  assertEqual(resOk.success, true, 'validador-profundo (fixture válido): success=true')
}

/**
 * Divergência 5: coerência da disponibilidade com os parâmetros solicitados —
 * staffId/unitId/date divergentes, slot fora da janela opensAt–closesAt,
 * slots sobrepostos e duração inválida são rejeitados.
 */
async function testCoerenciaDisponibilidade(): Promise<void> {
  const slotLivre = (start: string): Record<string, unknown> => ({
    date: '2026-12-21',
    startTime: start,
    durationMinutes: 30,
    staffId: UUID.staff,
    unitId: UUID.unit,
    status: 'livre',
  })
  const disponivel = (slots: unknown[]): Record<string, unknown> => ({
    staffId: UUID.staff,
    unitId: UUID.unit,
    date: '2026-12-21',
    slots,
  })
  const casosInvalidos: [string, unknown][] = [
    ['staffId divergente', { ...disponivel([slotLivre('09:00')]), staffId: 'outro' }],
    ['unitId divergente', { ...disponivel([slotLivre('09:00')]), unitId: 'outro' }],
    ['date divergente', { ...disponivel([slotLivre('09:00')]), date: '2026-12-22' }],
    ['slot fora da janela (antes de abrir)', disponivel([{ ...slotLivre('07:30') }])],
    ['slot fora da janela (após fechar)', disponivel([{ ...slotLivre('17:45') }])],
    ['slots sobrepostos', disponivel([slotLivre('09:00'), { ...slotLivre('09:15') }])],
    ['slot com duração negativa', disponivel([{ ...slotLivre('09:00'), durationMinutes: -30 }])],
    ['slot com staffId divergente', disponivel([{ ...slotLivre('09:00'), staffId: 'outro' }])],
    ['slot com date divergente', disponivel([{ ...slotLivre('09:00'), date: '2026-12-22' }])],
  ]
  for (const [label, data] of casosInvalidos) {
    const deps = makeDeps(() => jsonResponse(200, { success: true, message: 'ok', data }))
    const api = buildHttpAgendaApi(deps)
    const res = await api.getDisponibilidade(AVAILABILITY_PAYLOAD)
    assertEqual(res.success, false, `coerencia-disponibilidade (${label}): falha fechada`)
  }
  // Casos VÁLIDOS passam: grade COMPLETA da janela 09:00–10:00 — 2 slots de
  // 30 min (CICLO 011: quantidade/sequência/alinhamento valem também aqui).
  const payloadCurto = { ...AVAILABILITY_PAYLOAD, opensAt: '09:00', closesAt: '10:00' }
  const depsOk = makeDeps(() =>
    jsonResponse(200, {
      success: true,
      message: 'ok',
      data: disponivel([slotLivre('09:00'), slotLivre('09:30')]),
    }),
  )
  const apiOk = buildHttpAgendaApi(depsOk)
  const resOk = await apiOk.getDisponibilidade(payloadCurto)
  assertEqual(resOk.success, true, 'coerencia-disponibilidade (slots válidos): success=true')
}

// ---------------------------------------------------------------------------
// Casos NOVOS — CICLO 011 (reauditoria, comentário 7918885549)
// ---------------------------------------------------------------------------

/**
 * Divergência 1 (correção 1): `request` SÓ existe ENCAPSULADA no contrato — o
 * chamador nunca informa o método lógico (ele é derivado da rota oficial) e a
 * criação via `request()` direto NÃO contorna a exigência de idempotência.
 */
async function testRequestEncapsuladaSemContorno(): Promise<void> {
  let fetchCalls = 0
  let tokenReads = 0
  const deps = makeDeps(() => {
    fetchCalls += 1
    return jsonResponse(200, { success: true, message: 'ok', data: FAKE_APPOINTMENT })
  })
  const api = buildHttpAgendaApi({
    ...deps,
    getSessionToken: async () => {
      tokenReads += 1
      return 'fake-jwt-token'
    },
  })
  // (a) POST de criação por request() direto, SEM chave → falha ANTES de
  // token/fetch (o contorno pela request() não existe mais).
  const { idempotencyKey: _omitted, ...semChave } = CREATE_PAYLOAD
  const resSemChave = await api.request('POST', '/v1/agenda/appointments', {
    body: semChave,
  })
  assertEqual(resSemChave.success, false, 'request-encapsulada (POST sem chave): success=false')
  assertEqual(
    resSemChave.message,
    AGENDA_API_MISSING_IDEMPOTENCY_MESSAGE,
    'request-encapsulada (POST sem chave): mensagem específica',
  )
  // (b) a MESMA via COM chave válida passa (a request interna continua servindo
  // os cinco métodos oficiais).
  const resComChave = await api.request('POST', '/v1/agenda/appointments', {
    body: withIdempotencyKey(CREATE_PAYLOAD),
  })
  assertEqual(resComChave.success, true, 'request-encapsulada (POST com chave): success=true')
  // (c) nenhum contorno: o POST sem chave NÃO leu token NEM chamou fetch.
  assertEqual(fetchCalls, 1, 'request-encapsulada: apenas o POST com chave chamou fetch')
  assertEqual(tokenReads, 1, 'request-encapsulada: token lido apenas no POST com chave')
}

/**
 * Divergência 2 (correção 1): método lógico DEDUZIDO da rota oficial — o
 * conteúdo de cada rota é validado pelo método correspondente (antes, todas as
 * rotas recebiam data:[] e validavam contra o validador errado).
 */
async function testMetodoDerivadoDaRota(): Promise<void> {
  const deps = makeDeps((url) => {
    // Cada rota recebe a resposta CORRETA do seu método lógico.
    if (url.endsWith('/v1/agenda/appointments')) {
      return jsonResponse(200, { success: true, message: 'ok', data: FAKE_APPOINTMENT })
    }
    if (url.endsWith('/v1/agenda/appointments/status')) {
      return jsonResponse(200, { success: true, message: 'ok' })
    }
    if (url.endsWith('/v1/agenda/availability')) {
      return jsonResponse(200, {
        success: true,
        message: 'ok',
        data: {
          staffId: UUID.staff,
          unitId: UUID.unit,
          date: '2026-12-21',
          slots: [
            {
              date: '2026-12-21',
              startTime: '09:00',
              durationMinutes: 30,
              staffId: UUID.staff,
              unitId: UUID.unit,
              status: 'livre',
            },
          ],
        },
      })
    }
    return jsonResponse(200, { success: true, message: 'ok', data: [FAKE_CONFLICT] })
  })
  const api = buildHttpAgendaApi(deps)
  const resCreate = await api.request('POST', '/v1/agenda/appointments', {
    body: withIdempotencyKey(CREATE_PAYLOAD),
  })
  assertEqual(resCreate.success, true, 'metodo-derivado (createAgendamento): AgendamentoV1 aceito')
  const resStatus = await api.request('POST', '/v1/agenda/appointments/status', {
    body: { appointmentId: UUID.appt, action: 'complete' },
  })
  assertEqual(resStatus.success, true, 'metodo-derivado (updateStatus): data ausente aceito')
  const resAvail = await api.request('POST', '/v1/agenda/availability', {
    // Janela curta: 09:00–09:30 com duração 30 → exatamente 1 slot esperado.
    body: { ...AVAILABILITY_PAYLOAD, opensAt: '09:00', closesAt: '09:30' },
  })
  assertEqual(resAvail.success, true, 'metodo-derivado (getDisponibilidade): DisponibilidadeV1')
  const resConf = await api.request('POST', '/v1/agenda/conflicts', { body: CONFLICT_PAYLOAD })
  assertEqual(resConf.success, true, 'metodo-derivado (checkConflito): ConflitoV1[] aceito')
  // E o conteúdo ERRADO para a rota é rejeitado (validação pelo método da
  // rota, não pelo que o chamador pediu): create com data=[] → falha fechada.
  const depsErrado = makeDeps(() => jsonResponse(200, { success: true, message: 'ok', data: [] }))
  const apiErrado = buildHttpAgendaApi(depsErrado)
  const resErrado = await apiErrado.request('POST', '/v1/agenda/appointments', {
    body: withIdempotencyKey(CREATE_PAYLOAD),
  })
  assertEqual(resErrado.success, false, 'metodo-derivado (create com data=[]): falha fechada')
}

/**
 * Divergência 3 (correção 2): UUID alinhado ao backend — UUID v7 VÁLIDO é
 * aceito e a comparação de UUIDs é CASE-INSENSITIVE (solicitação uppercase
 * com resposta lowercase — e vice-versa — não pode falhar no cliente).
 */
async function testUuidV7ECaseInsensitive(): Promise<void> {
  const UUID_V7 = '0193d9f7-8c1a-7c2e-9b4d-3f2a1e0d9c8b'
  const uuidV7Upper = UUID_V7.toUpperCase()
  // Agendamento com IDs em UUID v7 passa na validação profunda.
  const apptV7: AgendamentoV1 = {
    ...FAKE_APPOINTMENT,
    id: UUID_V7,
    companyId: uuidV7Upper,
    unitId: UUID_V7,
    tutorId: UUID_V7,
    petId: UUID_V7,
    staffId: UUID_V7,
  }
  const deps = makeDeps(() => jsonResponse(200, { success: true, message: 'ok', data: [apptV7] }))
  const api = buildHttpAgendaApi(deps)
  const res = await api.listAgendamentos()
  assertEqual(res.success, true, 'uuid-v7: agendamento com UUID v7 aceito')
  // Cadastros demonstrativos persistidos usam UUID canônico sem versão/variante RFC.
  const seededUnit = '38cd898f-28e6-a889-6b7a-eb4be8570d55'
  const seededAppointment = { ...FAKE_APPOINTMENT, id: seededUnit, unitId: seededUnit }
  const seededApi = buildHttpAgendaApi(
    makeDeps(() => jsonResponse(200, { success: true, message: 'ok', data: [seededAppointment] })),
  )
  const seeded = await seededApi.listAgendamentos({ unitId: seededUnit })
  assertEqual(
    seeded.data,
    [seededAppointment],
    'UUID canônico persistido passa no filtro e na resposta',
  )
  // Disponibilidade: solicitação com UUID v7 UPPERCASE, resposta lowercase —
  // a coerência compara SEM distinção de caixa.
  const payloadUpper = {
    ...AVAILABILITY_PAYLOAD,
    staffId: UUID_V7.toUpperCase(),
    unitId: UUID_V7.toUpperCase(),
    // Janela curta (09:00–09:30): a resposta de 1 slot é a grade COMPLETA.
    opensAt: '09:00',
    closesAt: '09:30',
  }
  const disponivel = {
    staffId: UUID_V7.toLowerCase(),
    unitId: UUID_V7.toLowerCase(),
    date: '2026-12-21',
    slots: [
      {
        date: '2026-12-21',
        startTime: '09:00',
        durationMinutes: 30,
        staffId: UUID_V7.toLowerCase(),
        unitId: UUID_V7.toLowerCase(),
        status: 'livre' as const,
      },
    ],
  }
  const depsDisp = makeDeps(() =>
    jsonResponse(200, { success: true, message: 'ok', data: disponivel }),
  )
  const apiDisp = buildHttpAgendaApi(depsDisp)
  const resDisp = await apiDisp.getDisponibilidade(payloadUpper)
  assertEqual(
    resDisp.success,
    true,
    'uuid-v7: solicitação uppercase + resposta lowercase aceitas (case-insensitive)',
  )
  // E UUID de formato INVÁLIDO continua rejeitado.
  const resInvalido = await buildHttpAgendaApi(
    makeDeps(() =>
      jsonResponse(200, {
        success: true,
        message: 'ok',
        data: { ...disponivel, staffId: 'não-é-uuid' },
      }),
    ),
  ).getDisponibilidade(payloadUpper)
  assertEqual(resInvalido.success, false, 'uuid-v7: formato inválido continua rejeitado')
}

/**
 * Divergência 4 (correção 3): chave de idempotência composta SOMENTE por
 * espaços é rejeitada ANTES de token/fetch (o backend responde 400).
 */
async function testChaveSoEspacos(): Promise<void> {
  let fetchCalls = 0
  let tokenReads = 0
  const deps = makeDeps(() => {
    fetchCalls += 1
    return jsonResponse(200, { success: true, message: 'ok', data: FAKE_APPOINTMENT })
  })
  const api = buildHttpAgendaApi({
    ...deps,
    getSessionToken: async () => {
      tokenReads += 1
      return 'fake-jwt-token'
    },
  })
  // (a) createAgendamento com chave só de espaços → falha fechada.
  const resSuperficie = await api.createAgendamento({
    ...CREATE_PAYLOAD,
    idempotencyKey: '   ',
  })
  assertEqual(resSuperficie.success, false, 'chave-so-espacos (createAgendamento): success=false')
  assertEqual(
    resSuperficie.message,
    AGENDA_API_MISSING_IDEMPOTENCY_MESSAGE,
    'chave-so-espacos (createAgendamento): mensagem específica',
  )
  // (b) e também via request() direto — sem contorno pela superfície.
  const resDireto = await api.request('POST', '/v1/agenda/appointments', {
    body: { ...CREATE_PAYLOAD, idempotencyKey: '   ' },
  })
  assertEqual(resDireto.success, false, 'chave-so-espacos (request direta): success=false')
  // (c) tabs/newlines também são só espaços em branco.
  const resTabs = await api.createAgendamento({
    ...CREATE_PAYLOAD,
    idempotencyKey: ' \t\n ',
  })
  assertEqual(resTabs.success, false, 'chave-so-espacos (tab/newline): success=false')
  // Nenhuma requisição e nenhuma leitura de token em nenhum dos casos.
  assertEqual(fetchCalls, 0, 'chave-so-espacos: fetch NUNCA chamado')
  assertEqual(tokenReads, 0, 'chave-so-espacos: token NUNCA lido')
}

/**
 * Divergência 5 (correção 4): a disponibilidade tem EXATAMENTE a duração
 * solicitada por slot, com a QUANTIDADE esperada (floor((close-open)/duração)),
 *    ALINHADA a opensAt e em SEQUÊNCIA sem lacunas — slots faltantes, desalinhados
 *    ou com duração divergente são rejeitados.
 */
async function testSlotsQuantidadeSequenciaAlinhamento(): Promise<void> {
  const slot = (start: string): Record<string, unknown> => ({
    date: '2026-12-21',
    startTime: start,
    durationMinutes: 60,
    staffId: UUID.staff,
    unitId: UUID.unit,
    status: 'livre',
  })
  const disponivel = (slots: unknown[]): Record<string, unknown> => ({
    staffId: UUID.staff,
    unitId: UUID.unit,
    date: '2026-12-21',
    slots,
  })
  // Pedido: 08:00–18:00 com duração 60 → 10 slots, começando em 08:00.
  const payload60 = { ...AVAILABILITY_PAYLOAD, durationMinutes: 60 }
  const casosInvalidos: [string, unknown][] = [
    // Duração divergente da solicitada (30 perante pedido 60).
    [
      'duração divergente (30 perante pedido 60)',
      disponivel([{ ...slot('08:00'), durationMinutes: 30 }]),
    ],
    // Slots FALTANTES: só 5 dos 10 esperados.
    [
      'quantidade menor (5 de 10)',
      disponivel(['08:00', '09:00', '10:00', '11:00', '12:00'].map(slot)),
    ],
    // Slot DESALINHADO: começa às 08:30, não em opensAt + múltiplos de 60.
    [
      'desalinhado de opensAt (08:30)',
      disponivel(
        [
          '08:30',
          '09:30',
          '10:30',
          '11:30',
          '12:30',
          '13:30',
          '14:30',
          '15:30',
          '16:30',
          '17:30',
        ].map(slot),
      ),
    ],
    // LACUNA na sequência: pula um slot no meio.
    [
      'lacuna na sequência (pula 12:00)',
      disponivel(
        [
          '08:00',
          '09:00',
          '10:00',
          '11:00',
          '13:00',
          '14:00',
          '15:00',
          '16:00',
          '17:00',
          '18:00',
        ].map(slot),
      ),
    ],
    // SEQUÊNCIA com sobreposição (dois slots iniciando antes do fim do
    // anterior, com duração menor que o passo).
    [
      'sobreposição na sequência',
      disponivel([slot('08:00'), { ...slot('08:30'), durationMinutes: 60 }]),
    ],
    // Último slot passa do fechamento (18:00 + 60 > 18:00).
    [
      'slot além do fechamento',
      disponivel(
        [
          '08:00',
          '09:00',
          '10:00',
          '11:00',
          '12:00',
          '13:00',
          '14:00',
          '15:00',
          '16:00',
          '17:00',
          '18:00',
        ].map(slot),
      ),
    ],
  ]
  for (const [label, data] of casosInvalidos) {
    const deps = makeDeps(() => jsonResponse(200, { success: true, message: 'ok', data }))
    const api = buildHttpAgendaApi(deps)
    const res = await api.getDisponibilidade(payload60)
    assertEqual(res.success, false, `slots-exatos (${label}): falha fechada`)
  }
  // Casos VÁLIDOS:
  const depsOk = makeDeps(() =>
    jsonResponse(200, {
      success: true,
      message: 'ok',
      data: disponivel(
        [
          '08:00',
          '09:00',
          '10:00',
          '11:00',
          '12:00',
          '13:00',
          '14:00',
          '15:00',
          '16:00',
          '17:00',
        ].map(slot),
      ),
    }),
  )
  const apiOk = buildHttpAgendaApi(depsOk)
  const resOk = await apiOk.getDisponibilidade(payload60)
  assertEqual(resOk.success, true, 'slots-exatos (10 slots alinhados): success=true')
  // Zero slots: janela menor que a duração → quantidade esperada = 0 é válida.
  const depsZero = makeDeps(() =>
    jsonResponse(200, { success: true, message: 'ok', data: disponivel([]) }),
  )
  const apiZero = buildHttpAgendaApi(depsZero)
  const resZero = await apiZero.getDisponibilidade({
    ...payload60,
    // Janela de 600 min é MENOR que a duração pedida (660) → 0 slots esperados.
    durationMinutes: 660,
  })
  assertEqual(resZero.success, true, 'slots-exatos (zero slots, janela menor): success=true')
}

async function testPrefixoEdgeReal(): Promise<void> {
  const base = 'https://eddsdxfoassauccpzbie.supabase.co/functions/v1/erp-agenda'
  const seen: string[] = []
  let tokenReads = 0
  const api = buildHttpAgendaApi({
    baseUrl: base,
    getSessionToken: async () => {
      tokenReads++
      return 'fake-jwt-token'
    },
    fetchImpl: (async (url: string | URL | Request) => {
      seen.push(String(url))
      return jsonResponse(200, { success: true, message: 'ok', data: [] })
    }) as typeof fetch,
  })
  await api.listAgendamentos({ companyId: UUID.company })
  assertEqual(
    seen[0],
    base + '/v1/agenda/appointments?companyId=' + UUID.company,
    'prefixo Edge preservado',
  )
  for (const path of [
    '/v1/agenda/appointments#x',
    '/v1/agenda/appointments/../appointments',
    'https://evil.invalid/v1/agenda/appointments',
    '//evil.invalid/v1/agenda/appointments',
    '/v1/agenda/appointments?unknown=1',
  ]) {
    assertEqual(
      (await api.request('GET', path)).success,
      false,
      'prefixo: caminho inválido bloqueado',
    )
  }
  assertEqual(tokenReads, 1, 'prefixo: JWT não lido em destinos inválidos')
  assertEqual(seen.length, 1, 'prefixo: apenas uma chamada legítima')
}

async function testIntencaoFormulario(): Promise<void> {
  const first = prepareBookingIntent(CREATE_PAYLOAD, null)
  const retry = prepareBookingIntent({ ...CREATE_PAYLOAD }, first)
  assertEqual(
    first.payload.idempotencyKey,
    retry.payload.idempotencyKey,
    'retry formulário conserva chave',
  )
  const changed = prepareBookingIntent(
    { ...CREATE_PAYLOAD, durationMinutes: CREATE_PAYLOAD.durationMinutes + 60 },
    retry,
  )
  assertEqual(
    first.payload.idempotencyKey === changed.payload.idempotencyKey,
    false,
    'alteração deliberada cria nova intenção',
  )
}

// ---------------------------------------------------------------------------
// Execução
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const cases: [string, () => Promise<void>][] = [
    ['prefixo da Edge Function e bloqueio de rotas', testPrefixoEdgeReal],
    ['intenção idempotente do formulário', testIntencaoFormulario],
    ['envelope de sucesso', testEnvelopeSucesso],
    ['409: conflito visível (200) vs bloqueado (409) vs colisão de chave', testConflito409],
    ['resposta não-JSON', testRespostaNaoJson],
    ['rede caída', testRedeCaida],
    ['sessão ausente (fetch nunca chamado)', testSessaoAusente],
    ['GET omitindo filtros vazios', testGetOmitindoFiltrosVazios],
    ['envelope inválido', testEnvelopeInvalido],
    // CICLO 009 — um caso por defeito da auditoria:
    ['sem header Idempotency-Key (chave só no JSON)', testSemHeaderIdempotencyKey],
    ['retry conservando a MESMA chave de idempotência', testRetryConservaMesmaChave],
    ['baseUrl inválida falha antes de qualquer requisição', testBaseUrlInvalida],
    ['JWT nunca enviado a origem externa (e JWT SIM na rota interna)', testJwtNuncaAOrigemExterna],
    ['erro HTTP nunca é sucesso (400/403/409/500/502)', testErroHttpNuncaSucesso],
    ['conteúdo divergente por método', testConteudoDivergentePorMetodo],
    ['exceção de getSessionToken → falha fechada', testExcecaoGetSessionToken],
    ['exceção de response.text() → falha fechada', testExcecaoResponseText],
    // CICLO 010 — um caso por divergência da reauditoria:
    [
      'reserva sem idempotencyKey rejeitada ANTES de qualquer requisição',
      testRejeitaReservaSemChave,
    ],
    ['duas intenções distintas geram chaves distintas', testDuasIntentoesChavesDistintas],
    ['HTTPS obrigatório, HTTP só em loopback', testHttpsObrigatorioLoopback],
    ['cinco rotas oficiais + redirect error', testRotasOficiaisEredirect],
    ['validadores profundos (UUID, data, hora, enum, duração, preço)', testValidadoresProfundos],
    ['coerência da disponibilidade com os parâmetros solicitados', testCoerenciaDisponibilidade],
    // CICLO 011 — um caso por divergência da reauditoria (comentário 7918885549):
    ['request encapsulada sem contorno da idempotência', testRequestEncapsuladaSemContorno],
    ['método lógico derivado da rota oficial', testMetodoDerivadoDaRota],
    ['UUID v7 + comparação case-insensitive', testUuidV7ECaseInsensitive],
    ['chave só de espaços rejeitada antes de token/fetch', testChaveSoEspacos],
    [
      'slots com duração exata + quantidade/sequência/alinhamento',
      testSlotsQuantidadeSequenciaAlinhamento,
    ],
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
