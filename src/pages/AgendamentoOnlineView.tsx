import React, { useState } from 'react'
import { useOnlineBookingState } from '@/contexts/OnlineBookingStateContext'
import type { OnlineBookingRequest } from '@/types/pix'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState } from '@/components/EmptyState'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  CalendarClock,
  CheckCircle2,
  XCircle,
  Clock,
  User,
  Phone,
  PawPrint,
  Calendar,
  MessageSquare,
  Inbox,
} from 'lucide-react'

const ONLINE_BOOKING_STATUS_META: Record<
  OnlineBookingRequest['status'],
  { label: string; className: string }
> = {
  pendente: { label: 'Pendente', className: 'text-amber-400 border-amber-500/40 bg-amber-500/10' },
  aceita: {
    label: 'Aceita',
    className: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10',
  },
  recusada: { label: 'Recusada', className: 'text-red-400 border-red-500/40 bg-red-500/10' },
}

/** Um cartão de solicitação na fila do Balcão */
const RequestCard: React.FC<{
  request: OnlineBookingRequest
  onAccept: (id: string) => void
  onReject: (id: string) => void
}> = ({ request, onAccept, onReject }) => {
  const meta = ONLINE_BOOKING_STATUS_META[request.status]
  return (
    <Card className="border shadow-sm">
      <CardHeader className="pb-2 border-b border-border/50">
        <CardTitle className="text-sm font-semibold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-muted-foreground" />
            {request.serviceLabel}
          </span>
          <Badge variant="outline" className={`text-[10px] ${meta.className}`}>
            {meta.label}
          </Badge>
        </CardTitle>
        <CardDescription className="text-xs flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <span className="flex items-center gap-1">
            <PawPrint className="w-3 h-3" /> {request.petName}
          </span>
          <span className="flex items-center gap-1">
            <User className="w-3 h-3" /> {request.tutorName}
          </span>
          <span className="flex items-center gap-1">
            <Phone className="w-3 h-3" /> {request.tutorPhone}
          </span>
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-3 space-y-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
          <span className="flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" /> {request.date} às {request.timeSlot} (
            {request.durationMinutes} min)
          </span>
          <span>{request.staffName}</span>
          <span className="text-[10px]">Solicitado em {request.requestedAt}</span>
        </div>

        {request.notes && (
          <p className="text-[11px] text-muted-foreground flex items-start gap-1.5">
            <MessageSquare className="w-3 h-3 mt-0.5 shrink-0" /> {request.notes}
          </p>
        )}

        {request.status === 'aceita' && (
          <p className="text-[11px] text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-3 h-3" /> Convertida em agendamento em {request.acceptedAt} —
            por {request.acceptedBy}.
          </p>
        )}
        {request.status === 'recusada' && (
          <p className="text-[11px] text-red-400">
            <XCircle className="w-3 h-3 inline mr-1" />
            Motivo da recusa: {request.rejectionReason} ({request.rejectedAt}, {request.rejectedBy})
          </p>
        )}

        {request.status === 'pendente' && (
          <div className="flex gap-2 pt-1">
            <Button
              size="sm"
              className="h-8 text-xs gap-1 flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={() => onAccept(request.id)}
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Aceitar
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs gap-1 flex-1 border-red-500/40 text-red-400 hover:bg-red-500/10"
              onClick={() => onReject(request.id)}
            >
              <XCircle className="w-3.5 h-3.5" /> Recusar
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export const AgendamentoOnlineView: React.FC = () => {
  const { pendingRequests, handledRequests, acceptRequest, rejectRequest } = useOnlineBookingState()

  // Recusa: modal com motivo obrigatório (não fecha sem motivo válido)
  const [rejectId, setRejectId] = useState<string | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [rejectError, setRejectError] = useState(false)

  const openReject = (id: string) => {
    setRejectId(id)
    setRejectReason('')
    setRejectError(false)
  }

  const handleConfirmReject = () => {
    if (!rejectId) return
    if (!rejectReason.trim()) {
      setRejectError(true)
      return
    }
    rejectRequest(rejectId, rejectReason)
    setRejectId(null)
    setRejectReason('')
    setRejectError(false)
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="p-4 rounded-lg border bg-card/60 backdrop-blur-sm shadow-sm">
        <h1 className="text-xl font-semibold tracking-tight text-foreground flex items-center gap-2">
          <CalendarClock className="w-5 h-5 text-muted-foreground" />
          Agendamento Online — Solicitações do Tutor
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Fila de solicitações feitas pelo app do tutor (dados demo, sem backend). Aceitar cria o
          agendamento na Agenda; recusar exige motivo e registra quem avaliou.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Fila pendente */}
        <Card className="border shadow-sm">
          <CardHeader className="pb-3 border-b border-border/50">
            <CardTitle className="text-sm font-semibold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Inbox className="w-4 h-4 text-muted-foreground" /> Fila de solicitações
              </span>
              <Badge variant="secondary" className="text-xs">
                {pendingRequests.length} pendente(s)
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs">
              Aceite convertido em agendamento real (idempotente — repetir não duplica)
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            {pendingRequests.length === 0 ? (
              <EmptyState
                icon={Inbox}
                title="Nenhuma solicitação pendente"
                description="Fila em dia. Novas solicitações do site aparecem aqui para aceitar ou recusar."
              />
            ) : (
              pendingRequests.map((req) => (
                <RequestCard
                  key={req.id}
                  request={req}
                  onAccept={(id) => acceptRequest(id)}
                  onReject={openReject}
                />
              ))
            )}
          </CardContent>
        </Card>

        {/* Histórico (tratadas) */}
        <Card className="border shadow-sm">
          <CardHeader className="pb-3 border-b border-border/50">
            <CardTitle className="text-sm font-semibold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-muted-foreground" /> Solicitações avaliadas
              </span>
              <Badge variant="secondary" className="text-xs">
                {handledRequests.length}
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs">
              Aceitas (com agendamento gerado) e recusadas (com motivo registrado)
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            {handledRequests.length === 0 ? (
              <EmptyState
                icon={Clock}
                title="Nenhuma solicitação avaliada"
                description="Aceitas e recusadas ficam registradas aqui assim que o Balcão responder a primeira."
              />
            ) : (
              handledRequests.map((req) => (
                <RequestCard key={req.id} request={req} onAccept={() => {}} onReject={openReject} />
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal de recusa com motivo obrigatório */}
      <Dialog
        open={rejectId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRejectId(null)
            setRejectReason('')
            setRejectError(false)
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <XCircle className="w-4 h-4 text-red-400" /> Recusar solicitação
            </DialogTitle>
            <DialogDescription className="text-xs">
              O motivo é obrigatório e fica registrado na solicitação (quem recusou e quando).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="online-booking-reject-reason" className="text-xs">
              Motivo da recusa <span className="text-red-400">*</span>
            </Label>
            <Textarea
              id="online-booking-reject-reason"
              value={rejectReason}
              onChange={(e) => {
                setRejectReason(e.target.value)
                if (rejectError && e.target.value.trim()) setRejectError(false)
              }}
              placeholder="Ex.: agenda cheia neste horário; profissional em folga..."
              rows={3}
              aria-invalid={rejectError}
              className="text-xs"
            />
            {rejectError && (
              <p className="text-[11px] text-red-400" role="alert">
                Informe o motivo da recusa.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setRejectId(null)
                setRejectReason('')
                setRejectError(false)
              }}
            >
              Cancelar
            </Button>
            <Button
              size="sm"
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={handleConfirmReject}
            >
              <XCircle className="w-3.5 h-3.5" /> Recusar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default AgendamentoOnlineView
