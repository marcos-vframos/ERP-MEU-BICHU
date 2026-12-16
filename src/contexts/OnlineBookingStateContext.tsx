import React, { createContext, useContext, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useAppState } from '@/contexts/AppStateContext'
import { DEMO_ONLINE_BOOKING_REQUESTS, DEMO_PIX_CHARGES } from '@/data/onlineBookingData'
import type { OnlineBookingRequest, PixChargeRecord } from '@/types/pix'

const nowStamp = () => new Date().toISOString().slice(0, 16).replace('T', ' ')

interface OnlineBookingStateContextType {
  /** Solicitações da empresa ativa (fila do Balcão) */
  requests: OnlineBookingRequest[]
  pendingRequests: OnlineBookingRequest[]
  handledRequests: OnlineBookingRequest[]
  /** ACEITAR: converte em agendamento real (idempotente — 2 cliques = 1 agendamento) */
  acceptRequest: (requestId: string) => { success: boolean; message: string }
  /** RECUSAR com motivo (idempotente: só recusa o que está pendente) */
  rejectRequest: (requestId: string, reason: string) => { success: boolean; message: string }
}

const OnlineBookingStateContext = createContext<OnlineBookingStateContextType | undefined>(
  undefined,
)

export const OnlineBookingStateProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { currentCompany, currentProfile, createAppointment, appointments } = useAppState()

  const [allRequests, setAllRequests] = useState<OnlineBookingRequest[]>(
    DEMO_ONLINE_BOOKING_REQUESTS,
  )
  // Idempotência em memória: uma solicitação só gera UM agendamento
  const [convertedRequestIds, setConvertedRequestIds] = useState<Set<string>>(new Set())

  const requests = useMemo(
    () => allRequests.filter((r) => r.companyId === currentCompany.id),
    [allRequests, currentCompany.id],
  )
  const pendingRequests = useMemo(() => requests.filter((r) => r.status === 'pendente'), [requests])
  const handledRequests = useMemo(() => requests.filter((r) => r.status !== 'pendente'), [requests])

  const acceptRequest = (requestId: string) => {
    const request = allRequests.find((r) => r.id === requestId)
    if (!request) {
      return { success: false, message: 'Solicitação não encontrada.' }
    }
    if (request.status !== 'pendente') {
      toast.info('Solicitação já avaliada — não gera novo agendamento.')
      return { success: false, message: 'Solicitação já avaliada.' }
    }
    // IDEMPOTÊNCIA: já convertida nesta sessão → não cria de novo
    if (convertedRequestIds.has(requestId)) {
      toast.info('Solicitação já convertida em agendamento nesta sessão.')
      return { success: false, message: 'Solicitação já convertida.' }
    }

    const res = createAppointment({
      tutorId: request.tutorId,
      petId: request.petId,
      service: request.service,
      staffId: request.staffId,
      unitId: request.unitId,
      date: request.date,
      timeSlot: request.timeSlot,
      durationMinutes: request.durationMinutes,
      notes: request.notes,
      idempotencyKey: `online_booking_${requestId}`,
    })

    if (!res.success) {
      // Conflito de agenda etc.: a solicitação continua pendente para reavaliação
      return { success: false, message: res.message }
    }

    // idempotencyKey determinístico: se a criação foi cache, a solicitação já está aceita
    setConvertedRequestIds((prev) => new Set(prev).add(requestId))
    const stamp = nowStamp()
    const appointmentId =
      'appointment' in res && res.appointment ? res.appointment.id : appointments[0]?.id
    setAllRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'aceita',
              appointmentId,
              acceptedAt: stamp,
              acceptedBy: `${currentProfile.name} (${currentProfile.roleLabel})`,
            }
          : r,
      ),
    )
    toast.success(`Solicitação aceita: agendamento criado para ${request.petName}.`)
    return { success: true, message: 'Solicitação aceita e convertida em agendamento.' }
  }

  const rejectRequest = (requestId: string, reason: string) => {
    const request = allRequests.find((r) => r.id === requestId)
    if (!request) {
      return { success: false, message: 'Solicitação não encontrada.' }
    }
    if (request.status !== 'pendente') {
      toast.info('Solicitação já avaliada — não volta a ficar pendente.')
      return { success: false, message: 'Solicitação já avaliada.' }
    }
    if (!reason.trim()) {
      toast.error('Informe o motivo da recusa.')
      return { success: false, message: 'Motivo obrigatório.' }
    }
    const stamp = nowStamp()
    setAllRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? {
              ...r,
              status: 'recusada',
              rejectionReason: reason.trim(),
              rejectedAt: stamp,
              rejectedBy: `${currentProfile.name} (${currentProfile.roleLabel})`,
            }
          : r,
      ),
    )
    toast.info(`Solicitação recusada com motivo registrado (${stamp}).`)
    return { success: true, message: 'Solicitação recusada com motivo.' }
  }

  return (
    <OnlineBookingStateContext.Provider
      value={{ requests, pendingRequests, handledRequests, acceptRequest, rejectRequest }}
    >
      {children}
    </OnlineBookingStateContext.Provider>
  )
}

export const useOnlineBookingState = () => {
  const context = useContext(OnlineBookingStateContext)
  if (!context) {
    throw new Error('useOnlineBookingState deve ser usado dentro de um OnlineBookingStateProvider')
  }
  return context
}

/** PIX: provedor levinho (mesmo arquivo de domínio da fila — mantém coesão da demo) */
interface PixStateContextType {
  pixCharges: PixChargeRecord[]
  confirmPixCharge: (charge: PixChargeRecord) => {
    success: boolean
    message: string
    financeEntryId?: string
  }
  registerPixCharge: (charge: PixChargeRecord) => void
}

const PixStateContext = createContext<PixStateContextType | undefined>(undefined)

export const PixStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { settleFinanceEntry } = useAppState()
  const [pixCharges, setPixCharges] = useState<PixChargeRecord[]>(DEMO_PIX_CHARGES)

  const registerPixCharge = (charge: PixChargeRecord) => {
    setPixCharges((prev) => [charge, ...prev])
  }

  const confirmPixCharge = (charge: PixChargeRecord) => {
    if (charge.status === 'confirmado') {
      toast.info('Cobrança PIX já confirmada.')
      return { success: false, message: 'Cobrança já confirmada.' }
    }
    const stamp = nowStamp()
    setPixCharges((prev) =>
      prev.map((c) =>
        c.saleId === charge.saleId
          ? { ...c, status: 'confirmado', confirmedAt: stamp, confirmedBy: 'Balcão (demo)' }
          : c,
      ),
    )
    // Baixa da receita (conciliação) — settleFinanceEntry é idempotente por entryId
    const financeEntryId = `fin_sale_${charge.saleId}`
    settleFinanceEntry(financeEntryId, { paidAt: stamp.slice(0, 10), paymentMethod: 'pix' })
    toast.success(`PIX confirmado: ${charge.amount.toFixed(2)} registrado no Financeiro.`)
    return { success: true, message: 'PIX confirmado.', financeEntryId }
  }

  return (
    <PixStateContext.Provider value={{ pixCharges, registerPixCharge, confirmPixCharge }}>
      {children}
    </PixStateContext.Provider>
  )
}

export const usePixState = () => {
  const context = useContext(PixStateContext)
  if (!context) throw new Error('usePixState deve ser usado dentro de um PixStateProvider')
  return context
}
