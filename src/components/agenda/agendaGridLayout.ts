import type { AppointmentRecord } from '@/types/petErp'

export const GRID_START = 8 * 60
export const GRID_END = 22 * 60
export const GRID_DURATION = GRID_END - GRID_START
export const HOUR_HEIGHT = 84

export function slotToMinutes(slot: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(slot)
  if (!match) return NaN
  const hour = Number(match[1])
  const minute = Number(match[2])
  return hour < 24 && minute < 60 ? hour * 60 + minute : NaN
}

export function minutesToSlot(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

export interface GridBlock {
  apt: AppointmentRecord
  /** Absolute visible interval in minutes from midnight, ending exclusively. */
  start: number
  end: number
  lane: number
  lanes: number
}

/**
 * Greedy, disjoint lanes for actual overlapping intervals (not rounded hours).
 * Each overlap group independently uses only as many lanes as necessary.
 * Adjacent intervals [start,end) reuse lanes; appointments never share a card.
 */
export function layoutDay(appointments: AppointmentRecord[]) {
  const blocks: GridBlock[] = []
  for (const apt of appointments) {
    if (apt.status === 'cancelled' || apt.status === 'no_show') continue
    const start = slotToMinutes(apt.timeSlot)
    if (
      !Number.isFinite(start) ||
      !Number.isInteger(apt.durationMinutes) ||
      apt.durationMinutes <= 0
    )
      continue
    const visibleStart = Math.max(start, GRID_START)
    const end = Math.min(start + apt.durationMinutes, GRID_END)
    if (end > visibleStart) blocks.push({ apt, start: visibleStart, end, lane: 0, lanes: 1 })
  }

  blocks.sort((a, b) => a.start - b.start || b.end - a.end || a.apt.id.localeCompare(b.apt.id))
  let group: GridBlock[] = []
  let laneEnds: number[] = []
  let groupEnd = GRID_START
  let maxLanes = 1
  function finishGroup() {
    maxLanes = Math.max(maxLanes, laneEnds.length)
    for (const block of group) block.lanes = laneEnds.length
    group = []
    laneEnds = []
  }

  for (const block of blocks) {
    if (block.start >= groupEnd && group.length) finishGroup()
    let lane = laneEnds.findIndex((end) => end <= block.start)
    if (lane < 0) lane = laneEnds.length
    laneEnds[lane] = block.end
    block.lane = lane
    group.push(block)
    groupEnd = Math.max(groupEnd, block.end)
  }
  finishGroup()
  return { blocks, maxLanes }
}

/** Move a whole appointment, preserving the point grabbed on the card.
 * Snap to 5 min and constrain to the visible operating hours.
 */
export function dropSlot(
  pointerMinute: number,
  grabOffsetMinutes: number,
  durationMinutes: number,
): string | null {
  if (
    !Number.isFinite(pointerMinute) ||
    !Number.isFinite(grabOffsetMinutes) ||
    !Number.isInteger(durationMinutes) ||
    durationMinutes <= 0 ||
    durationMinutes > GRID_DURATION
  )
    return null
  const latestStart = Math.floor((GRID_END - durationMinutes) / 5) * 5
  const rounded = Math.round((pointerMinute - grabOffsetMinutes) / 5) * 5
  return minutesToSlot(Math.min(latestStart, Math.max(GRID_START, rounded)))
}
