import React from 'react'
import { Plus } from 'lucide-react'
import type { AppointmentRecord } from '@/types/petErp'
import {
  GRID_DURATION,
  GRID_START,
  HOUR_HEIGHT,
  dropSlot,
  layoutDay,
  minutesToSlot,
  slotToMinutes,
} from './agendaGridLayout'

const TIME_SLOTS = Array.from({ length: GRID_DURATION / 60 }, (_, i) =>
  minutesToSlot(GRID_START + i * 60),
)
const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const BOOKING_GUTTER = 28
const GRID_HEIGHT = TIME_SLOTS.length * HOUR_HEIGHT

interface AgendaWeekGridProps {
  weekDays: string[]
  selectedDate: string
  weekAppointments: AppointmentRecord[]
  onSelectAppointment: (appointmentId: string) => void
  onOpenBooking: (slot: string, day: string) => void
  bookingEnabled?: boolean
  onSelectDay?: (day: string) => void
  getDotColor: (service: string) => string
  highlightedServices?: readonly string[]
  /** Keep the record unchanged until its caller confirms the move against its data source. */
  onMoveAppointment?: (appointmentId: string, slot: string, day: string) => void
  canMoveAppointment?: (appointment: AppointmentRecord) => boolean
}

/**
 * One fixed-height hour cell per day, with independently positioned cards above it.
 * The card height and top represent actual minutes. Half-open overlapping intervals
 * use parallel lanes without hiding appointments or blocking bookings for other staff.
 */
export const AgendaWeekGrid: React.FC<AgendaWeekGridProps> = ({
  weekDays,
  selectedDate,
  weekAppointments,
  onSelectAppointment,
  onOpenBooking,
  bookingEnabled = true,
  onSelectDay,
  getDotColor,
  highlightedServices,
  onMoveAppointment,
  canMoveAppointment,
}) => {
  const dayLayouts = React.useMemo(
    () => weekDays.map((day) => layoutDay(weekAppointments.filter((apt) => apt.date === day))),
    [weekDays, weekAppointments],
  )
  const drag = React.useRef<{ id: string; grabOffset: number } | null>(null)
  const canMove = (apt: AppointmentRecord) =>
    !!onMoveAppointment &&
    (canMoveAppointment?.(apt) ?? ['confirmed', 'rescheduled'].includes(apt.status))

  function onDragStart(
    e: React.DragEvent<HTMLButtonElement>,
    apt: AppointmentRecord,
    start: number,
  ) {
    if (!canMove(apt)) {
      e.preventDefault()
      return
    }
    const rect = e.currentTarget.getBoundingClientRect()
    const grabOffset =
      start - slotToMinutes(apt.timeSlot) + ((e.clientY - rect.top) * 60) / HOUR_HEIGHT
    drag.current = { id: apt.id, grabOffset }
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('application/x-meu-bichu-appointment', apt.id)
  }

  function onDrop(e: React.DragEvent<HTMLDivElement>, day: string) {
    const current = drag.current
    if (!current || !onMoveAppointment) return
    e.preventDefault()
    drag.current = null
    if (e.dataTransfer.getData('application/x-meu-bichu-appointment') !== current.id) return
    const apt = weekAppointments.find((item) => item.id === current.id)
    if (!apt || !canMove(apt)) return
    const rect = e.currentTarget.getBoundingClientRect()
    const pointerMinute = GRID_START + ((e.clientY - rect.top) * 60) / HOUR_HEIGHT
    const slot = dropSlot(pointerMinute, current.grabOffset, apt.durationMinutes)
    if (slot && (apt.date !== day || apt.timeSlot !== slot)) onMoveAppointment(apt.id, slot, day)
  }

  const columnWidths = dayLayouts.map(({ maxLanes }) =>
    Math.max(134, maxLanes * 108 + BOOKING_GUTTER),
  )
  const minWidth = 64 + columnWidths.reduce((sum, width) => sum + width, 0)

  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full table-fixed border-separate border-spacing-0" style={{ minWidth }}>
        <colgroup>
          <col style={{ width: 64 }} />
          {weekDays.map((day, i) => (
            <col key={day} style={{ width: columnWidths[i] }} />
          ))}
        </colgroup>
        <thead>
          <tr className="bg-muted/40">
            <th
              scope="col"
              className="p-2 border-b border-border/60 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground text-center w-16"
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
                  className={`p-0 border-b border-l border-border/40 ${isSelected ? 'bg-primary/10' : ''}`}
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
                      className={`block text-sm font-bold ${isSelected ? 'text-primary' : 'text-foreground'}`}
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
          <tr>
            <td className="p-0 align-top">
              {TIME_SLOTS.map((slot) => (
                <div
                  key={slot}
                  data-agenda-hour={slot}
                  style={{ height: HOUR_HEIGHT }}
                  className="p-1.5 border-b border-border/40 font-mono text-[11px] font-semibold text-foreground text-center"
                >
                  {slot}
                </div>
              ))}
            </td>
            {weekDays.map((day, i) => (
              <td
                key={day}
                className={`p-0 border-l border-border/40 align-top ${day === selectedDate ? 'bg-primary/[0.04]' : ''}`}
              >
                <div
                  data-agenda-day={day}
                  className="relative"
                  style={{ height: GRID_HEIGHT }}
                  onDragOver={(e) => {
                    if (!drag.current || !onMoveAppointment) return
                    e.preventDefault()
                    e.dataTransfer.dropEffect = 'move'
                  }}
                  onDrop={(e) => onDrop(e, day)}
                >
                  {TIME_SLOTS.map((slot) => (
                    <div
                      key={slot}
                      style={{ height: HOUR_HEIGHT }}
                      className="border-b border-border/40"
                    >
                      <button
                        type="button"
                        className="group h-full w-full text-right px-1.5 hover:bg-primary/5 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                        disabled={!bookingEnabled}
                        onClick={() => onOpenBooking(slot, day)}
                        aria-label={`Encaixar atendimento em ${day.split('-').reverse().join('/')} às ${slot}`}
                        title="Encaixar neste horário"
                      >
                        {bookingEnabled && (
                          <Plus className="inline-block w-3.5 h-3.5 text-muted-foreground/70 group-hover:text-foreground" />
                        )}
                      </button>
                    </div>
                  ))}
                  <div
                    className="pointer-events-none absolute inset-y-0 left-0"
                    style={{ right: BOOKING_GUTTER }}
                  >
                    {dayLayouts[i].blocks.map(({ apt, start, end, lane, lanes }) => {
                      const filtering = !!highlightedServices?.length
                      const highlighted = !!highlightedServices?.includes(apt.service)
                      const movable = canMove(apt)
                      const height = ((end - start) * HOUR_HEIGHT) / 60
                      return (
                        <button
                          key={apt.id}
                          type="button"
                          data-agenda-appointment={apt.id}
                          draggable={movable}
                          onDragStart={(e) => onDragStart(e, apt, start)}
                          onDragEnd={() => {
                            drag.current = null
                          }}
                          style={{
                            top: ((start - GRID_START) * HOUR_HEIGHT) / 60,
                            height,
                            left: `${(lane / lanes) * 100}%`,
                            width: `${100 / lanes}%`,
                          }}
                          className={`pointer-events-auto absolute flex flex-col justify-start items-stretch rounded-md border overflow-hidden text-left bg-card shadow-sm text-[11px] leading-tight transition-[opacity,box-shadow] focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:z-20 ${
                            movable ? 'cursor-grab active:cursor-grabbing' : ''
                          } ${
                            filtering
                              ? highlighted
                                ? 'border-primary ring-2 ring-primary/70 shadow-md z-10'
                                : 'opacity-40 hover:opacity-100 focus-visible:opacity-100'
                              : 'border-border hover:border-primary/60 hover:shadow-md'
                          }`}
                          onClick={() => onSelectAppointment(apt.id)}
                          aria-label={`Abrir atendimento de ${apt.petName}, serviço ${apt.serviceLabel}, profissional ${apt.staffName}, duração ${apt.durationMinutes} minutos, horário ${apt.timeSlot}`}
                          title={`${apt.timeSlot} · ${apt.petName} · ${apt.serviceLabel} · ${apt.staffName} · ${apt.durationMinutes} min`}
                        >
                          {highlighted && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 rounded-md bg-primary/10 motion-safe:animate-pulse"
                            />
                          )}
                          <span
                            className={`absolute inset-y-0 left-0 w-1 ${getDotColor(apt.service)}`}
                            aria-hidden="true"
                          />
                          <span
                            className={`relative block pl-2 pr-1 ${height >= 24 ? 'py-1' : ''}`}
                          >
                            <span className="block truncate font-medium text-foreground">
                              {apt.petName}
                            </span>
                            {height >= 28 && (
                              <span className="block truncate opacity-80">
                                {apt.timeSlot} · {apt.serviceLabel}
                              </span>
                            )}
                            {height >= 48 && (
                              <span className="block truncate opacity-75">
                                {apt.staffName} · {apt.durationMinutes} min
                              </span>
                            )}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  )
}
