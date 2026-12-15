import React from 'react'
import { Plus } from 'lucide-react'
import { AppointmentRecord } from '@/types/petErp'

const TIME_SLOTS = [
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
  '19:00',
  '20:00',
  '21:00',
]

const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

const slotToMinutes = (slot: string) => {
  const [h, m] = slot.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

interface AgendaWeekGridProps {
  weekDays: string[]
  selectedDate: string
  weekAppointments: AppointmentRecord[]
  onSelectAppointment: (appointmentId: string) => void
  onOpenBooking: (slot: string, day: string) => void
  onSelectDay?: (day: string) => void
  getServiceColor: (service: string) => string
  getDotColor: (service: string) => string
}

/**
 * Grade semanal em <table> com rowSpan real: um atendimento de N horas ocupa
 * visualmente todos os slots da sua duração (o bloco nasce no slot inicial e
 * as células cobertas deixam de existir, inviabilizando novo agendamento).
 * Atendimentos paralelos convivem: cada bloco fica na coluna do seu dia e o
 * filtro por profissional separa as colunas quando necessário.
 */
export const AgendaWeekGrid: React.FC<AgendaWeekGridProps> = ({
  weekDays,
  selectedDate,
  weekAppointments,
  onSelectAppointment,
  onOpenBooking,
  onSelectDay,
  getServiceColor,
  getDotColor,
}) => {
  // Mapa dia+slot -> blocos que INICIAM naquele slot (renderizados com rowSpan)
  const startMap = React.useMemo(() => {
    const map = new Map<string, AppointmentRecord[]>()
    weekAppointments.forEach((apt) => {
      const key = `${apt.date}|${apt.timeSlot}`
      const list = map.get(key) ?? []
      list.push(apt)
      map.set(key, list)
    })
    return map
  }, [weekAppointments])

  // Mapa dia+slot -> blocos que apenas CUBREM o slot (continuação, sem célula)
  const coveredMap = React.useMemo(() => {
    const map = new Map<string, AppointmentRecord[]>()
    weekAppointments.forEach((apt) => {
      const start = slotToMinutes(apt.timeSlot)
      const end = start + apt.durationMinutes
      TIME_SLOTS.forEach((slot) => {
        const s = slotToMinutes(slot)
        // slot coberto: começa depois do início e termina antes do fim do bloco
        if (s > start && s < end) {
          const key = `${apt.date}|${slot}`
          const list = map.get(key) ?? []
          list.push(apt)
          map.set(key, list)
        }
      })
    })
    return map
  }, [weekAppointments])

  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full min-w-[880px] border-collapse">
        <thead>
          <tr className="border-b border-border/60 bg-muted/40">
            <th
              scope="col"
              className="p-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground text-center w-16"
            >
              Hora
            </th>
            {weekDays.map((day, idx) => {
              const isSelected = day === selectedDate
              const [y, m, d] = day.split('-')
              const [cy, cm, cd] = selectedDate.split('-')
              return (
                <th
                  key={day}
                  scope="col"
                  className={`p-0 border-l border-border/40 ${isSelected ? 'bg-primary/10' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectDay?.(day)}
                    className="w-full p-2 text-center transition-colors hover:bg-muted/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                    aria-label={`Selecionar dia ${d}/${m}/${y} (atual: ${cd}/${cm}/${cy})`}
                    aria-pressed={isSelected}
                  >
                    <span
                      className={`block text-[10px] font-semibold uppercase tracking-wider ${
                        isSelected ? 'text-primary' : 'text-muted-foreground'
                      }`}
                    >
                      {WEEKDAY_LABELS[idx]}
                    </span>
                    <span
                      className={`block text-sm font-bold ${
                        isSelected ? 'text-primary' : 'text-foreground'
                      }`}
                    >
                      {d}
                    </span>
                  </button>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {TIME_SLOTS.map((slot, slotIdx) => (
            <tr
              key={slot}
              className={`border-b border-border/40 ${slotIdx === TIME_SLOTS.length - 1 ? 'border-b-0' : ''}`}
            >
              <th
                scope="row"
                className="p-1.5 font-mono text-[11px] font-semibold text-foreground text-center align-top w-16"
              >
                {slot}
              </th>
              {weekDays.map((day) => {
                const key = `${day}|${slot}`
                // Slot coberto por um bloco em andamento: sem célula (rowSpan)
                if ((coveredMap.get(key) ?? []).length > 0) return null

                const starting = startMap.get(key) ?? []
                // Cada bloco que inicia aqui ganha uma célula; a duração vira rowSpan
                // (múltiplos atendimentos no mesmo slot: só o primeiro estende, o
                // restante fica empilhado na mesma célula — colunas por profissional
                // ficam no filtro/ordenação)
                const maxSpan = starting.reduce(
                  (acc, apt) => Math.max(acc, Math.ceil(apt.durationMinutes / 60)),
                  1,
                )
                return (
                  <td
                    key={key}
                    rowSpan={starting.length > 0 ? maxSpan : undefined}
                    className={`relative border-l border-border/40 p-1 align-top ${
                      day === selectedDate ? 'bg-primary/[0.04]' : ''
                    }`}
                  >
                    {starting.length > 0 ? (
                      <div className="flex flex-col gap-1 h-full">
                        {starting.map((apt) => {
                          return (
                            <button
                              key={apt.id}
                              type="button"
                              className="w-full h-full text-left p-1.5 rounded-md border text-[11px] leading-tight transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary flex flex-col justify-start"
                              onClick={() => onSelectAppointment(apt.id)}
                              aria-label={`Abrir atendimento de ${apt.petName}, serviço ${apt.serviceLabel}, duração ${apt.durationMinutes} minutos`}
                              title="Clique para abrir painel de atendimento deste pet"
                            >
                              <span className="flex items-center gap-1 font-bold text-foreground">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${getDotColor(apt.service)}`}
                                  aria-hidden="true"
                                />
                                <span className="truncate">{apt.petName}</span>
                              </span>
                              <span className="block truncate opacity-80">{apt.serviceLabel}</span>
                              <span className="flex items-center gap-1 opacity-75">
                                <span className="truncate">{apt.staffName}</span>
                                <span className="shrink-0">• {apt.durationMinutes} min</span>
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="group h-full min-h-[48px] w-full rounded-md border border-dashed border-transparent hover:border-primary/40 hover:bg-primary/5 transition-colors flex items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                        onClick={() => onOpenBooking(slot, day)}
                        aria-label={`Agendamento livre em ${day.split('-').reverse().join('/')} às ${slot}`}
                        title="Agendar neste horário"
                      >
                        <Plus className="w-3.5 h-3.5 text-muted-foreground/0 group-hover:text-primary transition-colors" />
                      </button>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
