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

/** Situações que NÃO ocupam quadro na grade (não bloqueiam marcação) */
const NON_BLOCKING_STATUS = ['cancelled', 'no_show']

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

type GridCell = { kind: 'start'; span: number; apts: AppointmentRecord[] } | { kind: 'covered' }

interface PlacedBlock {
  apts: AppointmentRecord[]
  startIdx: number
  endIdx: number // exclusivo
}

/**
 * Grade semanal em <table>. Regra de ocupação (Fase 1):
 * um bloco de N horas consome os QUADROS DE HORÁRIO ABAIXO na MESMA coluna
 * de dia — nunca os dias ao lado. O bloco nasce no slot inicial com rowSpan
 * da sua duração; os slots cobertos deixam de existir (sem célula), então
 * não há onde marcar naquele horário.
 *
 * Geometria sempre válida (sem deslocamento lateral):
 * - início encaixado no quadro de 1h anterior mais próximo;
 * - rowSpan limitado ao último quadro da grade;
 * - blocos que começariam DENTRO de um bloco já posicionado são absorvidos
 *   (mesmo slot) ou ocultados — a coluna nunca perde células.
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
  // Mapa dia|slot -> célula da grade (início de bloco com rowSpan, ou coberta)
  const cellMap = React.useMemo(() => {
    const map = new Map<string, GridCell>()

    weekDays.forEach((day) => {
      const active = weekAppointments.filter(
        (apt) => apt.date === day && !NON_BLOCKING_STATUS.includes(apt.status),
      )

      // Converte cada atendimento para intervalo de índices de slot
      const blocks = active.map((apt) => {
        const startMin = slotToMinutes(apt.timeSlot)
        // Encaixa o início no quadro de 1h igual ou anterior (grade de 08:00 às 21:00)
        let startIdx = 0
        for (let i = TIME_SLOTS.length - 1; i >= 0; i--) {
          if (slotToMinutes(TIME_SLOTS[i]) <= startMin) {
            startIdx = i
            break
          }
        }
        const rawSpan = Math.max(1, Math.ceil(apt.durationMinutes / 60))
        // Limite ao último quadro da grade (nunca estoura a tabela)
        const endIdx = Math.min(startIdx + rawSpan, TIME_SLOTS.length)
        return { apt, startIdx, endIdx }
      })

      // Mais longos primeiro em empate de horário (dono do rowSpan)
      blocks.sort((a, b) => a.startIdx - b.startIdx || b.endIdx - a.endIdx)

      const placed: PlacedBlock[] = []

      blocks.forEach((block) => {
        // Colisão com bloco já posicionado no MESMO slot inicial: empilha na célula
        const sameStart = placed.find(
          (p) => p.startIdx === block.startIdx && block.startIdx < p.endIdx,
        )
        if (sameStart) {
          sameStart.apts.push(block.apt)
          sameStart.endIdx = Math.max(sameStart.endIdx, block.endIdx)
          return
        }
        // Começo DENTRO de um bloco já posicionado (horário já consumido):
        // sem célula própria — o slot permanece ocupado pelo bloco maior.
        const inside = placed.some((p) => block.startIdx > p.startIdx && block.startIdx < p.endIdx)
        if (inside) return

        placed.push({ apts: [block.apt], startIdx: block.startIdx, endIdx: block.endIdx })
      })

      placed.forEach((group) => {
        map.set(`${day}|${TIME_SLOTS[group.startIdx]}`, {
          kind: 'start',
          span: group.endIdx - group.startIdx,
          apts: group.apts,
        })
        for (let i = group.startIdx + 1; i < group.endIdx; i++) {
          map.set(`${day}|${TIME_SLOTS[i]}`, { kind: 'covered' })
        }
      })
    })

    return map
  }, [weekDays, weekAppointments])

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
                const cell = cellMap.get(key)

                // Quadro consumido pela duração de um bloco em andamento: sem célula
                if (cell?.kind === 'covered') return null

                if (cell?.kind === 'start') {
                  return (
                    <td
                      key={key}
                      rowSpan={cell.span}
                      className={`relative border-l border-border/40 p-1 align-top ${
                        day === selectedDate ? 'bg-primary/[0.04]' : ''
                      }`}
                    >
                      <div className="flex flex-col gap-1 h-full">
                        {cell.apts.map((apt) => (
                          <button
                            key={apt.id}
                            type="button"
                            className="w-full h-full text-left p-1.5 rounded-md border text-[11px] leading-tight transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary flex flex-col justify-start"
                            onClick={() => onSelectAppointment(apt.id)}
                            aria-label={`Abrir atendimento de ${apt.petName}, serviço ${apt.serviceLabel}, duração ${apt.durationMinutes} minutos, ocupa ${cell.span} quadro(s) de horário`}
                            title={`Clique para abrir painel de atendimento deste pet • ocupa ${cell.span} quadro(s) de horário`}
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
                        ))}
                      </div>
                    </td>
                  )
                }

                return (
                  <td
                    key={key}
                    className={`relative border-l border-border/40 p-1 align-top ${
                      day === selectedDate ? 'bg-primary/[0.04]' : ''
                    }`}
                  >
                    <button
                      type="button"
                      className="group h-full min-h-[48px] w-full rounded-md border border-dashed border-transparent hover:border-primary/40 hover:bg-primary/5 transition-colors flex items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                      onClick={() => onOpenBooking(slot, day)}
                      aria-label={`Agendamento livre em ${day.split('-').reverse().join('/')} às ${slot}`}
                      title="Agendar neste horário"
                    >
                      <Plus className="w-3.5 h-3.5 text-muted-foreground/0 group-hover:text-primary transition-colors" />
                    </button>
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
