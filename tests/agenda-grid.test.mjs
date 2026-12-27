import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dropSlot, layoutDay, slotToMinutes } from '../src/components/agenda/agendaGridLayout.ts'

const appointment = (id, timeSlot, durationMinutes, status = 'confirmed') => ({id, timeSlot, durationMinutes, status})
test('actual minute spans: 25, 40, 60, 90, 120, 300, 600', () => {
  for (const duration of [25, 40, 60, 90, 120, 300, 600]) {
    const { blocks: [block] } = layoutDay([appointment('a', '08:20', duration)])
    assert.equal(block.start, 500)
    assert.equal(block.end - block.start, duration)
  }
})
test('adjacent intervals in the same hour share lane, no merged hour cells', () => {
  const { blocks, maxLanes } = layoutDay([appointment('a','08:00',20),appointment('b','08:20',40)])
  assert.equal(maxLanes, 1)
  assert.equal(blocks.length, 2)
  assert.equal(blocks[0].end, blocks[1].start)
})
test('real overlapping appointments occupy distinct lanes; later groups regain full width', () => {
  const { blocks, maxLanes } = layoutDay([
    appointment('a','08:00',90),
    appointment('b','08:30',25),
    appointment('c','08:35',40),
    appointment('d','08:55',10),
    appointment('e','12:00',40),
  ])
  assert.equal(maxLanes, 3)
  assert.deepEqual(blocks.map(b=>[b.lane,b.lanes]), [[0,3],[1,3],[2,3],[1,3],[0,1]])
})
test('clipping only at actual visible schedule edges; cancelled, invalid and out-of-hours excluded', () => {
  const {blocks}=layoutDay([
    appointment('a','07:40',40),appointment('b','21:40',60),
    appointment('c','08:00',120,'cancelled'),appointment('d','08:00',120,'no_show'),
    appointment('e','22:00',40),appointment('f','08:99',40),
    appointment('g','10:00',0),appointment('h','10:00',1.5)
  ])
  assert.deepEqual(blocks.map(b=>[b.apt.id,b.start,b.end]), [['a',480,500],['b',1300,1320]])
  assert.ok(Number.isNaN(slotToMinutes('24:00')))
})
test('drop uses whole interval, correct grabbed offset, 5 minute snap, within operating hours', () => {
  assert.equal(dropSlot(617,20,40),'09:55')
  assert.equal(dropSlot(500,25,600),'08:00')
  assert.equal(dropSlot(1318,15,600),'12:00')
  assert.equal(dropSlot(1320,0,41),'21:15')
  assert.equal(dropSlot(500,0,841),null)
  assert.equal(dropSlot(NaN,0,25),null)
})
