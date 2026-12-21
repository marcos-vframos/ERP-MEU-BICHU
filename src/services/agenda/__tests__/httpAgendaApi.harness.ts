/**
 * Harness de testes do adapter HTTP da agenda (CICLO 007).
 *
 * ⚠️ ESTE ARQUIVO NÃO FAZ INTEGRAÇÃO REAL. Ele valida o comportamento do
 * `HttpAgendaApiV1` com RESPOSTAS CONTROLADAS (fetch simulado), cobrindo:
 *
 *   1. Envelope de sucesso (200 com ApiResultV1)
 *   2. Envelope 409 com conflito (ConflitoV1[] + mensagem exata)
 *   3. Resposta não-JSON → falha fechada
 *   4. Rede caída (fetch lança) → falha fechada
 *   5. Sessão ausente → falha de sessão explícita (sem fallback para demo)
 *   6. Retry conservando a MESMA idempotencyKey
 *   7. GET omitindo filtros vazios (companyId/unitId/date/staffId)
 *
 * Execução: `npm run test:agenda` (script TypeScript puro, sem dependência
 * de vitest — o projeto não tem suíte de testes ativa; este harness roda
 * FORA do build de produção, pois nada no app importa este arquivo).
 */

import { buildHttpAgendaApi, AGENDA_API_SESSION_MESSAGE } from '../httpAgendaApi'
import { AGENDA_CONFLICT_MESSAGE } from '../agendaApi'
import type { AgendamentoV1, ApiResultV1, ConflitoV1 } from '../types'
import type { CriarAgendamentoPayloadV1 } from '../types'
import type { ServiceType } from '@/types/petErp'
import type { HttpAgendaApiDeps } from '../httpAgendaApi'

// ---------------------------------------------------------------------------
// Utilidades do harness (sem framework de testes — asserção manual)
// ---------------------------------------------------------------------------

let passed = 0
const failures: string[] = []

function assertEqual(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual)
  const b = JSON.stringify(expected)
  if (a === b) {
    passed += 1
  } else {
    failures.push(`${label}: esperado ${b}, obtido ${a}`)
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

function makeDeps(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
  overrides: Partial<HttpAgendaApiDeps> = {},
): HttpAgendaApiDeps {
  return {
    baseUrl: 'https://homolog.example.invalid',
    getSessionToken: async () => 'fake-jwt-token',
    fetchImpl: (async (url: string | URL | Request, init?: RequestInit) =>
      handler(String(url), init)) as unknown as typeof fetch,
    ...overrides,
  }
}

/** Headers da requisição como dicionário simples (para as asserções) */
function headersOf(init?: RequestInit): Record<string, string> {
  const h = new Headers(init?.headers)
  return Object.fromEntries(h.entries())
}

// ---------------------------------------------------------------------------
// Casos de teste
// ---------------------------------------------------------------------------

async function testEnvelopeSucesso(): Promise<void> {
  const deps = makeDeps((url) => {
    assertTruthy(url.endsWith('/v1/agenda/appointments'), 'envelope-sucesso: url GET')
    return jsonResponse(200, {
      success: true,
      message: 'ok',
      data: [FAKE_APPOINTMENT],
    })
  })
  const api = buildHttpAgendaApi(deps)
  const res = await api.listAgendamentos()
  assertEqual(res.success, true, 'envelope-sucesso: success')
  assertEqual(res.message, 'ok', 'envelope-sucesso: message')
  assertEqual(res.data?.length, 1, 'envelope-sucesso: 1 item')
}

async function testConflito409(): Promise<void> {
  const deps = makeDeps(async (_url, init) => {
    assertEqual(init?.method, 'POST', 'conflito-409: método POST')
    const headers = headersOf(init)
    assertEqual(headers['Content-Type'], 'application/json', 'conflito-409: content-type')
    assertTruthy(
      String(headers['Authorization']).startsWith('Bearer '),
      'conflito-409: Authorization Bearer',
    )
    const body = JSON.parse(String(init?.body))
    assertEqual(body.staffId, 'staff-1', 'conflito-409: payload tipado preservado')
    return jsonResponse(409, {
      success: false,
      message: AGENDA_CONFLICT_MESSAGE,
      data: [FAKE_CONFLICT],
    })
  })
  const api = buildHttpAgendaApi(deps)
  const res = await api.checkConflito({
    companyId: 'comp-1',
    unitId: 'unit-1',
    staffId: 'staff-1',
    date: '2026-12-21',
    timeSlot: '09:00',
    durationMinutes: 30,
  })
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
  const res = await api.getDisponibilidade({
    staffId: 'staff-1',
    unitId: 'unit-1',
    date: '2026-12-21',
    durationMinutes: 30,
    opensAt: '08:00',
    closesAt: '18:00',
  })
  assertEqual(res.success, false, 'rede-caida: success=false')
  assertTruthy(res.message.length > 0, 'rede-caida: mensagem de falha fechada')
}

async function testSessaoAusente(): Promise<void> {
  const deps = makeDeps(
    () => {
      failures.push('sessao-ausente: fetch não deveria ter sido chamado sem token')
      return jsonResponse(200, { success: true, message: 'ok', data: [] })
    },
    { getSessionToken: async () => null },
  )
  const api = buildHttpAgendaApi(deps)
  const res = await api.listAgendamentos()
  assertEqual(res.success, false, 'sessao-ausente: success=false')
  assertEqual(res.message, AGENDA_API_SESSION_MESSAGE, 'sessao-ausente: mensagem de sessão')
}

async function testRetryMesmaIdempotencyKey(): Promise<void> {
  const keys: (string | undefined)[] = []
  let call = 0
  const deps = makeDeps(async (_url, init) => {
    call += 1
    keys.push(headersOf(init)['Idempotency-Key'])
    if (call === 1) {
      // Primeira tentativa: resposta incerta (servidor processou mas não respondeu).
      throw new TypeError('network timeout')
    }
    return jsonResponse(200, {
      success: true,
      message: 'ok',
      data: FAKE_APPOINTMENT,
    })
  })
  const api = buildHttpAgendaApi(deps)
  const payload: CriarAgendamentoPayloadV1 = {
    tutorId: 'tutor-1',
    petId: 'pet-1',
    service: 'consulta' as ServiceType,
    staffId: 'staff-1',
    unitId: 'unit-1',
    date: '2026-12-21',
    timeSlot: '09:00',
    durationMinutes: 30,
    notes: '',
  }
  const first = await api.createAgendamento(payload)
  assertEqual(first.success, false, 'retry: primeira tentativa falhou fechada')
  // Segunda tentativa: MESMO payload, MESMA chave (o chamador reenvia a intenção).
  const second = await api.createAgendamento({ ...payload })
  assertEqual(second.success, true, 'retry: segunda tentativa OK')
  assertTruthy(keys.length === 2, 'retry: duas chamadas capturadas')
  assertTruthy(
    typeof keys[0] === 'string' && keys[0].length > 0,
    'retry: chave gerada na 1ª tentativa',
  )
  assertEqual(keys[1], keys[0], 'retry: MESMA idempotencyKey reenviada')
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
  const res: ApiResultV1<AgendamentoV1[]> = await api.listAgendamentos()
  assertEqual(res.success, false, 'envelope-invalido: falha fechada (sem success/message)')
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
    ['sessão ausente', testSessaoAusente],
    ['retry conservando idempotencyKey', testRetryMesmaIdempotencyKey],
    ['GET omitindo filtros vazios', testGetOmitindoFiltrosVazios],
    ['envelope inválido', testEnvelopeInvalido],
  ]
  for (const [label, run] of cases) {
    try {
      await run()
    } catch (err) {
      failures.push(`caso "${label}": exceção — ${String(err)}`)
    }
  }
  console.log(`\nHarness da agenda (respostas controladas, NÃO é integração real)`)
  console.log(`Casos: ${cases.length} · asserts OK: ${passed} · falhas: ${failures.length}`)
  if (failures.length > 0) {
    for (const f of failures) console.error(`  ✗ ${f}`)
    throw new Error(`Harness da agenda: ${failures.length} falha(s) — ver logs acima`)
  }
  console.log('  ✓ Todos os casos passaram.')
}

main().catch((err) => {
  console.error(err)
  throw err
})
