import type { CriarAgendamentoPayloadV1 } from './types'
import { withIdempotencyKey } from './httpAgendaApi'

export type BookingIntent = {
  fingerprint: string
  payload: CriarAgendamentoPayloadV1 & { idempotencyKey: string }
}
/** Retry of an unchanged canonical payload returns exactly the previous key. */
export function prepareBookingIntent(
  payload: Omit<CriarAgendamentoPayloadV1, 'idempotencyKey'>,
  previous: BookingIntent | null,
): BookingIntent {
  const fingerprint = JSON.stringify(payload)
  return previous?.fingerprint === fingerprint
    ? previous
    : { fingerprint, payload: withIdempotencyKey(payload) }
}
