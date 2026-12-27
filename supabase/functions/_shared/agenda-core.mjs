export const AGENDA_CONFLICT_MESSAGE =
  'Conflito de horário: Este profissional já possui atendimento reservado nesta vaga.'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const HHMM = /^([01][0-9]|2[0-3]):[0-5][0-9]$/
const SERVICES = [
  'banho',
  'tosa',
  'banho_e_tosa',
  'consulta',
  'retorno',
  'cirurgia',
  'daycare',
  'hospedagem',
  'passeio',
  'adestramento',
]
const ACTIONS = ['start', 'complete', 'cancel', 'no_show', 'reschedule']
const STATUSES = ['confirmed', 'in_progress', 'completed', 'cancelled', 'no_show', 'rescheduled']
const forbidden = () => Object.assign(new Error('Parâmetros inválidos.'), { status: 400 })
function assert(ok) {
  if (!ok) throw forbidden()
}
function uuid(v) {
  assert(typeof v === 'string' && UUID.test(v))
  return v.toLowerCase()
}
function date(v) {
  assert(
    typeof v === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(v) &&
      !v.startsWith('0000') &&
      Number.isFinite(Date.parse(v + 'T00:00:00Z')) &&
      new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v,
  )
  return v
}
function time(v, close = false) {
  assert(typeof v === 'string' && (HHMM.test(v) || (close && v === '24:00')))
  return v
}
function positive(v, max) {
  assert(Number.isInteger(v) && v > 0 && v <= max)
  return v
}
function str(v, max) {
  assert(typeof v === 'string' && v.length <= max)
  return v
}
function exact(v, required, optional = []) {
  assert(
    v !== null &&
      typeof v === 'object' &&
      !Array.isArray(v) &&
      required.every((k) => Object.hasOwn(v, k)) &&
      Object.keys(v).every((k) => required.includes(k) || optional.includes(k)),
  )
}
function publicKey(key) {
  if (typeof key !== 'string') return false
  if (key.startsWith('sb_publishable_')) return true
  try {
    return (
      key.split('.').length === 3 &&
      JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'anon'
    )
  } catch {
    return false
  }
}
function listParams(query) {
  const out = {}
  const mapping = { companyId: 'p_company', unitId: 'p_unit', staffId: 'p_staff', date: 'p_date' }
  for (const [k, v] of query) {
    assert(Object.hasOwn(mapping, k) && !Object.hasOwn(out, mapping[k]))
    out[mapping[k]] = k === 'date' ? date(v) : uuid(v)
  }
  return out
}
function createParams(v) {
  exact(
    v,
    [
      'tutorId',
      'petId',
      'service',
      'staffId',
      'unitId',
      'date',
      'timeSlot',
      'durationMinutes',
      'notes',
    ],
    ['idempotencyKey'],
  )
  assert(SERVICES.includes(v.service))
  const key = Object.hasOwn(v, 'idempotencyKey') ? str(v.idempotencyKey, 200) : null
  assert(key === null || key.trim().length > 0)
  return {
    p_unit: uuid(v.unitId),
    p_tutor: uuid(v.tutorId),
    p_pet: uuid(v.petId),
    p_staff: uuid(v.staffId),
    p_service_type: v.service,
    p_date: date(v.date),
    p_time: time(v.timeSlot),
    p_duration: positive(v.durationMinutes, 600),
    p_notes: str(v.notes, 2000),
    p_key: key,
  }
}
function statusParams(v) {
  exact(v, ['appointmentId', 'action'], ['params'])
  assert(ACTIONS.includes(v.action))
  const p = v.params === undefined ? {} : v.params
  exact(
    p,
    v.action === 'reschedule' ? ['newDate', 'newTime'] : [],
    v.action === 'reschedule' ? ['reason', 'newService', 'newStaffId', 'newDurationMinutes'] : ['reason'],
  )
  if (Object.hasOwn(p, 'newService')) assert(SERVICES.includes(p.newService))
  return {
    p_appointment: uuid(v.appointmentId),
    p_action: v.action,
    p_date: p.newDate === undefined ? null : date(p.newDate),
    p_time: p.newTime === undefined ? null : time(p.newTime),
    p_reason: p.reason === undefined ? null : str(p.reason, 500),
    ...(Object.hasOwn(p, 'newService') ? { p_service_type: p.newService } : {}),
    ...(Object.hasOwn(p, 'newStaffId') ? { p_staff: uuid(p.newStaffId) } : {}),
    ...(Object.hasOwn(p, 'newDurationMinutes') ? { p_duration: positive(p.newDurationMinutes, 600) } : {}),
  }
}
function availabilityParams(v) {
  exact(v, ['staffId', 'unitId', 'date', 'durationMinutes', 'opensAt', 'closesAt'])
  return {
    p_staff: uuid(v.staffId),
    p_unit: uuid(v.unitId),
    p_date: date(v.date),
    p_duration: positive(v.durationMinutes, 600),
    p_opens: time(v.opensAt),
    p_closes: time(v.closesAt, true),
  }
}
function conflictParams(v) {
  exact(v, ['companyId', 'unitId', 'staffId', 'date', 'timeSlot', 'durationMinutes'])
  return {
    p_company: uuid(v.companyId),
    p_unit: uuid(v.unitId),
    p_staff: uuid(v.staffId),
    p_date: date(v.date),
    p_time: time(v.timeSlot),
    p_duration: positive(v.durationMinutes, 600),
  }
}
const unavailable =
  'Não foi possível confirmar a operação. Para criar, repita com a mesma idempotencyKey.'
const apptFields = [
  'id',
  'companyId',
  'unitId',
  'tutorId',
  'tutorName',
  'tutorPhone',
  'petId',
  'petName',
  'service',
  'serviceLabel',
  'staffId',
  'staffName',
  'date',
  'timeSlot',
  'durationMinutes',
  'status',
  'notes',
  'price',
  'historyLog',
]
function appointment(v) {
  exact(
    v,
    apptFields.filter((x) => x !== 'historyLog'),
    ['historyLog'],
  )
  for (const k of ['id', 'companyId', 'unitId', 'tutorId', 'petId', 'staffId']) uuid(v[k])
  for (const k of ['tutorName', 'tutorPhone', 'petName', 'serviceLabel', 'staffName', 'notes'])
    assert(typeof v[k] === 'string')
  date(v.date)
  time(v.timeSlot)
  positive(v.durationMinutes, 525600)
  assert(
    SERVICES.includes(v.service) &&
      STATUSES.includes(v.status) &&
      typeof v.price === 'number' &&
      Number.isFinite(v.price) &&
      v.price >= 0 &&
      (!Object.hasOwn(v, 'historyLog') ||
        (Array.isArray(v.historyLog) && v.historyLog.every((x) => typeof x === 'string'))),
  )
  return v
}
function validEnvelope(result, rpc, params) {
  exact(result, ['success', 'message'], ['data'])
  assert(typeof result.success === 'boolean' && typeof result.message === 'string')
  if (!result.success)
    return {
      success: false,
      message: [
        AGENDA_CONFLICT_MESSAGE,
        'Mais de 500 agendamentos. Restrinja por unidade, data ou profissional.',
      ].includes(result.message)
        ? result.message
        : 'Consulta ou operação indisponível.',
    }
  const d = result.data
  if (rpc === 'erp_agenda_list_v1') {
    assert(Array.isArray(d) && d.length <= 500)
    for (const a of d) {
      appointment(a)
      assert(
        (!params.p_company || a.companyId === params.p_company) &&
          (!params.p_unit || a.unitId === params.p_unit) &&
          (!params.p_date || a.date === params.p_date) &&
          (!params.p_staff || a.staffId === params.p_staff),
      )
    }
  }
  if (rpc === 'erp_agenda_create_v1') {
    appointment(d)
    assert(
      d.unitId === params.p_unit &&
        d.tutorId === params.p_tutor &&
        d.petId === params.p_pet &&
        d.staffId === params.p_staff &&
        d.service === params.p_service_type,
    )
  }
  if (rpc === 'erp_agenda_update_status_v1') assert(!Object.hasOwn(result, 'data'))
  if (rpc === 'erp_agenda_availability_v1') {
    exact(d, ['staffId', 'unitId', 'date', 'slots'])
    assert(
      d.staffId === params.p_staff &&
        d.unitId === params.p_unit &&
        d.date === params.p_date &&
        Array.isArray(d.slots) &&
        d.slots.length <= 1440,
    )
    for (const s of d.slots) {
      exact(s, ['date', 'startTime', 'durationMinutes', 'staffId', 'unitId', 'status'])
      assert(
        s.date === d.date &&
          s.staffId === d.staffId &&
          s.unitId === d.unitId &&
          s.durationMinutes === params.p_duration &&
          ['livre', 'ocupado'].includes(s.status),
      )
      time(s.startTime)
    }
  }
  if (rpc === 'erp_agenda_conflicts_v1') {
    assert(Array.isArray(d))
    for (const c of d) {
      exact(c, ['agendamento', 'janela'])
      appointment(c.agendamento)
      assert(
        c.agendamento.companyId === params.p_company && c.agendamento.staffId === params.p_staff,
      )
      exact(c.janela, ['inicioMin', 'fimMin'])
      assert(
        Number.isInteger(c.janela.inicioMin) &&
          Number.isInteger(c.janela.fimMin) &&
          c.janela.fimMin - c.janela.inicioMin === params.p_duration,
      )
    }
  }
  return result
}

export {
  publicKey,
  forbidden,
  listParams,
  createParams,
  statusParams,
  availabilityParams,
  conflictParams,
  validEnvelope,
  unavailable,
}
