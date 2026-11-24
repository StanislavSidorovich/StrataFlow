// Value classes (VA / BVA / NVA) per task, the wait flag, the per-class figures of a run, the Excel sheet,
// the click-to-focus view maths. The .bpmn export must not change because of a class.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { focusView } from '../src/core/focusView'
import { ModelError, setIsWait, setValueClass, convertActivity } from '../src/core/ops'
import { parseModel, serializeModel } from '../src/core/serialize'
import { simulate } from '../src/core/simulate'
import { buildWorkbookSheets, valueRows } from '../src/core/simTables'
import { valueSummary } from '../src/core/valueClasses'
import { writeBpmn } from '../src/core/bpmn/write'
import { useEditor } from '../src/ui/store'

const kaiyo = () => parseModel(readFileSync('cases/kaiyo-order.flow.json', 'utf8'))
const id = (m: ReturnType<typeof kaiyo>, name: string) => m.nodes.find((n) => n.name === name)!.id
const plain = (rows: ReturnType<typeof valueRows>) => rows.map((r) => r.map((c) => (c !== null && typeof c === 'object' ? c.v : c)))

describe('value class on a task', () => {
  it('is set, cleared, refused on a gateway and on an event', () => {
    const m = kaiyo()
    const pack = id(m, 'Pack goods')
    setValueClass(m, pack, 'VA')
    expect(m.nodes.find((n) => n.id === pack)!.value).toBe('VA')
    setValueClass(m, pack, undefined)
    expect('value' in m.nodes.find((n) => n.id === pack)!).toBe(false)
    expect(() => setValueClass(m, id(m, 'Stock available?'), 'NVA')).toThrow(ModelError)
    expect(() => setValueClass(m, id(m, 'Order received'), 'VA')).toThrow(ModelError)
    expect(() => setIsWait(m, id(m, 'Stock available?'), true)).toThrow(ModelError)
  })

  it('survives a save and reopen; an old file opens unchanged; junk in a file is dropped', () => {
    const m = kaiyo()
    const before = serializeModel(m)
    expect(before).not.toContain('"value"')
    expect(serializeModel(parseModel(before))).toBe(before)
    setValueClass(m, id(m, 'Pack goods'), 'BVA')
    setIsWait(m, id(m, 'Pack goods'), true)
    const back = parseModel(serializeModel(m))
    expect(back.nodes.find((n) => n.name === 'Pack goods')).toMatchObject({ value: 'BVA', isWait: true })
    const bad = JSON.parse(serializeModel(m))
    bad.nodes.find((n: { name: string }) => n.name === 'Pack goods').value = 'XYZ'
    bad.nodes.find((n: { name: string }) => n.name === 'Stock available?').value = 'VA'
    const cleaned = parseModel(JSON.stringify(bad))
    expect(cleaned.nodes.find((n) => n.name === 'Pack goods')!.value).toBeUndefined()
    expect(cleaned.nodes.find((n) => n.name === 'Stock available?')!.value).toBeUndefined()
  })

  it('is kept when a task becomes a sub-process', () => {
    const m = kaiyo()
    const pack = id(m, 'Pack goods')
    setValueClass(m, pack, 'NVA')
    convertActivity(m, pack, 'subProcess')
    expect(m.nodes.find((n) => n.id === pack)!.value).toBe('NVA')
  })

  it('undo and redo bring the class back and forth', () => {
    useEditor.getState().load(kaiyo())
    const pack = id(useEditor.getState().model, 'Pack goods')
    useEditor.getState().apply((m) => setValueClass(m, pack, 'VA'))
    expect(useEditor.getState().model.nodes.find((n) => n.id === pack)!.value).toBe('VA')
    useEditor.getState().undo()
    expect(useEditor.getState().model.nodes.find((n) => n.id === pack)!.value).toBeUndefined()
    useEditor.getState().redo()
    expect(useEditor.getState().model.nodes.find((n) => n.id === pack)!.value).toBe('VA')
  })

  it('does not change the .bpmn export', async () => {
    const m = kaiyo()
    const before = await writeBpmn(m)
    for (const n of m.nodes) if (n.type === 'task') setValueClass(m, n.id, 'NVA')
    setIsWait(m, id(m, 'Pack goods'), true)
    expect(await writeBpmn(m)).toBe(before)
  })
})

describe('per-class figures of a run', () => {
  const m = kaiyo()
  const r0 = simulate(m, { level: 3, cases: 100, runs: 2, seed: 1 })

  it('with no class set: "not set" holds everything, no NaN, shares add to 100 %', () => {
    const v = valueSummary(r0, m)
    expect(v.noneSet).toBe(true)
    const none = v.rows.find((x) => x.key === 'none')!
    expect(none.work).toBeCloseTo(v.totalWork, 9)
    expect(none.workShare).toBeCloseTo(1, 9)
    for (const x of v.rows) for (const n of [x.work, x.waiting]) expect(Number.isFinite(n)).toBe(true)
    expect(v.rows.find((x) => x.key === 'VA')!.work).toBe(0)
  })

  it('splits work and waiting by class; a wait step moves its duration from work to waiting', () => {
    const a = kaiyo()
    setValueClass(a, id(a, 'Pack goods'), 'VA')
    for (const n of a.nodes) if (n.type === 'task' && n.name !== 'Pack goods') setValueClass(a, n.id, 'BVA')
    const v = valueSummary(simulate(a, { level: 3, cases: 100, runs: 2, seed: 1 }), a)
    const va = v.rows.find((x) => x.key === 'VA')!
    expect(va.work).toBeGreaterThan(0)
    expect(v.rows.reduce((s, x) => s + (x.workShare ?? 0), 0)).toBeCloseTo(1, 9)
    expect(v.totalWork).toBeCloseTo(valueSummary(r0, m).totalWork, 9)
    setIsWait(a, id(a, 'Pack goods'), true)
    const w = valueSummary(simulate(a, { level: 3, cases: 100, runs: 2, seed: 1 }), a)
    expect(w.rows.find((x) => x.key === 'VA')!.work).toBe(0)
    expect(w.rows.find((x) => x.key === 'VA')!.waiting).toBeGreaterThanOrEqual(va.waiting + va.work - 1e-9)
    expect(w.totalWork + w.totalWaiting).toBeCloseTo(v.totalWork + v.totalWaiting, 6)
  })

  it('a model with no times has zero totals and undefined shares, not NaN', () => {
    const e = kaiyo()
    for (const n of e.nodes) delete n.sim
    const v = valueSummary(simulate(e, { level: 2, cases: 20, runs: 1, seed: 1 }), e)
    expect(v.totalWork).toBe(0)
    expect(v.rows.every((x) => x.workShare === undefined)).toBe(true)
  })

  it('the Value sheet lists every class once one is set, only "not set" before', () => {
    const before = plain(valueRows(r0, m)).map((r) => r[0])
    expect(before).toContain('Not set')
    expect(before).not.toContain('VA · value-adding')
    const a = kaiyo()
    setValueClass(a, id(a, 'Pack goods'), 'VA')
    const r = simulate(a, { level: 3, cases: 50, runs: 1, seed: 1 })
    expect(plain(valueRows(r, a)).map((x) => x[0])).toEqual(expect.arrayContaining(['VA · value-adding', 'BVA · business value-adding', 'NVA · non-value-adding', 'Not set', 'Total']))
    const sheets = buildWorkbookSheets({ result: r, pins: [], targets: {}, date: 'd', model: a })
    expect(sheets.map((s) => s.name)).toEqual(['Summary', 'Elements', 'Lanes', 'Value', 'Scenarios'])
  })
})

describe('click-to-focus view', () => {
  const size = { width: 800, height: 500 }
  const view = { x: 0, y: 0, zoom: 1 }
  it('stays put when the element is fully in view', () => {
    expect(focusView(view, size, { x: 300, y: 200, width: 100, height: 80 })).toBeNull()
  })
  it('pans (no zoom change) to an element out of view', () => {
    const v = focusView(view, size, { x: 1500, y: 100, width: 100, height: 80 })!
    expect(v.zoom).toBe(1)
    expect(1550 * v.zoom + v.x).toBeCloseTo(400)
  })
  it('zooms in a little for a small element that must move, never out and never past the cap', () => {
    const tiny = focusView({ x: 0, y: 0, zoom: 0.3 }, size, { x: 2000, y: 100, width: 36, height: 36 })!
    expect(tiny.zoom).toBeGreaterThan(0.3)
    expect(tiny.zoom).toBeLessThanOrEqual(1.2)
    const big = focusView({ x: 0, y: 0, zoom: 2 }, size, { x: 2000, y: 100, width: 100, height: 80 })!
    expect(big.zoom).toBe(2)
  })
  it('does not zoom when a small element is already visible', () => {
    expect(focusView({ x: 0, y: 0, zoom: 0.3 }, size, { x: 600, y: 400, width: 36, height: 36 })).toBeNull()
  })
  it('ignores a pane of no size and bad bounds', () => {
    expect(focusView(view, { width: 0, height: 0 }, { x: 1, y: 1, width: 1, height: 1 })).toBeNull()
    expect(focusView(view, size, { x: NaN, y: 1, width: 1, height: 1 })).toBeNull()
  })
})
