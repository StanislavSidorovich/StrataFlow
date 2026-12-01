import { describe, expect, it } from 'vitest'
import { emptyModel } from '../src/core/metamodel'
import { addLane, addNode, addPool } from '../src/core/ops'
import { simWarnings, triangularEdge } from '../src/core/simWarnings'
import { bizagiSheet, quantityOf } from '../src/core/bizagiSheet'

function model(shape: { kind: 'triangular'; min: number; mode: number; max: number }) {
  const m = emptyModel('W')
  const pool = addPool(m, { x: 0, y: 0 }, 'Team')
  const lane = addLane(m, pool.id, 'Clerk')
  const t = addNode(m, { type: 'task' }, { x: 100, y: 100 }, 'Call back')
  t.sim = { duration: 1, durationShape: shape }
  return { m, lane, t }
}

describe('simulation warnings', () => {
  it('flags likely equal to min or to max, not a likely strictly between', () => {
    expect(triangularEdge({ kind: 'triangular', min: 15, mode: 15, max: 30 })).toBe('min')
    expect(triangularEdge({ kind: 'triangular', min: 15, mode: 30, max: 30 })).toBe('max')
    expect(triangularEdge({ kind: 'triangular', min: 15, mode: 20, max: 30 })).toBeUndefined()
    expect(triangularEdge(undefined)).toBeUndefined()
  })
  it('lists a step with likely = min and a lane with quantity 0 (an imported file)', () => {
    const { m, lane, t } = model({ kind: 'triangular', min: 15, mode: 15, max: 30 })
    t.laneId = lane.id
    lane.capacity = 0
    const w = simWarnings(m)
    expect(w.map((x) => x.id).sort()).toEqual([lane.id, t.id].sort())
  })
  it('is quiet for a clean model', () => {
    const { m } = model({ kind: 'triangular', min: 15, mode: 20, max: 30 })
    expect(simWarnings(m)).toEqual([])
  })
  it('the figures sheet never writes a quantity below 1 and names the problem', () => {
    expect(quantityOf(0)).toBe(1)
    expect(quantityOf(undefined)).toBe(1)
    expect(quantityOf(2.4)).toBe(2)
    const { m, lane, t } = model({ kind: 'triangular', min: 15, mode: 15, max: 30 })
    t.laneId = lane.id
    lane.capacity = 0
    m.sim = { unit: 'min', arrivals: 1 }
    const rows = bizagiSheet(m).sheets[0].rows
    const res = rows.find((r) => r[1] === '3 Resources')!
    expect(res[11]).toBe(1)
    const task = rows.find((r) => r[4] === 'Processing time')!
    expect(task[11]).toBe(1)
    expect(String(task[12])).toContain('WARNING')
  })
  it('flags a waiting timer without a duration, not one with it, not a message wait', () => {
    const m = emptyModel('T')
    const timer = addNode(m, { type: 'event', position: 'intermediate', trigger: 'timer' }, { x: 0, y: 0 }, 'Wait a day')
    const msg = addNode(m, { type: 'event', position: 'intermediate', trigger: 'message' }, { x: 0, y: 80 }, 'Reply')
    expect(simWarnings(m).map((w) => w.id)).toEqual([timer.id])
    timer.sim = { wait: 24 }
    expect(simWarnings(m)).toEqual([])
    expect(msg.id).not.toBe(timer.id)
  })
})
