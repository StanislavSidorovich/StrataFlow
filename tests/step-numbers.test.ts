// Step numbers: derived order, loops, parallel branches, sub-pages, boundary events, the edge cases, the tables.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { analyseModel } from '../src/core/analysis'
import { bizagiSheet } from '../src/core/bizagiSheet'
import { emptyModel, type FlowModel } from '../src/core/metamodel'
import { addBoundaryEvent, addNode, appendNode, connect } from '../src/core/ops'
import { parseModel } from '../src/core/serialize'
import { simulate } from '../src/core/simulate'
import { buildWorkbookSheets, elementRows } from '../src/core/simTables'
import { letters, numberOf, stepNumbers } from '../src/core/stepNumbers'
import { parseStepNumberMode } from '../src/ui/stepNumbers'

const load = (name: string) => parseModel(readFileSync(`cases/${name}.flow.json`, 'utf8'))
const named = (m: FlowModel, name: string) => m.nodes.find((n) => n.name === name)!
const no = (m: FlowModel, name: string) => numberOf(m, named(m, name).id)
const task = (m: FlowModel, from: string, name: string) => appendNode(m, named(m, from).id, { type: 'task' }, name)
const plain = (c: unknown) => (c !== null && typeof c === 'object' ? (c as { v: unknown }).v : c)

function chain(): FlowModel {
  const m = emptyModel('Chain')
  addNode(m, { type: 'event' }, { x: 60, y: 100 }, 'Go')
  task(m, 'Go', 'A')
  task(m, 'A', 'B')
  appendNode(m, named(m, 'B').id, { type: 'event', position: 'end' }, 'Done')
  return m
}

describe('numbers follow the flow', () => {
  it('numbers the tasks 1, 2, 3 and keeps events and gateways in their own E / G sequences', () => {
    const m = chain()
    expect([no(m, 'A'), no(m, 'B')]).toEqual(['1', '2'])
    expect([no(m, 'Go'), no(m, 'Done')]).toEqual(['E1', 'E2'])
  })

  it('task numbers do not depend on events or gateways', () => {
    const m = load('shop-order')
    expect(no(m, 'Check stock')).toBe('1')
    expect(no(m, 'Send invoice')).toBe('2')
    expect(no(m, 'Ship order')).toBe('5')
    expect(m.nodes.filter((n) => n.type === 'gateway').map((n) => numberOf(m, n.id))).toEqual(['G1', 'G2', 'G3'])
  })

  it('a join comes after every branch that reaches it; a model with loops numbers every element once', () => {
    const m = load('hospital-admission')
    expect(no(m, 'Take blood test')).toBe('3')
    expect(no(m, 'Take X-ray')).toBe('4')
    expect(no(m, 'Review test results')).toBe('5')
    const loop = load('expense-claim-as-is')
    const nums = [...stepNumbers(loop).numbers.values()]
    expect(new Set(nums).size).toBe(nums.length)
  })

  it('every number is different, also for steps with the same name or no name', () => {
    const m = chain()
    task(m, 'B', 'Visit site')
    const second = task(m, 'Visit site', 'Visit site')
    appendNode(m, second.id, { type: 'task' }, '')
    const { numbers } = stepNumbers(m)
    expect(new Set(numbers.values()).size).toBe(numbers.size)
    expect(m.nodes.filter((n) => n.name === 'Visit site').map((n) => numberOf(m, n.id))).toEqual(['3', '4'])
    expect(numberOf(m, m.nodes.find((n) => n.name === '' && n.type === 'task')!.id)).toBe('5')
  })

  it('a step no start event reaches comes last; a model without a start event is numbered by place', () => {
    const m = emptyModel('Loose')
    const b = addNode(m, { type: 'task' }, { x: 300, y: 100 }, 'Second')
    const a = addNode(m, { type: 'task' }, { x: 100, y: 100 }, 'First')
    connect(m, a.id, b.id)
    expect([numberOf(m, a.id), numberOf(m, b.id)]).toEqual(['1', '2'])
    const m2 = chain()
    const orphan = addNode(m2, { type: 'task' }, { x: 10, y: 400 }, 'Orphan')
    expect([no(m2, 'A'), no(m2, 'B'), numberOf(m2, orphan.id)]).toEqual(['1', '2', '3'])
  })

  it('a closed cycle of steps with no start gets numbers, not an endless walk', () => {
    const m = emptyModel('Cycle')
    const a = addNode(m, { type: 'task' }, { x: 100, y: 100 }, 'A')
    const b = addNode(m, { type: 'task' }, { x: 300, y: 100 }, 'B')
    connect(m, a.id, b.id)
    connect(m, b.id, a.id)
    expect([numberOf(m, a.id), numberOf(m, b.id)]).toEqual(['1', '2'])
  })

  it('an empty model has no numbers; data and notes have none', () => {
    expect(stepNumbers(emptyModel()).numbers.size).toBe(0)
    const m = chain()
    const d = addNode(m, { type: 'dataObject' }, { x: 200, y: 300 }, 'Form')
    const n = addNode(m, { type: 'annotation' }, { x: 200, y: 400 }, 'Note')
    expect(numberOf(m, d.id)).toBeUndefined()
    expect(numberOf(m, n.id)).toBeUndefined()
  })
})

describe('parallel branches go by lane, then x; a nudge does not swap them', () => {
  function split(): FlowModel {
    const m = emptyModel('Split')
    addNode(m, { type: 'event' }, { x: 60, y: 200 }, 'Go')
    const g = appendNode(m, named(m, 'Go').id, { type: 'gateway', kind: 'parallel' }, 'Fork')
    const up = addNode(m, { type: 'task' }, { x: 300, y: 100 }, 'Up')
    const down = addNode(m, { type: 'task' }, { x: 300, y: 300 }, 'Down')
    connect(m, g.id, down.id)
    connect(m, g.id, up.id)
    const j = addNode(m, { type: 'gateway', kind: 'parallel' }, { x: 500, y: 200 }, 'Join')
    connect(m, up.id, j.id)
    connect(m, down.id, j.id)
    task(m, 'Join', 'After')
    return m
  }
  it('the branch that sits higher first although it was drawn second; the join and what follows come last', () => {
    const m = split()
    expect([no(m, 'Up'), no(m, 'Down'), no(m, 'After')]).toEqual(['1', '2', '3'])
  })
  it('a small move changes nothing', () => {
    const m = split()
    const before = stepNumbers(m).order.map((id) => numberOf(m, id))
    m.diagram.shapes[named(m, 'Down').id].x += 5
    m.diagram.shapes[named(m, 'Down').id].y += 3
    const moved = { ...m, diagram: { ...m.diagram } } // a new object: no cached answer
    expect(stepNumbers(moved).order.map((id) => numberOf(moved, id))).toEqual(before)
  })
})

describe('sub-processes and boundary events', () => {
  it('a page numbers its own steps under the number of its sub-process', () => {
    const m = load('hospital-admission')
    expect(no(m, 'Register patient')).toBe('1')
    expect(no(m, 'Look up patient')).toBe('1.1')
    expect(no(m, 'Create patient entry')).toBe('1.2')
    expect(no(m, 'Print wristband')).toBe('1.3')
    expect(no(m, 'Admit to ward')).toBe('7')
    expect(no(m, 'Assign bed')).toBe('7.1')
    expect(no(m, 'Take patient to ward')).toBe('7.2')
    expect(no(m, 'Patient known?')).toBe('G1.1')
  })
  it('a boundary event takes the number of its host and a letter', () => {
    expect(no(load('football-match'), 'Stadium unsafe')).toBe('1a')
    expect(no(load('shop-order'), '14 days')).toBe('4a')
    expect([0, 25, 26, 27].map(letters)).toEqual(['a', 'z', 'aa', 'ab'])
  })
  it('two boundary events of one host are a, b from left to right', () => {
    const m = chain()
    const x = addBoundaryEvent(m, named(m, 'A').id, 'timer')
    const y = addBoundaryEvent(m, named(m, 'A').id, 'error')
    m.diagram.shapes[x.id].x = m.diagram.shapes[y.id].x + 30
    const n = stepNumbers(m).numbers
    expect([n.get(y.id), n.get(x.id)]).toEqual(['1a', '1b'])
  })
})

describe('big models', () => {
  it('80 steps in a row: numbered once each, fast, and the same after a save and reopen', () => {
    const m = emptyModel('Big')
    addNode(m, { type: 'event' }, { x: 40, y: 100 }, 'Go')
    let last = 'Go'
    for (let i = 1; i <= 80; i++) {
      task(m, last, `T${i}`)
      last = `T${i}`
    }
    const t0 = Date.now()
    const s = stepNumbers(m)
    expect(Date.now() - t0).toBeLessThan(500)
    expect(no(m, 'T80')).toBe('80')
    expect(new Set(s.numbers.values()).size).toBe(s.numbers.size)
    const back = parseModel(JSON.stringify(m))
    expect(stepNumbers(back).order.map((id) => numberOf(back, id))).toEqual(s.order.map((id) => s.numbers.get(id)))
  })
})

describe('the same numbers head the tables', () => {
  it('the view setting is off unless it is stored as tasks or all', () => {
    expect(parseStepNumberMode(null)).toBe('off')
    expect(parseStepNumberMode('junk')).toBe('off')
    expect(parseStepNumberMode('tasks')).toBe('tasks')
    expect(parseStepNumberMode('all')).toBe('all')
  })
  it('the Elements table and sheet start with "#"; without a model they are as before', () => {
    const m = load('kaiyo-order')
    const r = simulate(m, { cases: 20, runs: 1, level: 2 })
    const rows = elementRows(r, m)
    expect(rows[0].map(plain).slice(0, 2)).toEqual(['#', 'Name'])
    expect(rows.find((x) => x[1] === 'Pack goods')![0]).toBe(no(m, 'Pack goods'))
    expect(plain(elementRows(r)[0][0])).toBe('Name')
    const sheets = buildWorkbookSheets({ result: r, formula: analyseModel(m)[0], pins: [], targets: {}, date: 'd', model: m })
    expect(sheets.find((s) => s.name === 'Elements')!.widths![0]).toBe(8)
  })
  it('the Bizagi entry sheet has "#" first and takes the numbers from the model it is given', () => {
    const m = load('kaiyo-order')
    m.sim = { unit: 'h', arrivals: 1 }
    named(m, 'Pack goods').sim = { duration: 1 }
    const rows = bizagiSheet(m).sheets[0].rows
    expect(rows.some((r) => plain(r[0]) === '#')).toBe(true)
    const pack = rows.find((r) => r[3] === 'Pack goods' && r[4] === 'Processing time')!
    expect(pack[0]).toBe(no(m, 'Pack goods'))
  })
})
